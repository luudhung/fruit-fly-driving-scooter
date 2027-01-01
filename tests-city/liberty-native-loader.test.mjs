import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs/promises';
import{loadLibertyNativeRuntime,nativeManifestURL,nativeResidentState}from'../worker/liberty-native-loader.mjs';
import{freshState,getRawState,setCityProfile,setResidentGeography,migrateResidentGeography,activateNativeLifecycle,restoreState,tick}from'../worker/civilization-engine.mjs';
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
