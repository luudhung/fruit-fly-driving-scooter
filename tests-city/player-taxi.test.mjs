import test from 'node:test';import assert from 'node:assert/strict';
import {createPlayerTaxiService} from '../worker/player-taxi.mjs';
const driverId='test-driver-123',pickup={x:10,y:2,z:20},destination={x:500,y:2,z:500};
function fixture(){const person={id:'A',name:'Alice',alive:true,money:100,brain:{id:'B',memories:['past']},currentLocationId:'HOME',targetLocationId:'SHOP',traveling:true,transitMode:'walk',routeWaypoints:[{x:1,z:2}]},state={simulationAgeSeconds:100,flies:[person]},events=[];
 const command=createPlayerTaxiService({state:()=>state,location:id=>id==='SHOP'?{x:90,z:100}:null,spend(f,amount,recipient){if(f.money<amount)return false;f.money-=amount;recipient.cash+=amount;return true;},remember:(f,event)=>events.push(event)});
 return{command,state,person,events,reserve:()=>command({action:'reserve',driverId,personId:'A',rideId:'RIDE',pickup,destination,targetLocationId:'SHOP'})};}
test('one real passenger is reserved, boards at the pickup and pays exactly once after arrival',()=>{
 const t=fixture(),brain=JSON.stringify(t.person.brain),first=t.reserve();assert.equal(first.ok,true);assert.equal(t.state.flies.length,1);assert.equal(t.person.money,100);
 assert.equal(t.command({action:'board',driverId,personId:'A',rideId:'RIDE',position:destination}).ok,false);
 assert.equal(t.command({action:'board',driverId,personId:'A',rideId:'RIDE',position:pickup}).ok,true);
 const cmd={action:'finish',driverId,personId:'A',rideId:'RIDE',position:destination},receipt=t.command(cmd),money=t.person.money;assert.equal(receipt.ok,true);assert.equal(t.person.currentLocationId,'SHOP');assert.equal(t.person.traveling,false);assert.equal(receipt.account.trips,1);assert.equal(receipt.account.cash,first.ride.fare);assert.equal(money,100-first.ride.fare);
 assert.equal(t.command(cmd).replayed,true);assert.equal(t.person.money,money);assert.equal(JSON.stringify(t.person.brain),brain);
});
test('another driver, another deck, a duplicate booking and an unaffordable ride cannot mutate the passenger',()=>{
 const t=fixture();t.reserve();assert.equal(t.reserve().ok,false);assert.equal(t.command({action:'cancel',driverId:'other-driver-123',personId:'A',rideId:'RIDE'}).ok,false);assert.equal(t.command({action:'board',driverId,personId:'A',rideId:'RIDE',position:{...pickup,y:12}}).ok,false);assert.equal(t.person.money,100);
 const poor=fixture();poor.person.money=0;assert.equal(poor.reserve().error,'passenger_cannot_pay');assert.equal(poor.person.playerTaxi,undefined);
});
test('cancelling releases the same resident without charging or replacing the original journey',()=>{
 const t=fixture(),before=JSON.stringify(t.person.routeWaypoints);t.reserve();assert.equal(t.command({action:'cancel',driverId,personId:'A',rideId:'RIDE'}).ok,true);assert.equal(t.person.playerTaxi,null);assert.equal(t.person.money,100);assert.equal(t.person.targetLocationId,'SHOP');assert.equal(JSON.stringify(t.person.routeWaypoints),before);
});

test('a destination changed while GPS was computing cannot reserve a stale trip',()=>{
 const t=fixture();t.person.targetLocationId='OTHER';assert.equal(t.reserve().error,'passenger_destination_changed');assert.equal(t.person.playerTaxi,undefined);assert.equal(t.person.money,100);
});

test('accepting player taxi work can create one real leisure trip without waiting for an existing commute',()=>{
 const person={id:'A',alive:true,money:50,currentLocationId:'HOME',targetLocationId:'HOME',traveling:false,indoors:false,brain:{id:'B',memories:['history']}},state={simulationAgeSeconds:100,flies:[person]},before=JSON.stringify(person.brain);
 const command=createPlayerTaxiService({state:()=>state,location:id=>id==='SHOP'?{id,x:90,z:100,type:'social'}:null,canOffer:()=>true,offerTrip:(p,id)=>{p.targetLocationId=id;p.traveling=true;p.routeWaypoints=[{x:90,z:100}];return true;},spend:()=>true});
 const request={action:'hail',driverId,personId:'A',rideId:'NEW-TRIP',pickup,destination,targetLocationId:'SHOP'};assert.equal(command(request).ok,true);assert.equal(state.flies.length,1);assert.equal(person.targetLocationId,'SHOP');assert.equal(person.money,50);assert.equal(JSON.stringify(person.brain),before);assert.equal(command(request).ok,false);
});
test('an unaffordable generated taxi outing never starts a trip or charges money',()=>{
 let started=0;const person={id:'A',alive:true,money:1,traveling:false,indoors:false},state={simulationAgeSeconds:100,flies:[person]};const command=createPlayerTaxiService({state:()=>state,location:()=>({id:'SHOP'}),canOffer:()=>true,offerTrip:()=>{started++;return true;},spend:()=>true});assert.equal(command({action:'hail',driverId,personId:'A',rideId:'X',pickup,destination,targetLocationId:'SHOP'}).error,'passenger_cannot_pay');assert.equal(started,0);assert.equal(person.playerTaxi,undefined);
});
test('a reserved resident waits at the real sidewalk point, not at an invented passenger spawn',()=>{const t=fixture(),waiting={x:9,y:2,z:24};const reply=t.command({action:'reserve',driverId,personId:'A',rideId:'SIDEWALK',pickup,waiting,destination,targetLocationId:'SHOP'});assert.equal(reply.ok,true);assert.deepEqual(reply.ride.waiting,waiting);assert.equal(t.state.flies.length,1);assert.equal(t.person.brain.id,'B');});
