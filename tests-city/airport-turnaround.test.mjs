import test from 'node:test';
import assert from 'node:assert/strict';
import {createCityVisitors} from '../worker/city-visitors.mjs';
import {AIRPORT} from '../worker/city-map.mjs';
import {visitorAircraftPose,visitorStairsClearAt,visitorStandReleaseAt,visitorDepartureCompleteAt} from '../worker/visitor-aviation.mjs';

function fixture(){
 let state={simulationAgeSeconds:0,timeScale:120,flies:[],businesses:{},treasury:{cash:2000},centralBank:{priceLevel:1},weather:{condition:'clear',precipitation:0,wind:0},totalTransactions:0};let system;
 const rebuild=()=>{system=createCityVisitors({world:()=>state,createVisitor:(_name,index)=>({brain:{id:'TURNAROUND-BRAIN-'+index},ageYears:30,traits:{thrift:.8}})});system.init();state.cityVisitors.nextArrivalAt=Infinity;state.cityVisitors.club.nextAt=Infinity;};rebuild();
 return {get state(){return state;},get system(){return system;},tick(at){const dt=at-state.simulationAgeSeconds;assert.ok(dt>=0);state.simulationAgeSeconds=at;system.tick(dt,{hour:Math.floor(at/3600)%24});},restore(){state=structuredClone(state);rebuild();}};
}

test('empty rotating aircraft across all four terminals leave after stairs clear without waiting for a ten-seat boarding manifest',()=>{
 const t=fixture();for(let i=0;i<4;i++)assert.equal(t.system.queueAircraft(10,'city'),true);
 const flights=t.state.cityVisitors.airportTraffic.flights;
 assert.deepEqual(new Set(flights.map(f=>f.terminalId)),new Set(['T1','T2','T3','T4']));
 for(const f of flights){
  assert.equal(f.passengerIds.length,0);assert.equal(f.arrivalPassengerIds.length,10);
  assert.ok(f.outboundAt>=visitorStairsClearAt(f,10),'the aircraft cannot move while its arriving people use the stairs');
  assert.equal(f.outboundAt-f.parkedAt,1800,'empty aircraft start taxi-out exactly thirty minutes after parking');
  assert.ok(visitorAircraftPose(f.outboundAt+120,f).phase==='taxi-out');
  assert.equal(visitorAircraftPose(f.exitAt,f),null);assert.ok(visitorStandReleaseAt(f)<f.exitAt);
 }
 const ids=t.state.cityVisitors.visitors.map(p=>[p.id,p.brain.id,p.money,p.savings]);
 t.restore();assert.deepEqual(t.state.cityVisitors.visitors.map(p=>[p.id,p.brain.id,p.money,p.savings]),ids);
 for(const f of t.state.cityVisitors.airportTraffic.flights)assert.ok(f.outboundAt-f.parkedAt<=1800);
});

test('a saved empty plane with an obsolete day-long timer obtains a real near-term departure without jumping off its stand',()=>{
 const t=fixture();assert.equal(t.system.queueAircraft(0,'city'),true);let f=t.state.cityVisitors.airportTraffic.flights[0];
 f.outboundAt=f.parkedAt+86400;f.exitAt=f.outboundAt+4000;f.expectedStandReleaseAt=f.standReleasedAt=f.outboundAt+1000;delete f.turnaroundVersion;delete f.gateTurnaroundVersion;
 const at=f.parkedAt+600;t.state.simulationAgeSeconds=at;t.restore();f=t.state.cityVisitors.airportTraffic.flights[0];
 const before=visitorAircraftPose(at,f);t.tick(at);const after=visitorAircraftPose(at,f);
 assert.deepEqual(after,before);assert.equal(after.phase,'parked');assert.ok(f.outboundAt>at&&f.outboundAt-at<3600);
 assert.equal(f.turnaroundVersion,1);assert.ok(f.expectedStandReleaseAt<f.parkedAt+3600);
 const booked=f.outboundAt;t.tick(booked+120);assert.equal(visitorAircraftPose(t.state.simulationAgeSeconds,f).phase,'taxi-out');
 t.tick(f.exitAt);assert.equal(t.state.cityVisitors.airportTraffic.departed,1);assert.equal(t.state.cityVisitors.airportTraffic.flights.length,0);
});

