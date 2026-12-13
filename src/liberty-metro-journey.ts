import {createMetroSchedule,sampleMetroPolyline} from '../worker/liberty-metro.mjs';
import type {LibertyCityServices} from './liberty-city-services.ts';
import type {LibertyPosition,LibertyMetroJourney} from './liberty-life-projection.ts';
type Schedule=ReturnType<typeof createMetroSchedule>;
type Leg={start:number;end:number;points?:LibertyPosition[];schedule?:Schedule;slot?:number;waiting?:boolean};
const distance=(a:LibertyPosition,b:LibertyPosition)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
/** The same schedule drives rails, visible trains and existing real passengers.
 * Transfers only occur at an explicit shared station with a built concourse. */
export class LibertyMetroJourneyPlanner{
 private readonly schedules:Schedule[];
 private readonly services:LibertyCityServices;
 private readonly scale:number;
 private readonly route:(a:LibertyPosition,b:LibertyPosition)=>LibertyPosition[];
 constructor(services:LibertyCityServices,scale:number,route:(a:LibertyPosition,b:LibertyPosition)=>LibertyPosition[]){this.services=services;this.scale=scale;this.route=route;this.schedules=services.metro.lines.map(l=>createMetroSchedule(l));}
 plan(from:LibertyPosition,to:LibertyPosition,gameNow:number):LibertyMetroJourney|null{
  const stations=this.services.metro.stations,scale=this.scale,world=(p:LibertyPosition)=>({x:p.x*scale,y:p.y*scale,z:p.z*scale});
  const starts=[...stations].sort((a,b)=>distance(from,world(a))-distance(from,world(b))).slice(0,3),ends=[...stations].sort((a,b)=>distance(to,world(a))-distance(to,world(b))).slice(0,3);
  const edges=new Map<string,Array<{to:string;schedule:Schedule;fromIndex:number;toIndex:number;cost:number}>>();
  for(const schedule of this.schedules)for(let i=1;i<schedule.stops.length;i++)for(const direction of [-1,1]){const a=direction===1?i-1:i,b=direction===1?i:i-1,key=schedule.stops[a].stationId,list=edges.get(key)||[];list.push({to:schedule.stops[b].stationId,schedule,fromIndex:a,toIndex:b,cost:Math.abs(schedule.stops[b].distance-schedule.stops[a].distance)/schedule.speed+schedule.dwell});edges.set(key,list);}
  let best:{cost:number;origin:typeof stations[number];destination:typeof stations[number];hops:Array<{schedule:Schedule;fromIndex:number;toIndex:number}>}|null=null;
  for(const origin of starts){const costs=new Map([[origin.id,0]]),previous=new Map<string,{from:string;edge:NonNullable<ReturnType<typeof edges.get>>[number]}>(),done=new Set<string>();
   while(true){const next=[...costs].filter(([id])=>!done.has(id)).sort((a,b)=>a[1]-b[1])[0];if(!next)break;done.add(next[0]);for(const edge of edges.get(next[0])||[]){const c=next[1]+edge.cost;if(c<(costs.get(edge.to)??Infinity)){costs.set(edge.to,c);previous.set(edge.to,{from:next[0],edge});}}}
   for(const destination of ends){const cost=(costs.get(destination.id)??Infinity)+(distance(from,world(origin))+distance(to,world(destination)))/1.8;if(!Number.isFinite(cost)||origin.id===destination.id||best&&cost>=best.cost)continue;const hops=[];let at=destination.id;while(at!==origin.id){const step=previous.get(at);if(!step)break;hops.unshift({schedule:step.edge.schedule,fromIndex:step.edge.fromIndex,toIndex:step.edge.toIndex});at=step.from;}if(at===origin.id)best={cost,origin,destination,hops};}
  }
  if(!best)return null;const access=this.route(from,world(best.origin)),exit=this.route(world(best.destination),to);if(access.length<2||exit.length<2)return null;
  const hops:typeof best.hops=[];for(const hop of best.hops){const last=hops.at(-1);if(last&&last.schedule===hop.schedule&&last.toIndex===hop.fromIndex&&Math.sign(last.toIndex-last.fromIndex)===Math.sign(hop.toIndex-hop.fromIndex))last.toIndex=hop.toIndex;else hops.push({...hop});}
  const legs:Leg[]=[],rides:NonNullable<LibertyMetroJourney['rides']>=[];let time=gameNow/120;
  const walk=(points:LibertyPosition[])=>{const length=points.slice(1).reduce((n,p,i)=>n+distance(points[i],p),0);const leg={start:time,end:time+Math.max(.5,length/1.8),points};legs.push(leg);time=leg.end;};
  walk(access);let last=access.at(-1)!;
  for(const hop of hops){const schedule=hop.schedule,boarding=schedule.stops[hop.fromIndex],arrival=schedule.stops[hop.toIndex],direction=Math.sign(hop.toIndex-hop.fromIndex),platform=world(sampleMetroPolyline(schedule.path,boarding.distance,Math.sign(schedule.offsetAt(boarding.distance,direction)||direction)*6));
   const ground=stations.find(s=>s.id===boarding.stationId)!;const concourseY=Math.max(last.y,platform.y)+4.2*scale;walk([last,{...last,y:concourseY},{x:ground.x*scale,y:concourseY,z:ground.z*scale},{...platform,y:concourseY},platform]);
   const trainDoor=world(schedule.trackAt(boarding.distance,direction)),boardingSeconds=Math.max(.5,distance(platform,trainDoor)/1.8),choice=schedule.nextRide(boarding.stationId,arrival.stationId,time,{boardingSeconds});
   if(!choice)return null;
   const boardStart=choice.boardAt-boardingSeconds;legs.push({start:time,end:boardStart,points:[platform,platform],waiting:true});time=boardStart;walk([platform,trainDoor]);
   legs.push({start:choice.boardAt,end:choice.arrival,schedule,slot:choice.slot});rides.push({lineId:schedule.line.id,trainId:choice.trainId,fromStation:boarding.stationId,toStation:arrival.stationId,boardsAt:choice.boardAt*120,departsAt:choice.departure*120,arrivesAt:choice.arrival*120});time=choice.arrival;
   const trainExit=world(schedule.trackAt(arrival.distance,direction)),arrivalPlatform=world(sampleMetroPolyline(schedule.path,arrival.distance,Math.sign(schedule.offsetAt(arrival.distance,direction)||direction)*6));walk([trainExit,arrivalPlatform]);last=arrivalPlatform;
  }
  const finalGround=world(best.destination);walk([last,{...finalGround,y:last.y},finalGround,...exit.slice(1)]);
  return{arrivesAt:time*120,rides,sample:(at:number)=>{const seconds=at/120,leg=legs.find(l=>seconds<l.end)||legs.at(-1)!;if(leg.schedule){const pose=leg.schedule.state(seconds,leg.slot);return{...world(pose),heading:pose.heading,visible:false,onMetro:true,metroTrainId:pose.id};}
   const points=leg.points!,fraction=Math.max(0,Math.min(1,(seconds-leg.start)/Math.max(.001,leg.end-leg.start))),length=points.slice(1).reduce((n,p,i)=>n+distance(points[i],p),0);let remaining=length*fraction;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],d=distance(a,b);if(remaining<=d||i===points.length-1){const u=d?Math.min(1,remaining/d):0;return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,heading:Math.atan2(b.x-a.x,b.z-a.z),visible:true,onMetro:false};}remaining-=d;}return{...points[0],heading:0,visible:true,onMetro:false};}};
 }
}
