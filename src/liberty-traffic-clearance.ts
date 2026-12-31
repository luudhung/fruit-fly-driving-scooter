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
/** Crossing approaches share a junction queue rather than reserving a turn
 * by arbitrary driver ID (which can put a tail ahead of its own leader). */
export function libertyCrossingConflict(a:TrafficPose,b:TrafficPose){
 const ux=Math.sin(a.heading),uz=Math.cos(a.heading),vx=Math.sin(b.heading),vz=Math.cos(b.heading),cross=ux*vz-uz*vx;
 if(Math.abs(cross)<.66||Math.abs(a.y-b.y)>1.5)return null;
 const dx=b.x-a.x,dz=b.z-a.z,ours=(dx*vz-dz*vx)/cross,theirs=(dx*uz-dz*ux)/cross;
 if(ours< -1.3||theirs< -1.3||ours>9||theirs>9)return null;
 return{ours,theirs,x:a.x+ux*ours,y:(a.y+b.y)/2,z:a.z+uz*ours};
}
/** A queue bends with its lane. Comparing only the two current headings
 * mistakes the back of a tight corner for a perpendicular approach. */
export function libertyLaneDistance(path:readonly {x:number;y:number;z:number}[],lengths:readonly number[],progress:number,other:TrafficPose,lookahead:number){
 let lo=1,hi=lengths.length-1;while(lo<hi){const mid=(lo+hi)>>>1;if(lengths[mid]<progress-12)lo=mid+1;else hi=mid;}
 let best=1.3*1.3,result:number|null=null;
 for(let i=lo;i<path.length&&lengths[i-1]<=progress+lookahead;i++){
  const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz;if(d2<.0001)continue;
  if((Math.sin(other.heading)*dx+Math.cos(other.heading)*dz)/Math.sqrt(d2)<.75)continue;
  const t=Math.max(0,Math.min(1,((other.x-a.x)*dx+(other.z-a.z)*dz)/d2)),x=a.x+t*dx,z=a.z+t*dz,y=a.y+t*(b.y-a.y),d=(other.x-x)**2+(other.z-z)**2;
  if(Math.abs(other.y-y)<=1.5&&d<best){best=d;result=lengths[i-1]+t*(lengths[i]-lengths[i-1])-progress;}
 }
 return result;
}
