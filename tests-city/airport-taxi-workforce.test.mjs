import test from 'node:test';
import assert from 'node:assert/strict';
import {createCityVisitors} from '../worker/city-visitors.mjs';
import {AIRPORT,LOCATIONS,entrance,parkingPoint} from '../worker/city-map.mjs';

const site=id=>LOCATIONS.find(p=>p.id===id);
const person=(id,point)=>({id,name:id,kind:'resident',alive:true,ageYears:32,brain:{id:'TAXI-BRAIN-'+id},traits:{thrift:.5,ambition:.8,sociability:.5},money:0,savings:0,health:95,energy:90,hunger:100,thirst:40,...point,y:1.1,traveling:false,indoors:false,vehicle:null,currentLocationId:'garage',children:[],parents:[]});
function fixture({report=true,funded=true,committed=false,energy=90,restNeeds=false}={}){
 const garage=entrance(site('garage')),driver=person('SHIFT-DRIVER',{x:garage.x+(report?0:35),z:garage.z});
 driver.energy=energy;driver.vehicle='compact car';driver.parkedCar=parkingPoint(driver);
 const passenger={...person('EVENT-GUEST',entrance(site('hotel'))),kind:'visitor',currentLocationId:'hotel',hunger:20,money:1000,visitorReservedBudget:330,phase:'visiting',countryFlightPlan:{toAirportId:'island',phase:'approach'}};
 let state={simulationAgeSeconds:8*3600,timeScale:120,flies:[driver],businesses:{'city-tourism':{cash:funded?20:0},cafe:{cash:50,inventory:2}},treasury:{cash:1000},centralBank:{priceLevel:1},weather:{condition:'clear',precipitation:0},totalTransactions:0,northF1:{event:{charters:[{id:'ACTUAL-CHARTER',guests:[passenger]}]}}},system;
 const build=()=>{system=createCityVisitors({world:()=>state,brainRandom:()=>0,...(restNeeds?{needsAndActivities:f=>{if(f.action==='resting indoors'&&f.recoveringEnergy)f.energy=Math.min(100,f.energy+.25);}}: {}),isWorkCommitted:f=>committed&&f.id==='SHIFT-DRIVER'});system.init();state.cityVisitors.nextArrivalAt=Infinity;state.cityVisitors.club.nextAt=Infinity;};build();
 return {get s(){return state;},get system(){return system;},get d(){return state.flies[0];},get p(){return state.northF1.event.charters[0].guests[0];},step(){state.simulationAgeSeconds+=120;system.tick(120,{hour:Math.floor(state.simulationAgeSeconds%86400/3600),day:1});if(restNeeds)for(const f of state.flies)system.handleResident(f,{hour:8,day:1});},restore(){state=structuredClone(state);build();}};
}
const cash=s=>s.flies.reduce((sum,f)=>sum+f.money+f.savings,0)+s.northF1.event.charters[0].guests.reduce((sum,f)=>sum+f.money+f.savings,0)+Object.values(s.businesses).reduce((sum,b)=>sum+Number(b.cash||0),0)+s.treasury.cash;

test('a hungry volunteer reports physically before a finite company meal makes their existing car available',()=>{
 const t=fixture({report:false}),before=cash(t.s),initial={x:t.d.x,z:t.d.z};
 t.step();assert.equal(t.s.cityVisitors.airportTaxiRoster.length,1);assert.equal(t.d.airportTaxiDuty.phase,'reporting');
 assert.equal(t.d.hunger,100);assert.equal(t.s.businesses.cafe.inventory,2);assert.equal(t.s.businesses['city-tourism'].cash,20);
 assert.ok(Math.hypot(t.d.x-initial.x,t.d.z-initial.z)<=2.6);assert.equal(t.system.requestAirportTaxi(t.p,'airport'),false);
 for(let i=0;i<100&&t.d.airportTaxiDuty?.phase!=='ready';i++)t.step();
 assert.equal(t.d.airportTaxiDuty.phase,'ready');assert.equal(t.d.currentLocationId,'garage');
 assert.equal(t.d.hunger,40);assert.equal(t.s.businesses.cafe.inventory,1);assert.equal(t.s.businesses['city-tourism'].cash,16);assert.equal(t.s.businesses.cafe.cash,54);
 assert.equal(t.d.lastDutyMeal.payerAccountId,'city-tourism');assert.equal(t.d.brain.id,'TAXI-BRAIN-SHIFT-DRIVER');assert.equal(t.d.vehicle,'compact car');assert.equal(t.s.flies.length,1);assert.ok(Math.abs(cash(t.s)-before)<1e-6);
});

