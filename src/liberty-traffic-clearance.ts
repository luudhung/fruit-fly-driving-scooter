import {CITY_ACTOR_SCALE} from './city-actor-scale.ts';
export type TrafficPose={x:number;y:number;z:number;heading:number};
const halfLength=1.7*CITY_ACTOR_SCALE+.14,halfWidth=.9*CITY_ACTOR_SCALE+.10;
/** Separating-axis test for the actual car bodies, with a small safety gap. */
export function libertyCarsOverlap(a:TrafficPose,b:TrafficPose){
 if(Math.abs(a.y-b.y)>1.5)return false;
 const dx=b.x-a.x,dz=b.z-a.z;
 for(const heading of[a.heading,b.heading])for(const side of[false,true]){
  const angle=heading+(side?Math.PI/2:0),ux=Math.sin(angle),uz=Math.cos(angle);
  const radius=(p:TrafficPose)=>halfLength*Math.abs(ux*Math.sin(p.heading)+uz*Math.cos(p.heading))+halfWidth*Math.abs(ux*Math.cos(p.heading)-uz*Math.sin(p.heading));
  if(Math.abs(dx*ux+dz*uz)>=radius(a)+radius(b))return false;
 }
 return true;
}
/** Only crossing approaches arbitrate by identity. A car following behind
 * must never reserve priority over the leader it is already waiting for. */
export function libertyCrossingYield(id:string,a:TrafficPose,otherId:string,b:TrafficPose){
 const ux=Math.sin(a.heading),uz=Math.cos(a.heading),vx=Math.sin(b.heading),vz=Math.cos(b.heading),cross=ux*vz-uz*vx;
 if(Math.abs(cross)<.66||Math.abs(a.y-b.y)>1.5)return Infinity;
 const dx=b.x-a.x,dz=b.z-a.z,ours=(dx*vz-dz*vx)/cross,theirs=(dx*uz-dz*ux)/cross;
 if(ours< -1.3||theirs< -1.3||ours>9||theirs>9)return Infinity;
 // Let a vehicle that has entered clear the junction before the next enters.
 if(ours<1.5&&theirs>1.5)return Infinity;
 return theirs<1.5||otherId<id?Math.max(0,ours-3.1):Infinity;
}
