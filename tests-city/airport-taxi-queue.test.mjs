import test from 'node:test';
import assert from 'node:assert/strict';
import {createCityVisitors} from '../worker/city-visitors.mjs';
import {AIRPORT,LOCATIONS,PARKING_SPACES,entrance} from '../worker/city-map.mjs';
import {reserveRoadParking} from '../worker/vehicle-parking.mjs';
import {AIRPORT_TAXI_BAYS,airportTerminalById} from '../worker/airport-campus.mjs';

const HOUR=3600,site=id=>LOCATIONS.find(p=>p.id===id);
const human=(id,p)=>({id,name:id,kind:'resident',alive:true,ageYears:32,brain:{id:'BRAIN-'+id},traits:{thrift:.5,ambition:.8,sociability:.5},money:0,savings:0,health:95,energy:95,hunger:20,thirst:20,...p,id,y:1.1,traveling:false,indoors:false,vehicle:null,currentLocationId:'garage',children:[],parents:[]});
function fixture({drivers=12,guests=10,hungry=false,funded=true,distributed=false}={}){
 const bay=AIRPORT_TAXI_BAYS.find(p=>p.terminalId==='T1'&&p.kind==='pickup');let draws=0,system;
 let state={simulationAgeSeconds:8*HOUR,timeScale:120,flies:[],businesses:{'city-tourism':{cash:funded?100:0},cafe:{cash:50,inventory:funded?20:0}},treasury:{cash:1000},centralBank:{priceLevel:1},weather:{condition:'clear',precipitation:0},totalTransactions:0,northF1:{event:{charters:[{id:'ARRIVAL',guests:[]}]}}};
 for(let i=0;i<drivers;i++){
  const f=human('DRIVER-'+i,bay);f.vehicle='compact car';
  const parking=reserveRoadParking(state,f,hungry?entrance(site('garage')):distributed?AIRPORT_TAXI_BAYS.find(p=>p.terminalId==='T'+(i%4+1)&&p.kind==='pickup'):bay);assert.ok(parking);f.parkedCar=parking;Object.assign(f,{x:parking.x,y:parking.y??1.1,z:parking.z});if(hungry){Object.assign(f,entrance(site('garage')));f.hunger=100;}
  state.flies.push(f);
 }
 for(let i=0;i<guests;i++)state.northF1.event.charters[0].guests.push({...human('GUEST-'+i,distributed?airportTerminalById('T'+(i%4+1)).gate:AIRPORT.gate),kind:'visitor',currentLocationId:'airport',arrivalTerminalId:distributed?'T'+(i%4+1):'T1',phase:'visiting',money:1000,visitorReservedBudget:330});
 const build=()=>{system=createCityVisitors({world:()=>state,brainRandom:f=>{draws++;return Number(f.id.split('-').at(-1))<8?.1:.99;}});system.init();state.cityVisitors.nextArrivalAt=Infinity;state.cityVisitors.club.nextAt=Infinity;};build();
 return{get s(){return state;},get system(){return system;},get guests(){return state.northF1.event.charters[0].guests;},get draws(){return draws;},step(){state.simulationAgeSeconds+=120;system.tick(120,{hour:Math.floor(state.simulationAgeSeconds%86400/HOUR),day:1});},restore(){state=structuredClone(state);build();}};
}
const cash=s=>s.flies.reduce((n,f)=>n+f.money+f.savings,0)+s.northF1.event.charters[0].guests.reduce((n,f)=>n+f.money+f.savings,0)+Object.values(s.businesses).reduce((n,b)=>n+Number(b.cash||0),0)+s.treasury.cash;

test('one airport curb serves a six-guest taxi majority sequentially and restores the queue without redrawing or charging twice',()=>{
 const t=fixture({guests:6}),before=cash(t.s),brains=t.guests.map(f=>f.brain.id);
 for(const p of t.guests)t.system.requestAirportTaxi(p,'hotel');
 assert.equal(t.s.cityVisitors.taxiJobs.length,1);assert.equal(t.s.cityVisitors.airportTaxiWaiters.length,5);
 assert.equal(t.guests.filter(p=>p.lastTransportDecision.mode==='public').length,0);
 for(const p of t.guests.filter(p=>p.airportTaxiWait)){assert.equal(p.lastTransportDecision.mode,'taxi-wait');assert.equal(t.system.requestAirportTaxi(p,'hotel'),false);}
 assert.equal(t.draws,6);const ids=t.s.cityVisitors.airportTaxiWaiters.slice();t.restore();assert.deepEqual(t.s.cityVisitors.airportTaxiWaiters,ids);
 let overlappingService=false,restored=false;const boarded=new Set(),dispatched=new Set(),completed=[];
 for(let i=0;i<900;i++){
  t.step();const jobs=t.s.cityVisitors.taxiJobs;
  for(const j of jobs){if(j.phase==='complete'&&!completed.some(p=>p.id===j.id))completed.push(structuredClone(j));dispatched.add(j.passengerId);if(j.boardedAt!=null){boarded.add(j.passengerId);}}
  if(jobs.some(j=>j.phase==='pickup')&&jobs.some(j=>j.phase==='riding'))overlappingService=true;
  if(boarded.size>=3&&!restored){t.restore();restored=true;}
  if(boarded.size>=4&&jobs.every(j=>['complete','cancelled'].includes(j.phase)))break;
 }
 assert.ok(overlappingService,'the next physical pickup must start before the preceding hotel ride ends');
 assert.deepEqual([...dispatched],Array.from({length:dispatched.size},(_,i)=>'GUEST-'+i),'one-curb dispatch preserves FIFO order');
 assert.ok(dispatched.size>=4,`real taxi dispatches: ${dispatched.size}`);assert.ok(boarded.size>=4,`actual boardings: ${boarded.size}`);
 assert.ok(restored);assert.deepEqual(t.guests.map(f=>f.brain.id),brains);assert.ok(Math.abs(cash(t.s)-before)<1e-6);
 const actual=completed;assert.ok(actual.length>=4,`completed: ${actual.length}`);
 assert.equal(new Set(actual.map(j=>j.drop.spaceId||j.drop.id)).size,actual.length,'each hotel drop has its own real curb parking');
 for(const j of actual){const p=t.guests.find(p=>p.id===j.passengerId);assert.equal(p.money,1000-j.fare);assert.equal(p.airportTaxiDropoff.destinationId,'hotel');assert.ok(Math.hypot(p.x-j.drop.x,p.z-j.drop.z)<1.5);}
});

