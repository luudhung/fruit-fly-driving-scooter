export type AirportPoint={x:number;y:number;z:number};
export type FrancisRunway={id:string;from:AirportPoint;to:AirportPoint};
export type FrancisStand=AirportPoint&{id:string;source:string;runwayId:string;heading:number;taxi:AirportPoint[];departureTaxi?:AirportPoint[]};
export type FrancisAirport={version:1;runways:FrancisRunway[];stands:FrancisStand[]};
export const FRANCIS_RUNWAYS:FrancisRunway[]=[{id:'NW-SE',from:{x:3654,y:4.9,z:952},to:{x:4060,y:4.9,z:1325}},{id:'NE-SW',from:{x:4054,y:4.9,z:1394},to:{x:3657,y:4.9,z:1842}}];
const length=(a:AirportPoint,b:AirportPoint)=>Math.hypot(a.x-b.x,a.z-b.z),mix=(a:AirportPoint,b:AirportPoint,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
function sample(points:AirportPoint[],fraction:number){const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+length(points[i-1],points[i]));const distance=lengths.at(-1)!*Math.max(0,Math.min(1,fraction));let index=1;while(index<points.length-1&&lengths[index]<distance)index++;const a=points[index-1],b=points[index],t=(distance-lengths[index-1])/Math.max(.001,lengths[index]-lengths[index-1]);return{...mix(a,b,t),heading:Math.atan2(b.x-a.x,b.z-a.z)};}
/** Each real flight uses one actual runway, one actual marked stand, and its
 * verified apron taxi path. All altitudes are measured from the runway surface. */
export function francisFlightPose(flight:{inboundAt:number;parkedAt:number;outboundAt?:number;exitAt?:number},now:number,stand:FrancisStand,runway:FrancisRunway){
 const a=runway.from,b=runway.to,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,heading=Math.atan2(dx,dz),approach={x:a.x-ux*1400,y:a.y+220,z:a.z-uz*1400},far={x:b.x+ux*1400,y:b.y+240,z:b.z+uz*1400},groundLift=4.17;
 const inbound=Math.max(1,flight.parkedAt-flight.inboundAt),t=(now-flight.inboundAt)/inbound;
 if(now<flight.inboundAt||flight.exitAt!==undefined&&now>=flight.exitAt)return null;
 if(now<flight.parkedAt){if(t<.5){const p=mix(approach,a,t/.5);return{...p,y:p.y+groundLift,heading,phase:'approach'};}if(t<.76){const p=mix(a,b,(t-.5)/.26);return{...p,y:p.y+groundLift,heading,phase:'landing'};}const p=sample(stand.taxi,(t-.76)/.24);return{...p,y:p.y+groundLift,phase:'taxi-in'};}
 if(flight.outboundAt===undefined||now<flight.outboundAt)return{x:stand.x,y:stand.y+groundLift,z:stand.z,heading:stand.heading,phase:'parked'};
 const duration=Math.max(1,(flight.exitAt??flight.outboundAt+1080)-flight.outboundAt),out=(now-flight.outboundAt)/duration;
 if(out<.53){const p=sample(stand.departureTaxi||[...stand.taxi].reverse(),out/.53);return{...p,y:p.y+groundLift,phase:'taxi-out'};}
 if(out<.74){const p=mix(a,b,(out-.53)/.21);return{...p,y:p.y+groundLift,heading,phase:'takeoff'};}
 const p=mix(b,far,(out-.74)/.26);return{...p,y:p.y+groundLift,heading,phase:'climb'};
}
