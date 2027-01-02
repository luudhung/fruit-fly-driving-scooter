import {validateLibertyNativeVisitorTransition}from'../worker/liberty-native-visitors.mjs';
import {libertyObserverSnapshot}from '../worker/liberty-observer.mjs';
import {validateLibertyHandoverCheckpoint,libertyHandoverLeaseClock}from'../worker/liberty-handover-checkpoint.mjs';
import {beginLibertyResidentHandover,validateLibertyResidentHandover,updateLibertyResidentHandover}from'../worker/liberty-resident-handover.mjs';
import {validateCheckpointObserver,checkpointObserverForStream,decodeCheckpointObserver,encodeCheckpointObserver} from '../worker/local-observer.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readJsonStream,jsonValueStream} from '../worker/json-stream.mjs';
import * as Delta from '../worker/local-host-delta.mjs';
import * as Journal from '../cloudflare/src/local-host-journal.mjs';
import {LOCAL_HOST_TTL_MS,localHostSnapshot,mergeLocalHostCheckpoint,localHostClaimStream,localHostCheckpointStream,readLocalHostCheckpoint} from '../worker/local-host-state.mjs';

function fixture(options={}){
 let commands=[];
 let state=options.state?structuredClone(options.state):{worldId:'WORLD-A',mapVersion:36,simulationAgeSeconds:10000,timeScale:120,flies:[
  {id:'A',alive:true,x:0,z:0,health:100,brain:{id:'B'}},
  {id:'D',alive:false,x:2,z:3,health:0,brain:{id:'ARCHIVED'}},
 ]},ticks=0,saves=0,loads=[],mappedSaves=0,mappedGate=null,failMapped=false,restores=0,normalizers=0,journalOptions=[];
 if(!options.state){state.flies[1].brain.memory={episodes:[{at:9000,text:'Archived resident lifetime memory'}]};state.history=[{type:'death',residentId:'D',at:9000}];}
 let source=fs.readFileSync(new URL('../cloudflare/src/index.mjs',import.meta.url),'utf8');
 source=source.replace(/^export \{FlyWire[^\n]*\n/m,'').replace(/^import[\s\S]*?from\s+["'][^"']+["'];\n/gm,'');
 source=source.slice(0,source.indexOf('\nexport default')).replace('export class CivilizationWorld','class CivilizationWorld');
 let savedBase=structuredClone(state),baseSavedAt=Date.now();
 const deps={...options.nativeDeps,setCityProfile:()=>{},libertyObserverSnapshot,validateLibertyNativeVisitorTransition,beginLibertyResidentHandover,validateLibertyResidentHandover,validateLibertyHandoverCheckpoint,libertyHandoverLeaseClock,validateCheckpointObserver,checkpointObserverForStream,decodeCheckpointObserver,readJsonStream,jsonValueStream,...Delta,...Journal,loadLocalHostJournal:async(...args)=>{journalOptions.push(args[4]);return Journal.loadLocalHostJournal(...args);},MAP_VERSION:state.mapVersion,LOCAL_HOST_TTL_MS,localHostSnapshot,mergeLocalHostCheckpoint,localHostClaimStream,localHostCheckpointStream,readLocalHostCheckpoint,DurableObject:class{},
 loadSnapshotHeader:async()=>({state:structuredClone({...savedBase,flies:[]}),lastWallClockMs:Date.now(),savedAtMs:baseSavedAt,stats:{}}),
 loadSnapshot:async(_storage,{mapResident}={})=>{loads.push(mapResident);const snapshot=structuredClone(savedBase);if(mapResident)snapshot.flies=snapshot.flies.map(mapResident).filter(Boolean);return {state:snapshot,lastWallClockMs:Date.now(),savedAtMs:baseSavedAt,stats:{}};},
 saveSnapshot:async()=>{saves++;return{};},exportSnapshot:()=>Journal.localHostExportStream(savedBase,Delta.projectLocalDocument(savedBase),'WORLD-A'),
 saveSnapshotMapped:async(_storage,document)=>{mappedSaves++;if(mappedGate)await mappedGate;if(failMapped){failMapped=false;throw Error('mapped publication failed');}const merged=await new Response(Journal.localHostExportStream(savedBase,document,'WORLD-A')).json();savedBase=merged.state;baseSavedAt=Date.now();return{chunks:1};},
 exportSnapshotMapped:(_storage,worldId,document)=>Journal.localHostExportStream(savedBase,document,worldId),freshState:()=>state,
 restoreState:s=>{options.restore?.(s);restores++;state=s;},getRawState:()=>state,getState:()=>{normalizers++;return{simulationAgeSeconds:state?.simulationAgeSeconds};},snapshotLooksUsable:()=>true,setNeuralSyncEnabled:()=>{},
 countries:{requestConflict:command=>{if(!commands.some(c=>c.requestId===command.requestId))commands.push(command);return {accepted:true,requestId:command.requestId};}},getSimulationConfig:()=>({gameSecondsPerRealSecond:120}),neuralActors:()=>state.flies.filter(f=>f.alive),
 tick:async({gameSeconds})=>{ticks++;state.simulationAgeSeconds+=gameSeconds;},getNeuralAgents:()=>[],applyNeuralOutputs:()=>({}),markNeuralCycleFailed:()=>{},getNeuralStatus:()=>({})};
 const Class=new Function(...Object.keys(deps),source+'\nreturn CivilizationWorld;')(...Object.values(deps));
 const metadata=new Map();let failTransaction=false;
 const baseStorage={get:async key=>structuredClone(metadata.get(key)),put:async(key,value)=>metadata.set(key,structuredClone(value)),delete:async key=>metadata.delete(key)};
 const storage={...baseStorage,transaction:async fn=>{const copy=new Map([...metadata].map(([k,v])=>[k,structuredClone(v)]));const tx={get:async k=>structuredClone(copy.get(k)),put:async(k,v)=>{if(failTransaction){failTransaction=false;throw Error('disk unavailable');}copy.set(k,structuredClone(v));},delete:async k=>copy.delete(k)};const result=await fn(tx);metadata.clear();for(const [k,v]of copy)metadata.set(k,v);return result;}};
 const ctx={storage:{...storage,getAlarm:async()=>Date.now()+5000,setAlarm:async()=>{}},blockConcurrencyWhile:fn=>fn(),waitUntil:()=>{}};
 const world=new Class(ctx,{NEURAL_ENABLED:'0',...options.env});
 const post=(path,body)=>world.fetch(new Request('https://city/api/civilization/local/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
 const claim=async()=>{
  const response=await post('claim',{clientId:'test',clientProtocol:3,clientMapVersion:savedBase.mapVersion,...(options.nativeDeps?{nativeResidentVersion:1,nativeVisitorVersion:1,nativeAirportVersion:2,nativeHandoverVersion:1}:{})});
  const data=response.headers.get('content-encoding')==='gzip'?await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json():await response.json();
  if(data.granted){assert.equal(response.headers.get('x-city-host-token'),data.lease.token);assert.equal(Number(response.headers.get('x-city-host-epoch')),data.lease.epoch);}
  return data;
 };
 let baseline=null;
 const save=async body=>{
  const {state:incoming,...metadata}=body;
  if(!baseline)baseline=Delta.projectLocalDocument(localHostSnapshot(savedBase));
  const next=Delta.projectLocalDocument(incoming);
  const document={...metadata,baseSequence:Number(metadata.baseSequence??metadata.sequence-1),patch:Delta.diffLocalDocument(baseline,next)};
  const packed=await new Response(new Blob([JSON.stringify(document)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const response=await world.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',headers:{'content-type':'application/x-city-delta+gzip'},body:packed}));
  if(response.ok&&!metadata.retry)baseline=structuredClone(next);
  return response;
 };
 const restart=(version,{emptyEngine=false,mutateRestore=false}={})=>{if(emptyEngine)state=null;const nextDeps={...deps,MAP_VERSION:version,restoreState:s=>{restores++;state=s;state.mapVersion=version;if(mutateRestore){state.initializedServices=true;state.flies[0].brain.initializerMutation=true;}}};const Next=new Function(...Object.keys(nextDeps),source+'\nreturn CivilizationWorld;')(...Object.values(nextDeps));return new Next(ctx,{NEURAL_ENABLED:'0'});};
 return {world,claim,post,save,restart,metadata,commands,loads,get journalOptions(){return journalOptions;},get restores(){return restores;},get normalizers(){return normalizers;},get savedBase(){return savedBase;},failNext:()=>{failTransaction=true;},failNextMapped:()=>{failMapped=true;},holdMapped(){let release;mappedGate=new Promise(r=>{release=r;});return release;},get mappedSaves(){return mappedSaves;},get state(){return state;},get ticks(){return ticks;},get saves(){return saves;}};
}

const assertArchiveRetained=t=>{
 assert.equal(t.state.flies.some(f=>f.id==='D'),false,'historical brain models stay out of live engine/service maps');
 assert.equal(t.savedBase.flies.find(f=>f.id==='D').brain.id,'ARCHIVED');
 assert.deepEqual(t.savedBase.flies.find(f=>f.id==='D').brain.memory.episodes,[{at:9000,text:'Archived resident lifetime memory'}]);
 assert.deepEqual(t.savedBase.history,[{type:'death',residentId:'D',at:9000}]);
};

test('cold background startup always streams only living residents while retaining the full durable archive',async()=>{
 const t=fixture();await t.world.ready;
 assert.equal(t.loads.length,1);assert.equal(typeof t.loads[0],'function');
 assert.deepEqual(t.state.flies.map(f=>f.id),['A']);assertArchiveRetained(t);
});

const recentDeath=i=>({id:'RECENT-DEAD-'+i,alive:false,x:i,z:2,health:0,brain:{id:'RECENT-BRAIN-'+i,memory:{episodes:[{at:10000,text:'Final lifetime memory '+i}]}}});

test('thirty-two recent deaths compact in their own alarm work unit and prune only after durable publication',async()=>{
 const t=fixture();await t.world.ready;
 t.state.flies.push(...Array.from({length:31},(_,i)=>recentDeath(i)));
 assert.equal(await t.world.compactHistoryIfDue(),false);assert.equal(t.mappedSaves,0);
 t.state.flies.push(recentDeath(31));t.state.flies[0].x=52;
 await t.world.persistIfDue(true);assert.ok(t.metadata.has('local-save:meta'));
 const unblock=t.holdMapped(),reads=t.loads.length,beforeTicks=t.ticks;
 const alarm=t.world.alarm();
 for(let i=0;i<30&&!t.mappedSaves;i++)await new Promise(r=>setTimeout(r,1));
 assert.equal(t.mappedSaves,1);assert.ok(t.metadata.has('local-save:meta'),'the only durable recent deaths cannot be deleted before replacement publication');
 assert.equal(t.state.flies.filter(f=>!f.alive).length,32);assert.equal(t.savedBase.flies.some(f=>f.id==='RECENT-DEAD-0'),false);
 unblock();await alarm;
 assert.equal(t.ticks,beforeTicks,'archive gzip and simulation ticking occupy different alarm events');
 assert.equal(t.loads.length,reads,'compaction streams the durable base without hydrating its archive into the engine');
 assert.ok(t.metadata.has('local-save:meta'));assert.ok(t.world.localJournalMeta,'keep a living journal so the next cold start avoids the full archive');
 assert.deepEqual(t.state.flies.map(f=>f.id),['A']);assert.equal(t.state.flies[0].x,52);assertArchiveRetained(t);
 for(let i=0;i<32;i++){
  const dead=t.savedBase.flies.find(f=>f.id==='RECENT-DEAD-'+i);
  assert.equal(dead.alive,false);assert.deepEqual(dead.brain,recentDeath(i).brain);assert.ok(t.world.baseKnownIds.has(dead.id));
 }
 assert.deepEqual([...t.world.baseAliveIds],['A']);
 const cold=t.restart(36);await cold.ready;
 assert.deepEqual(t.state.flies.map(f=>f.id),['A']);assert.equal(t.state.flies[0].x,52);assertArchiveRetained(t);
 assert.equal(t.savedBase.flies.filter(f=>!f.alive).length,33);assert.equal(t.saves,0);assert.equal(t.loads.length,reads,'restart reads the living journal and base header only');assert.equal(await cold.compactHistoryIfDue(),false,'already archived deaths are not compacted again after restart');
});

test('failed archive publication retains the journal and all recent brain records for a safe retry',async()=>{
 const t=fixture();await t.world.ready;t.state.flies.push(...Array.from({length:32},(_,i)=>recentDeath(i)));
 await t.world.persistIfDue(true);const journal=structuredClone(t.metadata.get('local-save:meta'));
 t.failNextMapped();await assert.rejects(t.world.compactHistoryIfDue(),/mapped publication failed/);
 assert.deepEqual(t.metadata.get('local-save:meta'),journal);assert.equal(t.state.flies.filter(f=>!f.alive).length,32);
 assert.equal(t.savedBase.flies.some(f=>f.id==='RECENT-DEAD-0'),false);assert.equal(t.ticks,0);
 assert.equal(await t.world.compactHistoryIfDue(),true);assert.equal(t.savedBase.flies.filter(f=>!f.alive).length,33);
 assert.deepEqual(t.state.flies.map(f=>f.id),['A']);assertArchiveRetained(t);
});

test('a live browser owner prevents background history compaction even above its threshold',async()=>{
 const t=fixture();await t.world.ready;const {lease}=await t.claim();
 t.state.flies.push(...Array.from({length:32},(_,i)=>recentDeath(i)));
 assert.equal(await t.world.compactHistoryIfDue(),false);await t.world.alarm();
 assert.equal(t.mappedSaves,0);assert.equal(t.ticks,0);assert.equal(t.world.localHost.token,lease.token);
 assert.equal(t.state.flies.filter(f=>!f.alive).length,32);assert.ok(t.metadata.has('local-save:meta'));
});

test('an active browser lease pauses idle simulation and excludes a second writer',async()=>{
 const t=fixture();await t.world.ready;
 const first=await t.claim();assert.equal(first.granted,true);
 assert.equal(first.state.flies.length,1,'archived residents stay in durable storage');
 assert.equal(t.state.flies.some(f=>f.id==='D'),false,'historical heavy models are evicted from engine/service memory while hosting');
 assert.equal((await t.claim()).granted,false);
 assert.equal((await t.world.localHostingStatus()).active,true);
 assert.deepEqual((await t.world.getNeuralInputs()).agents,[]);
 assert.equal((await t.world.applyNeuralBatch({outputs:[]})).localHost,true);
 t.world.lastWallClockMs=Date.now()-8000;
 await t.world.alarm();assert.equal(t.ticks,0);
 const heartbeat=await t.post('heartbeat',first.lease);assert.equal(heartbeat.status,200);
 assert.equal((await t.post('heartbeat',{...first.lease,token:'wrong'})).status,409);
});

test('checkpoint release journals progress, preserves archived identities and fences late browser writes',async()=>{
 const t=fixture();await t.world.ready;
 const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].x=9;
 const checkpoint={...lease,sequence:1,state,release:true};
 const receipt=await t.save(checkpoint);assert.equal(receipt.status,200);
 assert.equal(t.world.localHost,null);
 await t.world.materializeLocalDocument();
 assert.equal(t.state.simulationAgeSeconds,10120);
 assert.equal(t.state.flies[0].x,9);
 assertArchiveRetained(t);
 assert.equal(t.saves,0,'local saves journal deltas instead of recompressing the archive');
 assert.equal((await t.save(checkpoint)).status,409);
 t.world.lastWallClockMs=Date.now()-4000;await t.world.alarm();assert.ok(t.ticks>0);
});

test('retries are idempotent and expired owners cannot overwrite the next owner',async()=>{
 const t=fixture();await t.world.ready;const first=await t.claim();
 const request={...first.lease,sequence:1,state:first.state};
 assert.equal((await t.save(request)).status,200);
 const duplicate=await (await t.save(request)).json();assert.equal(duplicate.duplicate,true);
 t.world.localHost.expiresAt=Date.now()-1;
 const next=await t.claim();assert.equal(next.granted,true);
 assert.notEqual(next.lease.token,first.lease.token);
 assert.equal((await t.save({...request,sequence:2})).status,409);
 const corrupt=structuredClone(next.state);corrupt.flies[0].brain.id='replacement';
 assert.equal((await t.save({...next.lease,sequence:1,state:corrupt})).status,422);
 const fast=structuredClone(next.state);fast.simulationAgeSeconds+=1e8;
 assert.equal((await t.save({...next.lease,sequence:1,state:fast})).status,422);
});


test('heartbeats persist ownership and a closing tab shortens the fallback deadline',async()=>{
 const t=fixture();await t.world.ready;const {lease}=await t.claim();
 assert.equal(t.metadata.get('localHostLease').token,lease.token);
 await t.post('heartbeat',lease);
 assert.ok(t.metadata.get('localHostLease').expiresAt>Date.now()+100000);
 assert.equal((await t.post('leave',lease)).status,200);
 const leavingAt=t.metadata.get('localHostLease').expiresAt;
 assert.ok(leavingAt<=Date.now()+15000);
 await t.post('heartbeat',lease);
 assert.equal(t.metadata.get('localHostLease').expiresAt,leavingAt,'a stopped worker cannot renew a closing lease');
 t.world.localHost.expiresAt=Date.now()-1;
 t.world.lastWallClockMs=Date.now()-4000;
 await t.world.alarm();
 assert.ok(t.ticks>0);
 assert.equal(t.metadata.has('localHostLease'),false);
});

test('heartbeats cannot keep an unsaved browser owner alive forever and background resumes the last durable progress',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();
 state.simulationAgeSeconds+=120;state.flies[0].x=17;assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 const stalledAt=Date.now()-LOCAL_HOST_TTL_MS*2-1000;
 t.world.localHost.startedAt=stalledAt;t.world.localJournalMeta.savedAtMs=stalledAt;
 const response=await t.post('heartbeat',lease);assert.equal(response.status,409);assert.equal((await response.json()).error,'local_checkpoint_stalled');
 assert.ok(t.metadata.get('localHostLease').expiresAt<=Date.now());assert.equal(t.world.lastCheckpointError.error,'browser_checkpoint_stalled');
 t.world.lastWallClockMs=Date.now()-4000;await t.world.alarm();
 assert.ok(t.ticks>0);assert.equal(t.state.flies.find(f=>f.id==='A').x,17);assert.equal(t.state.flies.find(f=>f.id==='A').brain.id,'B');assertArchiveRetained(t);
 assert.equal((await t.post('heartbeat',lease)).status,409);assert.equal((await t.claim()).granted,true);
});

test('a new durable checkpoint restores heartbeat grace even when the original browser claim is old',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();
 t.world.localHost.startedAt=Date.now()-LOCAL_HOST_TTL_MS*4;
 t.world.localJournalMeta.savedAtMs=Date.now()-LOCAL_HOST_TTL_MS*3;
 state.simulationAgeSeconds+=120;assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 assert.equal((await t.post('heartbeat',lease)).status,200);assert.ok(t.world.localHost.expiresAt>Date.now()+100000);
});

test('sparse visitor and tour array saves replay through the durable journal and a cold restart without losing payments or brains',async()=>{
 const t=fixture();await t.world.ready;
 t.state.northF1={previousTours:[{id:'PAST-RACE',guests:[{id:'TOURIST',money:400,brain:{id:'VISITOR-BRAIN'},receipts:[{id:'VISA',amount:50}]}]}]};
 const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;
 const guest=state.northF1.previousTours[0].guests[0];guest.money-=200;guest.receipts.push({id:'RETURN-AIRFARE',amount:200});
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 const cold=t.restart(36);await cold.ready;
 const retained=Delta.localDocumentState(cold.localDocument).northF1.previousTours[0].guests[0];
 assert.deepEqual(retained,guest);assert.equal(retained.brain.id,'VISITOR-BRAIN');assert.equal(retained.money,200);assert.equal(retained.receipts.length,2);
 assert.equal(cold.localHost.sequence,1);assertArchiveRetained(t);
});

test('the same closing tab resumes immediately with clock catch-up, while other tabs cannot replace the owner',async()=>{
 const t=fixture();await t.world.ready;const first=await t.claim();
 first.state.simulationAgeSeconds+=120;first.state.flies[0].money=37;
 assert.equal((await t.save({...first.lease,sequence:1,state:first.state})).status,200);
 const resume={token:first.lease.token,epoch:first.lease.epoch};
 const beforeLeave=await (await t.post('claim',{clientProtocol:3,clientMapVersion:36})).json();assert.equal(beforeLeave.granted,false,'another device cannot take over the active owner');
 await t.post('leave',resume);
 assert.equal((await (await t.post('claim',{clientProtocol:3,clientMapVersion:36,resume:{...resume,token:'wrong'}})).json()).granted,false);
 assert.equal((await (await t.post('claim',{clientProtocol:3,clientMapVersion:36,resume:{...resume,epoch:resume.epoch+1}})).json()).granted,false);
 t.world.lastWallClockMs=Date.now()-5000;
 const response=await t.post('claim',{clientProtocol:3,clientMapVersion:36,resume});
 const next=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
 assert.equal(next.granted,true);assert.notEqual(next.lease.token,first.lease.token);
 assert.equal(next.state.simulationAgeSeconds,first.state.simulationAgeSeconds,'handoff keeps the exact agreed save without executing a potentially blocked city step');
 assert.ok(next.lease.catchupGameSeconds>=600&&next.lease.catchupGameSeconds<720);assert.equal(t.ticks,0);
 assert.equal(next.state.flies.find(f=>f.id==='A').money,37);
 assert.equal((await t.post('heartbeat',resume)).status,409,'late old-tab writes are fenced');
 assert.equal(t.metadata.get('localHostLease').token,next.lease.token);
});

test('a hard reload with the same private credential resumes even when its leave beacon was lost',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].money=41;
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 assert.equal((await (await t.post('claim',{clientProtocol:3,clientMapVersion:36,resume:{token:lease.token,epoch:lease.epoch+1}})).json()).granted,false);
 const response=await t.post('claim',{clientProtocol:3,clientMapVersion:36,resume:{token:lease.token,epoch:lease.epoch}});
 const next=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
 assert.equal(next.granted,true);assert.ok(next.lease.epoch>lease.epoch);assert.equal(next.state.flies[0].money,41);
 assert.equal((await t.post('heartbeat',{token:lease.token,epoch:lease.epoch})).status,409);
 assert.equal(t.metadata.get('localHostLease').token,next.lease.token);
});

test('claiming an expired session hands exact durable state and bounded real catch-up to its new device owner',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 t.world.localHost.expiresAt=Date.now()-1;t.world.lastWallClockMs=Date.now()-4000;
 const next=await t.claim();assert.equal(next.granted,true);
 assert.equal(next.state.simulationAgeSeconds,state.simulationAgeSeconds);assert.ok(next.lease.catchupGameSeconds>=480&&next.lease.catchupGameSeconds<600);assert.equal(t.ticks,0);
 const caughtUp=structuredClone(next.state);caughtUp.simulationAgeSeconds+=next.lease.catchupGameSeconds;assert.equal((await t.save({...next.lease,sequence:1,state:caughtUp})).status,200,'the actual device catch-up fits the server-issued lease clock');
});

