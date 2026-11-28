import test from 'node:test';
import assert from 'node:assert/strict';
import {AIRPORT,LOCATIONS,entrance,pedestrianRoute,clearSegment} from '../worker/city-map.mjs';
import {createCityVisitors} from '../worker/city-visitors.mjs';
import {createF1Charters} from '../worker/north-f1-charters.mjs';
import {visitorArrivalCompleteAt} from '../worker/visitor-aviation.mjs';

const initial=()=>({simulationAgeSeconds:0,timeScale:120,flies:[],businesses:{},treasury:{cash:10000},centralBank:{priceLevel:1},weather:{condition:'clear',precipitation:0,wind:0},totalTransactions:0});
const clock=at=>({day:Math.floor(at/86400)+1,hour:Math.floor(at%86400/3600),minute:Math.floor(at%3600/60)});

test('each arrivals terminal has unobstructed city walks to all three hotels and Central Park',()=>{
 for(const terminal of AIRPORT.terminals)for(const id of ['hotel','riverside-hotel','marina-bay','park']){
  const destination=entrance(LOCATIONS.find(l=>l.id===id)),route=pedestrianRoute({...terminal.gate,y:1.1},destination);
  assert.ok(route.length,`${terminal.id} → ${id}`);
  assert.ok(route.every((p,i)=>!i||clearSegment(route[i-1],p)),`${terminal.id} → ${id} must retain physical collision clearance`);
  assert.ok(Math.hypot(route.at(-1).x-destination.x,route.at(-1).z-destination.z)<.1);
  if(terminal.id!=='T1')assert.ok(!route.some(p=>p.x===AIRPORT.gate.x&&p.z===AIRPORT.gate.z),'city travel does not require a detour through the T1 public gate');
 }
});

test('ordinary passengers from all four real terminals leave the airport and check into paid city hotels through restore',()=>{
 let state=initial(),system;const admissions=new Map();
 const build=()=>{
  system=createCityVisitors({world:()=>state,brainRandom:()=>1,
   aviationAdmission:p=>{admissions.set(p.id,(admissions.get(p.id)||0)+1);return {allowed:true};},
   createVisitor:(_name,index)=>({ageYears:30,health:100,energy:90,hunger:10,thirst:10,brain:{id:'CITY-ARRIVAL-BRAIN-'+index},traits:{thrift:1,sociability:.4,ambition:.4}}),
  });
  system.init();state.cityVisitors.nextArrivalAt=Infinity;state.cityVisitors.club.nextAt=Infinity;
 };
 const tick=()=>{state.simulationAgeSeconds+=120;system.tick(120,clock(state.simulationAgeSeconds));};
 build();for(let i=0;i<4;i++)assert.equal(system.queueAircraft(10,'city'),true);
 for(const flight of state.cityVisitors.airportTraffic.flights)flight.arrivalPathVersion=1;
 const manifest=state.cityVisitors.airportTraffic.flights.map(f=>({id:f.arrivalPassengerIds[0],terminalId:f.terminalId}));
 assert.deepEqual(new Set(manifest.map(p=>p.terminalId)),new Set(['T1','T2','T3','T4']));
 const admitted=new Set(),left=new Set(),checked=new Set(),hotelIds=new Set();let restored=false;
 for(let step=0;step<1200&&checked.size<4;step++){
  const before=new Map(manifest.map(({id})=>{const p=state.cityVisitors.visitors.find(v=>v.id===id);return[id,{x:p.x,z:p.z,cleared:p.immigrationClearedAt!=null}];}));
  tick();
  for(const item of manifest){
   const p=state.cityVisitors.visitors.find(v=>v.id===item.id),terminal=AIRPORT.terminals.find(t=>t.id===item.terminalId);
   if(p.immigrationClearedAt!=null&&!admitted.has(p.id)){
    admitted.add(p.id);assert.equal(p.x,terminal.gate.x);assert.equal(p.z,terminal.gate.z);assert.equal(p.onPlane,false);assert.equal(p.visitorPhase,'arrival');
   }
   if(before.get(p.id).cleared&&!checked.has(p.id))assert.ok(Math.hypot(p.x-before.get(p.id).x,p.z-before.get(p.id).z)<=3,JSON.stringify({id:p.id,before:before.get(p.id),x:p.x,z:p.z,action:p.action}));
   if(p.z>-340)left.add(p.id);
   if(state.cityVisitors.hotels[p.hotelId]?.rooms[p.id]?.checkedIn){checked.add(p.id);hotelIds.add(p.hotelId);}
  }
  if(!restored&&admitted.size===4){
   state=structuredClone(state);build();restored=true;
   for(const {id}of manifest)assert.match(state.cityVisitors.visitors.find(p=>p.id===id).brain.id,/^CITY-ARRIVAL-BRAIN-/);
  }
 }
 assert.equal(admitted.size,4);assert.equal(left.size,4);assert.equal(checked.size,4);assert.equal(hotelIds.size,3);assert.equal(restored,true);
 for(const {id}of manifest)assert.equal(admissions.get(id),1,'a restart cannot repeat arrival admission');
});

