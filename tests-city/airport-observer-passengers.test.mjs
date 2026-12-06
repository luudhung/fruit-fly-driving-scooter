import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,getState,getRawState,setNeuralSyncEnabled} from '../worker/civilization-engine.mjs';
setNeuralSyncEnabled(false);
test('real compact observer snapshots keep airport pedestrian phase and flight identities for camera-independent selection',()=>{
 const state=freshState(),person=structuredClone(state.flies.find(f=>f.alive));
 Object.assign(person,{id:'VISITOR-OBSERVER-TEST',kind:'visitor',visitorPhase:'airport-arrival',arrivalFlightId:'HCA-SAVED-ARRIVAL',airportFlightId:'HCA-SAVED-RETURN',entryAirportId:'city',alive:true,departed:false,onPlane:false,indoors:true,traveling:true,x:-200,y:1.1,z:-500,airportMotion:{at:state.simulationAgeSeconds,speed:1.8,mode:'walk',timed:true,points:[{x:-200,y:1.1,z:-500,at:state.simulationAgeSeconds},{x:-190,y:1.1,z:-500,at:state.simulationAgeSeconds+100}]}});
 state.cityVisitors.visitors.push(person);const before=JSON.stringify({brain:person.brain,money:person.money,savings:person.savings});
 const observed=getState({observer:true,compactObserver:true}).cityVisitors.visitors.find(f=>f.id===person.id);
 assert.equal(observed.visitorPhase,'airport-arrival');assert.equal(observed.arrivalFlightId,'HCA-SAVED-ARRIVAL');assert.equal(observed.airportFlightId,'HCA-SAVED-RETURN');assert.equal(observed.entryAirportId,'city');assert.equal(observed.motion.timed,true);
 const canonical=getRawState().cityVisitors.visitors.find(f=>f.id===person.id);assert.equal(JSON.stringify({brain:canonical.brain,money:canonical.money,savings:canonical.savings}),before);
});
