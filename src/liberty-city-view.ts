import {libertyResidentViewpoint} from './liberty-resident-viewpoint.ts';
import {LibertyAviationRenderer} from './liberty-aviation.ts';
import * as THREE from 'three';
import {LibertyMapRenderer,type LibertyMapManifest} from './liberty-map-renderer.ts';
import {LibertyLifeProjection,type LibertyEntrance,type LibertyPerson} from './liberty-life-projection.ts';
import {LibertyLifeRenderer} from './liberty-life-renderer.ts';
import {LibertyNavigationClient} from './liberty-navigation-client.ts';
import type {PlayerWorld} from './player-controller.ts';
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
 async load(url='/maps/liberty-city/manifest.json'){
  const absolute=new URL(url,location.href).href,manifest=await this.map.loadManifest(absolute);
  for(const [asset,greenery]of [[manifest.roads,false],[manifest.greenery,true]] as const){
   if(!asset)continue;
   const response=await fetch(new URL(asset.url,absolute));if(!response.ok)throw Error(`Liberty ground HTTP ${response.status}`);
   if(asset.bytes>64*1024*1024)throw Error('Liberty ground exceeds transfer budget');
   const buffer=await response.arrayBuffer();if(buffer.byteLength!==asset.bytes)throw Error('Liberty ground byte count mismatch');
   const ground=createLibertyRoads(buffer,greenery?{road:0x397d38,walk:0x397d38,greenery:true}:{});
   if(asset.bvh){const r=await fetch(new URL(asset.bvh.url,absolute));if(!r.ok)throw Error('Liberty prepared ground collision unavailable');const b=await r.arrayBuffer();if(b.byteLength!==asset.bvh.bytes||b.byteLength>64*1024*1024)throw Error('Invalid Liberty prepared collision size');await installLibertyGroundBVH(ground.groundGeometry,buffer,b);}
   await this.map.addStaticAsset(ground);
   if(greenery){const b=manifest.cartography?.bounds||manifest.bounds,park=createLibertyPark(ground.groundGeometry,300,{cityLimit:this.mobile?550:900,bounds:{minX:b.min[0]/this.worldScale,maxX:b.max[0]/this.worldScale,minZ:b.min[2]/this.worldScale,maxZ:b.max[2]/this.worldScale}});if(park.trunks.length){await this.map.addStaticAsset(park.root);this.map.addTrunks(park.trunks);}}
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
  if(manifest.services){this.services=await this.json(manifest.services.url,absolute,8*1024*1024);this.metro=await LibertyMetroRenderer.create(this.scene,this.map,this.services!,this.worldScale);this.railway=LibertyMetroRenderer.trainsOnAuthoredRails(this.scene,this.services!,this.worldScale);}
  await this.map.prime({x:manifest.spawn.position[0],y:manifest.spawn.position[1],z:manifest.spawn.position[2]});
  const extra=manifest as Omit<LibertyMapManifest,'buildings'>&{entrances?:string|LibertyEntrance[];buildings?:Array<{id:string;entrance?:{x:number;y:number;z:number}}>};
  let entrances:LibertyEntrance[]=Array.isArray(extra.entrances)?extra.entrances:[];
  if(typeof extra.entrances==='string')entrances=await this.json(extra.entrances,absolute,16*1024*1024);
  if(!entrances.length)entrances=(extra.buildings||[]).flatMap(b=>b.entrance?[{id:b.id,buildingId:b.id,...b.entrance}]:[]);
  entrances=entrances.map(e=>({...e,x:e.x*this.worldScale,y:e.y*this.worldScale,z:e.z*this.worldScale}));
  if(manifest.navigation&&entrances.length){
   const source=manifest.navigation;
   const graph=new LibertyNavigationClient(undefined,{worldScale:this.worldScale});this.navigation=graph;
   const navigationURL=typeof source==='string'?source:typeof source.url==='string'?source.url:null;
   await graph.load(navigationURL?{url:new URL(navigationURL,absolute).href}:{graph:source});
   const metro=this.services?new LibertyMetroJourneyPlanner(this.services,this.worldScale,(a,b)=>graph.route(a,b,'walk')):undefined;
   const projection=new LibertyLifeProjection({entrances,navigation:graph,bindings:this.services?.bindings,metro});
   this.life=new LibertyLifeRenderer(this.scene,projection,{personScale:1,prioritizeResidents:true});
   this.life.sync(this.actors,this.gameNow);
  }
  this.aviation=new LibertyAviationRenderer(this.scene,this.worldScale);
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

 route(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},mode:'walk'|'car'='car'){return this.navigation?.route(from,to,mode)||[];}
 routeStatus(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},mode:'walk'|'car'='car'){return this.navigation?.routeStatus(from,to,mode)||'failed';}
 get pickables(){return this.life?.pickables||[];}
 personId(hit:THREE.Intersection){return this.life?.personId(hit);}
 playerWorld():PlayerWorld{
  const manifest=this.manifest;if(!manifest)throw Error('Imported map is not loaded');
  return{
   bounds:{minX:manifest.bounds.min[0],maxX:manifest.bounds.max[0],minZ:manifest.bounds.min[2],maxZ:manifest.bounds.max[2],minY:manifest.bounds.min[1]-20,maxY:1500},
   lifts:this.metro?.lifts,
   ground:(x,z,maxY)=>{
    let y=this.map.groundHeight(x,z,maxY);
    for(const lift of this.metro?.lifts||[])if(Math.hypot(x-lift.x,z-lift.z)<lift.radius+.15)for(const level of lift.levels)if(level<=maxY+.001&&(y===null||level>y))y=level;
    return y!==null&&y>=this.seaLevel?y:null;
   },
   blocked:(from,to,radius,height,flying)=>{
    // Stop at missing streamed ground rather than walking into an unloaded tile.
    const floor=this.map.groundHeight(to.x,to.z,Math.max(from.y,to.y)+.35);
    if(!flying&&(floor===null||floor<this.seaLevel))return true;
    if(flying&&to.y<this.seaLevel&&(floor===null||floor<this.seaLevel))return true;
    const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);
    if(length<.0001)return false;
    const ox=-dz/length*radius,oz=dx/length*radius;
    for(const side of [-1,0,1])for(const level of [.38,height*.75]){
     if(this.map.segmentBlocked({x:from.x+side*ox,y:from.y+level,z:from.z+side*oz},{x:to.x+side*ox,y:to.y+level,z:to.z+side*oz},true))return true;
    }
    return false;
   },
  };
 }
 dispose(){this.active=false;this.railway?.dispose();this.railway=null;this.aviation?.dispose();this.aviation=null;this.metro?.dispose();this.metro=null;this.life?.dispose();this.life=null;this.navigation?.dispose();this.navigation=null;if(this.water){this.water.removeFromParent();this.water.geometry.dispose();const material=this.water.material as THREE.MeshStandardMaterial;material.map?.dispose();material.dispose();this.water=null;}this.map.dispose();}
}
