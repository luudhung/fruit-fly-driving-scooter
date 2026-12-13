import test from'node:test';import assert from'node:assert/strict';
import{freshState,getRawState,getState,setCityProfile,setResidentGeography,migrateResidentGeography,startJourney,moveFly,needsAndActivities,restoreState,tick}from'../worker/civilization-engine.mjs';
import{createLibertyResidentGeography}from'../worker/liberty-resident-geography.mjs';
import{buildLibertyRoutingTables,createLibertyTableNavigation}from'../worker/liberty-routing-tables.mjs';
test('actual engine dispatches native movement and preserves the resident brain; food consumption waits for physical arrival',async()=>{
 setCityProfile('liberty');freshState();const world=getRawState(),f=world.flies.find(f=>f.alive&&!f.traveling&&!f.onPlane&&!f.onTrain&&!f.cityService&&!f.urbanTask),before=JSON.stringify([f.id,f.brain,f.jobId,f.housingUnitId,f.money,f.savings]);
 const row=(id,purpose,x,z)=>({id,entranceId:id,name:id,purpose,x,y:3,z,capacity:2000}),catalog={version:1,coordinateSpace:'native-y-up',worldScaleApplied:1,locations:[row('H','housing',1000,1000),row('M','food',1000,1100),row('S','shopping',1100,1100)]};
 const graph={nodes:catalog.locations.map(r=>({...r,modes:['walk']})),edges:[{from:'H',to:'M'},{from:'M',to:'S'}]},navigation=createLibertyTableNavigation(buildLibertyRoutingTables(graph),{anchorDistance:1,anchorAllowed:(p,n)=>Math.abs(p.x-n.x)<.001&&Math.abs(p.z-n.z)<.001});
 const runtime=createLibertyResidentGeography({catalog,navigation,revision:'1234567890abcdef',logicalPurposes:{market:'food'}});setResidentGeography(runtime);
 try{
  const priorLocation=f.currentLocationId;f.currentLocationId=f.homeId;const report=migrateResidentGeography();assert.ok(report.migrated.includes(f.id));assert.equal(JSON.stringify([f.id,f.brain,f.jobId,f.housingUnitId,f.money,f.savings]),before);
  assert.equal(startJourney(f,{id:'market',action:'getting a subsidized meal',mode:'walk'}),true);assert.equal(f.currentLocationId,f.homeId);moveFly(f,0,1);assert.ok(f.z>700&&f.z<770);assert.equal(f.currentLocationId,f.homeId);assert.equal(f.indoors,false);
  f.hunger=80;needsAndActivities(f,undefined,0);assert.equal(f.hunger,80,'travelling residents cannot consume food at the target');
  moveFly(f,0,10000);assert.equal(f.currentLocationId,'market');assert.equal(f.nativeGeography.currentId,'M');assert.ok(Math.abs(f.z-770)<1e-8);assert.equal(f.brain.memory.episodes.at(-1).kind,'arrived');
  const publicState=getState({selectedId:f.id}),publicPerson=publicState.flies.find(p=>p.id===f.id);assert.equal(publicPerson.nativeGeography.currentId,'M');assert.equal(publicPerson.currentLocationId,'M');assert.equal(publicPerson.homeId,'H');assert.equal(publicPerson.z,770);assert.ok(publicState.locations.some(l=>l.id===publicPerson.currentLocationId));assert.equal(f.currentLocationId,'market','logical financial contract remains private');const saved=structuredClone(world),age=world.simulationAgeSeconds;assert.throws(()=>restoreState(saved),/host capability/);assert.equal(getRawState(),world);await assert.rejects(tick({gameSeconds:120}),/not activated/);assert.equal(world.simulationAgeSeconds,age);f.currentLocationId=priorLocation;
 }finally{freshState();setResidentGeography(null);setCityProfile('reference');}
});
