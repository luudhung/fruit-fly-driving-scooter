import type{LibertyOnlineVisitors}from'./liberty-online-visitors.ts';
import type{LibertyStreetDirectory}from'./liberty-street-directory.ts';
import type{LibertyStreetSigns}from'./liberty-street-signs.ts';
import {prepareLibertyGroundDrawing} from './liberty-ground-builder.ts';
import {LibertyCodeCrossings} from './liberty-code-crossings.ts';
import {LibertySourcePavement} from './liberty-source-pavement.ts';
import{applyLibertyMetroLayout}from'../worker/liberty-metro-layout.mjs';
import{LibertyTunnelRouting}from'./liberty-tunnel-routing.ts';
import{LibertyBuildingDirectory,parseLibertyBuildingUses}from'./liberty-building-uses.ts';
import{libertyHourFactors}from'./liberty-day-night.ts';
import {installLibertyDrivingMask,installLibertyDryMask} from './liberty-driving-mask.ts';
import {parseLibertyManifest,type LibertyAsset} from './liberty-map-manifest.ts';
import{LibertyRoadRepairs}from'./liberty-road-repairs.ts';
import {readLibertyCompactResponse} from './liberty-compact-assets.ts';
import {createLibertyBridgeWalk} from './liberty-bridge-walk.ts';
import {createLibertyPlayerWorld} from './liberty-player-world.ts';
import {libertyResidentViewpoint} from './liberty-resident-viewpoint.ts';
import {LibertyAviationRenderer} from './liberty-aviation.ts';
import * as THREE from 'three';
import {LibertyMapRenderer,type LibertyMapManifest} from './liberty-map-renderer.ts';
import {LibertyLifeProjection,type LibertyEntrance,type LibertyPerson} from './liberty-life-projection.ts';
import {LibertyLifeRenderer} from './liberty-life-renderer.ts';
import {LibertyNavigationClient} from './liberty-navigation-client.ts';
import type {PlayerWorld} from './player-controller.ts';
import {createLibertyCodeTunnel,createLibertySeaGeometry,parseLibertyTunnels} from './liberty-code-tunnels.ts';
import {CityWater} from './city-water.ts';
import {createLibertyRoads} from './liberty-procedural-roads.ts';
import {createLibertyPark} from './liberty-park.ts';
import {installLibertyGroundBVH} from './liberty-ground-bvh.ts';
import {LibertyMetroRenderer} from './liberty-metro-renderer.ts';
import type {LibertyCityServices} from './liberty-city-services.ts';
import {LibertyMetroJourneyPlanner} from './liberty-metro-journey.ts';

export type LibertyLoadStage='manifest'|'source-access'|'skyline-download'|'skyline-decode'|'skyline-prepare'|'overview'|'ground'|'roads-download'|'roads-build'|'road-collision'|'greenery'|'paint'|'services'|'navigation'|'details';

/** Presentation-only map replacement. The original city and authoritative life
 * state remain intact, so switching maps never reseeds or rewrites residents. */
