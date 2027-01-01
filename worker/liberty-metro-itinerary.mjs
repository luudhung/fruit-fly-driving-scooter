import{createMetroSchedule,sampleMetroPolyline}from'./liberty-metro.mjs';
import{metroLayoutSignature}from'./liberty-metro-layout.mjs';
import{LIBERTY_GAME_SECONDS_PER_REAL_SECOND}from'./liberty-clock.mjs';
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),point=p=>({x:p.x,y:p.y,z:p.z});
/** Durable physical itinerary, shared by canonical movement and presentation.
 * Times are game seconds; rolling-stock schedules use the same real seconds.
 * No resident, fare, brain or world clock is owned here. */
export function createLibertyMetroItineraryPlanner({services,worldScale=1,timeScale=LIBERTY_GAME_SECONDS_PER_REAL_SECOND,revision,routeWalk,stationAllowed=()=>false,sourcePaths=null}){
 if(!/^[a-f0-9]{16,64}$/.test(revision)||!Number.isFinite(worldScale)||worldScale<=0||!Number.isFinite(timeScale)||timeScale<=0||typeof routeWalk!=='function')throw Error('Invalid metro itinerary context');
 if(sourcePaths&&['route','point','validate'].some(key=>typeof sourcePaths[key]!=='function'))throw Error('Invalid source walking reference provider');
 const signature=metroLayoutSignature(services.metro),schedules=services.metro.lines.map(l=>createMetroSchedule(l)),byLine=new Map(schedules.map(s=>[s.line.id,s])),stations=services.metro.stations.filter(s=>stationAllowed(s.id)),byStation=new Map(stations.map(s=>[s.id,s]));
 const world=p=>({x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale});
 function landing(schedule,index,direction){const stop=schedule.stops[index],station=byStation.get(stop.stationId);if(!station)return null;const center=sampleMetroPolyline(schedule.path,stop.distance),side=Math.sign(schedule.offsetAt(stop.distance,direction)||direction),expected=sampleMetroPolyline(schedule.path,stop.distance,side*6),match=station.landings?.find(p=>p.lineId===schedule.line.id&&(p.side===side||Math.hypot(p.x-expected.x,p.z-expected.z)<.2));return match?{point:world({...expected,y:center.y-.075}),lift:world(match),station,top:(Math.max(...station.landings.map(p=>p.y+.075))+4.2)*worldScale}:null;}
 function computeStreet(a,b){const sourceRoute=sourcePaths?sourcePaths.route(a,b):null;if(sourcePaths&&!sourceRoute)return null;if(sourceRoute)sourcePaths.validate(sourceRoute);const path=sourceRoute?sourceRoute.points.map((_,i)=>sourcePaths.point(sourceRoute,i)):routeWalk(a,b);if(!Array.isArray(path)||!path.length||path.length>50000||path.some(p=>!finite(p))||distance(path[0],a)>.05||distance(path.at(-1),b)>.05)return null;return{points:path.map(point),sourceRoute};}
 // A pinned source path is spatial and independent of the train timetable.
 // Cache only those immutable street legs; rides/waits are rebuilt every time.
 const streetCache=new Map();let streetCachePoints=0,streetCacheHits=0;
 function street(a,b){
  if(!sourcePaths)return computeStreet(a,b);
  const key=[a.x,a.y,a.z,b.x,b.y,b.z].join('|');
  if(streetCache.has(key)){const value=streetCache.get(key);streetCache.delete(key);streetCache.set(key,value);streetCacheHits++;return value;}
  const value=computeStreet(a,b),count=value?.points.length||0;
  if(count<=65536){const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}};freeze(value);while(streetCache.size&&(streetCache.size>=512||streetCachePoints+count>65536)){const first=streetCache.keys().next().value;streetCachePoints-=streetCache.get(first)?.points.length||0;streetCache.delete(first);}streetCache.set(key,value);streetCachePoints+=count;}
  return value;
 }

 const walkingData=new WeakMap();
 function walkData(leg){
  if(Object.isFrozen(leg)&&walkingData.has(leg))return walkingData.get(leg);
  if(leg.sourceRoute){if(!sourcePaths)throw Error('Saved source metro route requires its navigation tables');if(leg.points!==undefined)throw Error('Ambiguous saved metro walking geometry');sourcePaths.validate(leg.sourceRoute);}else if(!Array.isArray(leg.points))throw Error('Invalid metro walking leg');
  const count=leg.sourceRoute?leg.sourceRoute.points.length:leg.points?.length,at=i=>leg.sourceRoute?sourcePaths.point(leg.sourceRoute,i):leg.points[i];if(!Number.isInteger(count)||count<1||count>50000)throw Error('Invalid metro walking leg');
  const lengths=new Float64Array(count);let previous=at(0);if(!finite(previous))throw Error('Invalid metro walking point');for(let i=1;i<count;i++){const p=at(i);if(!finite(p))throw Error('Invalid metro walking point');lengths[i]=lengths[i-1]+distance(previous,p);previous=p;}const data={count,at,lengths,total:lengths[count-1]};if(Object.isFrozen(leg))walkingData.set(leg,data);return data;
 }
 const edges=new Map();for(const schedule of schedules)for(let i=0;i<schedule.stops.length;i++){const from=schedule.stops[i];if(!byStation.has(from.stationId))continue;const list=edges.get(from.stationId)||[];for(let j=0;j<schedule.stops.length;j++)if(i!==j&&byStation.has(schedule.stops[j].stationId)&&landing(schedule,i,Math.sign(j-i))&&landing(schedule,j,Math.sign(j-i)))list.push({schedule,fromIndex:i,toIndex:j,to:schedule.stops[j].stationId,cost:Math.abs(schedule.stops[j].distance-from.distance)/schedule.speed+schedule.dwell+schedule.headway/2});edges.set(from.stationId,list);}
 function plan(from,to,gameNow,{walkingSpeed=2.5}={}){
  if(!finite(from)||!finite(to)||!Number.isFinite(gameNow)||!Number.isFinite(walkingSpeed)||walkingSpeed<=0)return null;
  const starts=[...stations].sort((a,b)=>distance(from,world(a))-distance(from,world(b))).slice(0,3),ends=[...stations].sort((a,b)=>distance(to,world(a))-distance(to,world(b))).slice(0,3),possibilities=[],exitPaths=new Map();
  for(const origin of starts){const access=street(from,world(origin));if(!access)continue;const costs=new Map([[origin.id,0]]),previous=new Map(),done=new Set();
   while(true){const next=[...costs].filter(([id])=>!done.has(id)).sort((a,b)=>a[1]-b[1])[0];if(!next)break;done.add(next[0]);for(const edge of edges.get(next[0])||[]){const c=next[1]+edge.cost;if(c<(costs.get(edge.to)??Infinity)){costs.set(edge.to,c);previous.set(edge.to,{from:next[0],edge});}}}
   for(const destination of ends){if(origin.id===destination.id||!costs.has(destination.id))continue;if(!exitPaths.has(destination.id))exitPaths.set(destination.id,street(world(destination),to));const exit=exitPaths.get(destination.id);if(!exit)continue;const hops=[];let at=destination.id;while(at!==origin.id){const step=previous.get(at);if(!step)break;hops.unshift(step.edge);at=step.from;}if(at===origin.id)possibilities.push({origin,destination,access,exit,hops});}
  }
  let best=null;
  for(const candidate of possibilities){const legs=[],rides=[];let now=gameNow,current=point(from),valid=true;
   const walk=(input,stage='street',speed=walkingSpeed)=>{const points=Array.isArray(input)?input:input.points,sourceRoute=Array.isArray(input)?null:input.sourceRoute,clean=points.filter((p,i)=>!i||distance(p,points[i-1])>1e-8).map(point);if(!clean.length||distance(current,clean[0])>.05){valid=false;return;}const length=clean.slice(1).reduce((s,p,i)=>s+distance(clean[i],p),0);if(length>1e-8){const end=now+length/speed*timeScale;legs.push({kind:'walk',stage,start:now,end,...(sourceRoute&&clean.length===points.length?{sourceRoute}:{points:clean})});now=end;}current=clean.at(-1);};
   walk(candidate.access);
   const platform=(schedule,index,direction)=>{const p=landing(schedule,index,direction);if(!p){valid=false;return null;}const streetPoint=world(p.station),entry=world(p.station.streetLift||p.station),topStreet={...entry,y:p.top},topLift={...p.lift,y:p.top};
    if(distance(current,streetPoint)<.05){if(p.station.accessPath)walk(p.station.accessPath.map(world),'station-access');walk([current,topStreet],'lift',8*worldScale);walk([current,topLift],'concourse');walk([current,p.lift],'lift',8*worldScale);walk([current,p.point],'platform');}
    else{const old=candidate.lastLanding;if(!old||distance(current,old.point)>.05){valid=false;return null;}walk([current,old.lift],'platform');walk([current,{...old.lift,y:p.top}],'lift',8*worldScale);walk([current,topStreet,topLift],'concourse');walk([current,p.lift],'lift',8*worldScale);walk([current,p.point],'platform');}
    return p;
   };
   for(const hop of candidate.hops){const s=hop.schedule,direction=Math.sign(hop.toIndex-hop.fromIndex),p=platform(s,hop.fromIndex,direction);if(!p||!valid)break;const stop=s.stops[hop.fromIndex],destination=s.stops[hop.toIndex],door=world(s.trackAt(stop.distance,direction)),boardingSeconds=distance(current,door)/walkingSpeed,ride=s.nextRide(stop.stationId,destination.stationId,now/timeScale,{boardingSeconds});if(!ride){valid=false;break;}
    const boardStart=(ride.boardAt-boardingSeconds)*timeScale;if(boardStart>now){legs.push({kind:'wait',stage:'platform-wait',start:now,end:boardStart,position:point(current)});now=boardStart;}
    const boardingStart=now;walk([current,door],'boarding');legs.push({kind:'ride',stage:'on-train',start:ride.boardAt*timeScale,end:ride.arrival*timeScale,lineId:s.line.id,slot:ride.slot,trainId:ride.trainId,fromStation:stop.stationId,toStation:destination.stationId,direction});rides.push({lineId:s.line.id,slot:ride.slot,direction,trainId:ride.trainId,fromStation:stop.stationId,toStation:destination.stationId,boardingStart,boardsAt:ride.boardAt*timeScale,departsAt:ride.departure*timeScale,arrivesAt:ride.arrival*timeScale});now=ride.arrival*timeScale;current=world(s.trackAt(destination.distance,direction));const end=landing(s,hop.toIndex,direction);if(!end){valid=false;break;}walk([current,end.point],'alighting');candidate.lastLanding=end;
   }
   const last=candidate.lastLanding;if(!valid||!last)continue;walk([current,last.lift],'platform');walk([current,{...last.lift,y:last.top}],'lift',8*worldScale);const ground=world(candidate.destination),entry=world(candidate.destination.streetLift||candidate.destination);walk([current,{...entry,y:last.top}],'concourse');walk([current,entry],'lift',8*worldScale);if(candidate.destination.accessPath)walk([...candidate.destination.accessPath].reverse().map(world),'station-access');walk(candidate.exit);
   if(valid&&distance(current,to)<.05&&(!best||now<best.arrivesAt))best={version:1,revision,layoutSignature:signature,worldScale,timeScale,startedAt:gameNow,arrivesAt:now,walkingSpeed,from:point(from),to:point(to),legs,rides};
  }if(best){const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}};freeze(best);}return best;
 }
 function boardings(plan){return plan.legs.flatMap((leg,i)=>leg.kind==='ride'?[{lineId:leg.lineId,slot:leg.slot,trainId:leg.trainId,direction:leg.direction,fromStation:leg.fromStation,toStation:leg.toStation,boardingStart:plan.legs[i-1]?.stage==='boarding'?plan.legs[i-1].start:leg.start,boardsAt:leg.start,arrivesAt:leg.end}]:[]);}
 function validate(plan){
  if(plan?.version!==1||plan.revision!==revision||plan.layoutSignature!==signature||plan.worldScale!==worldScale||plan.timeScale!==timeScale||!finite(plan.from)||!finite(plan.to)||!Array.isArray(plan.legs)||!plan.legs.length||plan.legs.length>256||!Number.isFinite(plan.startedAt)||!Number.isFinite(plan.arrivesAt)||plan.arrivesAt<plan.startedAt)throw Error('Invalid saved source metro itinerary');
  let end=plan.startedAt,current=plan.from;
  for(const leg of plan.legs){
   if(!Number.isFinite(leg.start)||!Number.isFinite(leg.end)||Math.abs(leg.start-end)>.01||leg.end<leg.start)throw Error('Invalid metro itinerary clock');
   let first,last;
   if(leg.kind==='ride'){
    const s=byLine.get(leg.lineId);if(!s||!Number.isInteger(leg.slot)||!s.slots.includes(leg.slot)||leg.end-leg.start>s.cycle*timeScale)throw Error('Invalid saved metro service');
    const start=s.state(leg.start/timeScale,leg.slot),arrival=s.state((leg.end+.0001)/timeScale,leg.slot);
    if(start.id!==leg.trainId||!start.dwelling||start.stationId!==leg.fromStation||!arrival.dwelling||arrival.stationId!==leg.toStation||start.direction!==leg.direction)throw Error('Saved metro itinerary no longer matches its physical train');
    first=world(start);last=world(arrival);
   }else if(leg.kind==='walk'){
    if(!['street','station-access','lift','concourse','platform','boarding','alighting'].includes(leg.stage)||leg.sourceRoute&&leg.stage!=='street')throw Error('Invalid metro walking leg');const data=walkData(leg);first=data.at(0);last=data.at(data.count-1);
   }else if(leg.kind==='wait'&&finite(leg.position)){first=last=leg.position;}
   else throw Error('Invalid metro itinerary leg');
   if(distance(current,first)>.05)throw Error('Discontinuous saved metro itinerary');current=last;end=leg.end;
  }
  if(Math.abs(end-plan.arrivesAt)>.01||distance(current,plan.to)>.05)throw Error('Invalid metro arrival clock or door');return true;
 }
 function sample(plan,gameNow){
  if(!Number.isFinite(gameNow))throw Error('Invalid metro sample clock');
  const at=Math.max(plan.startedAt,Math.min(plan.arrivesAt,gameNow)),index=at>=plan.arrivesAt?plan.legs.length-1:Math.max(0,plan.legs.findIndex(l=>at<l.end)),leg=plan.legs[index];
  if(leg.kind==='ride'){const pose=byLine.get(leg.lineId).state(at/timeScale,leg.slot);return{...world(pose),heading:pose.heading,onTrain:true,trainId:pose.id,lineId:leg.lineId,stage:leg.stage,legIndex:index};}
  if(leg.kind==='wait')return{...leg.position,heading:0,onTrain:false,stage:leg.stage,legIndex:index};
  const data=walkData(leg),fraction=Math.max(0,Math.min(1,(at-leg.start)/Math.max(.000001,leg.end-leg.start))),length=data.total*fraction;if(data.count===1)return{...data.at(0),heading:0,onTrain:false,stage:leg.stage,legIndex:index};let low=1,high=data.count-1;while(low<high){const mid=(low+high)>>1;if(data.lengths[mid]>=length)high=mid;else low=mid+1;}const a=data.at(low-1),b=data.at(low),d=data.lengths[low]-data.lengths[low-1],u=d?Math.max(0,Math.min(1,(length-data.lengths[low-1])/d)):0;return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,heading:Math.atan2(b.x-a.x,b.z-a.z),onTrain:false,stage:leg.stage,legIndex:index};
 }
 function exitPlan(stationId,lineId,direction,gameNow,{walkingSpeed=2.5}={}){const s=byLine.get(lineId),index=s?.stops.findIndex(p=>p.stationId===stationId),p=s&&index>=0?landing(s,index,direction):null;if(!p||!Number.isFinite(gameNow)||!Number.isFinite(walkingSpeed)||walkingSpeed<=0)return null;const legs=[],from=point(p.point);let now=gameNow,current=from;const walk=(to,stage,speed=walkingSpeed)=>{const length=distance(current,to);if(length>1e-8){const end=now+length/speed*timeScale;legs.push({kind:'walk',stage,start:now,end,points:[current,point(to)]});now=end;current=point(to);}};walk(p.lift,'platform');walk({...p.lift,y:p.top},'lift',8*worldScale);const ground=world(p.station),entry=world(p.station.streetLift||p.station);walk({...entry,y:p.top},'concourse');walk(entry,'lift',8*worldScale);if(p.station.accessPath)for(const point of [...p.station.accessPath].reverse())walk(world(point),'station-access');return{version:1,revision,layoutSignature:signature,worldScale,timeScale,startedAt:gameNow,arrivesAt:now,walkingSpeed,from,to:ground,legs,rides:[]};}
 // The same fixed spatial route is considered on each fresh departure.
 // One service headway plus one dwell per ride bounds the variation in wait
 // and remaining dwell. This is a commute estimate, never a saved itinerary.
 function commuteUpperBound(plan){
  validate(plan);return plan.arrivesAt-plan.startedAt+plan.legs.filter(l=>l.kind==='ride').reduce((sum,l)=>{const schedule=byLine.get(l.lineId);return sum+(schedule.headway+schedule.dwell+1)*timeScale;},0);
 }
 // Every eligible ride must walk to one of these street entrances and walk
 // out at another. Straight-line access alone is a conservative lower bound;
 // train travel, lifts, transfers and waiting only add time. Never a route.
 function minimumAccessSeconds(from,to,{walkingSpeed=2.5}={}){if(!finite(from)||!finite(to)||!(walkingSpeed>0))return Infinity;const starts=[...stations].sort((a,b)=>distance(from,world(a))-distance(from,world(b))).slice(0,3),ends=[...stations].sort((a,b)=>distance(to,world(a))-distance(to,world(b))).slice(0,3);let bound=Infinity;for(const a of starts)for(const b of ends)if(a.id!==b.id)bound=Math.min(bound,(distance(from,world(a))+distance(to,world(b)))/walkingSpeed);return bound;}
 return{maximumMovementSpeed:Math.max(8*worldScale,...schedules.map(s=>s.speed*worldScale)),plan,validate,sample,commuteUpperBound,streetCacheStats:()=>({entries:streetCache.size,points:streetCachePoints,hits:streetCacheHits}),minimumAccessSeconds,exitPlan,boardings,revision,timeScale,layoutSignature:signature,stations,stationComponents:navigation=>new Set(stations.flatMap(s=>navigation.anchors(s,'walk',{verifiedOnly:true}).map(n=>n.component)))};
}