test('a taxi queue expires with no fabricated driver, preserves the return reserve, and permits taxis on a future leg',()=>{
 const none=fixture({drivers:0,guests:1});assert.equal(none.system.requestAirportTaxi(none.guests[0],'hotel'),false);assert.equal(none.guests[0].airportTaxiWait,undefined);
 const t=fixture({drivers:1,guests:2,hungry:true,funded:false}),before=cash(t.s);t.step();
 for(const p of t.guests)t.system.requestAirportTaxi(p,'hotel');assert.equal(t.s.cityVisitors.airportTaxiWaiters.length,2);t.restore();
 t.guests[1].money=330;const adjusted=cash(t.s);t.step();assert.equal(t.guests[1].airportTaxiWait,undefined);assert.equal(t.guests[1].money,330);
 for(let i=0;i<122;i++)t.step();
 assert.equal(t.guests[0].airportTaxiWait,undefined);assert.equal(t.guests[0].airportTaxiFallback.destinationId,'hotel');assert.equal(t.s.cityVisitors.taxiJobs.length,0);assert.equal(t.s.flies.length,1);assert.equal(t.s.flies[0].hunger,100);assert.equal(cash(t.s),adjusted);assert.equal(adjusted,before-670);
 const p=t.guests[0],draws=t.draws;t.system.requestAirportTaxi(p,'hotel');assert.equal(t.draws,draws,'a recent fallback cannot requeue the same trip');
 t.s.simulationAgeSeconds+=6*HOUR+1;t.system.requestAirportTaxi(p,'hotel');assert.equal(t.draws,draws+1,'a later airport trip can choose a taxi again');
});


test('ten arrivals across four actual terminal curbs receive a physical taxi majority with a public minority',()=>{
 const t=fixture({distributed:true}),before=cash(t.s);for(const p of t.guests)t.system.requestAirportTaxi(p,'hotel');
 assert.equal(t.guests.filter(p=>p.lastTransportDecision.mode==='public').length,2);
 const boarded=new Set(),completed=new Set();
 for(let i=0;i<900;i++){t.step();for(const j of t.s.cityVisitors.taxiJobs){if(j.boardedAt!=null)boarded.add(j.passengerId);if(j.phase==='complete')completed.add(j.passengerId);}if(completed.size===8)break;}
 assert.ok(boarded.size>=7,`actual airport boardings: ${boarded.size}`);assert.ok(completed.size>=6,`actual city curb deliveries: ${completed.size}`);assert.ok(Math.abs(cash(t.s)-before)<1e-6);
});


test('death or an urgent public duty releases its queue marker without dispatching or charging the person',()=>{
 const t=fixture({drivers:1,guests:3,hungry:true,funded:false});t.step();for(const p of t.guests)t.system.requestAirportTaxi(p,'hotel');
 t.guests[0].alive=false;t.guests[1].ambulanceDuty={id:'ACTUAL-EMERGENCY'};t.guests[1].routeWaypoints=[{x:t.guests[1].x+5,z:t.guests[1].z,mode:'walk'}];t.guests[1].traveling=true;const route=structuredClone(t.guests[1].routeWaypoints);t.step();
 assert.equal(t.guests[0].airportTaxiWait,undefined);assert.equal(t.guests[1].airportTaxiWait,undefined);assert.deepEqual(t.guests[1].routeWaypoints,route);assert.deepEqual(t.s.cityVisitors.airportTaxiWaiters,['GUEST-2']);assert.equal(t.s.cityVisitors.taxiJobs.length,0);assert.equal(t.guests[0].money,1000);assert.equal(t.guests[1].money,1000);
});