test('checkpoint clock tracks the captured simulation step, including upload latency, rather than resetting to receipt time',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();
 const anchor=Date.now()-6000;
 t.world.localHost.startedAt=anchor;
 t.world.localJournalMeta.lastWallClockMs=anchor;
 const stored=t.metadata.get('local-save:meta');stored.lastWallClockMs=anchor;
 state.simulationAgeSeconds+=120;
 assert.equal((await t.save({...lease,sequence:1,state,stateAtMs:Date.now()+1e9})).status,200,'client supplied timing cannot override the server lease clock');
 assert.equal(t.metadata.get('local-save:meta').lastWallClockMs,anchor+1000);
 assert.ok(t.metadata.get('local-save:meta').savedAtMs>=anchor+6000);
});

test('invalid bodies and checkpoint sequences do not evict a valid host',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();
 const broken=await t.world.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',headers:{'content-type':'application/x-city-delta+gzip'},body:'not gzip'}));
 assert.equal(broken.status,400);
 assert.ok(t.world.lastCheckpointError.error,'decode failures must be visible in health diagnostics too');
 assert.equal((await t.save({...lease,state,sequence:'bad'})).status,400);
 assert.equal(t.world.localHost.token,lease.token);
});


test('a durable lease survives instance rehydration without resuming background ticks',async()=>{
 const t=fixture();await t.world.ready;const {lease}=await t.claim();
 const fresh=new t.world.constructor(t.world.ctx,t.world.env);await fresh.ready;
 assert.equal(fresh.localHost.token,lease.token);
 fresh.lastWallClockMs=Date.now()-4000;await fresh.alarm();
 assert.equal(t.ticks,0);
 const heartbeat=await fresh.fetch(new Request('https://city/api/civilization/local/heartbeat',{method:'POST',body:JSON.stringify(lease)}));
 assert.equal(heartbeat.status,200);
});