test('an unfunded meal and a committed worker cannot be converted into a ready airport driver',()=>{
 const unfunded=fixture({funded:false});unfunded.step();assert.equal(unfunded.d.hunger,100);assert.equal(unfunded.d.airportTaxiDuty.phase,'reporting');assert.equal(unfunded.s.businesses.cafe.inventory,2);assert.equal(unfunded.system.requestAirportTaxi(unfunded.p,'airport'),false);
 const committed=fixture({committed:true}),position={x:committed.d.x,z:committed.d.z};committed.step();assert.equal(committed.s.cityVisitors.airportTaxiRoster.length,0);assert.equal(committed.d.airportTaxiDuty,undefined);assert.deepEqual({x:committed.d.x,z:committed.d.z},position);assert.equal(committed.d.hunger,100);
});

test('a canonical foreign event guest rides the actual car upstairs and walks to check-in with a pending flight plan through restore',()=>{
 const t=fixture(),before=cash(t.s);t.step();const job=t.system.requestAirportTaxi(t.p,'airport');assert.ok(job);assert.equal(job.externalPassenger,true);
 const id=job.id,fare=job.fare,brain=t.p.brain.id,plan=structuredClone(t.p.countryFlightPlan);let climbed=false,restored=false;
 for(let i=0;i<2000;i++){
  const current=t.s.cityVisitors.taxiJobs.find(j=>j.id===id);if(current?.phase==='complete')break;
  t.step();const next=t.s.cityVisitors.taxiJobs.find(j=>j.id===id);
  if(next?.phase==='riding'){assert.equal(t.p.y,t.d.y);assert.equal(t.p.x,t.d.x);assert.equal(t.p.z,t.d.z);if(t.d.y>2)climbed=true;}
  if(climbed&&!restored){const position={x:t.p.x,y:t.p.y,z:t.p.z};t.restore();assert.deepEqual({x:t.p.x,y:t.p.y,z:t.p.z},position);restored=true;}
 }
 const finished=t.s.cityVisitors.taxiJobs.find(j=>j.id===id);assert.equal(finished.phase,'complete');assert.ok(climbed&&restored);
 assert.equal(t.p.currentLocationId,'airport');assert.equal(t.p.y,6.52);assert.equal(t.p.airportDepartureEntrance.terminalId,finished.departureTerminalId);assert.equal(t.p.airportDepartureWalk,null);
 assert.equal(t.p.brain.id,brain);assert.deepEqual(t.p.countryFlightPlan,plan);assert.equal(t.p.money,1000-fare);assert.equal(t.d.money,fare);assert.equal(t.s.cityVisitors.taxiCompleted,1);assert.ok(Math.abs(cash(t.s)-before)<1e-6);
 t.system.finishTaxi(finished);assert.equal(t.p.money,1000-fare);assert.equal(t.d.money,fare);
});

