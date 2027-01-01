import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {batchStaticBoxes} from './static-box-batches.ts';
import {LibertyCulledSurface} from './liberty-spatial-geometry.ts';
import {createMetroSchedule,sampleMetroPolyline,type MetroPath} from '../worker/liberty-metro.mjs';
import{LibertyMetroFleet}from'./liberty-metro-fleet.ts';
import type {LibertyCityServices,MetroPoint} from './liberty-city-services.ts';
import type {LibertyMapRenderer} from './liberty-map-renderer.ts';
import{libertyAirportAccess}from'../worker/liberty-airport-access-data.mjs';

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
 readonly stats={lines:0,stations:0,interchanges:0,visibleTrains:0,trains:0,passengers:0};
 private readonly fleet:LibertyMetroFleet;
 private readonly signs:THREE.Sprite[]=[];
 private readonly owned=new Set<THREE.Material>();
 private night=0;
 readonly lifts:Array<{stationId:string;name:string;x:number;z:number;levels:number[];radius:number}>=[];
 private readonly cabins:Array<{mesh:THREE.Group;lift:number}>=[];
 private readonly culledSurfaces:LibertyCulledSurface[]=[];
 private readonly scene:THREE.Scene;readonly services:LibertyCityServices;private readonly scale:number;
 private constructor(scene:THREE.Scene,services:LibertyCityServices,scale:number){
  this.scene=scene;this.services=services;this.scale=scale;
  this.root.name='Liberty metro trains';this.root.scale.setScalar(scale);scene.add(this.root);this.schedules=services.metro.lines.map(l=>createMetroSchedule(l));this.fleet=new LibertyMetroFleet(this.schedules);this.root.add(this.fleet.root);this.stats.trains=this.fleet.trainCount;
 }
 static async create(scene:THREE.Scene,map:LibertyMapRenderer,services:LibertyCityServices,scale:number){
  const metro=new LibertyMetroRenderer(scene,services,scale);await metro.build(map);return metro;
 }
 static trainsOnAuthoredRails(scene:THREE.Scene,services:LibertyCityServices,scale:number){
  const lines=services.railways?.lines||[];
  const fleet=new LibertyMetroRenderer(scene,{...services,metro:{stations:[],lines}},scale);
  fleet.root.name='Trains on original GTA railway';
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
   for(const gap of schedule.crossoverGaps){decks.push(ribbon(gap,0,.7,-.36));collision.push(ribbon(gap,0,.7,-.36));}
   for(const crossover of schedule.crossovers)for(const side of[-1,1])rails.push(ribbon(crossover,side*1.05,.18,-.075));
  }
  for(const support of this.services.metro.supports||[]){
   const y=support.center.y-.75,[a,b]=support.beam;
   for(const p of support.feet){const height=y-.225-p.y;if(height>1)box(.5,height,.5,{x:p.x,y:p.y+height/2,z:p.z},deck);}
   box(Math.hypot(b.x-a.x,b.z-a.z),.45,.65,{x:(a.x+b.x)/2,y,z:(a.z+b.z)/2},deck,Math.atan2(-(b.z-a.z),b.x-a.x));
  }
  const makeLift=(stationId:string,name:string,p:MetroPoint,levels:number[],width=1.76)=>{
   levels=levels.sort((a,b)=>a-b).filter((y,i,a)=>!i||y-a[i-1]>.1);
   const lift=this.lifts.length;this.lifts.push({stationId,name,x:p.x*this.scale,z:p.z*this.scale,levels:levels.map(y=>y*this.scale),radius:Math.min(.65,width/2-.05)*this.scale});
   const bottom=levels[0],top=levels.at(-1)!+3.1;
   const edge=width/2-.06;for(const dx of [-edge,edge])for(const dz of [-edge,edge])box(.1,top-bottom,.1,{x:p.x+dx,y:(top+bottom)/2,z:p.z+dz},canopy);
   for(const y of levels)for(const side of [-1,1]){
    box(.2,.12,width+.09,{x:p.x+side*(edge+.02),y:y-.06,z:p.z},platform,0,true);
    box(width-.26,.12,.2,{x:p.x,y:y-.06,z:p.z+side*(edge+.02)},platform,0,true);
   }
   const cabin=new THREE.Group();cabin.position.set(p.x,bottom,p.z);this.root.add(cabin);
   for(const [w,h,d,y]of [[width-.18,.12,width-.18,-.06],[width-.18,.12,width-.18,3.05]]){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),canopy);mesh.position.y=y;cabin.add(mesh);}
   this.cabins.push({mesh:cabin,lift});
  };
  for(const [stationId,points]of platforms){
   const station=this.services.metro.stations.find(s=>s.id===stationId)!,landings=station.landings||[];
   if(!landings.length)continue;
   // Concourse above the highest train roof connects every line. A street
   // lift and short platform lifts make each connection continuously walkable.
   const top=Math.max(...points.map(p=>p.y))+4.2;
   const streetLift=station.streetLift||station;
   makeLift(stationId,station.name,streetLift,[streetLift.y,top],station.streetLiftWidth);
   if(station.constructedAccess&&station.accessPath)for(let i=1;i<station.accessPath.length;i++){
    const a=station.accessPath[i-1],b=station.accessPath[i],dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,horizontal=Math.hypot(dx,dz),length=Math.hypot(horizontal,dy);if(length<.01)continue;
    const ramp=box(1.05,.15,length+.16,{x:(a.x+b.x)/2,y:(a.y+b.y)/2-.075,z:(a.z+b.z)/2},platform,Math.atan2(dx,dz));ramp.rotation.x=-Math.atan2(dy,horizontal);ramp.updateMatrix();collision.push(ramp.geometry.clone().applyMatrix4(ramp.matrix));
    for(const side of[-1,1]){const rail=box(.05,.05,length,{x:(a.x+b.x)/2+dz/(horizontal||1)*.5*side,y:(a.y+b.y)/2+1,z:(a.z+b.z)/2-dx/(horizontal||1)*.5*side},canopy,Math.atan2(dx,dz));rail.rotation.x=-Math.atan2(dy,horizontal);}
   }
   if(station.terminalEntry){
    const entry=station.terminalEntry;makeLift(stationId+'-terminal',station.name+' · Terminal',entry,[entry.y,top],1.24);
    for(let i=1;i<(station.terminalApronPath?.length||0);i++){
     const a=station.terminalApronPath![i-1],b=station.terminalApronPath![i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
     box(1.05,.15,length+.16,{x:(a.x+b.x)/2,y:(a.y+b.y)/2-.075,z:(a.z+b.z)/2},platform,Math.atan2(dx,dz),true);
    }
    const dx=streetLift.x-entry.x,dz=streetLift.z-entry.z,length=Math.hypot(dx,dz);box(1.5,.15,length,{x:(entry.x+streetLift.x)/2,y:top-.075,z:(entry.z+streetLift.z)/2},platform,Math.atan2(dx,dz),true);
    for(const side of[-1,1]){box(.06,.06,length,{x:(entry.x+streetLift.x)/2+dz/length*.71*side,y:top+1.05,z:(entry.z+streetLift.z)/2-dx/length*.71*side},canopy,Math.atan2(dx,dz));for(let d=0;d<length;d+=8)box(.06,1.05,.06,{x:entry.x+dx*d/length+dz/length*.71*side,y:top+.525,z:entry.z+dz*d/length-dx/length*.71*side},canopy);}
    if(typeof document!=='undefined')this.sign(staticRoot,'TERMINAL  ·  AIRTRAIN',{x:entry.x+3,y:entry.y+2.8,z:entry.z},0x009b5a,4.2);
   }
   if(stationId==='airport'&&typeof document!=='undefined')this.sign(staticRoot,'AIRTRAIN  ·  METRO',{x:station.x-3.5,y:station.y+2.8,z:station.z},0x009b5a,4.2);
   if(stationId==='airport'&&station.terminalEntry&&Math.hypot(station.x-libertyAirportAccess.terminal.x,station.z-libertyAirportAccess.terminal.z)<.01){
    const access=libertyAirportAccess,a={...station.terminalEntry,y:access.concourseTop},b={...access.airsideLift,y:access.concourseTop},dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
    makeLift('airport-airside','Francis Airport · Gates',access.airsideLift,[access.airsideLift.y,access.concourseTop],1.24);
    box(1.5,.15,length,{x:(a.x+b.x)/2,y:access.concourseTop-.075,z:(a.z+b.z)/2},platform,yaw,true);
    for(const side of[-1,1]){box(.06,.06,length,{x:(a.x+b.x)/2+dz/length*.71*side,y:access.concourseTop+1.05,z:(a.z+b.z)/2-dx/length*.71*side},canopy,yaw);for(let d=0;d<length;d+=8)box(.06,1.05,.06,{x:a.x+dx*d/length+dz/length*.71*side,y:access.concourseTop+.525,z:a.z+dz*d/length-dx/length*.71*side},canopy);}
    for(const path of access.paths){const p=path.stairs[0],q=path.stairs[1],horizontal=Math.hypot(q.x-p.x,q.z-p.z),rise=q.y-p.y,span=Math.hypot(horizontal,rise),heading=Math.atan2(q.x-p.x,q.z-p.z),ramp=box(1.05,.13,span,{x:(p.x+q.x)/2,y:(p.y+q.y)/2-.065,z:(p.z+q.z)/2},platform,heading);ramp.rotation.x=-Math.atan2(rise,horizontal);ramp.updateMatrix();collision.push(ramp.geometry.clone().applyMatrix4(ramp.matrix));for(const side of[-1,1]){const rail=box(.05,.05,span,{x:(p.x+q.x)/2+(q.z-p.z)/horizontal*.48*side,y:(p.y+q.y)/2+1,z:(p.z+q.z)/2-(q.x-p.x)/horizontal*.48*side},canopy,heading);rail.rotation.x=-Math.atan2(rise,horizontal);}}
    if(typeof document!=='undefined')this.sign(staticRoot,'DEPARTURE GATES',{...b,y:b.y+2.5},0x009b5a,7);
   }
   for(const q of landings){
    makeLift(stationId,q.lineId+' · '+station.name,q,[q.y,top]);
    const dx=q.x-streetLift.x,dz=q.z-streetLift.z,length=Math.hypot(dx,dz),trim=.8;
    if(length>2*trim){box(1.5,.15,length-2*trim,{x:(streetLift.x+q.x)/2,y:top-.075,z:(streetLift.z+q.z)/2},platform,Math.atan2(dx,dz),true);
     if(stationId==='airport')for(const side of[-1,1]){
      const nx=dz/length,nz=-dx/length;
      box(.06,.06,length-2*trim,{x:(streetLift.x+q.x)/2+nx*.71*side,y:top+1.05,z:(streetLift.z+q.z)/2+nz*.71*side},canopy,Math.atan2(dx,dz));
      for(let d=trim;d<length-trim;d+=8)box(.06,1.05,.06,{x:streetLift.x+dx*d/length+nx*.71*side,y:top+.525,z:streetLift.z+dz*d/length+nz*.71*side},canopy);
     }
    }
   }
  }
  // Keep exact rail/deck triangles and shared vertex attributes, but cull
  // neighborhoods independently instead of drawing the whole network in each
  // view. The permanent full collision surface below is unchanged.
  for(const[parts,material,label]of[[decks,deck,'deck'],[rails,rail,'rails']] as const){if(!parts.length)continue;const geometry=mergeGeometries(parts)!,surface=new LibertyCulledSurface(geometry,material);surface.mesh.name=`Metro ${label}`;staticRoot.add(surface.mesh);this.culledSurfaces.push(surface);geometry.dispose();}
  batchStaticBoxes(staticRoot,180);
  for(const g of collision)g.deleteAttribute('uv');
  const collisionMesh=new THREE.Mesh(mergeGeometries(collision)!,new THREE.MeshBasicMaterial());collisionMesh.name='collision:liberty-metro';collisionMesh.userData.libertyCollision=true;collisionMesh.userData.libertyPavement=true;collisionMesh.visible=false;staticRoot.add(collisionMesh);
  await map.addStaticAsset(staticRoot);
  this.stats.lines=this.schedules.length;this.stats.stations=platforms.size;this.stats.interchanges=[...platforms.values()].filter(p=>p.length>1).length;
 }
 private sign(root:THREE.Group,text:string,p:MetroPoint,color:number,width=15){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=64;const c=canvas.getContext('2d')!;c.fillStyle='#122530';c.fillRect(0,0,512,64);c.fillStyle='#'+color.toString(16).padStart(6,'0');c.fillRect(0,0,10,64);c.fillStyle='#f1f3ee';c.font='bold 23px sans-serif';c.fillText(text,20,41,480);
  const texture=new THREE.CanvasTexture(canvas),material=new THREE.SpriteMaterial({map:texture,depthWrite:false});const sprite=new THREE.Sprite(material);sprite.position.set(p.x,p.y,p.z);sprite.scale.set(width,width/8,1);root.add(sprite);this.signs.push(sprite);
 }
 syncLiftPassenger(position:{x:number;y:number;z:number}){
  for(const {mesh,lift}of this.cabins){const p=this.lifts[lift],near=Math.hypot(position.x-p.x,position.z-p.z)<p.radius+.2;mesh.position.y=near?Math.max(p.levels[0],Math.min(p.levels.at(-1)!,position.y))/this.scale:p.levels[0]/this.scale;}
 }
 setNight(value:number){this.night=value;}
 update(camera:THREE.Camera,seconds:number){
  for(const surface of this.culledSurfaces)surface.update(camera);
  this.stats.visibleTrains=this.fleet.update(camera.position,seconds,this.scale,this.night);
 }
 dispose(){this.fleet.dispose();this.root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});this.root.removeFromParent();for(const m of this.owned)m.dispose();for(const s of this.signs){s.removeFromParent();s.material.map?.dispose();s.material.dispose();}}
}