test('a storm parks rather than repeatedly rescheduling an empty aircraft, and reopening resumes its real departure',()=>{
 const t=fixture();assert.equal(t.system.queueAircraft(0,'city'),true);let f=t.state.cityVisitors.airportTraffic.flights[0];
 t.tick(f.parkedAt+1);const id=f.id,position=visitorAircraftPose(t.state.simulationAgeSeconds,f),planned=f.outboundAt;
 t.state.weather.condition='thunderstorm';t.tick(planned+1);
 assert.equal(f.departureHold.reason,'weather');assert.equal(f.outboundAt,null);
 for(let n=0;n<5;n++){t.tick(t.state.simulationAgeSeconds+1800);assert.equal(f.outboundAt,null);assert.equal(visitorAircraftPose(t.state.simulationAgeSeconds,f).phase,'parked');}
 t.restore();f=t.state.cityVisitors.airportTraffic.flights.find(p=>p.id===id);assert.ok(f.departureHold);
 const held=visitorAircraftPose(t.state.simulationAgeSeconds,f);assert.deepEqual({x:held.x,y:held.y,z:held.z},{x:position.x,y:position.y,z:position.z});
 t.state.weather.condition='clear';t.tick(t.state.simulationAgeSeconds+1800);assert.equal(f.departureHold,undefined);assert.ok(f.outboundAt>t.state.simulationAgeSeconds);
 t.tick(f.outboundAt+120);assert.equal(visitorAircraftPose(t.state.simulationAgeSeconds,f).phase,'taxi-out');t.tick(f.exitAt+1);assert.equal(t.state.cityVisitors.airportTraffic.flights.some(p=>p.id===id),false);
});

test('one returning guest checks in before its return ferry arrives while empty equipment rotates without waiting',()=>{
 const t=fixture(),guest=t.system.spawnVisitor({budget:2000,staySeconds:999999});
 Object.assign(guest,{visitorPhase:'airport-wait',currentLocationId:'airport',targetLocationId:'airport',x:AIRPORT.gate.x,y:1.1,z:AIRPORT.gate.z,traveling:false,indoors:false,airportQueuedAt:0,departAt:0});
 assert.equal(t.system.queueAircraft(0,'city'),true);let f=t.state.cityVisitors.airportTraffic.flights[0];
 t.tick(f.parkedAt+1);const empty=f;f=t.state.cityVisitors.airportTraffic.flights.find(p=>p.passengerIds?.includes(guest.id));assert.ok(f);assert.notEqual(f.id,empty.id);assert.equal(empty.passengerIds.length,0);assert.equal(f.preboarding,true);assert.equal(guest.airportFlightId,f.id);
 assert.ok(f.outboundAt>=visitorDepartureCompleteAt(f,1));
 assert.ok(f.boardAt<visitorDepartureCompleteAt(f,10),'unbooked seats add no stagger/check-in wait');
 const flightId=f.id,boardingStartedAt=f.boardingStartedAt,outboundAt=f.outboundAt,guestIdentity=[guest.id,guest.brain.id,guest.money,guest.savings];
 t.restore();f=t.state.cityVisitors.airportTraffic.flights.find(p=>p.id===flightId);const restored=t.state.cityVisitors.visitors.find(p=>p.id===guest.id);
 assert.deepEqual([restored.id,restored.brain.id,restored.money,restored.savings],guestIdentity);
 assert.equal(f.boardingStartedAt,boardingStartedAt);assert.equal(f.outboundAt,outboundAt);
 t.tick(f.boardAt+1);assert.equal(restored.onPlane,true);t.tick(f.exitAt+1);assert.equal(restored.departed,true);assert.equal(t.state.cityVisitors.totalDepartures,1);
});

