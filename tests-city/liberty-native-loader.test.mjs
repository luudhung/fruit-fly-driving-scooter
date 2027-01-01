import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs/promises';
import{loadLibertyNativeRuntime,nativeManifestURL,nativeResidentState}from'../worker/liberty-native-loader.mjs';
import{freshState,getRawState,setCityProfile,setResidentGeography,migrateResidentGeography,activateNativeLifecycle,restoreState,tick,requestNativeResidentHandover,playerTaxiCommand,startJourney,chooseDestination,tickFly,gameClock}from'../worker/civilization-engine.mjs';
import{LOCATIONS}from'../worker/city-map.mjs';
const root=new URL('../public/',import.meta.url),source=JSON.parse(await fs.readFile(new URL('liberty-residents/manifest.json',root))),seen=[];
const read=async url=>{const u=new URL(url);seen.push(u.pathname);return new Response(await fs.readFile(new URL('.'+u.pathname,root)));};
let loaded;
test('the portable loader verifies the published bundle and starts/continues the real native engine without any scenery assets',async()=>{
 loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:read,expectedId:source.id});assert.equal(loaded.runtime.sourceId,source.id);assert.equal(loaded.runtime.stats().eligible,292);assert.equal(seen.length,7);assert.ok(seen.every(p=>!(/\.glb|textures|roads\.bin|collision/.test(p))));
 setCityProfile('liberty');freshState();setResidentGeography(loaded.runtime);const original=getRawState().flies.map(f=>[f.id,f.brain.id,f.money,f.savings,f.jobId,f.householdId]),migration=migrateResidentGeography();assert.equal(migration.migrated.length,1050);assert.deepEqual(getRawState().flies.map(f=>[f.id,f.brain.id,f.money,f.savings,f.jobId,f.householdId]),original);activateNativeLifecycle();const world=getRawState();assert.equal(world.libertyLifecycle.sourceId,source.id);const saved=JSON.parse(JSON.stringify(world)),before=JSON.stringify(saved);restoreState(saved);assert.equal(JSON.stringify(getRawState()),before);const age=saved.simulationAgeSeconds;await tick({gameSeconds:15,syncBrain:false,serialized:true});assert.equal(getRawState().simulationAgeSeconds,age+15);
 const wrong=structuredClone(getRawState());wrong.libertyLifecycle.sourceId='f'.repeat(64);const adopted=getRawState();assert.throws(()=>restoreState(wrong),/capability/);assert.equal(getRawState(),adopted);
});
test('saved native worlds select an immutable pinned manifest; old worlds do not require one',()=>{
 assert.equal(nativeResidentState({flies:[]}),false);assert.equal(nativeManifestURL('https://source.test/liberty-residents/',{}),'https://source.test/liberty-residents/manifest.json');assert.equal(nativeManifestURL('https://source.test/liberty-residents/',{libertyLifecycle:{sourceId:source.id}}),'https://source.test/liberty-residents/'+source.id+'/manifest.json');assert.throws(()=>nativeManifestURL('https://source.test/liberty-residents/',{libertyGeography:{}}),/pinned/);
});
test('wrong bundle revision or changed descriptors reject before allocating routing or replacing any brain',async()=>{
 let requests=0;await assert.rejects(()=>loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async()=>{requests++;return Response.json(source);},expectedId:'f'.repeat(64)}),/manifest/);assert.equal(requests,1);
 const changed=structuredClone(source);changed.resources.catalog.url='../../private.json';await assert.rejects(()=>loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async()=>Response.json(changed)}),/identity/);
});
test('a real paid taxi finishes before an atomic 1,050-resident handover; a saved drain keeps exact obligations and brains',async()=>{
 setCityProfile('liberty');freshState();setResidentGeography(loaded.runtime);
 let world=getRawState();const f=world.flies[0],destination=LOCATIONS.find(p=>p.id==='market'),pickup={x:f.x,y:f.y,z:f.z},position={x:destination.x,y:destination.y||1.1,z:destination.z},driverId='handover-driver-123';
 Object.assign(f,{indoors:false,traveling:true,transitMode:'walk',targetLocationId:'market',routeWaypoints:[position],routeIndex:0,targetX:position.x,targetZ:position.z});
 const command=action=>playerTaxiCommand({action,driverId,personId:f.id,rideId:'handover-taxi',targetLocationId:'market',pickup,destination:position,position:action==='board'?pickup:position});
 const reserved=command('reserve');assert.equal(reserved.ok,true);assert.equal(command('board').ok,true);
 requestNativeResidentHandover({maxGameSeconds:1800});assert.equal(world.libertyHandover.waiting.some(p=>p.id===f.id&&p.reasons.includes('playerTaxi')),true);
 const idle=world.flies.find(p=>world.libertyHandover.held[p.id]),heldPosition=[idle.x,idle.y,idle.z],heldBrain=idle.brain.id;
 assert.equal(startJourney(idle,{id:'market',action:'new errand'}),false);chooseDestination(idle,gameClock());tickFly(idle,gameClock());assert.deepEqual([idle.x,idle.y,idle.z],heldPosition);assert.equal(idle.brain.id,heldBrain);
 const checkpoint=structuredClone(world),exact=JSON.stringify(checkpoint);restoreState(checkpoint);world=getRawState();assert.equal(JSON.stringify(world),exact);assert.equal(world.flies[0].playerTaxi.status,'aboard');
 const wrong=structuredClone(world);wrong.libertyHandover.sourceId='f'.repeat(64);assert.throws(()=>restoreState(wrong),/capability/);assert.equal(getRawState(),world);
 const receipt=command('finish');assert.equal(receipt.ok,true);assert.equal(command('finish').replayed,true);
 const identities=world.flies.map(p=>[p.id,p.brain.id,p.money,p.savings,p.jobId,p.householdId]),brains=world.flies.map(p=>JSON.stringify(p.brain)),accounts=JSON.stringify(world.playerTaxiAccounts),age=world.simulationAgeSeconds;
 world.paused=true;await tick({syncBrain:false,serialized:true});const adopted=getRawState();assert.equal(adopted.libertyHandover.status,'activated');assert.equal(adopted.libertyHandover.migrated,1050);assert.equal(adopted.libertyLifecycle.sourceId,source.id);assert.equal(adopted.simulationAgeSeconds,age);assert.equal(adopted.timeScale,15);assert.deepEqual(adopted.flies.map(p=>[p.id,p.brain.id,p.money,p.savings,p.jobId,p.householdId]),identities);assert.deepEqual(adopted.flies.map(p=>JSON.stringify(p.brain)),brains);assert.equal(JSON.stringify(adopted.playerTaxiAccounts),accounts);assert.equal(loaded.runtime.validateCheckpoint(adopted).residents,1050);
 const nativeSaved=structuredClone(adopted),nativeExact=JSON.stringify(nativeSaved);restoreState(nativeSaved);assert.equal(JSON.stringify(getRawState()),nativeExact);
 freshState();setResidentGeography(null);setCityProfile('reference');
});
test('a failed address preflight keeps every original resident unconverted and releases their holds',async()=>{
 setCityProfile('liberty');freshState();setResidentGeography(loaded.runtime);const world=getRawState();world.flies[0].currentLocationId='unknown-building-never-surveyed';world.paused=true;
 const before=world.flies.map(p=>JSON.stringify(p));requestNativeResidentHandover();await tick({syncBrain:false,serialized:true});assert.equal(getRawState(),world);assert.equal(world.libertyHandover.status,'deferred');assert.deepEqual(world.libertyHandover.held,{});assert.equal(world.libertyGeography,undefined);assert.equal(world.libertyLifecycle,undefined);assert.deepEqual(world.flies.map(p=>JSON.stringify(p)),before);
 freshState();setResidentGeography(null);setCityProfile('reference');
});
