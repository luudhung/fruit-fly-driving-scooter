import {PLAYER_CAR_PASSENGER_SCALE} from './player-car-seats.ts';
import * as THREE from 'three';
import {InstancedResidents} from './instanced-residents.ts';
import {SceneViewBudget,selectViewBudget} from './view-budget.ts';
import {CITY_ACTOR_SCALE} from './city-actor-scale.ts';
import {LibertyLifeProjection,type LibertyPerson,type LibertyProjectedPerson} from './liberty-life-projection.ts';
import type {TrafficActor} from '../worker/traffic.mjs';

/** Imported-world actors keep canonical identities and share a fixed mesh pool.
 * Expensive first route projections are spread across frames, never all 1000
 * citizens in one render event. Walking/car progress uses the same game clock. */
export class LibertyLifeRenderer{
 readonly root=new THREE.Group();
 readonly pickables:THREE.Object3D[];
 private readonly people:InstancedResidents;
 private readonly drivers:InstancedResidents;
 private readonly carBody:THREE.InstancedMesh;
 private readonly carCabin:THREE.InstancedMesh;
 private readonly carWheels:THREE.InstancedMesh;
 private readonly projection:LibertyLifeProjection;
 private readonly view:SceneViewBudget;
 private readonly actors=new Map<string,LibertyPerson>();
 private readonly poses=new Map<string,LibertyProjectedPerson>();
 private readonly positions=new Map<string,THREE.Vector3>();
 private readonly retained=new Set<string>();
 private readonly carIds:string[]=[];
 private readonly dummy=new THREE.Object3D();
 private readonly colors=new Map<string,THREE.Color>();
 private actorIds:string[]=[];
 private cursor=0;
 private lastGameNow=0;
 private readonly maxPeople:number;
 private readonly maxCars:number;
 private readonly routeBudget:number;
 private readonly personScale:number;
 private readonly prioritizeResidents:boolean;
 private readonly residentAnchors=new Map<string,{x:number;y:number;z:number}>();
 private readonly onProject?: (id:string,pose:LibertyProjectedPerson)=>void;
 private renderedPeople=0;
 private renderedCars=0;
 constructor(scene:THREE.Scene,projection:LibertyLifeProjection,options:{maxPeople?:number;maxCars?:number;viewDistance?:number;projectionBudget?:number;personScale?:number;prioritizeResidents?:boolean;onProject?:(id:string,pose:LibertyProjectedPerson)=>void}={}){
  this.onProject=options.onProject;this.projection=projection;this.maxPeople=Math.max(1,Math.floor(options.maxPeople??240));this.maxCars=Math.max(1,Math.floor(options.maxCars??160));this.routeBudget=Math.max(1,Math.floor(options.projectionBudget??24));
  this.personScale=Math.max(.45,Math.min(1.4,options.personScale??CITY_ACTOR_SCALE));this.prioritizeResidents=options.prioritizeResidents??false;
  this.root.name='Imported city residents and road vehicles';scene.add(this.root);
  this.view=new SceneViewBudget({enterDistance:options.viewDistance??650,leaveDistance:(options.viewDistance??650)+80,frustumMargin:20,retainedMargin:36});
  this.people=new InstancedResidents(this.root as unknown as THREE.Scene,this.maxPeople);
  this.drivers=new InstancedResidents(this.root as unknown as THREE.Scene,this.maxCars);
  for(const mesh of [this.people.thorax,this.people.abdomen]){const material=mesh.material as THREE.MeshStandardMaterial;material.emissive.setHex(0x201912);material.emissiveIntensity=.35;}
  (this.people.wings.material as THREE.MeshStandardMaterial).opacity=.62;
  this.carBody=new THREE.InstancedMesh(new THREE.BoxGeometry(1.8,.65,3.4),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.65}),this.maxCars);
  this.carCabin=new THREE.InstancedMesh(new THREE.BoxGeometry(1.55,.62,1.8),new THREE.MeshStandardMaterial({color:0x86a8b2,roughness:.3,transparent:true,opacity:.27,depthWrite:false}),this.maxCars);
  this.carWheels=new THREE.InstancedMesh(new THREE.BoxGeometry(.28,.48,.48),new THREE.MeshStandardMaterial({color:0x182023,roughness:1}),this.maxCars*4);
  for(const mesh of [this.carBody,this.carCabin,this.carWheels]){mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.root.add(mesh);}
  this.pickables=[...this.people.pickables,...this.drivers.pickables,this.carBody,this.carCabin];
 }
 sync(actors:readonly LibertyPerson[],gameNow:number){
  if(Number.isFinite(gameNow))this.lastGameNow=gameNow;
  const present=new Set<string>();for(const actor of actors){if(actor.alive===false)continue;present.add(actor.id);this.actors.set(actor.id,actor);}
  for(const id of this.actors.keys())if(!present.has(id)){this.actors.delete(id);this.poses.delete(id);this.positions.delete(id);this.colors.delete(id);this.retained.delete(id);}
  this.residentAnchors.clear();if(this.prioritizeResidents)for(const actor of this.actors.values())if(actor.kind!=='visitor'&&!actor.indoors&&!actor.onPlane&&!actor.onTrain){const p=this.projection.entranceFor(actor.currentLocationId||actor.homeId||actor.housingUnitId||'resident-home:'+actor.id,actor);if(p)this.residentAnchors.set(actor.id,p);}
  this.actorIds=[...this.actors.keys()];this.projection.retainPeople(present);if(this.cursor>=this.actorIds.length)this.cursor=0;
 }
 private project(id:string,gameNow:number){
  const actor=this.actors.get(id);if(!actor)return;
  const clock=actor.sessionGameNow===undefined?gameNow:actor.sessionGameNow+Math.max(0,Math.min(1,(performance.now()-(actor.sessionWallAt??performance.now()))/1000))*(actor.sessionTimeScale||120);
  const pose=this.projection.project(actor,clock,false,gameNow);this.poses.set(id,pose);this.onProject?.(id,pose);
  const position=this.positions.get(id)||new THREE.Vector3();position.set(pose.x,pose.y+(pose.seated?0:.9),pose.z);this.positions.set(id,position);
 }
 update(camera:THREE.Camera,gameNow:number){
  if(!Number.isFinite(gameNow))return;this.lastGameNow=gameNow;
  this.view.setCamera(camera);
  // Existing visible trips are cheap cached paths. New/offscreen people receive
  // a bounded round-robin allowance even when the camera never approaches them.
  for(const id of this.retained)this.project(id,gameNow);
  const updated=new Set(this.retained);let used=0;
  if(this.prioritizeResidents){const nearest=[...this.residentAnchors].sort((a,b)=>this.view.distanceSquared(a[1])-this.view.distanceSquared(b[1]));for(const [id,p]of nearest){if(used>=Math.ceil(this.routeBudget/3)||this.view.distanceSquared(p)>850*850)break;if(updated.has(id))continue;this.project(id,gameNow);updated.add(id);used++;}}
  for(let attempts=0;attempts<this.actorIds.length&&used<Math.min(this.routeBudget,this.actorIds.length);attempts++){const id=this.actorIds[this.cursor];this.cursor=(this.cursor+1)%this.actorIds.length;if(updated.has(id))continue;this.project(id,gameNow);updated.add(id);used++;}
  const candidates=[...this.poses.values()],visible=selectViewBudget(candidates,this.view,pose=>pose.visible?pose:null,pose=>pose.id,this.retained,this.maxPeople+this.maxCars);
  this.people.begin();this.drivers.begin();this.carIds.length=0;const retained=new Set<string>();let pedestrians=0,cars=0,wheels=0;
  for(const pose of visible){
   const actor=this.actors.get(pose.id);if(!actor)continue;
   if(pose.mode==='walk'||pose.status!=='travelling'){
    if(pedestrians>=this.maxPeople)continue;
    const scale=pose.seated?PLAYER_CAR_PASSENGER_SCALE:this.personScale;this.people.add(pose.id,pose.x,pose.y+(pose.seated?0:.9*scale),pose.z,scale,true,pose.seated?pose.heading:0,pose.seated?pose.pitch||0:0);pedestrians++;retained.add(pose.id);continue;
   }
   if(cars>=this.maxCars)continue;
   const d=this.dummy;d.scale.setScalar(CITY_ACTOR_SCALE);d.rotation.set(0,pose.heading,0);d.position.set(pose.x,pose.y+.62*CITY_ACTOR_SCALE,pose.z);d.updateMatrix();this.carBody.setMatrixAt(cars,d.matrix);
   let color=this.colors.get(pose.id);if(!color){let hash=0;for(const letter of pose.id)hash=(hash*31+letter.charCodeAt(0))>>>0;color=new THREE.Color().setHSL(hash%360/360,.45,.35);this.colors.set(pose.id,color);}this.carBody.setColorAt(cars,color);
   d.position.y=pose.y+1.22*CITY_ACTOR_SCALE;d.updateMatrix();this.carCabin.setMatrixAt(cars,d.matrix);
   const sin=Math.sin(pose.heading),cos=Math.cos(pose.heading);for(const side of [-.9,.9])for(const axle of [-1,1]){
    const x=side*CITY_ACTOR_SCALE,z=axle*CITY_ACTOR_SCALE;d.position.set(pose.x+x*cos+z*sin,pose.y+.24*CITY_ACTOR_SCALE,pose.z-x*sin+z*cos);d.updateMatrix();this.carWheels.setMatrixAt(wheels++,d.matrix);
   }
   const seat=-.3*CITY_ACTOR_SCALE;this.drivers.add(pose.id,pose.x+Math.cos(pose.heading)*seat,pose.y+1.24*CITY_ACTOR_SCALE,pose.z-Math.sin(pose.heading)*seat,.46*CITY_ACTOR_SCALE);
   this.carIds[cars++]=pose.id;retained.add(pose.id);
  }
  for(const [id,pose]of this.projection.parkedVehicles){if(cars>=this.maxCars)break;if(Math.hypot(pose.x-camera.position.x,pose.z-camera.position.z)>650)continue;const actor=this.actors.get(id);if(!actor?.vehicle||actor.indoors)continue;const d=this.dummy;d.scale.setScalar(CITY_ACTOR_SCALE);d.rotation.set(0,pose.heading,0);d.position.set(pose.x,pose.y+.62*CITY_ACTOR_SCALE,pose.z);d.updateMatrix();this.carBody.setMatrixAt(cars,d.matrix);this.carBody.setColorAt(cars,this.colors.get(id)||new THREE.Color(0x37666c));d.position.y=pose.y+1.22*CITY_ACTOR_SCALE;d.updateMatrix();this.carCabin.setMatrixAt(cars,d.matrix);const sin=Math.sin(pose.heading),cos=Math.cos(pose.heading);for(const side of[-.9,.9])for(const axle of[-1,1]){const x=side*CITY_ACTOR_SCALE,z=axle*CITY_ACTOR_SCALE;d.position.set(pose.x+x*cos+z*sin,pose.y+.24*CITY_ACTOR_SCALE,pose.z-x*sin+z*cos);d.updateMatrix();this.carWheels.setMatrixAt(wheels++,d.matrix);}this.carIds[cars++]=id;}
  this.retained.clear();for(const id of retained)this.retained.add(id);this.people.finish();this.drivers.finish();this.carBody.count=this.carCabin.count=cars;this.carWheels.count=wheels;
  for(const mesh of [this.carBody,this.carCabin,this.carWheels]){mesh.visible=mesh.count>0;if(mesh.count){mesh.instanceMatrix.needsUpdate=true;mesh.boundingSphere=null;}}
  if(this.carBody.instanceColor&&cars)this.carBody.instanceColor.needsUpdate=true;this.renderedPeople=pedestrians;this.renderedCars=cars;
 }
 nearestResident(position:{x:number;y:number;z:number}){
  const ranked=[...this.residentAnchors].sort((a,b)=>Math.hypot(a[1].x-position.x,a[1].z-position.z)-Math.hypot(b[1].x-position.x,b[1].z-position.z));
  for(const [id]of ranked.slice(0,24)){this.project(id,this.lastGameNow);const pose=this.poses.get(id);if(pose?.visible&&pose.mode==='walk')return id;}return null;
 }
 nearbyPeople(position:{x:number;z:number},limit=60){return [...this.poses.values()].filter(p=>p.visible&&p.mode==='walk'&&Math.hypot(p.x-position.x,p.z-position.z)<1200).sort((a,b)=>Math.hypot(a.x-position.x,a.z-position.z)-Math.hypot(b.x-position.x,b.z-position.z)).slice(0,limit);}
 position(id:string){if(!this.positions.has(id)&&this.actors.has(id))this.project(id,this.lastGameNow);return this.positions.get(id)||null;}
 projected(id:string){return this.poses.get(id)||null;}
 entranceFor(id:string,person?:LibertyPerson){return this.projection.entranceFor(id,person);}
 taxiTransfer(id:string,to:import('./liberty-life-projection.ts').LibertyPosition,seconds:number,from?:import('./liberty-life-projection.ts').LibertyPosition){this.projection.taxiTransfer(id,to,seconds,from||this.poses.get(id),!from);}
 setTaxiPose(driverId:string,pose:{x:number;y:number;z:number;heading?:number;pitch?:number}){this.projection.setTaxiPose(driverId,pose);}
 confirmArrival(personId:string,entrance:import('./liberty-life-projection.ts').LibertyEntrance){this.projection.confirmArrival(personId,entrance);}
 trafficNear(x:number,z:number,radius=60):TrafficActor[]{
  const rows:TrafficActor[]=[];
  for(const pose of this.poses.values())if(pose.visible&&pose.mode!=='walk'&&pose.status==='travelling'&&Math.hypot(pose.x-x,pose.z-z)<=radius){
   rows.push({id:pose.id,alive:true,traveling:true,transitMode:'car',vehicle:'car',x:pose.x,y:pose.y+.9,z:pose.z,heading:pose.heading,vehicleLength:3.4*CITY_ACTOR_SCALE,vehicleWidth:1.8*CITY_ACTOR_SCALE});
  }
  return rows;
 }
 personId(hit:Pick<THREE.Intersection,'object'|'instanceId'>){if(this.drivers.pickables.includes(hit.object))return this.drivers.flyId(hit.instanceId);return hit.object===this.carBody||hit.object===this.carCabin?this.carIds[hit.instanceId??-1]:this.people.flyId(hit.instanceId);}
 get activeRoadTrips(){return [...this.poses.values()].filter(p=>p.mode!=='walk'&&p.status==='travelling').map(p=>({id:p.id,brainId:this.actors.get(p.id)?.brainId,target:this.actors.get(p.id)?.targetLocationId,trip:p.trip,x:p.x,y:p.y,z:p.z}));}
 get drivingResidents(){return this.carIds.map(id=>({id,brainId:this.actors.get(id)?.brainId,target:this.actors.get(id)?.targetLocationId,trip:this.poses.get(id)?.trip}));}
 get visitorStats(){const rows=[...this.poses.values()].filter(p=>this.actors.get(p.id)?.presenceScope==='device-session');return{projected:rows.length,travelling:rows.filter(p=>p.status==='travelling').length,unreachable:rows.filter(p=>p.status==='unreachable').length,rendered:[...this.retained].filter(id=>this.actors.get(id)?.presenceScope==='device-session').length,samples:[...rows.filter(p=>p.status==='travelling'&&p.mode==='walk').slice(0,32),...rows.filter(p=>p.status==='travelling'&&p.mode!=='walk').slice(0,16)].map(({id,x,y,z,status,mode})=>({id,x,y,z,status,mode}))};}
 get stats(){return{actors:this.actors.size,projected:this.poses.size,metroPassengers:[...this.poses.values()].filter(p=>p.onMetro).length,travelling:[...this.poses.values()].filter(p=>p.status==='travelling').length,unreachable:[...this.poses.values()].filter(p=>p.status==='unreachable').length,people:this.renderedPeople,cars:this.renderedCars,drawCalls:9};}
 dispose(){
  this.root.removeFromParent();this.root.traverse(object=>{if(object instanceof THREE.Mesh){object.geometry.dispose();for(const material of Array.isArray(object.material)?object.material:[object.material])material.dispose();}});
  this.root.clear();this.actors.clear();this.poses.clear();this.positions.clear();this.colors.clear();this.retained.clear();
 }
}