test('gameplay commands accepted during hosting are delivered to the browser and retained across checkpoints',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();
 const command={requestId:'LOCAL-COMMAND-1',fromCountryId:'hansdrex',toCountryId:'north-city',quick:true};
 // Model the accepted command inbox; the real HTTP control has its own bounded,
 // origin-checked tests. A fresh checkpoint must not erase this accepted action.
 t.world.localHost.commands=[command];
 const heartbeat=await(await t.post('heartbeat',lease)).json();
 assert.deepEqual(heartbeat.commands,[command]);
 state.simulationAgeSeconds+=120;
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 assert.deepEqual(t.commands,[],'queued actions are applied by the owning client, not injected into its agreed delta base');
 assert.equal(t.metadata.get('localHostLease').commands[0].requestId,command.requestId);
});


test('the neural coordinator does no background brain work while a browser owns the city',async()=>{
 let source=fs.readFileSync(new URL('../cloudflare/src/neural/objects.mjs',import.meta.url),'utf8');
 source=source.slice(source.indexOf('export class FlyWireNeuralCoordinator')).replace('export class','class');
 const deps={DurableObject:class{constructor(ctx,env){this.ctx=ctx;this.env=env;}},...await import('../cloudflare/src/neural/duration-budget.mjs')};
 const Class=new Function(...Object.keys(deps),source+';return FlyWireNeuralCoordinator;')(...Object.values(deps));
 let inputs=0,shards=0,nextAlarm=0;
 const cycle={id:'pending',agents:[{brain_id:'B1'}],cursor:0,completed:0,steps:16};
 const world={localHostingStatus:async()=>({active:true}),getNeuralInputs:async()=>{inputs++;return{agents:[]};}};
 const ctx={storage:{get:async()=>cycle,setAlarm:async at=>{nextAlarm=at;}}};
 const coordinator=new Class(ctx,{CIVILIZATION:{getByName:()=>world},NEURAL_BRAINS:{getByName:()=>{shards++;throw Error('must not run');}}});
 await coordinator.alarm();
 assert.equal(inputs,0);assert.equal(shards,0);
 assert.equal(cycle.cursor,0,'the paused neural checkpoint is preserved');
 assert.ok(nextAlarm>Date.now()+50000);
});


test('older viewers remain observers and cannot trigger a buffered whole-world upload',async()=>{
 const t=fixture();await t.world.ready;
 const old=await(await t.post('claim',{clientId:'old-viewer'})).json();
 assert.equal(old.granted,false);assert.equal(old.updateRequired,true);assert.equal(t.world.localHost,null);
 const first=await t.claim();
 const response=await t.world.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',body:'legacy-body-is-not-read'}));
 assert.equal(response.status,409);assert.equal(t.world.localHost.token,first.lease.token);
});

test('old or unknown map engines stay observers and cannot claim a current world even with the delta protocol',async()=>{
 const t=fixture();await t.world.ready;
 for(const version of [undefined,35,37]){
  const result=await(await t.post('claim',{clientProtocol:3,clientMapVersion:version})).json();
  assert.equal(result.granted,false);assert.equal(result.updateRequired,true);assert.equal(result.mapVersion,36);assert.equal(t.world.localHost,null);
 }
 assert.equal((await t.claim()).granted,true);
});


test('an acknowledged browser save is replayed before a later map migration and the old owner is fenced',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].x=17;
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 const upgraded=t.restart(37);await upgraded.ready;
 assert.equal(t.state.simulationAgeSeconds,10120);assert.equal(t.state.mapVersion,37);assert.equal(t.state.flies[0].x,17);
 assertArchiveRetained(t);
 assert.equal(upgraded.localHost.leaving,true);assert.equal(upgraded.localDocument,null);
});

test('map migration immediately rejects old heartbeats and deltas instead of retrying a missing delta base',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].money=42;
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 const upgraded=t.restart(37);await upgraded.ready;
 const oldHeartbeat=await upgraded.fetch(new Request('https://city/api/civilization/local/heartbeat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(lease)}));
 assert.equal(oldHeartbeat.status,409);
 const packet={...lease,sequence:2,baseSequence:1,patch:null};
 const packed=await new Response(new Blob([JSON.stringify(packet)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
 const rejected=await upgraded.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',headers:{'content-type':'application/x-city-delta+gzip'},body:packed}));
 assert.equal(rejected.status,409);assert.equal(upgraded.lastCheckpointError,undefined);
 assert.equal(t.state.flies[0].money,42);assert.equal(t.state.flies[0].brain.id,'B');assertArchiveRetained(t);
 const claim=await upgraded.fetch(new Request('https://city/api/civilization/local/claim',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientProtocol:3,clientMapVersion:37})}));
 const next=await new Response(claim.body.pipeThrough(new DecompressionStream('gzip'))).json();
 assert.equal(next.granted,true);assert.notEqual(next.lease.token,lease.token);assert.equal(next.state.flies[0].money,42);
});

test('a missing in-memory delta base fences its authenticated owner without extending a stalled lease',async()=>{
 const t=fixture();await t.world.ready;const {lease}=await t.claim();
 t.world.localHost.commands=[{requestId:'PENDING-CONFLICT',source:'test'}];
 await t.world.materializeLocalDocument();
 assert.equal(t.world.localDocument,null);
 const response=await t.post('heartbeat',lease);assert.equal(response.status,409);
 assert.ok(t.world.localHost.expiresAt<=Date.now());assert.equal(t.metadata.get('localHostLease').leaving,true);
 assert.equal(t.world.lastCheckpointError,undefined);assert.equal(t.state.flies[0].brain.id,'B');assertArchiveRetained(t);
 const next=await t.claim();assert.equal(next.granted,true);assert.notEqual(next.lease.token,lease.token);
 assert.equal(t.commands.some(c=>c.requestId==='PENDING-CONFLICT'),true,'accepted commands survive the expired lease and are adopted on reclaim');
});

