import {installLibertyDrivingMask} from './liberty-driving-mask.ts';
import {parseLibertyManifest} from './liberty-map-manifest.ts';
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
import {LOCATIONS} from '../worker/city-map.mjs';
import {CityWater} from './city-water.ts';
import {createLibertyRoads} from './liberty-procedural-roads.ts';
import {createLibertyPark} from './liberty-park.ts';
import {installLibertyGroundBVH} from './liberty-ground-bvh.ts';
import {LibertyMetroRenderer} from './liberty-metro-renderer.ts';
import type {LibertyCityServices} from './liberty-city-services.ts';
import {LibertyMetroJourneyPlanner} from './liberty-metro-journey.ts';

/** Presentation-only map replacement. The original city and authoritative life
 * state remain intact, so switching maps never reseeds or rewrites residents. */
export class LibertyCityView {
 readonly map:LibertyMapRenderer;
 life:LibertyLifeRenderer|null=null;
 metro:LibertyMetroRenderer|null=null;
 railway:LibertyMetroRenderer|null=null;
 aviation:LibertyAviationRenderer|null=null;
 services:LibertyCityServices|null=null;
 active=false;
 readonly worldScale:number;
 get seaLevel(){return -.5*this.worldScale;}
 private actors:readonly LibertyPerson[]=[];
 private readonly mobile:boolean;
 private gameNow=0;
 private residentCamera:{target:THREE.Vector3;offset:THREE.Vector3;at:number}|null=null;
 private navigation:LibertyNavigationClient|null=null;
 private water:THREE.Mesh|null=null;
 constructor(privateScene:THREE.Scene,mobile=false,prepareAsset?:(root:THREE.Object3D)=>Promise<void>,worldScale=.7){
  this.worldScale=worldScale;this.mobile=mobile;
  this.map=new LibertyMapRenderer(privateScene,{mobile,worldScale,lightweightMaterials:true,detailDistance:mobile?2500:3500,maxResidentBytes:(mobile?512:640)*1048576,maxLoadedTiles:mobile?60:80,maxTriangles:mobile?11000000:12000000,retainMilliseconds:6000,onPrepareAsset:prepareAsset,onError:(error,id)=>console.warn('[liberty tile]',id,error)});
  this.scene=privateScene;
 }
 private readonly scene:THREE.Scene;
 get manifest(){return this.map.manifest;}
 setNight(night:number){this.map.setNight(night);this.metro?.setNight(night);this.railway?.setNight(night);}
 async load(url='/maps/liberty-city/manifest.json',onProgress?:(stage:'overview'|'ground'|'navigation')=>void){
  const absolute=new URL(url,location.href).href,response=await fetch(absolute,{cache:'no-cache'});if(!response.ok)throw Error('Liberty manifest unavailable');const source=parseLibertyManifest(await response.json());
  const buffers=new Map<string,Promise<ArrayBuffer>>();
  const read=(asset:{url:string;bytes:number})=>{let pending=buffers.get(asset.url);if(!pending){pending=(async()=>{if(asset.bytes>64*1024*1024)throw Error('Liberty ground exceeds transfer budget');const r=await fetch(new URL(asset.url,absolute));if(!r.ok)throw Error('Liberty ground unavailable');const b=await r.arrayBuffer();if(b.byteLength!==asset.bytes)throw Error('Liberty ground byte count mismatch');return b;})();buffers.set(asset.url,pending);void pending.catch(()=>{});}return pending;};
  // Transfer immutable ground while the distant city is decoding, rather than
  // starting each large download after the previous GPU preparation completes.
  for(const asset of[source.roads,source.roads?.bvh,source.roads?.drivingMask,source.greenery,source.greenery?.bvh])if(asset)void read(asset);
  const navSource=source.navigation,navURL=typeof navSource==='string'?navSource:typeof navSource?.url==='string'?navSource.url:null;
  const graph=navURL?new LibertyNavigationClient(undefined,{worldScale:this.worldScale}):null;this.navigation=graph;
  const navReady=graph?.load({url:new URL(navURL!,absolute).href,...(source.roads?.bvh&&source.roads.drivingMask?{surfaces:{roadsURL:new URL(source.roads.url,absolute).href,bvhURL:new URL(source.roads.bvh.url,absolute).href,maskURL:new URL(source.roads.drivingMask.url,absolute).href,worldScale:this.worldScale}}:{})});void navReady?.catch(()=>{});
  const manifest=await this.map.load(source,absolute);onProgress?.('overview');
  onProgress?.('ground');
  for(const [asset,greenery]of [[manifest.roads,false],[manifest.greenery,true]] as const){
   if(!asset)continue;
   const buffer=await read(asset);
   const ground=createLibertyRoads(buffer,greenery?{road:0x397d38,walk:0x397d38,greenery:true}:{});
   if(asset.bvh){const b=await read(asset.bvh);await installLibertyGroundBVH(ground.groundGeometry,buffer,b);}
   if(!greenery&&manifest.roads?.drivingMask)installLibertyDrivingMask(ground,await read(manifest.roads.drivingMask));
   await this.map.addStaticAsset(ground);
   if(greenery){const b=manifest.cartography?.bounds||manifest.bounds,park=createLibertyPark(ground.groundGeometry,300,{cityLimit:this.mobile?550:900,clearStreet:(x,y,z,radius,height)=>{
     for(const dx of [-radius,-radius/2,0,radius/2,radius])for(const dz of [-radius,-radius/2,0,radius/2,radius]){const floor=this.map.pavementHeight((x+dx)*this.worldScale,(z+dz)*this.worldScale,(y+height)*this.worldScale);if(floor!==null&&floor>=(y-height-5)*this.worldScale)return false;}return true;
    },bounds:{minX:b.min[0]/this.worldScale,maxX:b.max[0]/this.worldScale,minZ:b.min[2]/this.worldScale,maxZ:b.max[2]/this.worldScale}});if(park.trunks.length){await this.map.addStaticAsset(park.root);this.map.addTrunks(park.trunks);}}
  }
  if(manifest.markings)await this.map.loadMarkings(manifest.markings);
  if(manifest.authoredMarkings)await this.map.loadMarkings(manifest.authoredMarkings);
  // The imported scene has no GTA engine water system. Keep a static sea below
  // the actual shore geometry, independent of detail-tile residency.
  const painted=new CityWater(),bounds=manifest.bounds;
  const material=new THREE.MeshStandardMaterial({map:painted.material.map,color:0x365568,roughness:.95,side:THREE.DoubleSide});
  painted.material.dispose();
  this.water=new THREE.Mesh(new THREE.PlaneGeometry(bounds.max[0]-bounds.min[0]+4000,bounds.max[2]-bounds.min[2]+4000),material);
  this.water.rotation.x=-Math.PI/2;this.water.position.set((bounds.min[0]+bounds.max[0])/2,-.5*this.worldScale,(bounds.min[2]+bounds.max[2])/2);
  material.map!.repeat.set((bounds.max[0]-bounds.min[0]+4000)/64,(bounds.max[2]-bounds.min[2]+4000)/64);
  this.water.name='Liberty static sea';this.water.userData.visualOnly=true;this.map.root.add(this.water);
  if(manifest.services){this.services=await this.json(manifest.services.url,absolute,8*1024*1024);for(const walk of this.services!.bridgeWalks||[])await this.map.addStaticAsset(createLibertyBridgeWalk(walk));this.metro=await LibertyMetroRenderer.create(this.scene,this.map,this.services!,this.worldScale);this.railway=LibertyMetroRenderer.trainsOnAuthoredRails(this.scene,this.services!,this.worldScale);}
  await this.map.prime({x:manifest.spawn.position[0],y:manifest.spawn.position[1],z:manifest.spawn.position[2]});
  const extra=manifest as Omit<LibertyMapManifest,'buildings'>&{entrances?:string|LibertyEntrance[];buildings?:Array<{id:string;entrance?:{x:number;y:number;z:number}}>};
  let entrances:LibertyEntrance[]=Array.isArray(extra.entrances)?extra.entrances:[];
  if(typeof extra.entrances==='string')entrances=await this.json(extra.entrances,absolute,16*1024*1024);
  if(!entrances.length)entrances=(extra.buildings||[]).flatMap(b=>b.entrance?[{id:b.id,buildingId:b.id,...b.entrance}]:[]);
  entrances=entrances.map(e=>({...e,carAccess:e.carAccess?{x:e.carAccess.x*this.worldScale,y:e.carAccess.y*this.worldScale,z:e.carAccess.z*this.worldScale}:null,x:e.x*this.worldScale,y:e.y*this.worldScale,z:e.z*this.worldScale}));
  if(manifest.navigation&&entrances.length){
   const source=manifest.navigation;
   onProgress?.('navigation');const navigation=graph||new LibertyNavigationClient(undefined,{worldScale:this.worldScale});this.navigation=navigation;
   const navigationURL=typeof source==='string'?source:typeof source.url==='string'?source.url:null;
   if(navReady)await navReady;else await navigation.load(navigationURL?{url:new URL(navigationURL,absolute).href}:{graph:source});
   const metro=this.services?new LibertyMetroJourneyPlanner(this.services,this.worldScale,(a,b)=>navigation.route(a,b,'walk')):undefined;
   const facilityPools:Record<string,string[]>={};for(const [id,physical]of Object.entries(this.services?.bindings||{})){const kind=this.services?.landmarks.find(l=>l.entranceId===physical)?.kind;if(kind&&/hospital|police|fire|harbor|cargo|tennis|prison|stadium|airport/.test(kind))facilityPools[id]=this.services!.landmarks.filter(l=>l.kind===kind).map(l=>l.entranceId);}
   const projection=new LibertyLifeProjection({entrances,facilityPools,navigation:{route:(a,b,mode)=>this.residentRoute(a,b,mode)},bindings:this.services?.bindings,metro,neighborhoodLife:true,localFacilities:LOCATIONS.filter(l=>(/cafe|market|grocery|bakery|restaurant|corner-shop|office|school|library|gym|arcade|music|nightclub|tea-house|park/.test(l.id)||['job','country-work','production','industrial','storefront','wellness'].includes(l.type))&&!/(?:airport|stadium|f1|prison|space|military|power|police|hospital|fire)/.test(l.id)).map(l=>l.id)});
   this.life=new LibertyLifeRenderer(this.scene,projection,{personScale:1,prioritizeResidents:true,maxPeople:this.mobile?320:500,maxCars:this.mobile?240:400,projectionBudget:this.mobile?24:36});
   this.life.sync(this.actors,this.gameNow);
  }
  this.aviation=new LibertyAviationRenderer(this.scene,this.worldScale,this.services?.airport);
  this.active=true;return manifest;
 }
 private async json(url:string,base:string,limit:number){
  const response=await fetch(new URL(url,base));if(!response.ok)throw Error(`Liberty metadata HTTP ${response.status}`);
  const declared=Number(response.headers.get('content-length'));if(declared>limit)throw Error('Liberty metadata exceeds memory budget');
  const text=await response.text();if(text.length>limit)throw Error('Liberty metadata exceeds memory budget');return JSON.parse(text);
 }
 sync(actors:readonly LibertyPerson[],gameNow:number){this.actors=actors;this.gameNow=gameNow;this.life?.sync(actors,gameNow);}
 update(camera:THREE.Camera,now:number,gameNow:number){this.gameNow=gameNow;this.map.update(camera,now);this.life?.update(camera,gameNow);this.metro?.update(camera,gameNow/120);this.railway?.update(camera,gameNow/120);this.aviation?.update(gameNow);}
 position(id:string){return this.life?.position(id)||null;}
 residentViewpoint(target:THREE.Vector3){
  const cached=this.residentCamera,now=performance.now();
  if(cached&&now-cached.at<200&&cached.target.distanceToSquared(target)<.25)return target.clone().add(cached.offset);
  const position=libertyResidentViewpoint(target,(a,b)=>this.map.segmentBlocked(a,b));this.residentCamera={target:target.clone(),offset:position.clone().sub(target),at:now};return position;
 }

