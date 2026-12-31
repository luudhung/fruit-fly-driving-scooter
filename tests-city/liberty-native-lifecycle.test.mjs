import test from'node:test';import assert from'node:assert/strict';
import{freshState,getRawState,setCityProfile,setResidentGeography,migrateResidentGeography,activateNativeLifecycle,restoreState,tick,gameClock,liquidMoneySupply,startJourney,completePregnancy}from'../worker/civilization-engine.mjs';
import{createLibertyResidentGeography}from'../worker/liberty-resident-geography.mjs';import{buildLibertyRoutingTables,createLibertyTableNavigation}from'../worker/liberty-routing-tables.mjs';
function fixture(){
 setCityProfile('liberty');freshState();const world=getRawState(),people=world.flies.filter(f=>f.alive&&!f.traveling&&!f.onPlane&&!f.onTrain&&!f.cityService&&!f.urbanTask&&!f.publicServiceRole).slice(0,8),f=people[0];
 for(const f of people)Object.assign(f,{currentLocationId:f.homeId,jobId:'clerk',jobTitle:'market vendor',wage:4.8,preferredWorkStart:8,preferredWorkHours:8,workMinutesToday:0,hunger:10,thirst:5,energy:100,health:100,sleepDebt:0,illness:null,recoveringEnergy:false,sleeping:false,actionUntil:0,businessId:null,businessEmployeeOf:null,facilityEmployment:null,internationalWork:null,publicServicePayrollManaged:false});world.flies=people;world.welfare.lastImmigrationDay=1;
 const row=(id,purpose,x,z)=>({id,entranceId:id,name:id,purpose,type:purpose==='housing'?'home':purpose==='food'?'food':purpose==='shopping'?'shop':'social',x,y:3,z,capacity:2000,openHours:[0,24]});
 const catalog={version:1,coordinateSpace:'native-y-up',worldScaleApplied:1,locations:[row('H','housing',1000,1000),row('M','food',1000,1100),row('S','shopping',1100,1100),row('P','park',1100,1000),row('C','health',1100,1120),row('U','industrial',1100,1160),row('E','education',1050,1160)]},graph={nodes:catalog.locations.map(r=>({...r,modes:['walk']})),edges:catalog.locations.slice(1).map(p=>({from:'H',to:p.id}))},navigation=createLibertyTableNavigation(buildLibertyRoutingTables(graph),{anchorDistance:1,anchorAllowed:(p,n)=>Math.abs(p.x-n.x)<.001&&Math.abs(p.z-n.z)<.001}),runtime=createLibertyResidentGeography({catalog,navigation,revision:'1234567890abcdef',logicalPurposes:{market:'food',grocery:'food',bakery:'food',restaurant:'food','corner-shop':'shopping',park:'park','hospital-central':'health',clinic:'health',school:'education','riverside-school':'education','north-school':'education'}});setResidentGeography(runtime);migrateResidentGeography();return{world,f,runtime};
}
function cleanup(){freshState();setResidentGeography(null);setCityProfile('reference');}
test('native adoption requires an explicit full lifecycle capability and rejects corrupt saves without changing the running world',async()=>{
 const{world,f,runtime}=fixture();try{
  const before=JSON.stringify(world),brain=f.brain;
  assert.throws(()=>restoreState(structuredClone(world)),/awaits host capability/);assert.equal(JSON.stringify(world),before);assert.equal(getRawState(),world);
  activateNativeLifecycle();assert.equal(f.brain,brain);const checkpoint=JSON.parse(JSON.stringify(world)),saved=JSON.stringify(checkpoint);restoreState(checkpoint);assert.equal(JSON.stringify(getRawState()),saved,'restore adopts the exact saved values, without running old-map migrations');
  for(const mutate of[w=>w.flies[0].money=NaN,w=>w.flies[0].brain.memory=null,w=>w.libertyGeography.revision='f'.repeat(16),w=>w.housing.households[w.flies[0].householdId].members=[]]){const bad=structuredClone(checkpoint);mutate(bad);assert.throws(()=>restoreState(bad));assert.equal(getRawState(),checkpoint);assert.equal(JSON.stringify(checkpoint),saved);}
  setResidentGeography(null);assert.throws(()=>restoreState(structuredClone(checkpoint)),/matching runtime/);assert.equal(getRawState(),checkpoint);setResidentGeography(runtime);
 }finally{cleanup();}
});
test('the actual global source tick advances shared services and saves/restores a physical journey without extra brain instances',async()=>{
 const{world,f,runtime}=fixture();try{
  const brainId=f.brain.id;world.simulationAgeSeconds=7.9*3600;activateNativeLifecycle();const started=startJourney(f,{id:'market',action:'going to work',mode:'walk'});assert.equal(started,true);
  await tick({gameSeconds:15,serialized:true,syncBrain:false});assert.ok(f.traveling);assert.equal(f.brain.id,brainId);assert.equal(world.libertyLifecycle.steps,1);assert.equal(world.libertyFacilities.lastSampleAt,world.simulationAgeSeconds);
  const mid=JSON.parse(JSON.stringify(world)),at=mid.simulationAgeSeconds,position=[f.x,f.y,f.z],cash=f.money;restoreState(mid);assert.deepEqual([getRawState().flies[0].x,getRawState().flies[0].y,getRawState().flies[0].z],position);assert.equal(getRawState().flies[0].money,cash);
  await tick({gameSeconds:600,serialized:true,syncBrain:false});const resumed=getRawState(),person=resumed.flies[0];assert.equal(resumed.simulationAgeSeconds,at+600);assert.equal(person.brain.id,brainId);assert.ok(Math.hypot(person.x-position[0],person.z-position[2])>0);assert.equal(resumed.libertyLifecycle.steps,41);assert.equal(runtime.validateCheckpoint(resumed).residents,8);assert.equal((resumed.simulationFaults?.total||0),0);assert.equal(resumed.timeScale,15);
 }finally{cleanup();}
});
test('a native child receives its real household source home and independent brain, not an old-map position or invented cash',()=>{
 const{world,f,runtime}=fixture();try{
  Object.assign(f,{sex:'F',pregnancyDueAt:-1,pregnancyBy:'FATHER'});const father=structuredClone(f);father.id='FATHER';father.brain.id='FATHER-BRAIN';father.sex='M';father.pregnancyDueAt=null;world.flies.push(father);world.housing.households[f.householdId].members.push(father.id);migrateResidentGeography();activateNativeLifecycle();const supply=liquidMoneySupply(),before=world.flies.length,oldBrains=world.flies.map(f=>f.brain.id);completePregnancy(f);const children=world.flies.slice(before);assert.ok(children.length>0);
  for(const child of children){assert.equal(child.nativeGeography.homeId,f.nativeGeography.homeId);assert.equal(child.householdId,f.householdId);assert.ok(!oldBrains.includes(child.brain.id));assert.equal(child.money,0);assert.equal(child.savings,0);assert.equal(child.x,f.homeX);assert.equal(child.z,f.homeZ);}
  assert.ok(Math.abs(liquidMoneySupply()-supply)<1e-6);assert.equal(runtime.validateCheckpoint(world).residents,world.flies.length);
 }finally{cleanup();}
});
