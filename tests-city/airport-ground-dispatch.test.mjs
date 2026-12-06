import test from 'node:test';import assert from 'node:assert/strict';
import {GATE_TURNAROUND_VERSION,prioritizeGroundDeparture,priorityArrivalConflict,airportPlanningTurn,holdAirportDeparture,resumeAirportDeparture,holdAirportArrival} from '../worker/airport-ground-dispatch.mjs';
import {visitorRunwayTiming,visitorStands,visitorAircraftPose} from '../worker/visitor-aviation.mjs';
const departureWindow=f=>f.motionVersion>=1||f.departureTaxiWaitSeconds!=null?visitorRunwayTiming(f,true).ground.map(t=>f.outboundAt+t):[f.outboundAt,f.outboundAt+460];
const now=100000,stand=visitorStands('city')[0];
const plane=id=>({id,airportId:'city',sector:'west',direction:1,standId:stand.id,arrivalStand:stand,inboundAt:now-30000,parkedAt:now-20000,outboundAt:now+10*86400,exitAt:now+10*86400+1080});

test('a ready loaded ground aircraft is not held for days by unstarted future bookings',()=>{
 const s={simulationAgeSeconds:now},f=plane('READY'),future=Array.from({length:20},(_,i)=>({...plane('FUTURE-'+i),inboundAt:now+300+i*500,parkedAt:now+1320+i*500}));
 const before=visitorAircraftPose(now,f);assert.equal(prioritizeGroundDeparture(s,f,future,now-1000),true);
 assert.ok(f.outboundAt>now&&f.outboundAt<now+10800);assert.deepEqual(visitorAircraftPose(now,f),before);assert.equal(visitorAircraftPose(f.outboundAt+1,f).phase,'taxi-out');
 assert.equal(prioritizeGroundDeparture(s,f,future,now-1000),false,'the issued clearance is durable, not replanned every sample');
});

test('ground priority is budgeted to two clearances per airport/sample and protects an active approach',()=>{
 const s={simulationAgeSeconds:now},active={...plane('ACTIVE'),inboundAt:now-200,parkedAt:now+820,outboundAt:null,exitAt:null},all=Array.from({length:5},(_,i)=>({...plane('GROUND-'+i),arrivalStand:visitorStands('city')[i],standId:visitorStands('city')[i].id}));
 assert.equal(prioritizeGroundDeparture(s,all[0],[active,...all.slice(1)],now-100),true);assert.equal(all[0].outboundAt,now+120);assert.ok(departureWindow(all[0])[0]>=active.parkedAt+120);
 assert.equal(prioritizeGroundDeparture(s,all[1],[active,all[0],...all.slice(2)],now-100),true);assert.notEqual(departureWindow(all[0])[0],departureWindow(all[1])[0]);
 assert.equal(prioritizeGroundDeparture(s,all[2],[active,...all.filter(f=>f!==all[2])],now-100),false);
 s.simulationAgeSeconds+=120;assert.equal(prioritizeGroundDeparture(s,all[2],[active,...all.filter(f=>f!==all[2])],now-100),true);
});

test('a future approach rechecks a newly protected departure before touchdown, while a landed plane keeps taxiing',()=>{
 const s={simulationAgeSeconds:now},ground=plane('GROUND');assert.ok(prioritizeGroundDeparture(s,ground,[],now-100));
 const arrival={...plane('ARRIVAL'),inboundAt:ground.outboundAt+300,parkedAt:ground.outboundAt+1320,outboundAt:null,exitAt:null};
 assert.equal(priorityArrivalConflict(arrival,[ground],arrival.inboundAt),true);
 arrival.touchdownAt=arrival.inboundAt+520;assert.equal(priorityArrivalConflict(arrival,[ground],arrival.touchdownAt),false);
});

test('ground priority preserves an ordinary accepted future departure, including slots beyond one hour',()=>{
 for(const gap of [2260,10000]){
  const s={simulationAgeSeconds:now},a=plane('PRIORITY'),b={...plane('ORDINARY'),outboundAt:now+gap,exitAt:now+gap+1080};
  assert.ok(prioritizeGroundDeparture(s,a,[b],now-1000));
  const first=departureWindow(a),second=departureWindow(b);
  assert.ok(first[1]+120<=second[0]||second[1]+120<=first[0],'accepted ordinary and priority runway windows remain disjoint');
 }
});

