import test from'node:test';import assert from'node:assert/strict';
import{freshState,getRawState,getState,setCityProfile,setResidentGeography,migrateResidentGeography,startJourney,moveFly,liquidMoneySupply}from'../worker/civilization-engine.mjs';
import{createLibertyResidentGeography}from'../worker/liberty-resident-geography.mjs';import{createLibertyMetroItineraryPlanner}from'../worker/liberty-metro-itinerary.mjs';import{metroFixture,metroSourceNavigation}from'./fixtures/liberty-metro.mjs';
import{createLibertySourcePaths}from'../worker/liberty-source-paths.mjs';
import{projectLocalDocument,diffLocalDocument,viewLocalDelta,commitLocalDelta}from'../worker/local-host-delta.mjs';
import{saveLocalHostBase,appendLocalHostDelta,loadLocalHostJournal}from'../cloudflare/src/local-host-journal.mjs';
const revision='1234567890abcdef';
function fixture(){setCityProfile('liberty');freshState();const world=getRawState(),f=world.flies.find(f=>f.alive&&!f.traveling&&!f.onPlane&&!f.onTrain&&!f.cityService&&!f.urbanTask);world.flies=[f];f.currentLocationId=f.homeId;f.money=100;f.savings=10;f.transitPass=false;const row=(id,purpose,x,z)=>({id,entranceId:id,name:id,purpose,x,y:0,z,capacity:2000,openHours:[0,24]}),catalog={version:1,coordinateSpace:'native-y-up',worldScaleApplied:1,locations:[row('HOME','housing',-20,0),row('FOOD','food',1000,1020),row('SHOP','shopping',1010,1020)]};
 const navigation=metroSourceNavigation(),services=metroFixture(),metro=createLibertyMetroItineraryPlanner({services,revision,routeWalk:navigation.route,sourcePaths:createLibertySourcePaths(navigation,1),stationAllowed:()=>true}),runtime=createLibertyResidentGeography({catalog,navigation,revision,logicalPurposes:{market:'food'},worldScale:1,metro});setResidentGeography(runtime);migrateResidentGeography();return{world,f,runtime,metro};}