test('Grand Prix guests landing at any Hansdrex terminal walk into the city for their reserved hotel rather than another terminal',()=>{
 for(const late of [false,true])for(const terminal of AIRPORT.terminals){
  let state=initial();state.northF1={charterArrivals:0,externalInflow:0};let hotels,service;
  const build=()=>{
   hotels=createCityVisitors({world:()=>state});hotels.init();
   service=createF1Charters({world:()=>state,signature:()=>.99,weatherClosed:()=>false,admit:()=>({allowed:true}),account:id=>state.businesses[id]||={cash:0},bookHotel:hotels.reserveEventRoom,releaseHotel:hotels.releaseEventRoom});
  };
  build();
  const stand=AIRPORT.stands.find(p=>p.terminalId===terminal.id);
  const guest={id:'CITY-FAN-'+terminal.id,alive:true,brain:{id:'CITY-FAN-BRAIN-'+terminal.id},ageYears:30,citizenshipCountryId:'outside',originCountryId:'outside',phase:'inbound',money:2000,savings:0,nights:3,initialCash:2000,visitorReservedBudget:330,touringUntil:(late?-2:8)*86400,leaveRaceAt:(late?-1:12)*86400,attractionOffset:1};
  const flight={id:'CITY-FLIGHT-'+terminal.id,airportId:'city',terminalId:terminal.id,arrivalStand:stand,standId:stand.id,arrivalPathVersion:1,motionVersion:2,sector:'west',direction:1,inboundAt:0,parkedAt:100,landed:true,aircraftGone:true,kind:'passenger',guests:[guest],outboundAt:2000,exitAt:4000};
  state.northF1.event={id:'CITY-TEST-F1',format:2,tenPassengerVersion:1,charterPlanned:true,airportItineraryVersion:1,startsAt:(late?-3:10)*86400,endsAt:(late?-1:12)*86400,charters:[flight],tourPaths:{}};
  state.simulationAgeSeconds=flight.parkedAt+1;service.tick(state.northF1.event);
  assert.equal(flight.arrivalPathVersion,terminal.id==='T1'?1:2);
  state.simulationAgeSeconds=visitorArrivalCompleteAt(flight,1,120)+1;service.tick(state.northF1.event);
  assert.equal(guest.x,terminal.gate.x);assert.equal(guest.z,terminal.gate.z);assert.equal(guest.leg.destination,guest.hotelId);
  assert.ok(guest.departAt>=guest.arrivedAt+3*86400,'flight delays cannot consume nights before actual entry');
  assert.equal(state.cityVisitors.hotels[guest.hotelId].rooms[guest.id].checkoutAt,guest.departAt);
  if(!late)assert.equal(guest.touringUntil,8*86400,'an existing later itinerary remains valid');
  const paid=guest.hotelPaid,bookedMoney=guest.money;
  let left=false,checked=false;
  for(let step=0;step<1000&&!checked;step++){
   state.simulationAgeSeconds+=120;service.tick(state.northF1.event);
   const current=state.northF1.event.charters[0].guests[0];
   if(current.z>-340)left=true;
   checked=Boolean(state.cityVisitors.hotels[current.hotelId]?.rooms[current.id]?.checkedIn);
   if(step===20){state=structuredClone(state);build();}
  }
  assert.equal(left,true,terminal.id);assert.equal(checked,true,terminal.id);
  const current=state.northF1.event.charters[0].guests[0];
  assert.equal(current.brain.id,guest.brain.id);assert.equal(state.northF1.charterArrivals,1);assert.equal(current.hotelPaid,paid);assert.equal(current.money,bookedMoney,'restoring a delayed trip must not charge hotel or inbound ticket twice');
 }
});


test('a delayed Hansdrex holiday without an available room becomes a bounded city day visit, not an immediate return boarding',()=>{
 const state=initial();state.northF1={charterArrivals:0,externalInflow:0};
 const terminal=AIRPORT.terminals[2],stand=AIRPORT.stands.find(p=>p.terminalId===terminal.id);
 const guest={id:'LATE-DAY-GUEST',alive:true,brain:{id:'LATE-DAY-BRAIN'},hotelId:'hotel',eventHotelId:'hotel',ageYears:30,citizenshipCountryId:'outside',originCountryId:'outside',phase:'inbound',money:2000,savings:0,nights:3,initialCash:2000,visitorReservedBudget:330,touringUntil:-2*86400,leaveRaceAt:-86400,attractionOffset:1};
 const flight={id:'LATE-DAY-FLIGHT',airportId:'city',terminalId:terminal.id,arrivalStand:stand,standId:stand.id,arrivalPathVersion:2,motionVersion:2,sector:'west',direction:1,inboundAt:0,parkedAt:100,landed:true,aircraftGone:true,kind:'passenger',guests:[guest],outboundAt:2000,exitAt:4000};
 const event={id:'LATE-DAY-EVENT',format:2,tenPassengerVersion:1,charterPlanned:true,airportItineraryVersion:1,startsAt:-3*86400,endsAt:-86400,charters:[flight],tourPaths:{}};state.northF1.event=event;
 const service=createF1Charters({world:()=>state,signature:()=>.99,weatherClosed:()=>false,admit:()=>({allowed:true}),account:id=>state.businesses[id]||={cash:0},bookHotel:()=>false});
 state.simulationAgeSeconds=visitorArrivalCompleteAt(flight,1,120)+1;service.tick(event);
 assert.equal(guest.phase,'visiting');assert.equal(guest.nights,0);assert.equal(guest.leg.destination,'park');assert.equal(flight.returnLeg,undefined);
 assert.equal(guest.touringUntil,guest.arrivedAt+8*3600);assert.equal(guest.departAt,guest.arrivedAt+12*3600);assert.equal(guest.hotelId,undefined);
 let reached=false;
 for(let i=0;i<240&&!reached;i++){state.simulationAgeSeconds+=120;service.tick(event);reached=guest.currentLocationId==='park';}
 assert.equal(reached,true);assert.ok(guest.z>-340);assert.equal(guest.brain.id,'LATE-DAY-BRAIN');
});