test('a lost receipt can retry the identical delta without duplicating finance or losing the next five-second update',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=600;state.flies[0].money=42;
 const request={...lease,sequence:1,state,retry:true};assert.equal((await t.save(request)).status,200);
 const count=t.metadata.size;const response=await(await t.save(request)).json();assert.equal(response.duplicate,true);assert.equal(t.metadata.size,count);
 // The real client advances its baseline only after this exact retry is acknowledged.
 const cold=t.restart(36);await cold.ready;assert.equal(cold.localDocument.actors.A.money,42);assert.equal(cold.localDocument.world.simulationAgeSeconds,10600);
});


test('a failed initial durable claim cannot leave a phantom local owner or mutable delta base',async()=>{
 const t=fixture();await t.world.ready;t.failNext();
 await assert.rejects(t.claim(),/disk unavailable/);
 assert.equal(t.world.localHost,null);assert.equal(t.world.localDocument,null);assert.equal(t.world.localObserver,null);
 assert.equal(t.metadata.get('localHostLease'),undefined);
 assert.equal((await t.claim()).granted,true);
});


test('recent deaths before claim survive deferred engine adoption without reviving the old base resident',async()=>{
 const t=fixture();await t.world.ready;
 t.state.flies[0].alive=false;t.state.flies[0].health=0;
 t.state.flies.push({id:'C',alive:true,x:2,z:3,health:100,brain:{id:'BC'}});
 const {lease,state}=await t.claim();assert.deepEqual(state.flies.map(f=>f.id),['C']);
 state.simulationAgeSeconds+=120;assert.equal((await t.save({...lease,sequence:1,state,release:true})).status,200);
 await t.world.materializeLocalDocument();
 assert.equal(t.state.flies.find(f=>f.id==='A').alive,false);assert.equal(t.state.flies.find(f=>f.id==='A').health,0);
 assertArchiveRetained(t);assert.equal(t.state.flies.find(f=>f.id==='C').brain.id,'BC');
 t.world.lastPersistMs=0;await t.world.persistIfDue(true);
 const cold=t.restart(36);await cold.ready;
 assert.equal(t.state.flies.find(f=>f.id==='A').alive,false,'background journal replay cannot revive a recent death from the old full base');
 assert.equal(t.state.flies.find(f=>f.id==='C').brain.id,'BC');assertArchiveRetained(t);assert.equal(t.saves,0);
});

test('full exports retain archived identities, models and history while overlaying the latest living checkpoint',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].x=46;
 assert.equal((await t.save({...lease,sequence:1,state,release:true})).status,200);
 const reads=t.loads.length;
 const response=await t.world.fetch(new Request('https://city/api/civilization/export'));
 assert.equal(response.status,200);const full=(await response.json()).state;
 assert.equal(full.flies.find(f=>f.id==='A').x,46);assert.equal(full.simulationAgeSeconds,10120);
 assert.equal(full.flies.find(f=>f.id==='D').brain.id,'ARCHIVED');
 assert.deepEqual(full.flies.find(f=>f.id==='D').brain.memory,t.savedBase.flies.find(f=>f.id==='D').brain.memory);
 assert.deepEqual(full.history,t.savedBase.history);assert.equal(t.loads.length,reads);assert.equal(t.saves,0);assertArchiveRetained(t);
});


test('an expired host adopts living progress before neural persistence without loading or recompressing archived brains',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].x=24;
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);
 t.world.localHost.expiresAt=Date.now()-1;t.world.lastPersistMs=0;
 const reads=t.loads.length;await t.world.applyNeuralBatch({outputs:[]});
 assert.equal(t.state.flies.find(f=>f.id==='A').x,24);assertArchiveRetained(t);
 assert.equal(t.loads.length,reads,'neural RPC must not reload the dead archive');assert.equal(t.saves,0,'background durability uses a living overlay instead of full archive gzip');
 assert.ok(t.metadata.get('local-save:meta'));assert.equal(t.metadata.has('localHostLease'),false);
 const replay=await Journal.loadLocalHostJournal(t.world.ctx.storage,t.savedBase,0);
 assert.equal(replay.document.actors.A.x,24);assert.equal(replay.state.flies.find(f=>f.id==='D').brain.id,'ARCHIVED');
});


test('release acknowledges before engine adoption and the next alarm resumes without loading the dead archive',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].x=31;
 let releaseHydration,started=false;const gate=new Promise(r=>{releaseHydration=r;});
 const hydrate=t.world.materializeLocalDocument.bind(t.world);
 t.world.materializeLocalDocument=async()=>{started=true;await gate;return hydrate();};
 const response=await Promise.race([t.save({...lease,sequence:1,state,release:true}),new Promise(r=>setTimeout(()=>r(null),100))]);
 assert.ok(response,'a release response waited for the large archive');assert.equal(response.status,200);assert.equal(started,false);
 assert.equal(t.metadata.get('localHostLease'),undefined);assert.equal(t.world.localDocument.world.simulationAgeSeconds,10120);
 const alarm=t.world.alarm();for(let i=0;i<30&&!started;i++)await new Promise(r=>setTimeout(r,1));assert.equal(started,true);
 const reads=t.loads.length;releaseHydration();await alarm;
 assert.equal(t.state.flies.find(f=>f.id==='A').x,31);assertArchiveRetained(t);assert.equal(t.loads.length,reads);assert.equal(t.saves,0);
});

test('queued commands survive a durable release and a cold restart before deferred engine adoption',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();
 const command={requestId:'RELEASE-COMMAND-1',fromCountryId:'hansdrex',toCountryId:'north-city',quick:true};
 t.world.localHost.commands=[command];state.simulationAgeSeconds+=120;
 assert.equal((await t.save({...lease,sequence:1,state,release:true})).status,200);
 assert.deepEqual(t.commands,[],'release must acknowledge before adopting the engine document');
 assert.deepEqual(t.metadata.get('local-save:meta').pendingCommands,[command]);
 const cold=t.restart(36);await cold.ready;await cold.materializeLocalDocument();
 assert.deepEqual(t.commands,[command]);assertArchiveRetained(t);
});


test('a live export freezes only current identities without claiming ownership, loading archives or writing a checkpoint',async()=>{
 const t=fixture();await t.world.ready;const before=t.saves,reads=t.loads.length,ticks=t.ticks;
 const response=await t.world.fetch(new Request('https://city/api/civilization/export?view=live'));
 const body=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();assert.equal(body.state.flies.length,1);assert.equal(body.state.flies[0].id,'A');assert.equal(t.saves,before);assert.equal(t.loads.length,reads);assert.equal(t.ticks,ticks);assert.equal(t.world.localHost,null);assertArchiveRetained(t);
});

test('automatic death cleanup checkpoints a counted death and ancestor name without resurrecting the omitted private actor',()=>{
 const current={worldId:'W',mapVersion:36,simulationAgeSeconds:100,timeScale:120,deaths:0,flies:[{id:'A',alive:true,x:0,z:0,health:90,brain:{id:'B'}}]},incoming={...current,historyCleanupVersion:1,simulationAgeSeconds:110,deaths:1,ancestors:{A:{name:'Ancestor',parents:[]}},flies:[{id:'C',alive:true,x:1,z:2,health:90,brain:{id:'C-BRAIN'}}]},lease={baseAge:100,startedAt:0};
 const merged=mergeLocalHostCheckpoint(current,incoming,lease,1000);assert.deepEqual(merged.flies.map(f=>f.id),['C']);assert.equal(merged.ancestors.A.name,'Ancestor');
 assert.throws(()=>mergeLocalHostCheckpoint(current,{...incoming,deaths:0},lease,1000),/missing living/);assert.throws(()=>mergeLocalHostCheckpoint(current,{...incoming,ancestors:{}},lease,1000),/missing living/);
});


test('a long-outage device claim is bounded and never invokes a failing background tick',async()=>{
 const t=fixture();await t.world.ready;t.world.lastWallClockMs=Date.now()-86400000;
 const before=t.state.simulationAgeSeconds,result=await t.claim();
 assert.equal(result.granted,true);assert.equal(t.ticks,0);assert.equal(result.state.simulationAgeSeconds,before);assert.equal(result.lease.catchupGameSeconds,1800);
 const state=structuredClone(result.state);state.simulationAgeSeconds+=1800;
 assert.equal((await t.save({...result.lease,sequence:1,state})).status,200);
 assert.equal(t.world.localJournalMeta.age,before+1800);
 const cold=t.restart(36);await cold.ready;assert.equal(Delta.localDocumentState(cold.localDocument).simulationAgeSeconds,before+1800);
});

