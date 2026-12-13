import{createMetroSchedule,sampleMetroPolyline}from'./liberty-metro.mjs';
import{metroLayoutSignature}from'./liberty-metro-layout.mjs';
import{LIBERTY_GAME_SECONDS_PER_REAL_SECOND}from'./liberty-clock.mjs';
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),point=p=>({x:p.x,y:p.y,z:p.z});
/** Durable physical itinerary, shared by canonical movement and presentation.
 * Times are game seconds; rolling-stock schedules use the same real seconds.
 * No resident, fare, brain or world clock is owned here. */
export function createLibertyMetroItineraryPlanner({services,worldScale=1,timeScale=LIBERTY_GAME_SECONDS_PER_REAL_SECOND,revision,routeWalk,stationAllowed=()=>false}){
 if(!/^[a-f0-9]{16,64}$/.test(revision)||!Number.isFinite(worldScale)||worldScale<=0||!Number.isFinite(timeScale)||timeScale<=0||typeof routeWalk!=='function')throw Error('Invalid metro itinerary context');
 const signature=metroLayoutSignature(services.metro),schedules=services.metro.lines.map(l=>createMetroSchedule(l)),byLine=new Map(schedules.map(s=>[s.line.id,s])),stations=services.metro.stations.filter(s=>stationAllowed(s.id)),byStation=new Map(stations.map(s=>[s.id,s]));
 const world=p=>({x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale});
 function landing(schedule,index,direction){const stop=schedule.stops[index],station=byStation.get(stop.stationId);if(!station)return null;const center=sampleMetroPolyline(schedule.path,stop.distance),side=Math.sign(schedule.offsetAt(stop.distance,direction)||direction),expected=sampleMetroPolyline(schedule.path,stop.distance,side*6),match=station.landings?.find(p=>p.lineId===schedule.line.id&&(p.side===side||Math.hypot(p.x-expected.x,p.z-expected.z)<.2));return match?{point:world({...expected,y:center.y-.075}),lift:world(match),station,top:(Math.max(...station.landings.map(p=>p.y+.075))+4.2)*worldScale}:null;}
 function street(a,b){const path=routeWalk(a,b);if(!Array.isArray(path)||!path.length||path.length>50000||path.some(p=>!finite(p))||distance(path[0],a)>.05||distance(path.at(-1),b)>.05)return null;return path.map(point);}
 const edges=new Map();for(const schedule of schedules)for(let i=0;i<schedule.stops.length;i++){const from=schedule.stops[i];if(!byStation.has(from.stationId))continue;const list=edges.get(from.stationId)||[];for(let j=0;j<schedule.stops.length;j++)if(i!==j&&byStation.has(schedule.stops[j].stationId)&&landing(schedule,i,Math.sign(j-i))&&landing(schedule,j,Math.sign(j-i)))list.push({schedule,fromIndex:i,toIndex:j,to:schedule.stops[j].stationId,cost:Math.abs(schedule.stops[j].distance-from.distance)/schedule.speed+schedule.dwell+schedule.headway/2});edges.set(from.stationId,list);}
 function plan(from,to,gameNow,{walkingSpeed=2.5}={}){
  if(!finite(from)||!finite(to)||!Number.isFinite(gameNow)||!Number.isFinite(walkingSpeed)||walkingSpeed<=0)return null;
  const starts=[...stations].sort((a,b)=>distance(from,world(a))-distance(from,world(b))).slice(0,3),ends=[...stations].sort((a,b)=>distance(to,world(a))-distance(to,world(b))).slice(0,3),possibilities=[];
  for(const origin of starts){const access=street(from,world(origin));if(!access)continue;const costs=new Map([[origin.id,0]]),previous=new Map(),done=new Set();
   while(true){const next=[...costs].filter(([id])=>!done.has(id)).sort((a,b)=>a[1]-b[1])[0];if(!next)break;done.add(next[0]);for(const edge of edges.get(next[0])||[]){const c=next[1]+edge.cost;if(c<(costs.get(edge.to)??Infinity)){costs.set(edge.to,c);previous.set(edge.to,{from:next[0],edge});}}}
   for(const destination of ends){if(origin.id===destination.id||!costs.has(destination.id))continue;const exit=street(world(destination),to);if(!exit)continue;const hops=[];let at=destination.id;while(at!==origin.id){const step=previous.get(at);if(!step)break;hops.unshift(step.edge);at=step.from;}if(at===origin.id)possibilities.push({origin,destination,access,exit,hops});}
  }
  let best=null;
  for(const candidate of possibilities){const legs=[],rides=[];let now=gameNow,current=point(from),valid=true;
   const walk=(points,stage='street',speed=walkingSpeed)=>{const clean=points.filter((p,i)=>!i||distance(p,points[i-1])>1e-8).map(point);if(!clean.length||distance(current,clean[0])>.05){valid=false;return;}const length=clean.slice(1).reduce((s,p,i)=>s+distance(clean[i],p),0);if(length>1e-8){const end=now+length/speed*timeScale;legs.push({kind:'walk',stage,start:now,end,points:clean});now=end;}current=clean.at(-1);};
   walk(candidate.access);
   const platform=(schedule,index,direction)=>{const p=landing(schedule,index,direction);if(!p){valid=false;return null;}const streetPoint=world(p.station),topStreet={...streetPoint,y:p.top},topLift={...p.lift,y:p.top};
    if(distance(current,streetPoint)<.05){walk([current,topStreet],'lift',8*worldScale);walk([current,topLift],'concourse');walk([current,p.lift],'lift',8*worldScale);walk([current,p.point],'platform');}
    else{const old=candidate.lastLanding;if(!old||distance(current,old.point)>.05){valid=false;return null;}walk([current,old.lift],'platform');walk([current,{...old.lift,y:p.top}],'lift',8*worldScale);walk([current,topStreet,topLift],'concourse');walk([current,p.lift],'lift',8*worldScale);walk([current,p.point],'platform');}
    return p;
   };
   for(const hop of candidate.hops){const s=hop.schedule,direction=Math.sign(hop.toIndex-hop.fromIndex),p=platform(s,hop.fromIndex,direction);if(!p||!valid)break;const stop=s.stops[hop.fromIndex],destination=s.stops[hop.toIndex],door=world(s.trackAt(stop.distance,direction)),boardingSeconds=distance(current,door)/walkingSpeed,ride=s.nextRide(stop.stationId,destination.stationId,now/timeScale,{boardingSeconds});if(!ride){valid=false;break;}
    const boardStart=(ride.boardAt-boardingSeconds)*timeScale;if(boardStart>now){legs.push({kind:'wait',stage:'platform-wait',start:now,end:boardStart,position:point(current)});now=boardStart;}
    const boardingStart=now;walk([current,door],'boarding');legs.push({kind:'ride',stage:'on-train',start:ride.boardAt*timeScale,end:ride.arrival*timeScale,lineId:s.line.id,slot:ride.slot,trainId:ride.trainId,fromStation:stop.stationId,toStation:destination.stationId,direction});rides.push({lineId:s.line.id,slot:ride.slot,direction,trainId:ride.trainId,fromStation:stop.stationId,toStation:destination.stationId,boardingStart,boardsAt:ride.boardAt*timeScale,departsAt:ride.departure*timeScale,arrivesAt:ride.arrival*timeScale});now=ride.arrival*timeScale;current=world(s.trackAt(destination.distance,direction));const end=landing(s,hop.toIndex,direction);if(!end){valid=false;break;}walk([current,end.point],'alighting');candidate.lastLanding=end;
   }
   const last=candidate.lastLanding;if(!valid||!last)continue;walk([current,last.lift],'platform');walk([current,{...last.lift,y:last.top}],'lift',8*worldScale);const ground=world(candidate.destination);walk([current,{...ground,y:last.top}],'concourse');walk([current,ground],'lift',8*worldScale);walk(candidate.exit);
   if(valid&&distance(current,to)<.05&&(!best||now<best.arrivesAt))best={version:1,revision,layoutSignature:signature,worldScale,timeScale,startedAt:gameNow,arrivesAt:now,walkingSpeed,from:point(from),to:point(to),legs,rides};
  }return best;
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
    if(!['street','lift','concourse','platform','boarding','alighting'].includes(leg.stage)||!Array.isArray(leg.points)||!leg.points.length||leg.points.length>50000||leg.points.some(p=>!finite(p)))throw Error('Invalid metro walking leg');first=leg.points[0];last=leg.points.at(-1);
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
  const total=leg.points.slice(1).reduce((s,p,i)=>s+distance(leg.points[i],p),0),fraction=Math.max(0,Math.min(1,(at-leg.start)/Math.max(.000001,leg.end-leg.start)));let length=total*fraction;
  for(let i=1;i<leg.points.length;i++){const a=leg.points[i-1],b=leg.points[i],d=distance(a,b);if(length<=d||i===leg.points.length-1){const u=d?Math.min(1,length/d):0;return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,heading:Math.atan2(b.x-a.x,b.z-a.z),onTrain:false,stage:leg.stage,legIndex:index};}length-=d;}return{...leg.points[0],heading:0,onTrain:false,stage:leg.stage,legIndex:index};
 }
 function exitPlan(stationId,lineId,direction,gameNow,{walkingSpeed=2.5}={}){const s=byLine.get(lineId),index=s?.stops.findIndex(p=>p.stationId===stationId),p=s&&index>=0?landing(s,index,direction):null;if(!p||!Number.isFinite(gameNow)||!Number.isFinite(walkingSpeed)||walkingSpeed<=0)return null;const legs=[],from=point(p.point);let now=gameNow,current=from;const walk=(to,stage,speed=walkingSpeed)=>{const length=distance(current,to);if(length>1e-8){const end=now+length/speed*timeScale;legs.push({kind:'walk',stage,start:now,end,points:[current,point(to)]});now=end;current=point(to);}};walk(p.lift,'platform');walk({...p.lift,y:p.top},'lift',8*worldScale);const ground=world(p.station);walk({...ground,y:p.top},'concourse');walk(ground,'lift',8*worldScale);return{version:1,revision,layoutSignature:signature,worldScale,timeScale,startedAt:gameNow,arrivesAt:now,walkingSpeed,from,to:ground,legs,rides:[]};}
 return{plan,validate,sample,exitPlan,boardings,revision,timeScale,layoutSignature:signature,stations,stationComponents:navigation=>new Set(stations.flatMap(s=>navigation.anchors(s,'walk',{verifiedOnly:true}).map(n=>n.component)))};
}