test('an empty aircraft requests priority by thirty game-minutes after parking despite a distant booked departure',async()=>{
 const {emptyAircraftDeadline}=await import('../worker/airport-ground-dispatch.mjs');
 const f=plane('EMPTY-DEADLINE');f.touchdownAt=now-7200;f.parkedAt=now-1800;
 assert.equal(emptyAircraftDeadline(f),now);const s={simulationAgeSeconds:now};assert.ok(prioritizeGroundDeparture(s,f,[],emptyAircraftDeadline(f)));assert.ok(f.outboundAt<=now+3600);
});

test('a large old-flight planning queue rotates fairly across 30-minute game steps and a cold restore',()=>{
 let s={simulationAgeSeconds:now};const waiting=Array.from({length:12},(_,i)=>plane('QUEUED-'+i)),visited=new Set();
 for(let sample=0;sample<8;sample++){
  let grants=0;
  for(const f of waiting)if(airportPlanningTurn(s,f)){grants++;visited.add(f.id);assert.equal(airportPlanningTurn(s,f),true,'one accepted reservation can finish its own stand trials');}
  assert.ok(grants<=2,'all prior tours share two searches per airport, rather than two per tour');
  s.simulationAgeSeconds+=1800;if(sample===2)s=structuredClone(s);
 }
 assert.equal(visited.size,waiting.length,'the oldest two flights cannot monopolize every sample');
});

test('weather departure holds retain the exact occupied stand, then reopen with bounded physical takeoffs',()=>{
 const s={simulationAgeSeconds:now},planes=Array.from({length:6},(_,i)=>({...plane('WEATHER-'+i),arrivalStand:visitorStands('city')[i],standId:visitorStands('city')[i].id}));
 const poses=planes.map(f=>visitorAircraftPose(now,f));
 for(const f of planes){holdAirportDeparture(f,now);assert.equal(f.outboundAt,null);assert.equal(f.exitAt,null);}
 for(let sample=0;sample<3;sample++){
  const granted=planes.filter(f=>resumeAirportDeparture(s,f,planes.filter(other=>other!==f),now-1));assert.equal(granted.length,2);
  for(const f of planes){const pose=visitorAircraftPose(now,f),original=poses[planes.indexOf(f)];assert.deepEqual({x:pose.x,y:pose.y,z:pose.z},{x:original.x,y:original.y,z:original.z});}
  s.simulationAgeSeconds+=1800;
 }
 assert.ok(planes.every(f=>!f.departureHold&&Number.isFinite(f.outboundAt)&&f.exitAt>f.outboundAt));
});

test('an abandoned planning attempt cannot block the dispatch queue forever',()=>{
 const s={simulationAgeSeconds:now},planes=Array.from({length:5},(_,i)=>plane('ABANDON-'+i));for(const f of planes)airportPlanningTurn(s,f);
 s.simulationAgeSeconds+=1800;assert.equal(airportPlanningTurn(s,planes[4]),false);
 s.simulationAgeSeconds+=3601;assert.equal(airportPlanningTurn(s,planes[4]),true);
});

test('a queued arrival keeps a real holding pose without reserving a runway or pretending to land',()=>{
 const s={simulationAgeSeconds:now},f={...plane('HELD-ARRIVAL'),parkedAt:now+3000,inboundAt:now-100,landed:false};
 const position=visitorAircraftPose(now,f);holdAirportArrival(f,now,position,'weather');
 assert.equal(f.outboundAt,null);assert.equal(f.arrivalHold.reason,'weather');assert.equal(visitorAircraftPose(now,f).phase,'holding');
 assert.deepEqual({x:visitorAircraftPose(now,f).x,y:visitorAircraftPose(now,f).y,z:visitorAircraftPose(now,f).z},{x:position.x,y:position.y,z:position.z});
 s.simulationAgeSeconds+=1800;holdAirportArrival(f,s.simulationAgeSeconds);assert.ok(f.inboundAt>s.simulationAgeSeconds);assert.equal(visitorAircraftPose(s.simulationAgeSeconds,f).phase,'holding');
});

