import test from 'node:test';import assert from 'node:assert/strict';
import {AIRPORT}from'../worker/city-map.mjs';
import{visitorStands,visitorRunways,visitorAircraftPose,visitorFlightDuration,visitorRunwayTiming,visitorStandReservation}from'../worker/visitor-aviation.mjs';
import{urgentArrivalFlights,arrivalNeedsReclearance,prioritizeGroundDeparture,priorityArrivalConflict,holdAirportArrival}from'../worker/airport-ground-dispatch.mjs';
import{createF1Charters}from'../worker/north-f1-charters.mjs';
const at=100000,stands=visitorStands('city'),runwayId=visitorRunways('city')[0].id;
const plane=(id,index=0)=>({id,airportId:'city',motionVersion:2,sector:'west',direction:1,arrivalStand:stands[index],standId:stands[index].id,runwayId,inboundAt:at+900,parkedAt:at+10000,outboundAt:null,exitAt:null});
function fixture(farFuture=false,count=1){
 let world={simulationAgeSeconds:at,timeScale:120,flies:[],businesses:{},weather:{condition:'clear'},northF1:{charterArrivals:0,externalInflow:0},cityVisitors:{airportTraffic:{flights:stands.map((stand,i)=>({...plane('FUTURE-'+i,i),inboundAt:at+7200,parkedAt:at+20000,outboundAt:at+10*86400,exitAt:at+10*86400+10000}))}}};
 const flights=Array.from({length:count},(_,i)=>{const f={...plane('AIRBORNE-'+i,i),landed:false,kind:'passenger',hold:{x:-1100+i*25,y:280,z:-640,at:at-5000},guests:[{id:'GUEST-'+i,brain:{id:'BRAIN-'+i},phase:'inbound',alive:true,money:2000,savings:0,initialCash:2000,nights:0,touringUntil:at+86400,leaveRaceAt:at+86400}]};
 if(farFuture){f.inboundAt=at+10*86400;f.parkedAt=f.inboundAt+visitorFlightDuration(f);}else holdAirportArrival(f,at,null,'weather');return f;});
 const event={id:'LANDING-TEST',format:2,tenPassengerVersion:1,charterPlanned:true,airportItineraryVersion:1,startsAt:at+86400,endsAt:at+100000,charters:flights};world.northF1.event=event;
 let closed=false,service;const build=()=>{service=createF1Charters({world:()=>world,signature:()=>.99,weatherClosed:()=>closed,account:id=>world.businesses[id]||={cash:0},admit:()=>({allowed:true})});};build();
 return {get world(){return world;},get flights(){return world.northF1.event.charters;},tick(t){world.simulationAgeSeconds=t;service.tick(world.northF1.event);},restore(){world=structuredClone(world);build();},close(v){closed=v;}};
}
const xyz=p=>[p.x,p.y,p.z];

test('an airborne hold gets a real near-term landing and physical stand arrival without a jump',()=>{
 const t=fixture(),f=t.flights[0],before=visitorAircraftPose(at,f);t.tick(at);
 assert.equal(f.arrivalHold,undefined);assert.equal(f.landingPriorityAt,at);assert.ok(f.inboundAt<=at+3600);assert.ok(f.parkedAt<at+6*3600);assert.deepEqual(xyz(visitorAircraftPose(at,f)),xyz(before));
 const accepted=[f.inboundAt,f.parkedAt,f.runwayId,f.standId];let previous=visitorAircraftPose(at,f),landed=false;
 for(let now=at+120;now<=at+6*3600&&!landed;now+=120){t.tick(now);const current=t.flights[0],pose=visitorAircraftPose(now,current);assert.ok(pose);assert.ok(Math.hypot(pose.x-previous.x,pose.y-previous.y,pose.z-previous.z)<=34,'one real second of flight cannot teleport beyond cruise speed');previous=pose;landed=current.landed;if(now===at+600)t.restore();}
 assert.equal(landed,true);assert.deepEqual([t.flights[0].inboundAt,t.flights[0].parkedAt,t.flights[0].runwayId,t.flights[0].standId],accepted);assert.equal(t.flights[0].guests[0].brain.id,'BRAIN-0');
});

