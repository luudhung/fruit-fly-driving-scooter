import test from 'node:test';
import assert from 'node:assert/strict';
import {createF1Charters} from '../worker/north-f1-charters.mjs';
import {airportPlanningTurn,GATE_TURNAROUND_VERSION,planGateDeparture,holdAirportDeparture} from '../worker/airport-ground-dispatch.mjs';
import {visitorStands,visitorAircraftPose,visitorFlightDuration,visitorStandReleaseAt} from '../worker/visitor-aviation.mjs';

function fixture({eventKey='northF1',parkedAt=900,at=1000}={}){
 const stand=visitorStands('city')[0],flight={id:'PERSISTED-EVENT-PLANE',airportId:'city',arrivalStand:stand,standId:stand.id,motionVersion:2,
  kind:'positioning',arrivingGuests:0,guests:[],landed:true,inboundAt:parkedAt-5000,parkedAt,sector:'west',direction:1,gateTurnaroundVersion:GATE_TURNAROUND_VERSION-1};
 const event={id:'PERSISTED-EVENT',format:2,tenPassengerVersion:1,airportItineraryVersion:1,startsAt:1e6,endsAt:1e6+5400,charters:[flight],tourPaths:{}};
 const state={simulationAgeSeconds:at,timeScale:120,flies:[],businesses:{},weather:{condition:'clear'},[eventKey]:{event,charterArrivals:0,externalInflow:0}};
 const system=()=>createF1Charters({world:()=>state,eventKey,signature:()=>.5,weatherClosed:()=>state.weather.condition==='thunderstorm',account:id=>state.businesses[id]||={cash:0}});
 let tours=system();return{state,event,flight,tick(at){state.simulationAgeSeconds=at;tours.tick(event);},restore(){Object.assign(flight,structuredClone(flight));tours=system();}};
}

test('an event plane keeps its accepted clearance when a bounded dispatch turn is temporarily unavailable',()=>{
 for(const eventKey of ['northF1','worldCup']){
  const t=fixture({eventKey}),f=t.flight;
  planGateDeparture(f,3000,[]);f.gateTurnaroundVersion=GATE_TURNAROUND_VERSION-1;
  const accepted={outboundAt:f.outboundAt,exitAt:f.exitAt,standReleasedAt:f.standReleasedAt};
  assert.equal(airportPlanningTurn(t.state,{id:'OTHER-A',airportId:'city'}),true);
  assert.equal(airportPlanningTurn(t.state,{id:'OTHER-B',airportId:'city'}),true);
  t.tick(t.state.simulationAgeSeconds);
  assert.equal(f.departureHold,undefined,'queueing a replan must not turn a clear airport into an indefinite dispatch hold');
  assert.deepEqual({outboundAt:f.outboundAt,exitAt:f.exitAt,standReleasedAt:f.standReleasedAt},accepted);
  t.tick(accepted.outboundAt+1);assert.equal(f.tookOff,true);assert.equal(visitorAircraftPose(t.state.simulationAgeSeconds,f).phase,'taxi-out');
  t.tick(f.exitAt+1);assert.equal(f.aircraftGone,true);assert.equal(f.id,'PERSISTED-EVENT-PLANE');assert.deepEqual(f.guests,[]);
 }
});

test('an overdue event aircraft resumes from a saved weather hold and frees its actual stand without waiting for spectators',()=>{
 for(const eventKey of ['northF1','worldCup']){
  const t=fixture({eventKey,parkedAt:900,at:20000}),f=t.flight;
  holdAirportDeparture(f,3000,'weather');t.restore();
  const before=visitorAircraftPose(t.state.simulationAgeSeconds,f);t.tick(t.state.simulationAgeSeconds);
  assert.equal(f.departureHold,undefined);assert.equal(f.gateTurnaroundVersion,GATE_TURNAROUND_VERSION);assert.ok(f.outboundAt>t.state.simulationAgeSeconds);
  assert.deepEqual(visitorAircraftPose(t.state.simulationAgeSeconds,f),before,'recovery cannot teleport an already parked plane');
  const accepted=f.outboundAt;t.tick(accepted-1);assert.equal(f.outboundAt,accepted,'its accepted taxi start cannot slide forward each tick');
  t.tick(accepted+1);assert.equal(f.tookOff,true);assert.ok(visitorStandReleaseAt(f)<f.exitAt);
  t.tick(f.exitAt+1);assert.equal(f.aircraftGone,true);assert.equal(f.exitAt-f.outboundAt,visitorFlightDuration(f,true));
 }
});