export class LibertyCityView {
 readonly map:LibertyMapRenderer;
 streets:LibertyStreetDirectory|null=null;
 streetSigns:LibertyStreetSigns|null=null;
 private disposed=false;
 life:LibertyLifeRenderer|null=null;
 metro:LibertyMetroRenderer|null=null;
 railway:LibertyMetroRenderer|null=null;
 aviation:LibertyAviationRenderer|null=null;
 services:LibertyCityServices|null=null;
 buildingDirectory:LibertyBuildingDirectory|null=null;
 visitors:LibertyOnlineVisitors|null=null;
 private visitorStart:Promise<void>|null=null;
 private canonicalFlights:readonly import('../worker/visitor-aviation.mjs').VisitorAircraft[]=[];
 active=false;
 readonly worldScale:number;
 get seaLevel(){return -.5*this.worldScale;}
 private actors:readonly LibertyPerson[]=[];
 private readonly mobile:boolean;
 private gameNow=0;
 private timeScale=120;
 private lifeProjection:LibertyLifeProjection|null=null;
 private metroPlanner:LibertyMetroJourneyPlanner|null=null;
 private residentCamera:{target:THREE.Vector3;offset:THREE.Vector3;at:number}|null=null;
 private navigation:LibertyNavigationClient|null=null;
 private tunnelRouting:LibertyTunnelRouting|null=null;
 private water:THREE.Mesh|null=null;
 private farMap:LibertyMapRenderer|null=null;
 onStreamingError:((error:unknown,id:string)=>void)|null=null;
 private prepareAsset?: (root:THREE.Object3D)=>Promise<void>;
 get graphicsStats(){const near=this.map.stats,far=this.farMap?.stats;return{...near,residentBytes:near.residentBytes+(far?.residentBytes||0),triangles:near.triangles+(far?.triangles||0),farTiles:far?.loadedTiles||0};}
 constructor(privateScene:THREE.Scene,mobile=false,prepareAsset?:(root:THREE.Object3D)=>Promise<void>,worldScale=.7){
  this.worldScale=worldScale;this.mobile=mobile;this.prepareAsset=prepareAsset;
  this.map=new LibertyMapRenderer(privateScene,{mobile,worldScale,maxConcurrent:mobile?1:2,lightweightMaterials:true,sourceScenery:true,detailDistance:mobile?400:700,maxResidentBytes:(mobile?512:640)*1048576,maxLoadedTiles:mobile?24:80,maxTriangles:mobile?11000000:12000000,retainMilliseconds:6000,onPrepareAsset:prepareAsset,onError:(error,id)=>{console.warn('[liberty tile]',id,error);this.onStreamingError?.(error,id);}});
  this.scene=privateScene;
 }
 private readonly scene:THREE.Scene;
 get manifest(){return this.map.manifest;}
 setNight(night:number){this.map.setNight(night);this.farMap?.setNight(night);this.metro?.setNight(night);this.railway?.setNight(night);}
 setHour(hour:number,cloud=0){const factors=libertyHourFactors(hour,cloud);this.setNight(factors.night);if(this.water)(this.water.material as THREE.MeshStandardMaterial).color.setHex(0x365568).lerp(new THREE.Color(0x132a3d),factors.night);return factors;}
 async load(url='/maps/liberty-city/manifest.json',onProgress?:(stage:LibertyLoadStage)=>void){
  onProgress?.('manifest');
  const absolute=new URL(url,location.href).href,response=await fetch(absolute,{cache:'no-cache'});if(!response.ok)throw Error('Liberty manifest unavailable');const source=parseLibertyManifest(await response.json());
  const buffers=new Map<string,Promise<ArrayBuffer>>();
  const read=(asset:LibertyAsset)=>{let pending=buffers.get(asset.url);if(!pending){pending=(async()=>{const r=await fetch(new URL(asset.url,absolute));return readLibertyCompactResponse(r,{expectedStoredBytes:asset.bytes,compact:asset.compact});})();buffers.set(asset.url,pending);void pending.catch(()=>{});}return pending;};
  // Transfer immutable ground while the distant city is decoding, rather than
  // starting each large download after the previous GPU preparation completes.
  if(!this.mobile)for(const asset of[source.roads,source.roads?.bvh,source.roads?.drivingMask,source.roads?.dryMask,source.greenery,source.greenery?.bvh,source.codeCrossings])if(asset)void read(asset);
  const navSource=source.navigation,navURL=typeof navSource==='string'?navSource:typeof navSource?.url==='string'?navSource.url:null;
  const graph=navURL?new LibertyNavigationClient(undefined,{worldScale:this.worldScale,maxCachedRoutes:4096,maxCachedPoints:200000}):null;this.navigation=graph;
  let floorBuffers:import('./liberty-route-surfaces.ts').LibertyRoutingSurfaces['buffers'];
  const startNavigation=()=>graph?.load({url:new URL(navURL!,absolute).href,...(source.anchorAccess?{anchorAccessURL:new URL(source.anchorAccess.url,absolute).href}:{}),...(source.roadRepairs?{repairsURL:new URL(source.roadRepairs.url,absolute).href}:{}),...(source.roads?.bvh&&source.roads.drivingMask?{surfaces:{roadsURL:new URL(source.roads.url,absolute).href,bvhURL:new URL(source.roads.bvh.url,absolute).href,maskURL:new URL(source.roads.drivingMask.url,absolute).href,worldScale:this.worldScale,...(floorBuffers?{buffers:floorBuffers}:{})}}:{})});
  let navReady=this.mobile?undefined:startNavigation();void navReady?.catch(()=>{});
  // Two small independent access records, rather than a request waterfall.
  // Large road/navigation buffers still wait for the tablet skyline to finish.
  onProgress?.('source-access');
  const [pavementData,crossingData]=await Promise.all([
   source.pavementPatches?this.json(source.pavementPatches.url,absolute,2*1024*1024):null,
   source.codeCrossings?read(source.codeCrossings):null,
  ]);
  const sourcePavement=pavementData?new LibertySourcePavement(pavementData):null;this.map.sourcePavement=sourcePavement;
  const codeCrossings=crossingData?new LibertyCodeCrossings(crossingData):null;this.map.codeCrossings=codeCrossings;
  const regional=source.overviewTiles?.length?source.overviewTiles:null;
  if(regional)this.map.configureEmptyBudget((this.mobile?224:288)*1048576,this.mobile?5000000:8000000);
  const manifest=await this.map.load(regional?{...source,overview:undefined}:source,absolute);
  if(regional){
   this.farMap=new LibertyMapRenderer(this.scene,{mobile:this.mobile,worldScale:this.worldScale,maxConcurrent:1,visualOnly:true,lightweightMaterials:true,sourceScenery:true,detailDistance:this.mobile?1000:1600,maxResidentBytes:(this.mobile?80:96)*1048576,maxTriangles:4000000,maxLoadedTiles:this.mobile?32:194,retainMilliseconds:4000,onPrepareAsset:this.prepareAsset,onOverviewStage:stage=>onProgress?.(`skyline-${stage}`),onError:(error,id)=>{console.warn('[liberty skyline]',id,error);this.onStreamingError?.(error,id);}});
   this.farMap.sourcePavement=sourcePavement;this.farMap.codeCrossings=codeCrossings;
   this.farMap.root.visible=false;
   await this.farMap.load({...source,overview:source.overview,overviewTiles:undefined,tiles:regional,spawn:{...source.spawn,tileId:regional.some(t=>t.id===source.spawn.tileId)?source.spawn.tileId:undefined}},absolute);
   if(!source.overview){const [x,y,z]=manifest.spawn.position;await this.farMap.prime({x,y,z});}this.farMap.root.visible=true;
  }
  onProgress?.('overview');
  this.map.roadRepairs=source.roadRepairs?new LibertyRoadRepairs(await this.json(source.roadRepairs.url,absolute,2*1024*1024)):null;
  onProgress?.('ground');
  for(const [asset,greenery]of [[manifest.roads,false],[manifest.greenery,true]] as const){
   if(!asset)continue;
   onProgress?.(greenery?'greenery':'roads-download');
   let buffer=await read(asset);buffers.delete(asset.url);
   onProgress?.(greenery?'greenery':'roads-build');
   const prepared=await prepareLibertyGroundDrawing(buffer);buffer=prepared.buffer;
   const ground=createLibertyRoads(buffer,greenery?{road:0x397d38,walk:0x397d38,greenery:true}:{},prepared.drawing);
   if(!greenery)sourcePavement?.retireRoadDrawing(ground);
   let collisionBuffer:ArrayBuffer|undefined;
   onProgress?.(greenery?'greenery':'road-collision');
   if(asset.bvh){collisionBuffer=await read(asset.bvh);buffers.delete(asset.bvh.url);await installLibertyGroundBVH(ground.groundGeometry,buffer,collisionBuffer);}
   if(!greenery&&manifest.roads?.drivingMask){const mask=await read(manifest.roads.drivingMask);buffers.delete(manifest.roads.drivingMask.url);installLibertyDrivingMask(ground,mask);
    // Physics keeps the source positions. Route validation receives one explicit
    // copy and the no-longer-needed BVH envelope; it never downloads/decodes a
    // second complete road set in parallel on a tablet.
    if(this.mobile&&collisionBuffer&&graph)floorBuffers={roads:buffer.slice(0),bvh:collisionBuffer,mask:mask.slice(0)};
   }
   if(!greenery&&manifest.roads?.dryMask){installLibertyDryMask(ground,await read(manifest.roads.dryMask));buffers.delete(manifest.roads.dryMask.url);}
   await this.map.addStaticAsset(ground);
   if(greenery){const b=manifest.cartography?.bounds||manifest.bounds,park=createLibertyPark(ground.groundGeometry,300,{cityLimit:this.mobile?550:900,clearStreet:(x,y,z,radius,height)=>{
     for(const dx of [-radius,-radius/2,0,radius/2,radius])for(const dz of [-radius,-radius/2,0,radius/2,radius]){const floor=this.map.pavementHeight((x+dx)*this.worldScale,(z+dz)*this.worldScale,(y+height)*this.worldScale);if(floor!==null&&floor>=(y-height-5)*this.worldScale)return false;}return true;
    },bounds:{minX:b.min[0]/this.worldScale,maxX:b.max[0]/this.worldScale,minZ:b.min[2]/this.worldScale,maxZ:b.max[2]/this.worldScale}});if(park.trunks.length){await this.map.addStaticAsset(park.root);this.map.addTrunks(park.trunks);}}
  }
  buffers.clear();
  if(this.mobile){navReady=startNavigation();floorBuffers=undefined;void navReady?.catch(()=>{});}
  onProgress?.('paint');
  if(sourcePavement)await this.map.addStaticAsset(sourcePavement.create());
  if(codeCrossings)await this.map.addStaticAsset(codeCrossings.create());
  if(manifest.markings)await this.map.loadMarkings(manifest.markings);
  if(manifest.authoredMarkings)await this.map.loadMarkings(manifest.authoredMarkings);
  const waterHoles:THREE.Vector2[][]=[];
  if(manifest.tunnels){
   const tunnelData=parseLibertyTunnels(await this.json(manifest.tunnels.url,absolute,2*1024*1024));
   this.tunnelRouting=new LibertyTunnelRouting(tunnelData.tunnels,this.worldScale);
   for(const recipe of tunnelData.tunnels){const tunnel=createLibertyCodeTunnel(recipe);await this.map.addStaticAsset(tunnel.ground);await this.map.addStaticAsset(tunnel.shell);waterHoles.push(...tunnel.waterHoles);}
  }
  // The imported scene has no GTA engine water system. Keep a static sea below
  // the actual shore geometry, independent of detail-tile residency.
  const painted=new CityWater(),bounds=manifest.bounds;
  const material=new THREE.MeshStandardMaterial({map:painted.material.map,color:0x365568,roughness:.95,side:THREE.FrontSide});
  painted.material.dispose();
  this.water=new THREE.Mesh(createLibertySeaGeometry(bounds,-.5*this.worldScale,waterHoles,this.worldScale),material);
  // Geometry is already world-scaled XZ with its sea-level Y; do not rotate/scale twice.
  material.map!.repeat.set((bounds.max[0]-bounds.min[0]+4000)/64,(bounds.max[2]-bounds.min[2]+4000)/64);
  this.water.name='Liberty static sea';this.water.userData.visualOnly=true;this.map.root.add(this.water);
  onProgress?.('services');
  if(manifest.services){this.services=applyLibertyMetroLayout(await this.json(manifest.services.url,absolute,8*1024*1024));for(const walk of this.services!.bridgeWalks||[])await this.map.addStaticAsset(createLibertyBridgeWalk(walk));this.metro=await LibertyMetroRenderer.create(this.scene,this.map,this.services!,this.worldScale);this.railway=LibertyMetroRenderer.trainsOnAuthoredRails(this.scene,this.services!,this.worldScale);}
  onProgress?.('details');
  const [spawnX,spawnY,spawnZ]=manifest.spawn.position;
  // The entire exact code street floor is already permanent. A tablet need not
  // wait for a textured building tile merely to prove the same floor again.
  if(!this.mobile||this.map.pavementHeight(spawnX,spawnZ,spawnY+.5)===null)await this.map.prime({x:spawnX,y:spawnY,z:spawnZ});
  const extra=manifest as Omit<LibertyMapManifest,'buildings'>&{entrances?:string|LibertyEntrance[];buildings?:Array<{id:string;entrance?:{x:number;y:number;z:number}}>};
  let entrances:LibertyEntrance[]=Array.isArray(extra.entrances)?extra.entrances:[];
  if(typeof extra.entrances==='string')entrances=await this.json(extra.entrances,absolute,16*1024*1024);
  if(!entrances.length)entrances=(extra.buildings||[]).flatMap(b=>b.entrance?[{id:b.id,buildingId:b.id,...b.entrance}]:[]);
  entrances=entrances.map(e=>({...e,carAccess:e.carAccess?{x:e.carAccess.x*this.worldScale,y:e.carAccess.y*this.worldScale,z:e.carAccess.z*this.worldScale}:null,x:e.x*this.worldScale,y:e.y*this.worldScale,z:e.z*this.worldScale}));
  if(manifest.navigation&&entrances.length){
   const source=manifest.navigation;
   onProgress?.('navigation');const navigation=graph||new LibertyNavigationClient(undefined,{worldScale:this.worldScale,maxCachedRoutes:4096,maxCachedPoints:200000});this.navigation=navigation;
   const navigationURL=typeof source==='string'?source:typeof source.url==='string'?source.url:null;
   if(navReady)await navReady;else await navigation.load(navigationURL?{url:new URL(navigationURL,absolute).href}:{graph:source});
   const metro=this.services?new LibertyMetroJourneyPlanner(this.services,this.worldScale,(a,b)=>navigation.route(a,b,'walk'),undefined,this.timeScale,manifest.release):undefined;this.metroPlanner=metro||null;
   const facilityPools:Record<string,string[]>={};for(const [id,physical]of Object.entries(this.services?.bindings||{})){const kind=this.services?.landmarks.find(l=>l.entranceId===physical)?.kind;if(kind&&/hospital|police|fire|harbor|cargo|tennis|prison|stadium|airport/.test(kind))facilityPools[id]=this.services!.landmarks.filter(l=>l.kind===kind).map(l=>l.entranceId);}
   if(manifest.buildingUses)this.buildingDirectory=new LibertyBuildingDirectory(parseLibertyBuildingUses(await this.json(manifest.buildingUses.url,absolute,8*1024*1024)),entrances);
   const legacyLocations=manifest.buildingUses?[]:(await import('../worker/city-map.mjs')).LOCATIONS;
   const projection=new LibertyLifeProjection({timeScale:this.timeScale,buildingDirectory:this.buildingDirectory||undefined,entrances,facilityPools,navigation:{route:(a,b,mode)=>this.residentRoute(a,b,mode),routeStatus:(a,b,mode)=>this.tunnelRouting?.status(a,b,mode)||this.navigation?.routeStatus(a,b,mode,mode!=='walk')||'failed'},bindings:this.services?.bindings,metro,neighborhoodLife:true,localFacilities:legacyLocations.filter(l=>(/cafe|market|grocery|bakery|restaurant|corner-shop|office|school|library|gym|arcade|music|nightclub|tea-house|park/.test(l.id)||['job','country-work','production','industrial','storefront','wellness'].includes(l.type))&&!/(?:airport|stadium|f1|prison|space|military|power|police|hospital|fire)/.test(l.id)).map(l=>l.id)});
   this.lifeProjection=projection;this.life=new LibertyLifeRenderer(this.scene,projection,{personScale:1,onProject:(id,pose)=>this.visitors?.progress(id,pose),prioritizeResidents:true,maxPeople:this.mobile?320:500,maxCars:this.mobile?240:400,projectionBudget:this.mobile?24:36});
   this.life.sync(this.actors,this.gameNow);
  }
  this.aviation=new LibertyAviationRenderer(this.scene,this.worldScale,this.services?.airport);
  this.active=true;return manifest;
 }
 async loadStreetNames(){
  const [{LibertyStreetDirectory},{LibertyStreetSigns}]=await Promise.all([import('./liberty-street-directory.ts'),import('./liberty-street-signs.ts')]);
  if(this.disposed)return;this.streets=new LibertyStreetDirectory(this.worldScale);this.streetSigns=new LibertyStreetSigns(this.scene,this.streets,this.map);await this.streetSigns.load();
 }
 private async json(url:string,base:string,limit:number){
  const response=await fetch(new URL(url,base));
  const bytes=await readLibertyCompactResponse(response,{maxStoredBytes:limit,maxDecodedBytes:limit});
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }
 async startOnlineVisitors(){
  if(this.visitorStart)return this.visitorStart;if(!this.active||!this.actors.some(p=>p.alive!==false&&p.kind!=='visitor'))return;
  this.visitorStart=(async()=>{if(!this.active||!this.actors.some(p=>p.alive!==false&&p.kind!=='visitor'))return;
   const{LibertyOnlineVisitors}=await import('./liberty-online-visitors.ts');if(this.disposed)return;
   this.visitors=new LibertyOnlineVisitors({release:this.manifest!.release!,timeScale:this.timeScale,airport:this.services?.airport||{version:1,runways:[],stands:[]},worldScale:this.worldScale,entrances:this.lifeProjection!.entrances,residents:this.actors.filter(p=>p.alive!==false&&p.kind!=='visitor').length,persistentVisitors:this.actors.filter(p=>p.alive!==false&&p.kind==='visitor').length,gameNow:this.gameNow,publicStanding:p=>{const h=this.map.pavementHeight(p.x,p.z,p.y+.2),road=this.map.roadHeight(p.x,p.z,p.y+.2);return h!==null&&Math.abs(h-p.y)<.23&&(road===null||Math.abs(road-p.y)>.3);},routeStatus:(a,b,mode)=>this.navigation?.routeStatus(a,b,mode,mode==='car')||'failed'});
   this.lifeProjection!.registerPublicEntrances(this.visitors.publicEntrances);this.lifeProjection!.registerSourcePlaces(this.visitors.addresses);this.syncFlights(this.canonicalFlights);this.life?.sync([...this.actors,...this.visitors.snapshot()],this.gameNow);
  })().catch(error=>{this.visitorStart=null;throw error;});return this.visitorStart;
 }
 syncFlights(flights:readonly import('../worker/visitor-aviation.mjs').VisitorAircraft[]=[]){this.canonicalFlights=flights;this.aviation?.sync([...flights,...(this.visitors?.flights||[])]);}
 sync(actors:readonly LibertyPerson[],gameNow:number,timeScale=120){if(!Number.isFinite(timeScale)||timeScale<=0)throw Error('Invalid city clock');this.timeScale=timeScale;this.lifeProjection?.setTimeScale(timeScale);this.metroPlanner?.setTimeScale(timeScale);this.actors=actors;this.gameNow=gameNow;this.visitors?.census(actors.filter(p=>p.alive!==false&&p.kind!=='visitor').length,actors.filter(p=>p.alive!==false&&p.kind==='visitor').length);this.life?.sync([...actors,...(this.visitors?.snapshot()||[])],gameNow);if(this.active&&!this.visitors&&!this.visitorStart)void this.startOnlineVisitors().catch(error=>console.warn('[Liberty visitors]',error));}
 update(camera:THREE.Camera,now:number,gameNow:number,groundRequired=true){this.gameNow=gameNow;if(this.visitors?.tick(now,gameNow))this.life?.sync([...this.actors,...this.visitors.snapshot()],gameNow);this.map.setGroundRequired(groundRequired);this.map.update(camera,now);if(this.farMap){this.farMap.update(camera,now);for(const tile of this.farMap.manifest?.tiles||[])this.farMap.setTileVisibility(tile.id,!this.map.hasTile(tile.id));}this.life?.update(camera,gameNow);this.metro?.update(camera,gameNow/this.timeScale);this.railway?.update(camera,gameNow/this.timeScale);this.aviation?.update(gameNow,this.visitors?.clock??gameNow);if(this.visitors&&this.aviation){this.visitors.updateFlights(this.aviation.states,this.visitors.clock);this.syncFlights(this.canonicalFlights);}}
 position(id:string){return this.life?.position(id)||null;}
 residentViewpoint(target:THREE.Vector3){
  const cached=this.residentCamera,now=performance.now();
  if(cached&&now-cached.at<200&&cached.target.distanceToSquared(target)<.25)return target.clone().add(cached.offset);
  const position=libertyResidentViewpoint(target,(a,b)=>this.map.segmentBlocked(a,b));this.residentCamera={target:target.clone(),offset:position.clone().sub(target),at:now};return position;
 }