test('already saved circling aircraft scheduled days away are pulled forward without jumping or bypassing the planning budget',()=>{
 const t=fixture(true,5),before=t.flights.map(f=>visitorAircraftPose(at,f));assert.ok(t.flights.every(f=>arrivalNeedsReclearance(f,at)));t.tick(at);
 assert.equal(t.flights.filter(f=>f.landingPriorityAt===at).length,2);assert.equal(t.flights.filter(f=>f.arrivalHold).length,3);
 for(let i=0;i<t.flights.length;i++)assert.deepEqual(xyz(visitorAircraftPose(at,t.flights[i])),xyz(before[i]));
 assert.ok(t.flights.filter(f=>f.landingPriorityAt===at).every(f=>f.inboundAt<at+3600));
});

test('storms keep holding aircraft airborne until reopening; a vacant bay alone is not landing clearance',()=>{
 const t=fixture();t.close(true);t.tick(at);assert.ok(t.flights[0].arrivalHold);assert.equal(visitorAircraftPose(at,t.flights[0]).phase,'holding');
 t.tick(at+1800);assert.equal(t.flights[0].touchdownAt,undefined);t.close(false);t.tick(at+3600);assert.equal(t.flights[0].arrivalHold,undefined);assert.ok(t.flights[0].inboundAt>at+3600);
});

test('an imminent accepted approach is protected from a newly ready ground departure',()=>{
 const incoming={...plane('APPROACH'),parkedAt:0};incoming.parkedAt=incoming.inboundAt+visitorFlightDuration(incoming);
 const ground={...plane('GROUND',1),inboundAt:at-20000,parkedAt:at-10000,outboundAt:at+86400,exitAt:at+100000};assert.ok(prioritizeGroundDeparture({simulationAgeSeconds:at},ground,[incoming],at-1));
 assert.equal(priorityArrivalConflict(incoming,[ground],incoming.inboundAt),false);
 const a=visitorRunwayTiming(incoming).ground.map(v=>v+incoming.inboundAt),b=visitorRunwayTiming(ground,true).ground.map(v=>v+ground.outboundAt);assert.ok(a[1]+120<=b[0]||b[1]+120<=a[0]);
});

test('urgent reservations retain real ground occupants and active approaches while later bookings yield before approach',()=>{
 const active={...plane('ACTIVE'),inboundAt:at-100,parkedAt:at+6000},parked={...plane('PARKED',1),landed:true,inboundAt:at-10000,parkedAt:at-100},future={...plane('FUTURE',2),inboundAt:at+7200},held={...plane('HOLD',3),arrivalHold:{since:at}};
 assert.deepEqual(urgentArrivalFlights([active,parked,future,held],at).map(f=>f.id),['ACTIVE','PARKED']);
 const accepted={...plane('CLEARED'),landingPriorityAt:at};accepted.parkedAt=accepted.inboundAt+visitorFlightDuration(accepted);
 const late={...accepted,id:'LATE',landingPriorityAt:undefined};assert.equal(priorityArrivalConflict(late,[accepted],late.inboundAt),true);late.touchdownAt=at;assert.equal(priorityArrivalConflict(late,[accepted],late.inboundAt),false);
});


test('future stand bookings cannot reserve every physically empty gate against an aircraft already circling',()=>{
 const f=plane('CIRCLING'),future=stands.map((stand,i)=>({...plane('FUTURE-'+i,i),inboundAt:at+1000,parkedAt:at+4000,outboundAt:at+10*86400,exitAt:at+10*86400+10000}));
 const profile={...f,hold:{x:-1100,y:280,z:-640,at:at-1000}},ordinary=visitorStandReservation(at+900,future,'city',1800,profile),urgent=visitorStandReservation(at+900,urgentArrivalFlights(future,at),'city',1800,profile);
 assert.ok(ordinary.at>at+86400,'the old future-booking gate calendar makes the empty apron look full for days');
 assert.ok(urgent&&urgent.at<=at+3600,'the circling aircraft gets an available near-term gate; the later booking rechecks before approach');
});

