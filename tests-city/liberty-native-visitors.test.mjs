import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs/promises';
import * as Engine from'../worker/civilization-engine.mjs';
import{loadLibertyNativeRuntime}from'../worker/liberty-native-loader.mjs';
import{validateLibertyNativeWorld}from'../worker/liberty-native-lifecycle.mjs';
import{validateLibertyNativeVisitors,validateLibertyNativeVisitorTransition}from'../worker/liberty-native-visitors.mjs';
const root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await fs.readFile(new URL('.'+new URL(url).pathname,root)))});
function fixture({residents=8,guests=2,migrate=true}={}){
 Engine.setCityProfile('liberty');Engine.setNeuralSyncEnabled(false);Engine.freshState();const world=Engine.getRawState();world.flies=world.flies.slice(0,residents);world.welfare.lastImmigrationDay=1;world.cityVisitors.nextArrivalAt=1e12;world.simulationAgeSeconds=8*3600;world.weather={...world.weather,condition:'clear',precipitation:0,danger:0};
 const visitors=[];for(let i=0;i<guests;i++){const v=Engine.cityVisitors.spawnVisitor({budget:1400,staySeconds:4*86400});assert.ok(v);Object.assign(v,{health:100,energy:100,hunger:10,thirst:10,sleepDebt:0,illness:null,recoveringEnergy:false});visitors.push(v);}
 Engine.setResidentGeography(loaded.runtime);Engine.migrateResidentGeography();
 if(migrate){Engine.migrateNativeVisitors();Engine.activateNativeLifecycle();}
 return Engine.getRawState();
}
function cleanup(){Engine.setResidentGeography(null);Engine.setCityProfile('reference');}
async function arrive(id,target,action='visiting a verified source address',mode='walk'){
 let world=Engine.getRawState(),v=world.cityVisitors.visitors.find(v=>v.id===id);assert.equal(Engine.startJourney(v,{id:target,action,mode}),true);
 const first=[v.x,v.y,v.z];let saved=false,steps=0;
 while(v.traveling&&steps++<4000){await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});world=Engine.getRawState();v=world.cityVisitors.visitors.find(v=>v.id===id);
  if(!saved&&steps>=8&&v.traveling){const checkpoint=structuredClone(world),before=JSON.stringify(checkpoint);Engine.restoreState(checkpoint);assert.equal(JSON.stringify(Engine.getRawState()),before);world=Engine.getRawState();v=world.cityVisitors.visitors.find(v=>v.id===id);saved=true;}
 }
 assert.ok(steps<4000,'source journey did not arrive');assert.equal(v.traveling,false);assert.ok(Math.hypot(v.x-first[0],v.y-first[1],v.z-first[2])>1);assert.equal(loaded.runtime.visitors.isAtLocation(target,v),true);return{world,v,steps,saved};
}
test('1,050 residents and existing paid visitors receive separate homes and real finite hotel rooms without identity, ticket or cash changes',()=>{
 const world=fixture({residents:1050,migrate:false});try{
  const guestsBefore=world.cityVisitors.visitors.map(v=>[v.id,JSON.stringify(v.brain),v.money,v.savings,v.hotelId,v.hotelPaid,JSON.stringify(v.hansdrexAirlineReceipts)]),contracts=JSON.stringify(world.cityVisitors.hotels),homes=JSON.stringify(world.housing),money=Engine.liquidMoneySupply();
  assert.throws(()=>Engine.activateNativeLifecycle(),/hotel lifecycle/);Engine.migrateNativeVisitors();const current=Engine.getRawState();assert.deepEqual(current.cityVisitors.visitors.map(v=>[v.id,JSON.stringify(v.brain),v.money,v.savings,v.hotelId,v.hotelPaid,JSON.stringify(v.hansdrexAirlineReceipts)]),guestsBefore);assert.equal(JSON.stringify(current.cityVisitors.hotels),contracts);assert.equal(JSON.stringify(current.housing),homes);assert.equal(Engine.liquidMoneySupply(),money);
  for(const v of current.cityVisitors.visitors){assert.equal(v.ownsHome,false);assert.equal(v.householdId,null);assert.equal(loaded.runtime.visitors.purposeFor(v.nativeGeography.homeId),'hotel');assert.equal(loaded.runtime.visitors.resolve('airport',v).id,'METRO:airport');assert.equal(v.nativeGeography.currentId,'METRO:airport');}
  const employment=Object.values(current.libertyFacilities.employment),hotelStaff=employment.filter(e=>e.contractId==='hotel'),airportStaff=employment.filter(e=>e.contractId==='airport');assert.ok(hotelStaff.length>0);assert.ok(airportStaff.length>0);assert.ok(hotelStaff.every(e=>loaded.runtime.purposeFor(e.physicalId)==='hotel'));assert.ok(airportStaff.every(e=>e.physicalId==='METRO:airport'));assert.ok(employment.every(e=>e.physicalId),'every existing employed resident needs a physical workplace');
  assert.equal(new Set(current.cityVisitors.visitors.map(v=>v.nativeGeography.homeUnitId)).size,2);Engine.activateNativeLifecycle();assert.equal(current.libertyLifecycle.visitorVersion,1);assert.equal(validateLibertyNativeWorld(current,loaded.runtime).visitors,2);assert.equal(loaded.runtime.visitors.stats().bedCapacity,665);
  const saved=structuredClone(current),exact=JSON.stringify(saved);Engine.restoreState(saved);assert.equal(JSON.stringify(Engine.getRawState()),exact);
  assert.equal(Engine.migrateNativeVisitors().alreadyMigrated,true);assert.equal(JSON.stringify(Engine.getRawState()),exact);
 }finally{cleanup();}
});
test('an existing paid/rail journey or an invalid room contract rejects hotel migration without a partial visitor move',()=>{
 const world=fixture({migrate:false});try{
  world.cityVisitors.visitors[0].onTrain=true;const before=JSON.stringify(world.cityVisitors);assert.throws(()=>Engine.migrateNativeVisitors(),/awaits all journeys/);assert.equal(JSON.stringify(world.cityVisitors),before);world.cityVisitors.visitors[0].onTrain=false;
  delete world.cityVisitors.hotels[world.cityVisitors.visitors[0].hotelId].rooms[world.cityVisitors.visitors[0].id];const noRoom=JSON.stringify(world.cityVisitors);assert.throws(()=>Engine.migrateNativeVisitors(),/prepaid room/);assert.equal(JSON.stringify(world.cityVisitors),noRoom);
 }finally{cleanup();}
});
test('a real global visitor tick walks/boards metro to its prepaid room, then pays for food and shopping only at the actual source doors',async()=>{
 let world=fixture({guests:1}),v=world.cityVisitors.visitors[0];try{
  const id=v.id,brain=v.brain.id,home=v.homeId,hotel=await arrive(id,home,'checking into the prepaid hotel','metro');world=hotel.world;v=hotel.v;assert.equal(v.brain.id,brain);assert.equal(world.cityVisitors.hotels[v.hotelId].rooms[v.id].checkedIn,true);assert.ok(hotel.saved);assert.equal(v.kind,'visitor');
  const merchant=world.businesses['corner-shop'],stock=merchant.inventory;v.action='shopping';Engine.needsAndActivities(v,Engine.gameClock(),0);assert.equal(merchant.inventory,stock,'being at the hotel must not count as being at a shop');
  const food=loaded.runtime.visitors.nearby('food',v,Engine.gameClock())[0];assert.ok(food);({world,v}=await arrive(id,food.id));v.hunger=70;const cash=v.money,supply=Engine.liquidMoneySupply(),subsidies=world.welfare.foodSubsidies,foodStock=world.businesses.market.inventory,foodCash=world.businesses.market.cash;Engine.needsAndActivities(v,Engine.gameClock(),0);assert.equal(v.money,cash-4);assert.equal(world.businesses.market.inventory,foodStock-1);assert.equal(world.businesses.market.cash,foodCash+4);assert.equal(world.welfare.foodSubsidies,subsidies);assert.equal(v.nativeGeography.lastMealSiteId,food.id);assert.ok(v.hunger<20);assert.ok(Math.abs(Engine.liquidMoneySupply()-supply)<1e-6);
  const shop=loaded.runtime.visitors.nearby('shopping',v,Engine.gameClock())[0];assert.ok(shop);({world,v}=await arrive(id,shop.id));v.action='shopping';const goods=world.businesses['corner-shop'],price=goods.price,beforeGoods=goods.inventory,beforeCash=v.money;Engine.needsAndActivities(v,Engine.gameClock(),0);assert.equal(goods.inventory,beforeGoods-1);assert.equal(v.money,beforeCash-price);assert.equal(v.nativeGeography.lastShoppingSiteId,shop.id);assert.equal(v.possessions.generalGoods,1);assert.ok(v.placesVisited.includes(shop.id));assert.ok(v.placesVisited.includes(food.id));assert.equal(v.brain.id,brain);assert.equal(v.jobId,null);assert.equal(v.householdId,null);assert.equal(world.flies.length,8);assert.equal(validateLibertyNativeVisitors(world,loaded.runtime).visitors,1);
  const checkpoint=structuredClone(world),before=JSON.stringify(checkpoint);Engine.restoreState(checkpoint);assert.equal(JSON.stringify(Engine.getRawState()),before);const invalid=structuredClone(checkpoint);invalid.cityVisitors.visitors[0].x+=100;assert.throws(()=>Engine.restoreState(invalid),/position/);assert.equal(Engine.getRawState(),checkpoint);
 }finally{cleanup();}
});
test('guest mortality returns its estate abroad exactly once and does not create a resident death or destroy its saved brain',()=>{
 const world=fixture({guests:1}),v=world.cityVisitors.visitors[0];try{
  const estate=v.money+v.savings,brain=JSON.stringify(v.brain),outflow=world.cityVisitors.externalOutflow,deaths=world.deaths;v.health=0;Engine.tickFly(v,Engine.gameClock());assert.equal(v.alive,false);assert.equal(v.departed,true);assert.equal(v.money+v.savings,0);assert.equal(world.cityVisitors.externalOutflow,outflow+estate);assert.equal(world.cityVisitors.visitorFatalities,1);assert.equal(world.deaths,deaths);assert.equal(JSON.stringify(v.brain),brain);assert.equal(world.cityVisitors.hotels[v.hotelId].rooms[v.id],undefined);Engine.tickFly(v,Engine.gameClock());assert.equal(world.cityVisitors.externalOutflow,outflow+estate);
 }finally{cleanup();}
});
test('natural source visitors check into their reserved hotel first; clock expiry sends them to Francis without deleting or charging them again',async()=>{
 let world=fixture({guests:1}),v=world.cityVisitors.visitors[0];try{
  await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.equal(v.targetLocationId,v.homeId);assert.equal(v.traveling,true);assert.equal(v.pendingAction,'checking into the prepaid hotel');const before=structuredClone(world);await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.doesNotThrow(()=>validateLibertyNativeVisitorTransition(before,world,loaded.runtime));
  for(const corrupt of[w=>w.cityVisitors.visitors=[],w=>w.cityVisitors.visitors[0].brain.id=w.flies[0].brain.id,w=>w.cityVisitors.visitors[0].hotelPaid++,w=>w.cityVisitors.visitors[0].hansdrexAirlineReceipts.inbound.amount++,w=>w.cityVisitors.hotels[v.hotelId].rooms[v.id].paid++]){const bad=structuredClone(world);corrupt(bad);assert.throws(()=>validateLibertyNativeVisitorTransition(before,bad,loaded.runtime));}
  // A paid leg stays committed even if the stay expires halfway to the hotel.
  v.departAt=world.simulationAgeSeconds-1;const target=v.targetLocationId;await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.equal(v.targetLocationId,target);assert.equal(v.departed,false);assert.equal(v.alive,true);
  let steps=0;while(v.traveling&&steps++<4000)await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.ok(steps<4000);assert.equal(loaded.runtime.visitors.isAtLocation(v.homeId,v),true);assert.equal(world.cityVisitors.hotels[v.hotelId].rooms[v.id].checkedIn,true);
  const ticket=JSON.stringify(v.hansdrexAirlineReceipts);await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.equal(v.targetLocationId,'airport');steps=0;while(v.traveling&&steps++<4000)await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.ok(steps<4000);await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.equal(v.nativeGeography.currentId,'METRO:airport');assert.equal(v.visitorPhase,'airport-wait');assert.equal(v.departed,false);assert.equal(v.alive,true);assert.equal(JSON.stringify(v.hansdrexAirlineReceipts),ticket);
 }finally{cleanup();}
});
