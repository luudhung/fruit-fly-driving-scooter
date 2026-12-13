import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {batchStaticBoxes} from './static-box-batches.ts';
import {LibertyCulledSurface} from './liberty-spatial-geometry.ts';
import {createMetroSchedule,sampleMetroPolyline,type MetroPath} from '../worker/liberty-metro.mjs';
import {METRO_CARRIAGES} from './metro-renderer.ts';
import type {LibertyCityServices,MetroPoint} from './liberty-city-services.ts';
import type {LibertyMapRenderer} from './liberty-map-renderer.ts';

function ribbon(path:MetroPath,offset:number,width:number,height:number){
 const vertices:number[]=[],indices:number[]=[];
 for(let i=0;i<path.points.length;i++){const p=sampleMetroPolyline(path,path.lengths[i],offset);for(const side of [-1,1])vertices.push(p.x+Math.cos(p.heading)*side*width/2,p.y+height,p.z-Math.sin(p.heading)*side*width/2);if(i)indices.push((i-1)*2,(i-1)*2+1,i*2,i*2,(i-1)*2+1,i*2+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
/** GTA routes reuse the old city's three-car train proportions, shared boxes
 * and emissive windows. Static rails are continuous ribbons on rounded tracks. */
export class LibertyMetroRenderer{
 readonly root=new THREE.Group();
 readonly schedules:ReturnType<typeof createMetroSchedule>[];
 readonly stats={lines:0,stations:0,interchanges:0,visibleTrains:0,passengers:0};
 private readonly trains:Array<{schedule:ReturnType<typeof createMetroSchedule>;slot:number;body:THREE.InstancedMesh;windows:THREE.InstancedMesh;stripe:THREE.InstancedMesh}>=[];
 private readonly dummy=new THREE.Object3D();
 private readonly signs:THREE.Sprite[]=[];
 private readonly owned=new Set<THREE.Material>();
 private night=0;
 readonly lifts:Array<{stationId:string;name:string;x:number;z:number;levels:number[];radius:number}>=[];
 private readonly cabins:Array<{mesh:THREE.Group;lift:number}>=[];
 private readonly culledSurfaces:LibertyCulledSurface[]=[];
 private constructor(private readonly scene:THREE.Scene,readonly services:LibertyCityServices,private readonly scale:number){
  this.root.name='Liberty metro trains';this.root.scale.setScalar(scale);scene.add(this.root);this.schedules=services.metro.lines.map(l=>createMetroSchedule(l));
 }
 static async create(scene:THREE.Scene,map:LibertyMapRenderer,services:LibertyCityServices,scale:number){
  const metro=new LibertyMetroRenderer(scene,services,scale);await metro.build(map);return metro;
 }
 static trainsOnAuthoredRails(scene:THREE.Scene,services:LibertyCityServices,scale:number){
  const lines=services.railways?.lines||[];
  const fleet=new LibertyMetroRenderer(scene,{...services,metro:{stations:[],lines}},scale);
  fleet.root.name='Trains on original GTA railway';
  for(const schedule of fleet.schedules)fleet.addTrain(schedule,0);
  fleet.stats.lines=lines.length;return fleet;
 }
 private async build(map:LibertyMapRenderer){
  const staticRoot=new THREE.Group();staticRoot.name='Liberty rounded metro and interchanges';
  const collision:THREE.BufferGeometry[]=[],rails:THREE.BufferGeometry[]=[],decks:THREE.BufferGeometry[]=[];
  const deck=new THREE.MeshLambertMaterial({color:0x697277,side:THREE.DoubleSide}),rail=new THREE.MeshLambertMaterial({color:0x555e64,side:THREE.DoubleSide}),platform=new THREE.MeshLambertMaterial({color:0xa4abb0}),canopy=new THREE.MeshLambertMaterial({color:0x35505b}),yellow=new THREE.MeshBasicMaterial({color:0xf4d36d});
  for(const material of [deck,rail,platform,canopy,yellow])this.owned.add(material);
  const box=(w:number,h:number,d:number,p:MetroPoint,material:THREE.Material,yaw=0,solid=false)=>{const g=new THREE.BoxGeometry(w,h,d),mesh=new THREE.Mesh(g,material);mesh.position.set(p.x,p.y,p.z);mesh.rotation.y=yaw;staticRoot.add(mesh);if(solid){mesh.updateMatrix();collision.push(g.clone().applyMatrix4(mesh.matrix));}return mesh;};
  const sleeper=new THREE.MeshLambertMaterial({color:0x45423e});this.owned.add(sleeper);
  const platforms=new Map<string,Array<MetroPoint>>();
  for(const schedule of this.schedules){
   for(const side of [-1,1]){decks.push(ribbon(schedule.path,side*2.2,3.7,-.36));collision.push(ribbon(schedule.path,side*2.2,3.7,-.36));}
   for(let at=0;at<schedule.path.length;at+=2.4)for(const side of [-1,1]){const p=sampleMetroPolyline(schedule.path,at,side*2.2);box(2.65,.12,.25,{...p,y:p.y-.18},sleeper,p.heading);}
   for(const direction of [-1,1])for(const side of [-1,1])rails.push(ribbon(schedule.path,direction*2.2+side*1.05,.18,-.08));
   for(const stop of schedule.stops){const p=sampleMetroPolyline(schedule.path,stop.distance),list=platforms.get(stop.stationId)||[];list.push(p);platforms.set(stop.stationId,list);
    for(const side of [-1,1]){const at=sampleMetroPolyline(schedule.path,stop.distance,side*6),yaw=p.heading;
     box(3,.55,29,{...at,y:at.y-.35},platform,yaw,true);box(.18,.06,28,{...sampleMetroPolyline(schedule.path,stop.distance,side*4.65),y:at.y-.04},yellow,yaw);
     for(const dz of [-10,10]){const x=at.x+Math.sin(yaw)*dz,z=at.z+Math.cos(yaw)*dz;box(.18,2.7,.18,{x,y:at.y+1.1,z},canopy);}
     box(3.5,.22,26,{...at,y:at.y+2.6},canopy,yaw);
    }
    const station=this.services.metro.stations.find(s=>s.id===stop.stationId)!;
   }
   for(const slot of [0,1])this.addTrain(schedule,slot);
  }
  for(const support of this.services.metro.supports||[]){
   const y=support.center.y-.75,[a,b]=support.beam;
   for(const p of support.feet){const height=y-.225-p.y;if(height>1)box(.5,height,.5,{x:p.x,y:p.y+height/2,z:p.z},deck);}
   box(Math.hypot(b.x-a.x,b.z-a.z),.45,.65,{x:(a.x+b.x)/2,y,z:(a.z+b.z)/2},deck,Math.atan2(-(b.z-a.z),b.x-a.x));
  }
  const makeLift=(stationId:string,name:string,p:MetroPoint,levels:number[])=>{
   levels=levels.sort((a,b)=>a-b).filter((y,i,a)=>!i||y-a[i-1]>.1);
   const lift=this.lifts.length;this.lifts.push({stationId,name,x:p.x*this.scale,z:p.z*this.scale,levels:levels.map(y=>y*this.scale),radius:.65*this.scale});
   const bottom=levels[0],top=levels.at(-1)!+3.1;
   for(const dx of [-.82,.82])for(const dz of [-.82,.82])box(.1,top-bottom,.1,{x:p.x+dx,y:(top+bottom)/2,z:p.z+dz},canopy);
   for(const y of levels)for(const side of [-1,1]){
    box(.2,.12,1.85,{x:p.x+side*.84,y:y-.06,z:p.z},platform,0,true);
    box(1.5,.12,.2,{x:p.x,y:y-.06,z:p.z+side*.84},platform,0,true);
   }
   const cabin=new THREE.Group();cabin.position.set(p.x,bottom,p.z);this.root.add(cabin);
   for(const [w,h,d,y]of [[1.58,.12,1.58,-.06],[1.58,.12,1.58,3.05]]){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),canopy);mesh.position.y=y;cabin.add(mesh);}
   this.cabins.push({mesh:cabin,lift});
  };
  for(const [stationId,points]of platforms){
   const station=this.services.metro.stations.find(s=>s.id===stationId)!,landings=station.landings||[];
   if(!landings.length)continue;
   // Concourse above the highest train roof connects every line. A street
   // lift and short platform lifts make each connection continuously walkable.
   const top=Math.max(...points.map(p=>p.y))+4.2;
   makeLift(stationId,station.name,station,[station.y,top]);
   for(const q of landings){
    makeLift(stationId,q.lineId+' · '+station.name,q,[q.y,top]);
    const dx=q.x-station.x,dz=q.z-station.z,length=Math.hypot(dx,dz),trim=.8;
    if(length>2*trim){box(1.5,.15,length-2*trim,{x:(station.x+q.x)/2,y:top-.075,z:(station.z+q.z)/2},platform,Math.atan2(dx,dz),true);}
   }
  }
  // Keep exact rail/deck triangles and shared vertex attributes, but cull
  // neighborhoods independently instead of drawing the whole network in each
  // view. The permanent full collision surface below is unchanged.
  for(const[parts,material,label]of[[decks,deck,'deck'],[rails,rail,'rails']] as const){if(!parts.length)continue;const geometry=mergeGeometries(parts)!,surface=new LibertyCulledSurface(geometry,material);surface.mesh.name=`Metro ${label}`;staticRoot.add(surface.mesh);this.culledSurfaces.push(surface);geometry.dispose();}
  batchStaticBoxes(staticRoot,180);
  for(const g of collision)g.deleteAttribute('uv');
  const collisionMesh=new THREE.Mesh(mergeGeometries(collision)!,new THREE.MeshBasicMaterial());collisionMesh.name='collision:liberty-metro';collisionMesh.userData.libertyCollision=true;collisionMesh.visible=false;staticRoot.add(collisionMesh);
  await map.addStaticAsset(staticRoot);
  this.stats.lines=this.schedules.length;this.stats.stations=platforms.size;this.stats.interchanges=[...platforms.values()].filter(p=>p.length>1).length;
 }
 private sign(root:THREE.Group,text:string,p:MetroPoint,color:number){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=64;const c=canvas.getContext('2d')!;c.fillStyle='#122530';c.fillRect(0,0,512,64);c.fillStyle='#'+color.toString(16).padStart(6,'0');c.fillRect(0,0,10,64);c.fillStyle='#f1f3ee';c.font='bold 23px sans-serif';c.fillText(text,20,41,480);
  const texture=new THREE.CanvasTexture(canvas),material=new THREE.SpriteMaterial({map:texture,depthWrite:false});const sprite=new THREE.Sprite(material);sprite.position.set(p.x,p.y,p.z);sprite.scale.set(15,1.875,1);root.add(sprite);this.signs.push(sprite);
 }
 private addTrain(schedule:ReturnType<typeof createMetroSchedule>,slot:number){
  const body=new THREE.MeshLambertMaterial({color:0xc6cbce}),glass=new THREE.MeshLambertMaterial({color:0x7aa7b8,emissive:0x6fa6b3,emissiveIntensity:.7}),stripeMaterial=new THREE.MeshBasicMaterial({color:schedule.line.color});
  for(const m of [body,glass,stripeMaterial])this.owned.add(m);
  const make=(g:THREE.BufferGeometry,m:THREE.Material,n:number)=>{const mesh=new THREE.InstancedMesh(g,m,n);mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.root.add(mesh);return mesh;};
  this.trains.push({schedule,slot,body:make(new THREE.BoxGeometry(3.2,2.5,7.6),body,METRO_CARRIAGES),stripe:make(new THREE.BoxGeometry(3.24,.22,7.66),stripeMaterial,METRO_CARRIAGES),windows:make(new THREE.BoxGeometry(.055,.8,.75),glass,METRO_CARRIAGES*10)});
 }
 syncLiftPassenger(position:{x:number;y:number;z:number}){
  for(const {mesh,lift}of this.cabins){const p=this.lifts[lift],near=Math.hypot(position.x-p.x,position.z-p.z)<p.radius+.2;mesh.position.y=near?Math.max(p.levels[0],Math.min(p.levels.at(-1)!,position.y))/this.scale:p.levels[0]/this.scale;}
 }
 setNight(value:number){this.night=value;}
 update(camera:THREE.Camera,seconds:number){
  for(const surface of this.culledSurfaces)surface.update(camera);
  let visible=0;const d=this.dummy;
  for(const train of this.trains){const pose=train.schedule.state(seconds,train.slot),show=Math.hypot(camera.position.x-pose.x*this.scale,camera.position.z-pose.z*this.scale)<1100;
   for(const mesh of [train.body,train.stripe,train.windows])mesh.visible=show;if(!show)continue;visible++;
   for(let car=0;car<METRO_CARRIAGES;car++){const p=sampleMetroPolyline(train.schedule.path,pose.distance+(1-car)*8.05*pose.direction,pose.trackOffset),heading=p.heading+(pose.direction<0?Math.PI:0);d.rotation.set(0,heading,0);d.scale.setScalar(1);d.position.set(p.x,p.y+1.3,p.z);d.updateMatrix();train.body.setMatrixAt(car,d.matrix);d.position.y-=.52;d.updateMatrix();train.stripe.setMatrixAt(car,d.matrix);
    let index=car*10;for(const side of [-1,1])for(let w=-2;w<=2;w++){const x=side*1.63,z=w*1.25;d.position.set(p.x+x*Math.cos(heading)+z*Math.sin(heading),p.y+1.7,p.z-x*Math.sin(heading)+z*Math.cos(heading));d.updateMatrix();train.windows.setMatrixAt(index++,d.matrix);}
   }
   (train.windows.material as THREE.MeshLambertMaterial).emissiveIntensity=.18+this.night*.72;
   for(const mesh of [train.body,train.stripe,train.windows])mesh.instanceMatrix.needsUpdate=true;
  }
  this.stats.visibleTrains=visible;
 }
 dispose(){this.root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});this.root.removeFromParent();for(const m of this.owned)m.dispose();for(const s of this.signs){s.removeFromParent();s.material.map?.dispose();s.material.dispose();}}
}