test('a saved airborne return ferry lands at an empty stand instead of waiting for a future check-in',async()=>{
 const {holdAirportArrival}=await import('../worker/airport-ground-dispatch.mjs');
 const t=fixture(),guest=t.system.spawnVisitor({budget:2000,staySeconds:999999});
 assert.equal(t.system.queueAircraft(0,'city'),true);const f=t.state.cityVisitors.airportTraffic.flights[0];
 Object.assign(guest,{visitorPhase:'boarding',airportFlightId:f.id,currentLocationId:'airport',x:AIRPORT.gate.x,y:1.1,z:AIRPORT.gate.z,traveling:false,indoors:false,onPlane:false});
 Object.assign(f,{preboarding:true,passengerIds:[guest.id],boardingStartedAt:8*3600,departurePathVersion:2});
 holdAirportArrival(f,0,{x:-1100,y:280,z:-640},'weather');
 const identity=[guest.id,guest.brain.id,guest.money],checkin=f.boardingStartedAt;
 t.tick(0);
 assert.equal(f.arrivalHold,undefined);assert.ok(f.inboundAt<=3600);assert.ok(f.outboundAt<checkin);assert.ok(f.outboundAt-f.parkedAt<=1920,'the thirty-minute gate deadline only yields to the next safe runway gap');
 assert.equal(f.boardingStartedAt,checkin);assert.deepEqual([guest.id,guest.brain.id,guest.money],identity);
 const exitAt=f.exitAt;t.tick(exitAt+1);
 assert.ok(!t.state.cityVisitors.airportTraffic.flights.some(p=>p.id===f.id),'departed empty equipment frees its stand even before a late check-in begins');
 assert.equal(guest.departed,false);assert.equal(guest.onPlane,false);assert.deepEqual([guest.id,guest.brain.id,guest.money],identity);
});

test('a partially boarded plane leaves at the thirty-minute gate deadline while late guests keep their identity and replacement trip',()=>{
 const t=fixture(),boarded=t.system.spawnVisitor({budget:2000,staySeconds:999999}),late=t.system.spawnVisitor({budget:2000,staySeconds:999999});
 assert.equal(t.system.queueAircraft(0,'city'),true);const f=t.state.cityVisitors.airportTraffic.flights[0],deadline=f.parkedAt+1800;
 Object.assign(f,{preboarding:true,passengerIds:[boarded.id,late.id],boardingStartedAt:deadline+8*3600,outboundAt:deadline+2400,exitAt:deadline+2400+4000,groundDeparturePriorityAt:0});
 for(const g of [boarded,late])Object.assign(g,{visitorPhase:'boarding',airportFlightId:f.id,currentLocationId:'airport',x:AIRPORT.gate.x,y:1.1,z:AIRPORT.gate.z,traveling:false,indoors:false,onPlane:g===boarded});
 const brains=[boarded.brain.id,late.brain.id],lateCash=late.money;t.tick(deadline);
 assert.ok(f.outboundAt<deadline+2400,'one boarded person does not hold the aircraft for the late passenger');const depart=f.outboundAt;
 t.restore();const saved=t.state.cityVisitors.airportTraffic.flights.find(p=>p.id===f.id);assert.equal(saved.outboundAt,depart);
 t.tick(depart+120);assert.equal(t.state.cityVisitors.visitors.find(p=>p.id===late.id).missedReturnFlightId,f.id);assert.equal(t.state.cityVisitors.visitors.find(p=>p.id===late.id).money,lateCash);
 assert.deepEqual(t.state.cityVisitors.visitors.filter(p=>[boarded.id,late.id].includes(p.id)).map(p=>p.brain.id),brains);assert.equal(t.state.cityVisitors.visitors.find(p=>p.id===boarded.id).onPlane,true);
});
