import test from 'node:test';import assert from 'node:assert/strict';
import {createCityVisitors} from '../worker/city-visitors.mjs';
import {createF1Charters,f1VisitorTravel} from '../worker/north-f1-charters.mjs';
import {AIRPORT,LOCATIONS,entrance,parkingPoint} from '../worker/city-map.mjs';

function fixture(arriving){
 const hotel=LOCATIONS.find(l=>l.id==='hotel'),door=entrance(hotel),terminal=AIRPORT.terminals[2],pickup=arriving?{x:terminal.x-22,z:-372}:parkingPoint(door),at=100000;
 const driver={id:'EVENT-TAXI-DRIVER',alive:true,kind:'resident',ageYears:35,health:95,energy:95,hunger:0,thirst:0,money:100,savings:0,traits:{thrift:.1},vehicle:'car',vehicleCondition:100,parkedCar:{...pickup,heading:0},x:pickup.x,y:1.1,z:pickup.z,traveling:false,indoors:false,brain:{id:'DRIVER-BRAIN'}};
 const guest={id:'EVENT-TAXI-GUEST',alive:true,kind:'visitor',ageYears:35,brain:{id:'GUEST-BRAIN'},health:95,energy:90,hunger:20,money:3000,savings:0,initialCash:3000,traits:{thrift:.1},citizenshipCountryId:'outside',originCountryId:'outside',entryAirportId:'city',phase:'visiting',onPlane:false,traveling:false,indoors:false,nights:arriving?3:0,touringUntil:arriving?at+8*86400:at-1,departAt:arriving?at+8*86400:at-1,leaveRaceAt:at-1,watched:true,hotelId:'hotel',currentLocationId:arriving?'airport':'hotel',x:arriving?terminal.gate.x:door.x,y:1.1,z:arriving?terminal.gate.z:door.z,visitorReservedBudget:330};
 const other={id:'EVENT-OTHER',alive:true,phase:'visiting',hansTowerTrip:{startedAt:at},x:0,y:1.1,z:0,money:100};
 const flight={id:'EVENT-FLIGHT',airportId:'city',terminalId:'T3',standId:AIRPORT.stands[8].id,arrivalStand:AIRPORT.stands[8],inboundAt:at-100000,parkedAt:at-99000,landed:true,aircraftGone:true,sector:'west',direction:1,guests:[guest,other]};
 const event={id:'EVENT',format:2,charterPlanned:true,tenPassengerVersion:1,airportItineraryVersion:1,startsAt:at+10*86400,endsAt:at+11*86400,charters:[flight],tourPaths:{}};
 const state={simulationAgeSeconds:at,timeScale:120,flies:[driver],businesses:{'city-tourism':{cash:10000}},treasury:{cash:10000},centralBank:{priceLevel:1},weather:{condition:'clear'},totalTransactions:0,northF1:{event,charterArrivals:1,externalInflow:3000}};
 const taxi=createCityVisitors({world:()=>state,brainRandom:()=>0,random:()=>.5});taxi.init();state.cityVisitors.nextArrivalAt=Infinity;state.cityVisitors.club.nextAt=Infinity;
 state.cityVisitors.hotels.hotel.rooms[guest.id]={checkedIn:!arriving,bookedAt:at,checkoutAt:at+9*86400};
 const tours=createF1Charters({world:()=>state,signature:()=>.99,weatherClosed:()=>false,account:id=>state.businesses[id]||={cash:0},airportTaxi:(f,id)=>taxi.requestAirportTaxi(f,id)});
 return {state,driver,guest,event,taxi,tours,tick(){state.simulationAgeSeconds+=120;tours.tick(event);taxi.tick(120,{hour:12});}};
}

test('an event guest takes a real taxi to the departure floor while the charter planner leaves the ride in charge',()=>{
 const t=fixture(false),before=t.guest.money;t.tours.tick(t.event);
 const job=t.state.cityVisitors.taxiJobs.find(j=>j.passengerId===t.guest.id);assert.ok(job);assert.equal(job.destinationId,'airport');assert.equal(t.guest.leg,null);
 let maxY=1.1;for(let i=0;i<1200&&!t.guest.airportDepartureEntrance;i++){t.tick();maxY=Math.max(maxY,t.guest.y);if(t.guest.taxiPassenger){const view=f1VisitorTravel(t.event,t.guest,t.state.simulationAgeSeconds);assert.equal(view.taxiPassenger,true);assert.equal(view.transitMode,'taxi');}}
 assert.ok(t.guest.airportDepartureEntrance,'the same guest physically enters upstairs check-in');assert.ok(maxY>6);assert.equal(t.guest.brain.id,'GUEST-BRAIN');assert.equal(t.guest.money,before-job.fare);assert.equal(t.driver.money,100+job.fare);assert.equal(job.paid,true);
});

test('an arriving event guest leaves their own terminal by taxi and walks the last curb segment to the city hotel',()=>{
 const t=fixture(true),before=t.guest.money;t.tours.tick(t.event);
 const job=t.state.cityVisitors.taxiJobs.find(j=>j.passengerId===t.guest.id);assert.ok(job);assert.equal(job.pickup.bayId,'T3-PICKUP');assert.equal(job.destinationId,'hotel');
 let checked=false,left=false;for(let i=0;i<1200&&!checked;i++){t.tick();left||=t.guest.z>-340;checked=Boolean(t.state.cityVisitors.hotels.hotel.rooms[t.guest.id].checkedIn);}
 assert.equal(left,true);assert.equal(checked,true);assert.equal(t.guest.currentLocationId,'hotel');assert.equal(t.guest.airportTaxiDropoff,undefined);assert.equal(t.guest.brain.id,'GUEST-BRAIN');assert.equal(t.guest.money,before-job.fare);assert.equal(job.paid,true);
});