 private residentRoute(from:import('./liberty-life-projection.ts').LibertyPosition,to:import('./liberty-life-projection.ts').LibertyPosition,mode:'walk'|'car'|'scooter'='walk',priority=false){return this.navigation?.route(from,to,mode,priority,mode!=='walk')||[];}

 route(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},mode:'walk'|'car'='car'){return this.navigation?.route(from,to,mode,true)||[];}
 routeStatus(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},mode:'walk'|'car'='car'){return this.navigation?.routeStatus(from,to,mode)||'failed';}
 nearestRoutePoint(point:{x:number;y?:number;z:number},mode:'walk'|'car',maxDistance=80){return this.navigation?.nearest(point,mode,maxDistance)||Promise.resolve(null);}
 get pickables(){return this.life?.pickables||[];}
 personId(hit:THREE.Intersection){return this.life?.personId(hit);}
 playerWorld():PlayerWorld{
  const manifest=this.manifest;if(!manifest)throw Error('Imported map is not loaded');
  return createLibertyPlayerWorld(this.map,manifest.bounds,this.seaLevel,this.metro?.lifts);
 }
 dispose(){this.active=false;this.railway?.dispose();this.railway=null;this.aviation?.dispose();this.aviation=null;this.metro?.dispose();this.metro=null;this.life?.dispose();this.life=null;this.navigation?.dispose();this.navigation=null;if(this.water){this.water.removeFromParent();this.water.geometry.dispose();const material=this.water.material as THREE.MeshStandardMaterial;material.map?.dispose();material.dispose();this.water=null;}this.map.dispose();}
}