test('airborne holding clearances take priority over a large queue of not-yet-dispatched ticket bookings',async()=>{
 const {airportPlanningTurn}=await import('../worker/airport-ground-dispatch.mjs');const s={simulationAgeSeconds:at},bookings=Array.from({length:100},(_,i)=>plane('BOOK-'+i)),arrivals=[{...plane('AIR-A'),arrivalHold:{since:at}},{...plane('AIR-B'),arrivalHold:{since:at}}];
 for(const f of bookings)airportPlanningTurn(s,f);for(const f of arrivals)airportPlanningTurn(s,f);
 s.simulationAgeSeconds+=1800;
 for(const f of bookings)assert.equal(airportPlanningTurn(s,f),false,'new bookings do not consume the held aircraft clearance budget');
 for(const f of arrivals)assert.equal(airportPlanningTurn(s,f),true);
 assert.equal(s.airportPlanningQueues.airports.city.filter(i=>i.airborne).length,0);
});

test('an already airborne positioning ferry lands despite a future passenger check-in window and rotates rather than circling for it',()=>{
 const t=fixture(),f=t.flights[0];
 Object.assign(f,{kind:'positioning',preboarding:true,departurePathVersion:2,preparedTerminalId:'T1',boardingStartedAt:at+8*3600,boardingGuestIds:['WALKING-GUEST'],passengerIds:[]});
 const acceptedCheckin=f.boardingStartedAt,brain=f.guests[0].brain.id;
 t.tick(at);
 assert.equal(f.arrivalHold,undefined);assert.ok(f.inboundAt<=at+3600,'airborne equipment cannot be held until guests finish an eight-hour check-in walk');
 assert.ok(f.outboundAt<f.boardingStartedAt,'an unboarded guest cannot keep this empty aircraft waiting');
 assert.equal(f.boardingStartedAt,acceptedCheckin);assert.equal(f.guests[0].brain.id,brain);
});


test('sold-out hotels do not send a foreign Grand Prix guest home before the booked race',()=>{
 const guest={id:'NO-ROOM-FAN',brain:{id:'SAME-FAN-BRAIN'},alive:true,phase:'inbound',money:2000,savings:0,initialCash:2000,nights:2,touringUntil:at+90*3600,leaveRaceAt:at+80*3600,attractionOffset:0};
 const flight={...plane('NO-ROOM-ARRIVAL'),inboundAt:at-30000,parkedAt:at-20000,landed:true,guests:[guest],outboundAt:null,exitAt:null};
 const event={id:'SOLD-OUT-RACE',format:2,tenPassengerVersion:1,charterPlanned:true,airportItineraryVersion:1,startsAt:at+72*3600,endsAt:at+80*3600,charters:[flight]};
 const state={simulationAgeSeconds:at,timeScale:120,flies:[],businesses:{},northF1:{event,charterArrivals:0,externalInflow:0}};
 let hotelAttempts=0;
 const service=createF1Charters({world:()=>state,signature:()=>.99,weatherClosed:()=>false,admit:()=>({allowed:true}),bookHotel:()=>{hotelAttempts++;return false;},account:id=>state.businesses[id]||={cash:0}});
 service.tick(event);
 assert.equal(hotelAttempts,1);assert.equal(guest.phase,'visiting');assert.equal(guest.nights,0);assert.equal(guest.hotelId,undefined);
 assert.ok(guest.arrivalDayVisitUntil>=event.endsAt);assert.ok(guest.departAt>=event.endsAt+4*3600);assert.equal(guest.brain.id,'SAME-FAN-BRAIN');
 state.simulationAgeSeconds=at+13*3600;service.tick(event);
 assert.equal(guest.phase,'visiting','a failed room reservation does not turn into an early return flight');
 assert.equal(guest.returnFarePaid,undefined);assert.equal(state.businesses['hansdrex-airline'].cash,200);
});
