import {SceneViewBudget,selectViewBudget,type ViewPoint} from './view-budget.ts';
type TimedPoint=ViewPoint&{at?:number};
type ArrivalActor={id:string;kind?:string;visitorPhase?:string;arrivalFlightId?:string|null;airportFlightId?:string|null;entryAirportId?:string;onPlane?:boolean;indoors?:boolean;motion?:{mode:string;timed?:boolean;points?:readonly TimedPoint[]}|null};

/** Timed walks are airport itineraries, including resident regional passengers. */
export function isAirportPedestrian(actor:ArrivalActor){
 const walking=actor.motion?.timed&&actor.motion.mode==='walk';
 return !actor.onPlane&&(!actor.indoors||walking)&&Boolean(walking||actor.kind==='visitor'&&['inbound','airport-arrival','boarding'].includes(actor.visitorPhase||''));
}
/** Offscreen pedestrians have no render object. Sample their existing itinerary
 * at the shared clock instead of restarting it when the camera comes closer. */
export function airportPassengerPosition(actor:ArrivalActor,gameNow:number):ViewPoint|null{
 if(!isAirportPedestrian(actor)||!actor.motion?.timed||!Number.isFinite(gameNow))return null;
 const points=actor.motion.points;
 if(!points?.length||points.some((p,i)=>!Number.isFinite(p.x)||!Number.isFinite(p.z)||!Number.isFinite(p.at)||i>0&&p.at!<points[i-1].at!))return null;
 const next=points.findIndex(p=>p.at!>gameNow);
 if(next<=0){const p=points[next<0?points.length-1:0];return{x:p.x,y:p.y??1.1,z:p.z};}
 const a=points[next-1],b=points[next],u=Math.max(0,Math.min(1,(gameNow-a.at!)/Math.max(.001,b.at!-a.at!)));
 return{x:a.x+(b.x-a.x)*u,y:(a.y??1.1)+((b.y??1.1)-(a.y??1.1))*u,z:a.z+(b.z-a.z)*u};
}
/** Airport-wide low-poly bodies reuse the same resident instances. Round-robin
 * flight cohorts prevent nearby stands consuming every visible passenger slot. */
export function selectResidentView<T extends ArrivalActor>(actors:readonly T[],view:SceneViewBudget,point:(actor:T)=>ViewPoint|null,retained:ReadonlySet<string>,limit:number,airportView=view){
 const arrivals=selectViewBudget(actors.filter(isAirportPedestrian),airportView,point,f=>f.id,retained,actors.length);
 const cohorts=new Map<string,T[]>();
 for(const actor of arrivals){
  const p=point(actor);if(!p)continue;
  const flight=actor.visitorPhase==='boarding'?actor.airportFlightId:actor.arrivalFlightId;
  const key=flight||`${actor.entryAirportId||''}:${Math.floor(p.x/32)}:${Math.floor(p.z/32)}`;
  let group=cohorts.get(key);if(!group){group=[];cohorts.set(key,group);}group.push(actor);
 }
 const selected:T[]=[],budget=Math.max(0,Math.min(160,limit));
 for(let index=0;selected.length<budget;index++){
  let found=false;for(const group of cohorts.values())if(group[index]){found=true;selected.push(group[index]);if(selected.length>=budget)break;}
  if(!found)break;
 }
 const ids=new Set(selected.map(f=>f.id));
 return [...selected,...selectViewBudget(actors.filter(f=>!ids.has(f.id)),view,point,f=>f.id,retained,limit-selected.length)];
}