test('affordable airport trips prefer taxis in both directions while retaining a real public-transport minority and return reserves',()=>{
 let draw=0;const state={simulationAgeSeconds:0,timeScale:120,flies:[],businesses:{},treasury:{cash:0},centralBank:{priceLevel:1},weather:{condition:'clear'}};
 const system=createCityVisitors({world:()=>state,brainRandom:()=>draw});system.init();
 for(const incoming of [false,true]){
  let preferred=0,publicChoice=0;
  for(let i=0;i<100;i++){
   draw=i/100;const p={...person('CHOICE-'+i,incoming?AIRPORT.gate:entrance(site('hotel'))),kind:'visitor',money:1000,hunger:20,currentLocationId:incoming?'airport':'hotel',visitorReservedBudget:330};
   assert.equal(system.requestAirportTaxi(p,incoming?'hotel':'airport'),false,'a preference cannot create a car or driver');
   if(p.lastTransportDecision.reason.startsWith('waiting for an available'))preferred++;else publicChoice++;
  }
  assert.ok(preferred>=70&&preferred<=95);assert.ok(publicChoice>=5&&publicChoice<=30);
 }
 draw=0;const poor={...person('RESERVED-FARE',entrance(site('hotel'))),kind:'visitor',money:331,visitorReservedBudget:330,currentLocationId:'hotel'};
 assert.equal(system.requestAirportTaxi(poor,'airport'),false);assert.match(poor.lastTransportDecision.reason,/preserving the return fare/);assert.equal(poor.money,331);
});

test('recent completed receipts never evict a taxi that is still serving an actual passenger',()=>{
 const t=fixture();t.step();const job=t.system.requestAirportTaxi(t.p,'airport');assert.ok(job);
 t.s.cityVisitors.taxiJobs.push(...Array.from({length:40},(_,i)=>({id:'PAID-'+i,phase:'complete',completedAt:t.s.simulationAgeSeconds,createdAt:i})));
 t.step();assert.ok(t.s.cityVisitors.taxiJobs.some(j=>j.id===job.id&&!['complete','cancelled'].includes(j.phase)));assert.equal(t.s.cityVisitors.taxiJobs.filter(j=>j.phase==='complete').length,24);
});

test('a dropped foreign passenger finishes the physical upstairs walk even after its taxi receipt is archived and the page is restored',()=>{
 const t=fixture();t.step();const job=t.system.requestAirportTaxi(t.p,'airport');assert.ok(job);
 for(let i=0;i<1500&&!t.p.airportDepartureWalk;i++)t.step();
 assert.ok(t.p.airportDepartureWalk);assert.ok(t.s.cityVisitors.airportTaxiWalkers.includes(t.p.id));
 const money=t.p.money,brain=t.p.brain.id,position={x:t.p.x,y:t.p.y,z:t.p.z};
 // Old journal compaction can outlive its small taxi-receipt history. The
 // independent pedestrian commitment must survive that history's removal.
 t.s.cityVisitors.taxiJobs=[];t.restore();assert.deepEqual({x:t.p.x,y:t.p.y,z:t.p.z},position);
 for(let i=0;i<100&&t.p.airportDepartureWalk;i++)t.step();
 assert.equal(t.p.airportDepartureWalk,null);assert.equal(t.p.y,6.52);assert.equal(t.p.currentLocationId,'airport');
 assert.equal(t.p.brain.id,brain);assert.equal(t.p.money,money);assert.deepEqual(t.s.cityVisitors.airportTaxiWalkers,[]);
});


test('a tired owner rests physically at the garage after a funded meal and starts the paid shift only when recovered',()=>{
 const t=fixture({energy:35,restNeeds:true}),before=cash(t.s);t.step();
 assert.equal(t.d.currentLocationId,'garage');assert.equal(t.d.airportTaxiDuty.phase,'resting');assert.equal(t.d.action,'resting indoors');assert.equal(t.d.hunger,40);assert.equal(t.d.energy,35.25);assert.equal(t.system.requestAirportTaxi(t.p,'airport'),false);
 const reportAt=t.s.simulationAgeSeconds;for(let i=0;i<100&&t.d.airportTaxiDuty.phase!=='ready';i++)t.step();
 assert.equal(t.d.airportTaxiDuty.phase,'ready');assert.ok(t.s.simulationAgeSeconds-reportAt>2*3600);assert.ok(t.d.energy>=55);assert.equal(t.d.sleeping,false);assert.equal(t.d.recoveringEnergy,false);
 assert.ok(t.d.airportTaxiDuty.shiftUntil>=t.s.simulationAgeSeconds+8*3600-120);assert.ok(Math.abs(cash(t.s)-before)<1e-6);
});