 private residentRoute(from:import('./liberty-life-projection.ts').LibertyPosition,to:import('./liberty-life-projection.ts').LibertyPosition,mode:'walk'|'car'|'scooter'='walk',priority=false){const base=(a:typeof from,b:typeof to,m:typeof mode)=>this.navigation?.route(a,b,m,priority,m!=='walk')||[];return this.tunnelRouting?.route(from,to,mode,base,undefined,(a,b,m)=>this.navigation?.routeStatus(a,b,m,m!=='walk')||'failed')||base(from,to,mode);}

 route(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},mode:'walk'|'car'='car'){const base=(a:typeof from,b:typeof to,m:'walk'|'car'|'scooter')=>this.navigation?.route(a,b,m,true)||[];return this.tunnelRouting?.route(from,to,mode,base)||base(from,to,mode);}
 routeStatus(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},mode:'walk'|'car'='car'){const path=this.route(from,to,mode);return path.length>1?'ready':(this.navigation?.stats.pending??0)>0?'pending':this.navigation?.routeStatus(from,to,mode)||'failed';}
 nearestRoutePoint(point:{x:number;y?:number;z:number},mode:'walk'|'car',maxDistance=80){return this.navigation?.nearest(point,mode,maxDistance)||Promise.resolve(null);}
 get pickables(){return this.life?.pickables||[];}
 personId(hit:THREE.Intersection){return this.life?.personId(hit);}
 playerWorld():PlayerWorld{
  const manifest=this.manifest;if(!manifest)throw Error('Imported map is not loaded');
  return createLibertyPlayerWorld(this.map,manifest.bounds,this.seaLevel,this.metro?.lifts);
 }
 dispose(){this.disposed=true;this.visitors?.close();this.visitors=null;this.active=false;this.streetSigns?.dispose();this.streetSigns=null;this.streets=null;this.railway?.dispose();this.railway=null;this.aviation?.dispose();this.aviation=null;this.metro?.dispose();this.metro=null;this.life?.dispose();this.life=null;this.navigation?.dispose();this.navigation=null;if(this.water){this.water.removeFromParent();this.water.geometry.dispose();const material=this.water.material as THREE.MeshStandardMaterial;material.map?.dispose();material.dispose();this.water=null;}this.farMap?.dispose();this.farMap=null;this.map.dispose();}
}