async function saveOn(world,lease,baseline,next,sequence,{release=false}={}){
 const patch=Delta.diffLocalDocument(baseline,next),body={token:lease.token,epoch:lease.epoch,sequence,baseSequence:sequence-1,patch,observer:{simulationAgeSeconds:next.world.simulationAgeSeconds,neural:{mode:'DEVICE'}},...(release?{release:true}:{})};
 const packed=await new Response(new Blob([JSON.stringify(body)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
 return world.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',headers:{'content-type':'application/x-city-delta+gzip'},body:packed}));
}

test('a cold active owner never clones or initializes an engine, and its first journal checkpoint keeps the exact accepted brain baseline',async()=>{
 const t=fixture();await t.world.ready;t.state.flies[0].money=71;t.state.flies[0].brain.privateArray=Array.from({length:10000},(_,i)=>i/1000);
 t.state.flies.push({id:'RECENT',alive:false,x:3,z:4,health:0,brain:{id:'RECENT-BRAIN',memory:{final:'keep this death receipt'}}});
 const {lease,state}=await t.claim(),base=Delta.projectLocalDocument(state),restores=t.restores,normalizers=t.normalizers;
 const cold=t.restart(36,{emptyEngine:true,mutateRestore:true});await cold.ready;
 assert.equal(t.state,null,'no full mutable engine graph is retained beside the accepted owner document');assert.equal(t.restores,restores);
 const accepted=cold.localDocument,brain=accepted.actors.A.brain;assert.equal(brain.initializerMutation,undefined);assert.equal(accepted.world.initializedServices,undefined);
 for(const path of ['/health?view=brief','/health','/api/civilization/state?view=observer','/api/civilization/neural','/api/civilization/mortality','/api/civilization/events','/api/civilization/export?view=live'])assert.equal((await cold.fetch(new Request('https://city'+path))).status,200);
 await cold.neuralCycleFailed({error:'old shard completion'});assert.equal(t.normalizers,normalizers);assert.equal(t.restores,restores);assert.equal(t.state,null);
 assert.equal((await cold.fetch(new Request('https://city/api/civilization/local/claim',{method:'POST',body:JSON.stringify({clientProtocol:3,clientMapVersion:36})}))).status,200,'another writer is politely denied without hydrating');
 const next=structuredClone(base);next.world.simulationAgeSeconds+=120;next.actors.A.money=67;
 assert.equal((await saveOn(cold,lease,base,next,1)).status,200);assert.equal(cold.localHost.sequence,1);assert.equal(cold.localDocument.actors.A.money,67);assert.equal(cold.localDocument.actors.A.brain,brain,'durable publication reuses the unchanged large private brain array');assert.equal(accepted.actors.A.money,67);assert.equal(accepted.actors.A.brain.initializerMutation,undefined);
 assert.equal(t.restores,restores);assert.equal(t.state,null);assert.equal((await saveOn(cold,lease,base,next,1)).status,200,'lost acknowledgement retry is idempotent');
 const released=structuredClone(next);released.world.simulationAgeSeconds+=120;assert.equal((await saveOn(cold,lease,next,released,2,{release:true})).status,200);assert.equal(t.restores,restores,'release durability precedes engine materialization');
 await cold.materializeLocalDocument();assert.equal(t.restores,restores+1);assert.equal(t.state.flies.find(f=>f.id==='A').money,67);assert.equal(t.state.flies.find(f=>f.id==='RECENT').brain.id,'RECENT-BRAIN');assert.equal(t.savedBase.flies.find(f=>f.id==='D').brain.id,'ARCHIVED');
});

test('a compatible same-tab cold reload rotates the lease directly and accepts its first checkpoint without service normalization',async()=>{
 const t=fixture();await t.world.ready;const first=await t.claim(),restores=t.restores,normalizers=t.normalizers;
 const cold=t.restart(36,{emptyEngine:true,mutateRestore:true});await cold.ready;
 const response=await cold.fetch(new Request('https://city/api/civilization/local/claim',{method:'POST',body:JSON.stringify({clientProtocol:3,clientMapVersion:36,resume:{token:first.lease.token,epoch:first.lease.epoch}})}));
 const next=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();assert.equal(next.granted,true);assert.notEqual(next.lease.token,first.lease.token);
 assert.equal(t.restores,restores);assert.equal(t.normalizers,normalizers);assert.equal(t.state,null);assert.equal(next.state.initializedServices,undefined);assert.equal(next.state.flies[0].brain.initializerMutation,undefined);
 const base=Delta.projectLocalDocument(next.state),changed=structuredClone(base);changed.world.simulationAgeSeconds+=120;changed.actors.A.money=59;
 assert.equal((await saveOn(cold,next.lease,base,changed,1)).status,200);assert.equal(cold.localDocument.actors.A.money,59);assert.equal(t.restores,restores);
});

test('a failed same-tab cold handoff retains the previous accepted owner document and credentials for a safe retry',async()=>{
 const t=fixture();await t.world.ready;const first=await t.claim();const cold=t.restart(36,{emptyEngine:true});await cold.ready;
 const original=cold.localDocument,takeover=()=>cold.fetch(new Request('https://city/api/civilization/local/claim',{method:'POST',body:JSON.stringify({clientProtocol:3,clientMapVersion:36,resume:{token:first.lease.token,epoch:first.lease.epoch}})}));
 t.failNext();await assert.rejects(takeover(),/disk unavailable/);assert.equal(cold.localDocument,original);assert.equal(cold.localHost.token,first.lease.token);assert.equal(t.metadata.get('localHostLease').token,first.lease.token);assert.equal(t.state,null);
 const response=await takeover(),next=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();assert.equal(next.granted,true);assert.equal(next.state.flies[0].brain.id,'B');assert.equal(t.state,null);
});

test('a cold owner missing its observer projection serves safe health rather than normalizing or exposing private brain state',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim(),restores=t.restores,normalizers=t.normalizers;
 const cold=t.restart(36,{emptyEngine:true,mutateRestore:true});await cold.ready;cold.localObserver=null;
 const response=await cold.fetch(new Request('https://city/api/civilization/state?view=observer'));assert.equal(response.status,503);const body=await response.json();assert.equal(body.error,'local_observer_pending');assert.equal(body.flies,undefined);assert.equal(body.actors,undefined);
 assert.equal((await cold.fetch(new Request('https://city/health?view=brief'))).status,200);assert.equal(t.restores,restores);assert.equal(t.normalizers,normalizers);assert.equal(t.state,null);
 const base=Delta.projectLocalDocument(state),next=structuredClone(base);next.world.simulationAgeSeconds+=120;assert.equal((await saveOn(cold,lease,base,next,1)).status,200);
 assert.equal((await cold.fetch(new Request('https://city/api/civilization/state?view=observer'))).status,200);assert.equal(t.state,null);
});

test('a map upgrade skips the obsolete owner observer graph but replays the exact acknowledged journal before service initialization',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim();state.simulationAgeSeconds+=120;state.flies[0].money=41;
 assert.equal((await t.save({...lease,sequence:1,state})).status,200);const before=(await Journal.loadLocalHostJournal(t.world.ctx.storage,t.savedBase)).document;
 const migrated=t.restart(37,{emptyEngine:true,mutateRestore:true});await migrated.ready;
 assert.equal(t.journalOptions.at(-1).includeObserver,false,'an incompatible owner cannot use its large old renderer projection');assert.equal(t.state.mapVersion,37);assert.equal(t.state.flies[0].money,41);assert.equal(t.state.flies[0].brain.id,'B');assert.equal(t.state.flies[0].brain.initializerMutation,true);assert.equal(migrated.localDocument,null);assert.equal(migrated.localHost.leaving,true);
 const after=(await Journal.loadLocalHostJournal(t.world.ctx.storage,t.savedBase)).document;assert.deepEqual(after,before,'initialization changes only the adopted engine, never acknowledged journal bytes');assert.equal(after.actors.A.brain.initializerMutation,undefined);
});

test('large checkpoint decoding is serialized while heartbeats remain responsive and retries stay idempotent',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim(),base=Delta.projectLocalDocument(state),next=structuredClone(base);next.world.simulationAgeSeconds+=120;
 const packet={token:lease.token,epoch:lease.epoch,sequence:1,baseSequence:0,patch:Delta.diffLocalDocument(base,next),observer:{simulationAgeSeconds:next.world.simulationAgeSeconds}};
 const packed=new Uint8Array(await new Response(new Blob([JSON.stringify(packet)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 let controller,started=false,secondReads=0;
 const upload=body=>t.world.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',duplex:'half',headers:{'content-type':'application/x-city-delta+gzip'},body}));
 const slow=new ReadableStream({start(c){controller=c;},pull(){if(!started){started=true;controller.enqueue(packed.subarray(0,8));}}},{highWaterMark:0});
 const first=upload(slow);
 for(let i=0;i<30&&!started;i++)await new Promise(r=>setTimeout(r,1));assert.equal(started,true);
 const retry=upload(new ReadableStream({pull(c){secondReads++;c.enqueue(packed);c.close();}},{highWaterMark:0}));
 await new Promise(r=>setTimeout(r,10));assert.equal(secondReads,0,'only one compressed body may be decoded at a time');
 assert.equal((await t.post('heartbeat',lease)).status,200,'network upload cannot block the lease heartbeat');
 controller.enqueue(packed.subarray(8));controller.close();
 assert.equal((await first).status,200);assert.equal((await retry).status,200);assert.equal(secondReads,1);assert.equal(t.world.localHost.sequence,1);
 assert.equal(t.world.localDocument.world.simulationAgeSeconds,next.world.simulationAgeSeconds);
 const failed=await upload(new Uint8Array([1,2,3]));assert.equal(failed.status,400);
 const last=structuredClone(next);last.world.simulationAgeSeconds+=120;
 assert.equal((await saveOn(t.world,lease,next,last,2)).status,200,'a rejected decode must release the upload queue');assert.equal(t.world.localHost.sequence,2);
});

test('a background live export captures its mutable engine before a later tick can change the streamed response',async()=>{
 const t=fixture();await t.world.ready;const age=t.state.simulationAgeSeconds,money=73;t.state.flies[0].money=money;
 const response=await t.world.fetch(new Request('https://city/api/civilization/export?view=live'));
 assert.equal(response.headers.get('content-encoding'),'gzip');t.state.simulationAgeSeconds+=120;t.state.flies[0].money=2;
 const exported=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
 assert.equal(exported.state.simulationAgeSeconds,age);assert.equal(exported.state.flies[0].money,money);assert.equal(exported.state.flies[0].brain.id,'B');
});

test('fresh durable checkpoints cover heartbeats without redundant SQL writes, while an unsaved lease still renews durably',async()=>{
 const t=fixture();await t.world.ready;const {lease}=await t.claim();let writes=0;
 const original=t.world.ctx.storage.put;t.world.ctx.storage.put=async(key,...args)=>{if(key==='localHostLease')writes++;return original(key,...args);};
 await t.post('heartbeat',lease);await t.post('heartbeat',lease);assert.equal(writes,0,'the recent durable claim already covers ownership');
 t.world.localHost.startedAt=Date.now()-31000;t.world.localJournalMeta.savedAtMs=Date.now()-31000;
 assert.equal((await t.post('heartbeat',lease)).status,200);assert.equal(writes,1);assert.ok(t.metadata.get('localHostLease').expiresAt>Date.now()+100000);
 await t.post('heartbeat',lease);assert.equal(writes,1,'fallback renewal is rate-limited without blocking contact');
});


test('background gzip publication and city decisions occupy separate CPU work units after a cold restore',async()=>{
 const t=fixture();await t.world.ready;const id=t.state.flies[0].brain.id,at=t.state.simulationAgeSeconds;
 t.world.lastPersistMs=0;t.world.lastWallClockMs=Date.now()-4000;
 await t.world.alarm();assert.equal(t.ticks,0,'an overdue save cannot also perform the expensive population pass');
 assert.equal(t.world.localJournalMeta.age,at);assert.ok(t.world.lastPersistMs>0);
 t.world.lastWallClockMs=Date.now()-4000;await t.world.alarm();
 assert.equal(t.ticks,1);assert.ok(t.state.simulationAgeSeconds>at);assert.equal(t.world.localJournalMeta.age,at,'the tick does not immediately gzip the entire city in the same event');
 const progressed=t.state.simulationAgeSeconds;t.world.lastPersistMs=0;await t.world.alarm();
 assert.equal(t.ticks,1);assert.equal(t.world.localJournalMeta.age,progressed);assert.equal(t.state.flies[0].brain.id,id);assertArchiveRetained(t);
});

test('dictionary guest reports decode before checkpoint publication and survive durable replay without changing resident brains',async()=>{
 const t=fixture();await t.world.ready;const claim=await t.claim(),next=structuredClone(claim.state);next.simulationAgeSeconds+=120;
 const visitors=Array.from({length:60},(_,i)=>({id:'GUEST-'+i,alive:true,x:i,y:1.1,z:2,money:200,health:95})),observer={simulationAgeSeconds:next.simulationAgeSeconds,flies:[{id:'A',alive:true,x:0,z:0}],northF1:{foreignVisitors:visitors}};
 const response=await t.save({...claim.lease,sequence:1,state:next,observer:encodeCheckpointObserver(observer)});assert.equal(response.status,200);assert.deepEqual(decodeCheckpointObserver(t.world.localObserver),observer);assert.equal(t.world.localDocument.actors.A.brain.id,'B');
 const restarted=t.restart(36,{emptyEngine:true});await restarted.ready;assert.deepEqual(decodeCheckpointObserver(restarted.localObserver),observer);assert.equal(restarted.localDocument.actors.A.brain.id,'B');assert.equal(t.savedBase.flies.find(f=>f.id==='D').brain.id,'ARCHIVED');
});


test('a failed durable append leaves the private baseline unchanged before the same upload retries',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim(),base=Delta.projectLocalDocument(state),next=structuredClone(base),accepted=t.world.localDocument,brain=accepted.actors.A.brain;next.world.simulationAgeSeconds+=120;next.actors.A.health=89;t.failNext();
 assert.equal((await saveOn(t.world,lease,base,next,1)).status,422);assert.equal(t.world.localDocument,accepted);assert.equal(accepted.actors.A.health,100);assert.equal(t.world.localHost.sequence,0);
 assert.equal((await saveOn(t.world,lease,base,next,1)).status,200);assert.equal(t.world.localDocument.actors.A.health,89);assert.equal(t.world.localDocument.actors.A.brain,brain);
});


test('a journal-owned live export keeps its captured private step after a later durable update',async()=>{
 const t=fixture();await t.world.ready;const {lease,state}=await t.claim(),base=Delta.projectLocalDocument(state),next=structuredClone(base),age=state.simulationAgeSeconds;next.world.simulationAgeSeconds+=120;next.actors.A.health=88;
 const response=await t.world.fetch(new Request('https://city/api/civilization/export?view=live'));assert.equal(response.headers.get('content-encoding'),'gzip');assert.equal((await saveOn(t.world,lease,base,next,1)).status,200);
 const captured=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();assert.equal(captured.state.simulationAgeSeconds,age);assert.equal(captured.state.flies[0].health,100);assert.equal(t.world.localDocument.actors.A.health,88);
});

test('an older tab cannot claim a persisted native world and the capability check does not hydrate or alter its save',async()=>{
 const t=fixture();await t.world.ready;t.world.localDocument=Delta.projectLocalDocument(structuredClone(t.state));t.world.localDocument.world.libertyGeography={version:1};t.world.localDocument.world.libertyLifecycle={version:1,sourceId:'a'.repeat(64)};const before=JSON.stringify(t.world.localDocument),restores=t.restores;
 const receipt=await t.claim();assert.equal(receipt.granted,false);assert.equal(receipt.updateRequired,true);assert.equal(receipt.nativeResidentVersion,1);assert.equal(JSON.stringify(t.world.localDocument),before);assert.equal(t.restores,restores);assert.equal(t.world.localHost,null);
});
test('a capable tab can receive a pinned native journal without running old map normalization',async()=>{
 const t=fixture();await t.world.ready;t.world.localDocument=Delta.projectLocalDocument(structuredClone(t.state));t.world.localDocument.world.libertyGeography={version:1};t.world.localDocument.world.libertyLifecycle={version:1,sourceId:'a'.repeat(64)};const restores=t.restores,normalizers=t.normalizers;
 const response=await t.post('claim',{clientProtocol:3,clientMapVersion:36,nativeResidentVersion:1});const receipt=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();assert.equal(receipt.granted,true);assert.equal(receipt.lease.nativeResidentVersion,1);assert.equal(receipt.state.libertyLifecycle.sourceId,'a'.repeat(64));assert.equal(receipt.state.flies[0].brain.id,'B');assert.equal(t.restores,restores);assert.equal(t.normalizers,normalizers);
});
test('a client delta cannot introduce native migration into a legacy lease',async()=>{
 const t=fixture();await t.world.ready;const first=await t.claim(),next=structuredClone(first.state);next.simulationAgeSeconds+=120;next.libertyGeography={version:1};next.libertyLifecycle={version:1,sourceId:'a'.repeat(64)};const base=JSON.stringify(t.world.localDocument),reply=await t.save({...first.lease,sequence:1,state:next});assert.equal(reply.status,422);assert.match((await reply.json()).error,/server_handover/);assert.equal(JSON.stringify(t.world.localDocument),base);
});
test('a client delta cannot remove native geography and fall back to old map initialization',async()=>{
 const t=fixture();await t.world.ready;const first=await t.claim();t.world.localHost.nativeResidentVersion=1;t.world.localDocument.world.libertyGeography={version:1};t.world.localDocument.world.libertyLifecycle={version:1,sourceId:'a'.repeat(64)};const before=JSON.stringify(t.world.localDocument),next=structuredClone(t.world.localDocument);delete next.world.libertyGeography;delete next.world.libertyLifecycle;next.world.simulationAgeSeconds+=120;
 const payload={...first.lease,sequence:1,baseSequence:0,patch:Delta.diffLocalDocument(t.world.localDocument,next)},packed=await new Response(new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();const reply=await t.world.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',headers:{'content-type':'application/x-city-delta+gzip'},body:packed}));assert.equal(reply.status,422);assert.match((await reply.json()).error,/server_handover/);assert.equal(JSON.stringify(t.world.localDocument),before);
});

test('the real server checkpoint path accepts a source-engine tick and rejects a corrupt physical journey without replacing saved brains',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises');
 const root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});Engine.setCityProfile('liberty');Engine.freshState();Engine.setResidentGeography(loaded.runtime);Engine.migrateResidentGeography();Engine.activateNativeLifecycle();
 const initial=JSON.parse(JSON.stringify(Engine.getRawState())),t=fixture({state:initial,restore:Engine.restoreState,nativeDeps:{setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async(_url,options)=>options?.expectedId==='b'.repeat(64)?{...loaded,runtime:{...loaded.runtime,sourceId:'b'.repeat(64)}}:loaded,validateLibertyNativeWorld}});await t.world.ready;const first=await t.claim();assert.equal(first.granted,true);assert.equal(first.lease.nativeResidentVersion,1);
 Engine.restoreState(first.state);await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});const next=JSON.parse(JSON.stringify(Engine.getRawState())),receipt=await t.save({...first.lease,sequence:1,state:next});assert.equal(receipt.status,200);assert.equal(t.world.localDocument.world.libertyLifecycle.sourceId,loaded.runtime.sourceId);assert.equal(t.world.localDocument.actors[next.flies[0].id].brain.id,next.flies[0].brain.id);
 const before=JSON.stringify(t.world.localDocument),bad=structuredClone(next);bad.simulationAgeSeconds+=15;bad.flies[0].x+=400;const rejected=await t.save({...first.lease,sequence:2,state:bad});assert.equal(rejected.status,422);assert.equal(JSON.stringify(t.world.localDocument),before);assert.equal(t.world.localHost.sequence,1);const wrongSource=structuredClone(next);wrongSource.libertyLifecycle.sourceId='b'.repeat(64);wrongSource.flies[0].money=NaN;await assert.rejects(()=>t.world.restoreEngine(wrongSource));assert.doesNotThrow(()=>Engine.restoreState(next),'failed restore must retain the old installed source adapter');Engine.setResidentGeography(null);Engine.setCityProfile('reference');
});
test('a server-issued drain survives a capable claim, atomically journals source adoption and re-anchors later checkpoints at the slower clock',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises');
 const root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});
 Engine.setCityProfile('liberty');Engine.freshState();Engine.setResidentGeography(loaded.runtime);Engine.requestNativeResidentHandover();
 const initial=structuredClone(Engine.getRawState()),t=fixture({state:initial,restore:Engine.restoreState,nativeDeps:{setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async()=>loaded,validateLibertyNativeWorld}});await t.world.ready;const denied=await t.post('claim',{clientProtocol:3,clientMapVersion:initial.mapVersion});assert.equal((await denied.json()).updateRequired,true);
 const first=await t.claim();assert.equal(first.granted,true);assert.equal(first.state.libertyHandover.status,'draining');assert.equal(first.state.libertyGeography,undefined);assert.equal(first.lease.nativeResidentVersion,1);Engine.restoreState(first.state);await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});const next=structuredClone(Engine.getRawState());assert.equal(next.libertyHandover.status,'activated');
 const agreed=JSON.stringify(t.world.localDocument),leaseBefore=structuredClone(t.world.localHost);t.failNext();assert.equal((await t.save({...first.lease,sequence:1,state:next})).status,422);assert.equal(JSON.stringify(t.world.localDocument),agreed);assert.deepEqual(t.world.localHost,leaseBefore);
 assert.equal((await t.save({...first.lease,sequence:1,state:next})).status,200);assert.equal(t.world.localDocument.world.timeScale,15);assert.equal(t.world.localHost.baseAge,next.libertyLifecycle.activatedAt);
 await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});const later=structuredClone(Engine.getRawState());assert.equal((await t.save({...first.lease,sequence:2,state:later})).status,200);assert.equal(t.world.localJournalMeta.age,later.simulationAgeSeconds);assert.equal(t.world.localHost.sequence,2);assert.equal(t.world.localDocument.actors[later.flies[0].id].brain.id,initial.flies[0].brain.id);
 Engine.setResidentGeography(null);Engine.setCityProfile('reference');
});
test('the authenticated handover request is off by default, does not evict an active owner and commits before installing any adapter',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises');
 const root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});Engine.setCityProfile('liberty');Engine.freshState();Engine.setResidentGeography(null);const initial=structuredClone(Engine.getRawState()),nativeDeps={setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async()=>loaded,validateLibertyNativeWorld},adminToken='synthetic-admin-only';
 const make=enabled=>fixture({state:initial,restore:Engine.restoreState,nativeDeps,env:{CIV_ADMIN_TOKEN:adminToken,...(enabled?{CIV_NATIVE_HANDOVER_ENABLED:'1'}:{})}}),request=(t,token=adminToken)=>t.world.fetch(new Request('https://city/api/civilization/native-handover',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({sourceId:loaded.runtime.sourceId,maxGameSeconds:1800})}));
 const disabled=make(false);await disabled.world.ready;const disabledBefore=JSON.stringify(disabled.state);assert.equal((await request(disabled)).status,409);assert.equal(JSON.stringify(disabled.state),disabledBefore);assert.equal(disabled.ticks,0);
 const t=make(true);await t.world.ready;const before=JSON.stringify(t.state),restores=t.restores;assert.equal((await request(t,'incorrect')).status,401);assert.equal(t.restores,restores);assert.equal(t.ticks,0);
 t.failNext();const failed=await request(t);assert.equal(failed.status,422);assert.match((await failed.json()).error,/disk unavailable/);assert.equal(JSON.stringify(t.state),before);assert.equal(t.restores,restores);
 const accepted=await request(t);assert.equal(accepted.status,200);assert.equal((await accepted.json()).status,'draining');assert.equal(t.state.libertyHandover.sourceId,loaded.runtime.sourceId);assert.equal(t.state.libertyGeography,undefined);assert.equal(t.state.simulationAgeSeconds,initial.simulationAgeSeconds);assert.ok(t.metadata.get('local-save:meta'));
 await t.claim();const owned=JSON.stringify(t.world.localDocument);assert.equal((await request(t)).status,409);assert.equal(JSON.stringify(t.world.localDocument),owned);
 const visitors=make(true);await visitors.world.ready;visitors.state.cityVisitors.visitors.push({...structuredClone(visitors.state.flies[0]),id:'TEMP-GUEST'});const withGuests=JSON.stringify(visitors.state),rejected=await request(visitors);assert.equal(rejected.status,422);assert.match((await rejected.json()).error,/visitor lifecycle/);assert.equal(JSON.stringify(visitors.state),withGuests);assert.equal(visitors.state.libertyHandover,undefined);
 Engine.setResidentGeography(null);Engine.setCityProfile('reference');
});
test('coordinated paid-visitor handover is persisted before adoption, requires the new host, and cold-recovers the same people and bookings',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises');
 const root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});Engine.setResidentGeography(null);Engine.setCityProfile('liberty');Engine.freshState();const base=Engine.getRawState();base.flies=base.flies.slice(0,8);assert.ok(Engine.cityVisitors.spawnVisitor({budget:1400,staySeconds:4*86400}));base.paused=true;const initial=structuredClone(base),nativeDeps={setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async()=>loaded,validateLibertyNativeWorld},adminToken='synthetic-coordinated-only',t=fixture({state:initial,restore:Engine.restoreState,nativeDeps,env:{CIV_ADMIN_TOKEN:adminToken,CIV_NATIVE_HANDOVER_ENABLED:'1'}});
 try{await t.world.ready;const ask=()=>t.world.fetch(new Request('https://city/api/civilization/native-handover',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${adminToken}`},body:JSON.stringify({sourceId:loaded.runtime.sourceId,maxGameSeconds:1800,includeVisitors:true})}));const unchanged=JSON.stringify(t.state);t.failNext();assert.equal((await ask()).status,422);assert.equal(JSON.stringify(t.state),unchanged);assert.equal((await ask()).status,200);assert.equal(t.state.libertyHandover.visitorVersion,1);assert.equal(t.state.cityVisitors.nativeLifecycle,undefined);
 const old=await t.post('claim',{clientProtocol:3,clientMapVersion:initial.mapVersion,nativeResidentVersion:1,nativeVisitorVersion:1,nativeAirportVersion:2});assert.equal((await old.json()).nativeHandoverVersion,1);const first=await t.claim();assert.equal(first.granted,true);assert.equal(first.lease.nativeHandoverVersion,1);assert.equal(first.lease.nativeVisitorVersion,1);assert.equal(first.lease.nativeAirportVersion,2);Engine.restoreState(first.state);await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});const next=structuredClone(Engine.getRawState());assert.equal(next.libertyHandover.status,'activated');const agreed=JSON.stringify(t.world.localDocument),lease=structuredClone(t.world.localHost);
 for(const change of[w=>w.cityVisitors.visitors=[],w=>w.cityVisitors.visitors[0].brain.id='REPLACED-GUEST-BRAIN',w=>w.cityVisitors.visitors[0].hotelPaid++,w=>w.libertyHandover.visitorVersion=2,w=>w.cityVisitors.nativeAirport.arrivalPolicy.targetVisitors=80,w=>w.cityVisitors.visitors[0].x+=100]){const bad=structuredClone(next);change(bad);const response=await t.save({...first.lease,sequence:1,state:bad});assert.equal(response.status,422,JSON.stringify(await response.json()));assert.equal(JSON.stringify(t.world.localDocument),agreed);assert.deepEqual(t.world.localHost,lease);}
 t.failNext();assert.equal((await t.save({...first.lease,sequence:1,state:next})).status,422);assert.equal(JSON.stringify(t.world.localDocument),agreed);assert.equal((await t.save({...first.lease,sequence:1,state:next})).status,200);const retained=Delta.localDocumentState(t.world.localDocument),v=retained.cityVisitors.visitors[0];assert.equal(retained.cityVisitors.nativeAirport.arrivalVersion,1);assert.equal(retained.cityVisitors.nativeAirport.arrivalPolicy.targetVisitors,0);assert.equal(JSON.stringify(v.brain),JSON.stringify(initial.cityVisitors.visitors[0].brain));assert.equal(v.hotelPaid,initial.cityVisitors.visitors[0].hotelPaid);assert.equal(v.money,initial.cityVisitors.visitors[0].money);
 const restarted=t.restart(initial.mapVersion,{emptyEngine:true});await restarted.ready;assert.equal(restarted.localHost.nativeHandoverVersion,1);const recovered=Delta.localDocumentState(restarted.localDocument);assert.equal(JSON.stringify(recovered.cityVisitors.visitors),JSON.stringify(retained.cityVisitors.visitors));assert.equal(JSON.stringify(recovered.cityVisitors.hotels),JSON.stringify(retained.cityVisitors.hotels));assert.equal(validateLibertyNativeWorld(recovered,loaded.runtime).visitors,1);
 }finally{Engine.setResidentGeography(null);Engine.setCityProfile('reference');}
});
test('a coordinated deadline journals a real deferral without dropping paid guests or requiring native activation',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises'),root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});Engine.setResidentGeography(null);Engine.setCityProfile('liberty');Engine.freshState();const raw=Engine.getRawState();raw.flies=raw.flies.slice(0,8);const guest=Engine.cityVisitors.spawnVisitor({budget:1400,staySeconds:4*86400});assert.ok(guest);guest.playerTaxi={phase:'aboard',paid:true,fare:40};Engine.setResidentGeography(loaded.runtime);Engine.requestNativeResidentHandover({includeVisitors:true,maxGameSeconds:30});const initial=structuredClone(raw),t=fixture({state:initial,restore:Engine.restoreState,nativeDeps:{setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async()=>loaded,validateLibertyNativeWorld}});
 try{await t.world.ready;const first=await t.claim();assert.equal(first.granted,true);const next=structuredClone(first.state);next.simulationAgeSeconds+=30;updateLibertyResidentHandover(next);assert.equal(next.libertyHandover.status,'deferred');assert.deepEqual(next.libertyHandover.heldVisitors,{});const agreed=JSON.stringify(t.world.localDocument),bad=structuredClone(next);bad.cityVisitors.visitors=[];assert.equal((await t.save({...first.lease,sequence:1,state:bad})).status,422);assert.equal(JSON.stringify(t.world.localDocument),agreed);const response=await t.save({...first.lease,sequence:1,state:next});assert.equal(response.status,200,JSON.stringify(await response.json()));const saved=Delta.localDocumentState(t.world.localDocument);assert.equal(saved.libertyLifecycle,undefined);assert.equal(saved.cityVisitors.nativeLifecycle,undefined);assert.equal(saved.timeScale,initial.timeScale);assert.equal(JSON.stringify(saved.cityVisitors.visitors),JSON.stringify(initial.cityVisitors.visitors));assert.equal(saved.libertyHandover.status,'deferred');const restarted=t.restart(initial.mapVersion,{emptyEngine:true});await restarted.ready;const recovered=Delta.localDocumentState(restarted.localDocument);assert.equal(recovered.libertyHandover.status,'deferred');assert.equal(JSON.stringify(recovered.cityVisitors.visitors),JSON.stringify(initial.cityVisitors.visitors));
 }finally{Engine.setResidentGeography(null);Engine.setCityProfile('reference');}
});
test('source visitors require a capable host and their actual guest ticks journal without losing prepaid bookings, brains or positions',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises');
 const root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});Engine.setCityProfile('liberty');Engine.freshState();Engine.setResidentGeography(loaded.runtime);assert.ok(Engine.cityVisitors.spawnVisitor({budget:1400,staySeconds:4*86400}));Engine.migrateResidentGeography();Engine.migrateNativeVisitors();Engine.activateNativeLifecycle();
 const initial=structuredClone(Engine.getRawState()),t=fixture({state:initial,restore:Engine.restoreState,nativeDeps:{setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async()=>loaded,validateLibertyNativeWorld}});await t.world.ready;
 const old=await t.post('claim',{clientProtocol:3,clientMapVersion:initial.mapVersion,nativeResidentVersion:1}),denied=await old.json();assert.equal(denied.updateRequired,true);assert.equal(denied.nativeVisitorVersion,1);
 const first=await t.claim();assert.equal(first.lease.nativeVisitorVersion,1);Engine.restoreState(first.state);await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});const next=structuredClone(Engine.getRawState()),guest=next.cityVisitors.visitors[0];assert.equal(guest.traveling,true);assert.equal(guest.targetLocationId,guest.homeId);assert.equal((await t.save({...first.lease,sequence:1,state:next})).status,200);
 const baseline=JSON.stringify(t.world.localDocument);for(const corrupt of[w=>w.cityVisitors.visitors=[],w=>w.cityVisitors.visitors[0].x+=400,w=>w.cityVisitors.visitors[0].brain.id=w.flies[0].brain.id,w=>w.cityVisitors.hotels[guest.hotelId].rooms[guest.id].paid++]){const bad=structuredClone(next);bad.simulationAgeSeconds+=15;corrupt(bad);assert.equal((await t.save({...first.lease,sequence:2,state:bad})).status,422);assert.equal(JSON.stringify(t.world.localDocument),baseline);assert.equal(t.world.localHost.sequence,1);}
 Engine.setResidentGeography(null);Engine.setCityProfile('reference');
});

test('source airport passengers journal real walking and aircraft progress; old hosts and changed flight reservations cannot replace the durable world',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises');
 const root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});
 Engine.setCityProfile('liberty');Engine.setNeuralSyncEnabled(false);Engine.freshState();let world=Engine.getRawState();world.flies=world.flies.slice(0,8);world.simulationAgeSeconds=8*3600;world.welfare.lastImmigrationDay=1;world.cityVisitors.nextArrivalAt=1e12;const original=Engine.cityVisitors.spawnVisitor({budget:1400,staySeconds:86400});original.departAt=world.simulationAgeSeconds-1;const brainId=original.brain.id;
 Engine.setResidentGeography(loaded.runtime);Engine.migrateResidentGeography();Engine.migrateNativeVisitors();Engine.activateNativeLifecycle();Engine.activateNativeAirport();
 try{
  for(let n=0;n<1000&&!world.cityVisitors.visitors[0].nativeGeography.airportJourney;n++)await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.ok(world.cityVisitors.visitors[0].nativeGeography.airportJourney);
  const initial=structuredClone(world),t=fixture({state:initial,restore:Engine.restoreState,nativeDeps:{setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async()=>loaded,validateLibertyNativeWorld}});await t.world.ready;
  const old=await t.post('claim',{clientProtocol:3,clientMapVersion:initial.mapVersion,nativeResidentVersion:1,nativeVisitorVersion:1}),denied=await old.json();assert.equal(denied.updateRequired,true);assert.equal(denied.nativeAirportVersion,1);assert.equal(t.world.localHost,null);
  const first=await t.claim();assert.equal(first.granted,true);assert.equal(first.lease.nativeAirportVersion,1);Engine.restoreState(first.state);world=Engine.getRawState();await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});let next=structuredClone(world);assert.ok(next.cityVisitors.visitors[0].nativeGeography.airportJourney);assert.equal((await t.save({...first.lease,sequence:1,state:next})).status,200);
  const baseline=JSON.stringify(t.world.localDocument);for(const corrupt of[w=>w.cityVisitors.nativeAirport.flights=[],w=>w.cityVisitors.nativeAirport.flights[0].outboundAt+=15,w=>w.cityVisitors.nativeAirport.flights[0].boardingPlans[original.id].startedAt+=15,w=>w.cityVisitors.visitors[0].x+=40,w=>{delete w.cityVisitors.nativeAirport;delete w.libertyLifecycle.airportVersion;}]){const bad=structuredClone(next);corrupt(bad);const rejected=await t.save({...first.lease,sequence:2,state:bad});assert.equal(rejected.status,422);assert.equal(JSON.stringify(t.world.localDocument),baseline);assert.equal(t.world.localHost.sequence,1);}
  for(let n=0;n<1000&&!world.cityVisitors.visitors[0].onPlane;n++)await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.equal(world.cityVisitors.visitors[0].onPlane,true);next=structuredClone(world);
  // The fixture's server clock advances alongside the synthetic simulation;
  // the real checkpoint still enforces its ordinary lease time budget.
  t.world.localHost.startedAt=Date.now()-(world.simulationAgeSeconds-t.world.localHost.baseAge)/15*1000;
  const boarded=await t.save({...first.lease,sequence:2,state:next});assert.equal(boarded.status,200,await boarded.text());assert.equal(next.cityVisitors.visitors[0].brain.id,brainId);assert.equal(next.cityVisitors.visitors[0].returnFarePaid,200);
  const committed=JSON.stringify(t.world.localDocument),bad=structuredClone(next);bad.cityVisitors.nativeAirport.flights[0].fares[original.id].amount=0;assert.equal((await t.save({...first.lease,sequence:3,state:bad})).status,422);assert.equal(JSON.stringify(t.world.localDocument),committed);
  const cold=t.restart(next.mapVersion,{emptyEngine:true});await cold.ready;const restored=cold.currentState();assert.equal(restored.cityVisitors.visitors[0].brain.id,brainId);assert.equal(restored.cityVisitors.visitors[0].onPlane,true);Engine.restoreState(structuredClone(restored));world=Engine.getRawState();assert.equal(world.cityVisitors.visitors[0].onPlane,true);assert.equal(cold.localHost.nativeAirportVersion,1);assert.equal(JSON.stringify(cold.localDocument),committed);
  for(let n=0;n<1400&&!world.cityVisitors.visitors[0].departed;n++)await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.equal(world.cityVisitors.visitors[0].departed,true);assert.equal(JSON.stringify(cold.localDocument),committed,'running the detached restored engine cannot mutate the agreed journal base');
  cold.localHost.startedAt=Date.now()-(world.simulationAgeSeconds-cold.localHost.baseAge)/15*1000;const final=structuredClone(world),payload={...first.lease,sequence:3,baseSequence:2,patch:Delta.diffLocalDocument(cold.localDocument,Delta.projectLocalDocument(final))},packed=await new Response(new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();const departed=await cold.fetch(new Request('https://city/api/civilization/local/checkpoint',{method:'POST',headers:{'content-type':'application/x-city-delta+gzip'},body:packed}));assert.equal(departed.status,200,await departed.text());assert.equal(cold.currentState().cityVisitors.totalDepartures,1);assert.equal(cold.currentState().cityVisitors.visitors[0].brain.id,brainId);assert.equal(cold.currentState().cityVisitors.visitors[0].nativeVisitorArchivePending,true);
 }finally{Engine.setResidentGeography(null);Engine.setCityProfile('reference');}
});

test('the real server requires arrival-capable hosts and journals new paid source guests and their alighting journey without admitting invented people or budget',async()=>{
 const Engine=await import('../worker/civilization-engine.mjs'),{loadLibertyNativeRuntime,nativeManifestURL}=await import('../worker/liberty-native-loader.mjs'),{validateLibertyNativeWorld}=await import('../worker/liberty-native-lifecycle.mjs'),{readFile}=await import('node:fs/promises'),root=new URL('../public/',import.meta.url),loaded=await loadLibertyNativeRuntime('https://source.test/liberty-residents/manifest.json',{fetchAsset:async url=>new Response(await readFile(new URL('.'+new URL(url).pathname,root)))});
 Engine.setCityProfile('liberty');Engine.setNeuralSyncEnabled(false);Engine.freshState();let world=Engine.getRawState();world.flies=world.flies.slice(0,8);world.welfare.lastImmigrationDay=1;world.simulationAgeSeconds=6*3600;Engine.setResidentGeography(loaded.runtime);Engine.migrateResidentGeography();Engine.migrateNativeVisitors();Engine.activateNativeLifecycle();Engine.activateNativeAirport();Engine.enableNativeArrivals({targetVisitors:0});
 try{const initial=structuredClone(world),t=fixture({state:initial,restore:Engine.restoreState,nativeDeps:{setResidentGeography:Engine.setResidentGeography,nativeManifestURL,loadLibertyNativeRuntime:async()=>loaded,validateLibertyNativeWorld}});await t.world.ready;const old=await t.post('claim',{clientProtocol:3,clientMapVersion:initial.mapVersion,nativeResidentVersion:1,nativeVisitorVersion:1,nativeAirportVersion:1}),denied=await old.json();assert.equal(denied.updateRequired,true);assert.equal(denied.nativeAirportVersion,2);
  const first=await t.claim();assert.equal(first.granted,true);assert.equal(first.lease.nativeAirportVersion,2);Engine.restoreState(first.state);world=Engine.getRawState();assert.equal(Engine.scheduleNativeArrival({count:2,budget:1400,staySeconds:86400}).accepted,true);let next=structuredClone(world);const receipt=await t.save({...first.lease,sequence:1,state:next});assert.equal(receipt.status,200,await receipt.text());assert.equal(t.world.currentState().cityVisitors.visitors.length,2);assert.equal(t.world.currentState().cityVisitors.externalInflow,2800);
  const saved=JSON.stringify(t.world.localDocument),guest=next.cityVisitors.visitors[0];for(const corrupt of[w=>delete w.cityVisitors.nativeAirport.arrivals[guest.id],w=>w.cityVisitors.externalInflow++,w=>w.cityVisitors.nativeAirport.arrivalPolicy.budget++,w=>w.cityVisitors.visitors.push({...w.cityVisitors.visitors[0],id:'INVENTED-GUEST'}),w=>w.cityVisitors.visitors[0].brain.id=w.flies[0].brain.id]){const bad=structuredClone(next);corrupt(bad);assert.equal((await t.save({...first.lease,sequence:2,state:bad})).status,422);assert.equal(JSON.stringify(t.world.localDocument),saved);}
  for(let n=0;n<400&&!world.cityVisitors.visitors.every(v=>v.nativeGeography.airportJourney?.direction==='inbound');n++)await Engine.tick({gameSeconds:15,syncBrain:false,serialized:true});assert.ok(world.cityVisitors.visitors.every(v=>v.nativeGeography.airportJourney?.direction==='inbound'));next=structuredClone(world);t.world.localHost.startedAt=Date.now()-(world.simulationAgeSeconds-t.world.localHost.baseAge)/15*1000;const walked=await t.save({...first.lease,sequence:2,state:next});assert.equal(walked.status,200,await walked.text());const cold=t.restart(next.mapVersion,{emptyEngine:true});await cold.ready;assert.equal(cold.localHost.nativeAirportVersion,2);assert.equal(cold.currentState().cityVisitors.visitors[0].brain.id,guest.brain.id);assert.equal(cold.currentState().cityVisitors.visitors[0].nativeGeography.airportJourney.direction,'inbound');Engine.restoreState(structuredClone(cold.currentState()));validateLibertyNativeWorld(Engine.getRawState(),loaded.runtime);
 }finally{Engine.setResidentGeography(null);Engine.setCityProfile('reference');}
});