const cleanup=()=>{freshState();setResidentGeography(null);setCityProfile('reference');};
test('a canonical resident pays once, boards both physical trains, cold-resumes and arrives only after alighting and walking out',async()=>{
 let{world,f,metro,runtime}=fixture();try{const brainId=f.brain.id,job=f.jobId,unit=f.housingUnitId,supply=liquidMoneySupply(),expenses=f.expensesLifetime;
  const records=new Map(),storage={get:async key=>structuredClone(records.get(key)),put:async(key,value)=>{records.set(key,structuredClone(value));},delete:async key=>records.delete(key)};storage.transaction=async fn=>fn(storage);
  const base=JSON.parse(JSON.stringify(world)),document=projectLocalDocument(base),lease={epoch:1,sequence:0};await saveLocalHostBase(storage,document,lease);
  assert.equal(startJourney(f,{id:'market',mode:'metro',action:'getting a meal'}),true);const plan=f.nativeGeography.metroItinerary;assert.equal(metro.boardings(plan).length,2);const startLocation=f.currentLocationId;let resumed=false,seen=new Set(),boardings=0;const index=world.flies.indexOf(f);
  for(let i=0;i<2000&&f.traveling;i++){world.simulationAgeSeconds+=world.timeScale;moveFly(f);const wallet=f.money;moveFly(f);assert.equal(f.money,wallet,'same clock cannot charge again');if(f.onTrain){seen.add(f.metroTrainId);assert.equal(f.currentLocationId,startLocation);const sample=metro.sample(f.nativeGeography.metroItinerary,f.nativeGeography.metroClock);assert.ok(Math.hypot(f.x-sample.x,f.y-.9-sample.y,f.z-sample.z)<1e-8);if(!resumed){
    const next=projectLocalDocument(JSON.parse(JSON.stringify(world))),patch=JSON.parse(JSON.stringify(diffLocalDocument(document,next,{flatRouteRecords:true})));viewLocalDelta(document,patch);await appendLocalHostDelta(storage,next,{epoch:1,sequence:1,baseSequence:0,patch},{...lease,sequence:1});commitLocalDelta(document,patch);
    const cold=await loadLocalHostJournal(storage,base);assert.deepEqual(cold.document,next);const untouched=structuredClone(cold.state);assert.equal(runtime.validateCheckpoint(cold.state).metroItineraries,1);assert.deepEqual(cold.state,untouched);assert.equal(cold.state.timeScale,15);assert.equal(cold.state.simulationAgeSeconds,world.simulationAgeSeconds);assert.deepEqual(cold.state.transit,world.transit);const clone=cold.state.flies.find(p=>p.id===f.id);assert.deepEqual(clone.brain,JSON.parse(JSON.stringify(f.brain)));assert.deepEqual(clone.nativeGeography.metroItinerary,JSON.parse(JSON.stringify(plan)));world.flies[index]=clone;f=clone;resumed=true;}}
   if(f.traveling){const publicPerson=getState({observer:true}).flies[0];assert.equal(publicPerson.nativeGeography.metroItinerary,undefined);assert.equal(publicPerson.nativeGeography.metroEvents,undefined);}boardings=f.metroBoardingsThisTrip;
  }
  assert.equal(f.traveling,false);assert.equal(f.currentLocationId,'market');assert.equal(f.nativeGeography.currentId,'FOOD');assert.deepEqual([f.x,f.y,f.z],[1000,.9,1020]);assert.equal(f.money,99.5);assert.equal(f.expensesLifetime-expenses,.5);assert.equal(seen.size,2);assert.equal(boardings,2);assert.equal(world.transit.boardings,2);assert.equal(world.transit.transfers,1);assert.equal(world.transit.completedTrips,2);assert.equal(f.brain.id,brainId);assert.equal(f.jobId,job);assert.equal(f.housingUnitId,unit);assert.ok(Math.abs(liquidMoneySupply()-supply)<1e-7);assert.equal(resumed,true);assert.equal(f.brain.memory.episodes.filter(e=>e.kind==='metro_fare').length,1);
 }finally{cleanup();}
});
test('an unavailable fare leaves the same passenger on a real exit path rather than attaching to a departed train',()=>{
 const{world,f}=fixture();try{f.money=0;f.savings=0;const supply=liquidMoneySupply();assert.equal(startJourney(f,{id:'market',mode:'metro',action:'getting a meal'}),true);let denied=false;
  for(let i=0;i<1000&&f.traveling;i++){world.simulationAgeSeconds+=world.timeScale;moveFly(f);assert.equal(f.onTrain,false);denied||=String(f.pendingAction).includes('fare is unavailable');}
  assert.equal(denied,true);assert.equal(f.traveling,false);assert.ok(f.currentLocationId.startsWith('METRO:'));assert.equal(f.y,.9);assert.equal(f.money,0);assert.equal(f.savings,0);assert.equal(f.metroBoardingsThisTrip,0);assert.equal(liquidMoneySupply(),supply);
 }finally{cleanup();}
});

test('metro checkpoint preflight rejects missing paid/boarded receipts and wrong physical train positions without replaying fares',()=>{
 const{world,f,runtime}=fixture();try{
  assert.equal(startJourney(f,{id:'market',mode:'metro',action:'getting a meal'}),true);
  for(let i=0;i<1000&&!f.onTrain;i++){world.simulationAgeSeconds+=world.timeScale;moveFly(f);}
  assert.equal(f.onTrain,true);const saved=JSON.parse(JSON.stringify(world)),wallet=f.money;assert.equal(runtime.validateCheckpoint(saved).metroItineraries,1);
  for(const corrupt of[
   w=>w.flies[0].nativeGeography.metroEvents.pop(),w=>w.flies[0].nativeGeography.metroEvents.push('fare:999'),
   w=>w.flies[0].metroTrainId='other-train',w=>w.flies[0].y+=4,w=>w.flies[0].nativeGeography.metroClock+=10,
   w=>w.flies[0].nativeGeography.metroItinerary.layoutSignature='changed',
  ]){const bad=structuredClone(saved);corrupt(bad);const before=structuredClone(bad);assert.throws(()=>runtime.validateCheckpoint(bad));assert.deepEqual(bad,before);}
  assert.equal(f.money,wallet);assert.deepEqual(saved,JSON.parse(JSON.stringify(world)));
 }finally{cleanup();}
});
