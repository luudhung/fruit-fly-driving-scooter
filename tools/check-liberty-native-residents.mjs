/** Offline-only synthetic handover and actual engine walking on source roads.
 * No production state, lease, API, network, or deployment is used. */
import fs from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import{decodeLibertyCompactAssetNode}from'./liberty-compact-assets.mjs';
import{readLibertyRoutingSource}from'../src/liberty-routing-source.ts';
import{LibertyRoadRepairs}from'../src/liberty-road-repairs.ts';
import{createLibertyAnchorAccess}from'../worker/liberty-anchor-access.mjs';
import{createLibertyTableNavigation,routingTableIndex,routingTableNode}from'../worker/liberty-routing-tables.mjs';
import{createLibertyResidentGeography}from'../worker/liberty-resident-geography.mjs';
import{freshState,getRawState,getState,setCityProfile,setNeuralSyncEnabled,setResidentGeography,migrateResidentGeography,startJourney,moveFly}from'../worker/civilization-engine.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
globalThis.fetch=async()=>{throw Error('Network forbidden in synthetic source-resident QA');};
const root='public/maps/liberty-city',manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'))),read=async asset=>JSON.parse(await decodeLibertyCompactAssetNode(await fs.readFile(path.join(root,asset.url))));
const start=performance.now(),accessData=await read(manifest.anchorAccess),repairs=new LibertyRoadRepairs(await read(manifest.roadRepairs));
const loaded=await readLibertyRoutingSource(new Response(await fs.readFile(path.join(root,manifest.navigation.url))),{extraEdges:get=>repairs.edgesFor(get)},{compact:manifest.navigation.compact,expectedStoredBytes:manifest.navigation.bytes,expectedFingerprint:accessData.fingerprints.navigation}),tables=loaded.tables;
const access=createLibertyAnchorAccess(accessData,{nodeById:id=>{const i=routingTableIndex(tables,id);return i<0?null:routingTableNode(tables,i);}}),navigation=createLibertyTableNavigation(tables,{anchorAllowed:access.allowed,maxExpansions:250000,maxCachedRoutes:16});
const catalog=JSON.parse(await fs.readFile('validation/liberty-integration/source-catalog/locations.json')),uses=await read(manifest.buildingUses),runtime=createLibertyResidentGeography({catalog,navigation,revision:manifest.release,logicalPurposes:uses.logicalPurposes});
setCityProfile('liberty');setNeuralSyncEnabled(false);freshState();setResidentGeography(runtime);const world=getRawState();
const contracts=()=>hash(world.flies.map(f=>[f.id,f.brain?.id,f.money,f.savings,f.debt,f.jobId,f.housingUnitId,f.householdId])),before=contracts(),brains=hash(world.flies.map(f=>f.brain)),migration=migrateResidentGeography();
assert.equal(contracts(),before);assert.equal(hash(world.flies.map(f=>f.brain)),brains,'Address migration must preserve the entire brain');
const districts={},journeys=[],failures=[];
for(const f of world.flies.filter(f=>f.nativeGeography)){
 const home=runtime.resolve(f.homeId,f),district=home.district;districts[district]=(districts[district]||0)+1;
 if(journeys.filter(j=>j.district===district).length>=2)continue;
 const target=runtime.resolve('market',f);if(!target)continue;
 if(!startJourney(f,{id:'market',mode:'walk',action:'getting a subsidized meal'})){failures.push({id:f.id,district,homeId:home.id,targetId:target.id});continue;}
 const path=structuredClone(f.routeWaypoints),oldCurrent=f.currentLocationId;assert.ok(path.length>=2);moveFly(f,0,.001);assert.equal(f.currentLocationId,oldCurrent);assert.equal(f.traveling,true);
 const saved=structuredClone(f);runtime.advance(saved,100000,1);moveFly(f,0,100000);assert.equal(f.traveling,false);assert.equal(f.currentLocationId,'market');assert.equal(f.nativeGeography.currentId,target.id);
 for(const k of['x','y','z'])assert.ok(Math.abs(saved[k]-f[k])<1e-8);const rendered=getState({selectedId:f.id}).flies.find(p=>p.id===f.id);assert.equal(rendered.nativeGeography.currentId,target.id);
 journeys.push({id:f.id,district,homeId:home.id,sourceDoorId:target.id,waypoints:path.length,pathSha256:hash(path),arrival:{x:f.x,y:f.y,z:f.z},brainId:f.brain.id,logicalContract:'market',savedItineraryResumed:true});
}
assert.equal(contracts(),before,'Walking cannot invent payroll, fares or replacement residents');assert.equal(journeys.length,10,'Exercise two actual canonical walks in all five source boroughs');
const report={status:'passed-staged-native-resident-walking',productionTouched:false,scope:'Synthetic engine address migration and actual startJourney/moveFly on approved source access; production activation, global lifecycle, car/metro/airport and native save protocol remain pending.',release:manifest.release,navigationSha256:loaded.fingerprint,catalogSha256:hash(catalog),residents:world.flies.filter(f=>f.alive).length,registry:runtime.stats(),migration:{migrated:migration.migrated.length,deferred:migration.deferred.length,unmapped:migration.unmapped.length,assignedHouseholds:migration.assignedHouseholds},districts,journeys,attemptedUnreachable:failures.length,identityAndContractsPreserved:contracts()===before,wholeBrainPreservedDuringHandover:true,milliseconds:performance.now()-start};
await fs.mkdir('work/native-residents',{recursive:true});await fs.writeFile('work/native-residents/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,residents:report.residents,registry:report.registry,migration:report.migration,districts,journeys:journeys.length,attemptedUnreachable:failures.length,milliseconds:report.milliseconds}));setResidentGeography(null);