test('a saved two-hour clearance is shortened at the new deadline even with less than an hour until its old departure',async()=>{
 const {emptyAircraftDeadline}=await import('../worker/airport-ground-dispatch.mjs');
 const f={...plane('OLD-TWO-HOUR'),parkedAt:now-1800,touchdownAt:now-12000,outboundAt:now+2400,exitAt:now+3480,groundDeparturePriorityAt:now-3600};
 assert.equal(emptyAircraftDeadline(f),now);const before=visitorAircraftPose(now,f);assert.equal(prioritizeGroundDeparture({simulationAgeSeconds:now},f,[],now),true);
 assert.ok(f.outboundAt>=now+120&&f.outboundAt<now+2400,'the next safe runway gap replaces the old two-hour clearance');assert.equal(f.groundDeparturePriorityVersion,GATE_TURNAROUND_VERSION);assert.deepEqual(visitorAircraftPose(now,f),before);
});

test('a busy runway holds a departing aircraft on the taxiway after the exact gate deadline, keeping runway windows disjoint',async()=>{
 const {planGateDeparture}=await import('../worker/airport-ground-dispatch.mjs');const {visitorRunwayTiming,visitorStandReleaseSeconds}=await import('../worker/visitor-aviation.mjs');
 const f={...plane('GATE-30'),motionVersion:2,parkedAt:now-1800,outboundAt:null,exitAt:null},base=visitorRunwayTiming({...f,departureTaxiWaitSeconds:0},true);
 const other={...plane('RUNWAY-BUSY'),motionVersion:2,outboundAt:now+base.runwayEnter-visitorRunwayTiming({...f},true).runwayEnter,exitAt:now+20000};
 const slot=planGateDeparture(f,now,[other]);assert.ok(slot>now);assert.equal(f.outboundAt,now);assert.ok(f.departureTaxiWaitSeconds>0);assert.ok(f.standReleasedAt<f.outboundAt+visitorRunwayTiming(f,true).runwayEnter);
 const release=visitorStandReleaseSeconds(f),a=visitorAircraftPose(now+release+1,f),b=visitorAircraftPose(now+release+Math.min(60,f.departureTaxiWaitSeconds/2),f);
 assert.equal(a.phase,'taxi-out');assert.ok(Math.hypot(a.x-stand.x,a.z-stand.z)>5);assert.deepEqual({x:a.x,y:a.y,z:a.z},{x:b.x,y:b.y,z:b.z});
 const actual=visitorRunwayTiming(f,true).ground.map(t=>now+t),occupied=visitorRunwayTiming(other,true).ground.map(t=>other.outboundAt+t);assert.ok(actual[0]>=occupied[1]+60||occupied[0]>=actual[1]+60);
});

test('an ongoing stream of holding arrivals cannot starve overdue ground departures after restoration',()=>{
 let s={simulationAgeSeconds:now};const departures=Array.from({length:6},(_,i)=>({...plane('OLD-GATE-'+i),outboundAt:null,exitAt:null,departureHold:{since:now-86400,reason:'weather'}})),cleared=new Set();
 for(let sample=0;sample<5;sample++){
  for(let i=0;i<2;i++)airportPlanningTurn(s,{...plane('APPROACH-'+sample+'-'+i),arrivalHold:{since:s.simulationAgeSeconds},parkedAt:s.simulationAgeSeconds+1000});
  for(const f of departures)if(!cleared.has(f.id)&&resumeAirportDeparture(s,f,departures.filter(other=>other!==f),now-1))cleared.add(f.id);
  if(sample===1)s=structuredClone(s);s.simulationAgeSeconds+=900;
 }
 assert.equal(cleared.size,departures.length,'old stand occupants get their turns ahead of newly appended arrivals');
});

test('a saved priority-v3 runway wait is repaired into taxiway waiting without changing its occupied stand',()=>{
 const s={simulationAgeSeconds:now},f={...plane('LEGACY-PRIORITY'),motionVersion:2,parkedAt:now-1800,groundDeparturePriorityAt:now-86400,groundDeparturePriorityVersion:3,gateTurnaroundVersion:3};
 const before=visitorAircraftPose(now,f);assert.equal(prioritizeGroundDeparture(s,f,[],now),true);
 assert.equal(f.outboundAt,now+120);assert.equal(f.gateTurnaroundVersion,GATE_TURNAROUND_VERSION);assert.deepEqual(visitorAircraftPose(now,f),before);
 const deadline=f.outboundAt;assert.equal(prioritizeGroundDeparture(s,f,[],now),false);assert.equal(f.outboundAt,deadline,'the repaired taxi start cannot slide on repeated samples');
});
