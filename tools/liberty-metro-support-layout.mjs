import * as THREE from 'three';
import {createMetroSchedule,sampleMetroPolyline} from '../worker/liberty-metro.mjs';
const box=(x,y,z,r,top)=>new THREE.Box3(new THREE.Vector3(x-r,y,z-r),new THREE.Vector3(x+r,top,z+r));
/** Every dry-land foot must be on authored sidewalk, with the entire pillar
 * footprint outside carriageways and its shaft outside visible city geometry. */
export function createMetroSupportLayout(lines,stations,floors,city,{bothPlatforms=false,stationAccessFilter=()=>true}={}){
 const schedules=lines.map(line=>createMetroSchedule(line,{trainsPerDirection:1})),supports=[];let omitted=0;
 const surface=(x,z,top)=>floors.surfaces(x,z).filter(p=>p.y<top-3).sort((a,b)=>Math.abs(b.y-a.y)<.12?Number(a.road)-Number(b.road):b.y-a.y)[0]||null;
 function foot(x,z,top,radius=.45){
  const p=surface(x,z,top);if(!p||p.road)return null;
  for(const dx of [-radius,0,radius])for(const dz of [-radius,0,radius]){const q=surface(x+dx,z+dz,top);if(!q||q.road||Math.abs(q.y-p.y)>.35)return null;}
  if(floors.intersectsRoad(box(x,p.y+.05,z,Math.max(1.1,radius),top+.3))||city.intersects(box(x,p.y+.12,z,Math.max(.4,radius),top-.5)))return null;
  return{x,y:p.y,z};
 }
 const beamClear=(a,b,y,width=.6)=>!city.intersects(new THREE.Box3(new THREE.Vector3(Math.min(a.x,b.x)-width,y-.3,Math.min(a.z,b.z)-width),new THREE.Vector3(Math.max(a.x,b.x)+width,y+.3,Math.max(a.z,b.z)+width)));
 for(const schedule of schedules)for(let at=24;at<schedule.path.length;at+=60){let best=null;
  for(const along of [0,-6,6,-12,12]){const center=sampleMetroPolyline(schedule.path,Math.max(0,Math.min(schedule.path.length,at+along))),feet=[];
   for(const side of [-1,1]){let found=null;for(let offset=6;offset<=48;offset+=1){const x=center.x+Math.cos(center.heading)*offset*side,z=center.z-Math.sin(center.heading)*offset*side;found=foot(x,z,center.y);if(found)break;}if(found)feet.push(found);}
   if(!feet.length){
    // Dedicated rail bridges retain water piers; they cannot intersect an
    // existing road/bridge deck or a city structure at any shaft height.
    const probes=[-12,-6,0,6,12].map(offset=>({x:center.x+Math.cos(center.heading)*offset,z:center.z-Math.sin(center.heading)*offset}));
    if(probes.every(p=>!surface(p.x,p.z,center.y)))for(const side of [-1,1]){const p={x:center.x+Math.cos(center.heading)*7.2*side,y:-.5,z:center.z-Math.sin(center.heading)*7.2*side};if(!floors.intersectsRoad(box(p.x,-.6,p.z,1.1,center.y))&&!city.intersects(box(p.x,0,p.z,.4,center.y-.5)))feet.push(p);}
   }
   if(!feet.length)continue;
   const ends=[...feet];for(const side of [-1,1])ends.push({x:center.x+Math.cos(center.heading)*side*5,y:center.y,z:center.z-Math.sin(center.heading)*side*5});
   ends.sort((a,b)=>(a.x-center.x)*Math.cos(center.heading)-(a.z-center.z)*Math.sin(center.heading)-((b.x-center.x)*Math.cos(center.heading)-(b.z-center.z)*Math.sin(center.heading)));
   if(!beamClear(ends[0],ends.at(-1),center.y-.75))continue;
   best={lineId:schedule.line.id,at:at+along,center:{x:center.x,y:center.y,z:center.z},feet,beam:[ends[0],ends.at(-1)]};if(feet.length===2)break;
  }
  if(best)supports.push(best);else omitted++;
 }
 for(const station of stations){const stops=schedules.flatMap(s=>s.stops.filter(q=>q.stationId===station.id).map(q=>sampleMetroPolyline(s.path,q.distance)));if(!stops.length)continue;
  const anchor=stops[0],top=Math.max(...stops.map(p=>p.y))+4.2;let access=null;
  let landings=[],debug={foot:0,landing:0,concourse:0};
  for(let radius=8;radius<=120&&!access;radius+=1)for(let n=0;n<32;n++){
   const angle=n*Math.PI/16,x=anchor.x+Math.cos(angle)*radius,z=anchor.z+Math.sin(angle)*radius,p=foot(x,z,top,.9);if(!p||!stationAccessFilter(station,p))continue;debug.foot++;
   const candidates=stops.flatMap(q=>{const sides=[-1,1].map(side=>({...q,side,x:q.x+Math.cos(q.heading)*side*6,z:q.z-Math.sin(q.heading)*side*6})),safe=q=>beamClear(p,q,top,1.15)&&!city.intersects(box(q.x,q.y+.5,q.z,.9,top+3.1));return bothPlatforms?sides.map(q=>safe(q)?q:null):[sides.filter(safe).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]];});
   if(candidates.every(Boolean))debug.landing++;if(stops.every(q=>beamClear(p,q,top,1.2)))debug.concourse++;
   if(candidates.every(Boolean)&&stops.every(q=>beamClear(p,q,top,1.2))){access=p;landings=candidates;break;}
  }
  if(!access)throw Error('No clear sidewalk access for metro station '+station.id+' '+JSON.stringify({anchor,top,debug}));
  station.x=access.x;station.y=access.y;station.z=access.z;
  station.landings=landings.map((p,i)=>({x:p.x,y:p.y-.075,z:p.z,lineId:schedules.filter(s=>s.stops.some(q=>q.stationId===station.id))[bothPlatforms?Math.floor(i/2):i].line.id,...(bothPlatforms?{side:p.side}:{})}));
 }
 return{supports,omitted};
}
