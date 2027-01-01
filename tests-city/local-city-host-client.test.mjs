import {libertyObserverSnapshot}from '../worker/liberty-observer.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {compactCheckpointObserver,encodeCheckpointObserver,decodeCheckpointObserver} from '../worker/local-observer.mjs';
import {LOCAL_HOST_TTL_MS,LOCAL_HOST_CHECKPOINT_MS,LOCAL_HOST_HEARTBEAT_MS} from '../worker/local-host-state.mjs';
import {projectLocalDocument,diffLocalDocument,applyLocalDelta} from '../worker/local-host-delta.mjs';
import {readJsonStream,jsonValueStream} from '../worker/json-stream.mjs';

function fixture(options={}){
 const initial={worldId:'CLIENT-TEST',mapVersion:36,simulationAgeSeconds:10000,timeScale:120,flies:[{id:'FLY-A',alive:true,x:1,y:1.1,z:2,health:95,money:150,brain:{id:'BRAIN-A',memory:{visits:[]}}}]};
 const lease={protocol:3,token:'test-owner',epoch:4,sequence:0,...(options.catchupGameSeconds!=null?{catchupGameSeconds:options.catchupGameSeconds}:{})};
 let state=structuredClone(initial),remote=structuredClone(projectLocalDocument(initial)),sequence=0,now=1000,receiptLost=false,heartbeatResolve,compressionCalls=0,tickResolve,claimChunks=0;
 const intervals=[],timeouts=[],messages=[],calls=[],packets=[],drafts=[];
 let recoveryResolve;const deferredRecovery=new Promise(resolve=>{recoveryResolve=resolve;});
 const deferredHeartbeat=new Promise(resolve=>{heartbeatResolve=resolve;});
 const deferredTick=new Promise(resolve=>{tickResolve=resolve;});const ticks=[];
 const fetch=async(url,init)=>{
  const path=new URL(url).pathname.split('/').at(-1);calls.push(path);
  if(path==='claim'){
   if(options.quotaClaim)return Response.json({error:'cloudflare_free_duration_exhausted',retryAt:options.quotaClaim},{status:503});
   assert.equal(JSON.parse(init.body).clientMapVersion,initial.mapVersion);
   assert.equal(JSON.parse(init.body).nativeAirportVersion,2,'the current host advertises real inbound-airport support');
   const result=options.updateRequired?{granted:false,updateRequired:true,mapVersion:initial.mapVersion+1}:{granted:true,lease,deltaFeatures:options.deltaFeatures||[],state:structuredClone(initial)};
   if(!options.streamClaim)return Response.json(result);
   const bytes=new TextEncoder().encode(JSON.stringify(result));let offset=0,control,aborted=false;
   const stream=new ReadableStream({start(c){control=c;},async pull(c){
    if(options.holdClaim&&offset>0)await new Promise(()=>{});
    if(aborted)return;
    const end=Math.min(bytes.length,offset+17);c.enqueue(bytes.slice(offset,end));offset=end;if(offset===bytes.length)c.close();
   }});
   init.signal.addEventListener('abort',()=>{aborted=true;control.error(Error('aborted claim transfer'));});
   const response=new Response(stream,{headers:{'x-city-host-token':lease.token,'x-city-host-epoch':String(lease.epoch)}});
   response.json=()=>{throw Error('claim must not allocate a complete Response.json body');};
   return response;
  }
  if(path==='heartbeat'){
   if(options.quotaUntil)return Response.json({error:'cloudflare_free_duration_exhausted',retryAt:options.quotaUntil},{status:503});
   if(options.holdHeartbeat)await deferredHeartbeat;
   if(options.unavailable)return Response.json({error:'temporarily_unavailable'},{status:503});
   return Response.json({ok:true,sequence,commands:[]});
  }
  if(path==='leave')return Response.json({ok:true});
  assert.equal(path,'checkpoint');
  assert.equal(init.headers['content-type'],'application/x-city-delta+gzip');
  const bytes=Buffer.from(init.body),payload=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  if(payload.observer)payload.observer=decodeCheckpointObserver(payload.observer);
  packets.push({bytes:Buffer.from(bytes),payload});
  if(options.quotaUntil)return Response.json({error:'cloudflare_free_duration_exhausted',retryAt:options.quotaUntil},{status:503});
  if(options.unavailable)return Response.json({error:'temporarily_unavailable'},{status:503});
  if(options.fenceCheckpoint)return Response.json({error:'local_session_replaced'},{status:409});
  if(options.rejectCheckpoint)return Response.json({error:'invalid_local_request'},{status:400});
  if(payload.sequence>sequence){
   assert.equal(payload.sequence,sequence+1);assert.equal(payload.baseSequence,sequence);
   remote=applyLocalDelta(remote,payload.patch);sequence=payload.sequence;
  }
  if(options.loseReceiptOnce&&!receiptLost){receiptLost=true;throw Error('connection ended after durable commit');}
  if(options.failEveryCheckpoint)throw Error('cloud unavailable');
  return Response.json({ok:true,sequence,commands:[]});
 };
 const self={};
 const deps={setCityProfile:()=>{},setResidentGeography:runtime=>assert.equal(runtime,null,'these legacy fixtures must clear the optional source adapter'),libertyObserverSnapshot,restoreState:s=>{state=structuredClone(s);state.restoredLocally=true;},getRawState:()=>state,
  getState:()=>({...options.observer,simulationAgeSeconds:state.simulationAgeSeconds,flies:structuredClone(state.flies)}),
  tick:async({gameSeconds})=>{ticks.push(gameSeconds);if(options.holdCatchup&&ticks.length===1)await deferredTick;state.simulationAgeSeconds+=gameSeconds;},setNeuralSyncEnabled:()=>{},countries:{requestConflict:()=>({accepted:true})},
  compactCheckpointObserver,encodeCheckpointObserver,LOCAL_HOST_TTL_MS,LOCAL_HOST_CHECKPOINT_MS,LOCAL_HOST_HEARTBEAT_MS,MAP_VERSION:initial.mapVersion,projectLocalDocument,diffLocalDocument,jsonValueStream,
  readJsonStream:(stream,readOptions={})=>readJsonStream(stream,{...readOptions,onChunk:(...args)=>{claimChunks++;readOptions.onChunk?.(...args);if(options.abortCachedClaim&&claimChunks===1)timeouts.find(t=>t.active&&t.ms===55000).callback();}}),
  JSON:{parse:JSON.parse,stringify(value){assert.ok(!value?.patch,'the full progress packet must be streamed instead of duplicated as one JSON string');return JSON.stringify(value);}},
  saveLocalRecoveryDraft:async(api,record)=>{drafts.push(structuredClone({api,record}));if(options.holdRecovery)await deferredRecovery;return !options.failRecovery;},
  postMessage:message=>messages.push(structuredClone(message)),self,fetch,
  setInterval:(callback,ms)=>{intervals.push({callback,ms});return intervals.length;},
  setTimeout:(callback,ms)=>{timeouts.push({callback,ms,active:true});return timeouts.length;},clearTimeout:id=>{if(timeouts[id-1])timeouts[id-1].active=false;},performance:{now:()=>now},Date:class extends Date{static now(){return now;}},
  Response:class extends Response{async arrayBuffer(){try{return await super.arrayBuffer();}catch(error){if(options.wrapStreamErrors)throw TypeError('Failed to fetch');throw error;}}},
  CompressionStream:class{constructor(format){if(options.holdCompressionOnce&&compressionCalls++===0)return new TransformStream({transform(){},flush(){return new Promise(()=>{});}});return new CompressionStream(format);}},
  console:{warn:()=>{},error:()=>{}},
 };
 const source=fs.readFileSync(new URL('../worker/local-city-host.mjs',import.meta.url),'utf8').replace(/^import[^\n]*\n/gm,'');
 const run=new Function(...Object.keys(deps),source+'\nreturn {save,heartbeat,advance};')(...Object.values(deps));
 return {...run,intervals,messages,calls,packets,drafts,ticks,get state(){return state;},get remote(){return remote;},get claimChunks(){return claimChunks;},setNow:value=>{now=value;},resolveRecovery:()=>recoveryResolve(),resolveTick:()=>tickResolve(),resolveHeartbeat:()=>heartbeatResolve(),fireTimeout:ms=>{const timer=timeouts.find(timer=>timer.active&&timer.ms===ms);assert.ok(timer,'expected active timeout');timer.active=false;timer.callback();},
  start:()=>self.onmessage({data:{type:'start',api:'https://city.test',selectedId:null}}),release:()=>self.onmessage({data:{type:'release'}}),visualReload:()=>self.onmessage({data:{type:'prepare-visual-reload',requestId:99}})};
}
async function until(check){for(let i=0;i<100&&!check();i++)await new Promise(resolve=>setImmediate(resolve));assert.ok(check(),'asynchronous worker operation did not finish');}

test('a visual deployment handoff acknowledges the latest private step before allowing reload',async()=>{
 const t=fixture();await t.start();t.state.simulationAgeSeconds+=120;t.state.flies[0].x=33;await t.visualReload();const result=t.messages.find(m=>m.type==='command-result'&&m.requestId===99);assert.equal(result.result.ok,true);assert.equal(t.remote.actors['FLY-A'].x,33);assert.equal(t.remote.actors['FLY-A'].brain.id,'BRAIN-A');assert.equal(t.packets.at(-1).payload.release,true);const before=t.calls.length;await t.heartbeat();assert.equal(t.calls.length,before);
});
test('a visual update retains the exact local recovery before leaving when cloud save fails',async()=>{
 const t=fixture({rejectCheckpoint:true});await t.start();t.state.simulationAgeSeconds+=120;t.state.flies[0].money=123;await t.visualReload();assert.equal(t.messages.find(m=>m.type==='command-result').result.ok,true);assert.equal(t.drafts.at(-1).record.document.actors['FLY-A'].money,123);assert.equal(t.calls.at(-1),'leave');
});
test('when cloud and device recovery both fail a visual update keeps the worker alive and blocks reload',async()=>{
 const t=fixture({rejectCheckpoint:true,failRecovery:true});await t.start();t.state.simulationAgeSeconds+=120;t.state.flies[0].money=123;await t.visualReload();assert.deepEqual(t.messages.find(m=>m.type==='command-result').result,{ok:false,active:true});assert.equal(t.calls.includes('leave'),false);assert.equal(t.state.flies[0].money,123);const before=t.calls.length;await t.heartbeat();assert.ok(t.calls.length>before,'ownership is retained with the exact private world');
});
test('a late acknowledged release retry tells the UI that ownership ended instead of leaving a frozen active session',async()=>{
 const options={rejectCheckpoint:true,failRecovery:true},t=fixture(options);await t.start();t.state.simulationAgeSeconds+=120;await t.visualReload();options.rejectCheckpoint=false;assert.equal(await t.save(),true);assert.equal(t.messages.at(-1).type,'released');assert.equal(t.messages.at(-1).saved,true);
});

test('compact route opcodes are sent only after the server advertises support',async()=>{for(const enabled of[false,true]){const t=fixture(enabled?{deltaFeatures:['flat-route-records-v1']}:{});await t.start();t.state.simulationAgeSeconds+=120;t.state.flies[0].routeWaypoints=Array.from({length:144},(_,i)=>({x:i*1.37,y:1.1,z:i*.77,mode:'walk',stage:'sidewalk'}));assert.equal(await t.save(),true);const packet=JSON.stringify(t.packets[0].payload.patch);assert.equal(packet.includes('[3,'),enabled);assert.deepEqual(t.remote.actors['FLY-A'].routeWaypoints,t.state.flies[0].routeWaypoints);assert.equal(t.remote.actors['FLY-A'].brain.id,'BRAIN-A');}});

test('progress saves have their own five-real-second timer and do not wait for a slow heartbeat',async()=>{
 const t=fixture({holdHeartbeat:true});await t.start();
 assert.deepEqual(t.intervals.map(timer=>timer.ms),[750,5000,5000]);
 assert.equal(LOCAL_HOST_CHECKPOINT_MS,5000);
 t.setNow(6000);const heartbeat=t.heartbeat();await until(()=>t.calls.includes('heartbeat'));
 t.state.simulationAgeSeconds+=600;t.state.flies[0].x=12;
 t.intervals[2].callback();await until(()=>t.messages.some(message=>message.type==='saved'));
 assert.equal(t.packets.length,1);assert.equal(t.remote.actors['FLY-A'].x,12);
 assert.equal(t.messages.some(message=>message.type==='contact'),false,'checkpoint did not depend on the heartbeat response');
 t.resolveHeartbeat();await heartbeat;
});

test('a lost receipt retries identical bytes and advances the delta base only after acknowledgment',async()=>{
 const t=fixture({loseReceiptOnce:true});await t.start();
 t.state.simulationAgeSeconds+=120;t.state.flies[0].x=8;
 assert.equal(await t.save(),false);assert.equal(t.messages.some(message=>message.type==='saved'),false);
 assert.equal(t.remote.actors['FLY-A'].x,8,'the first request committed even though its receipt was lost');
 t.state.simulationAgeSeconds+=120;t.state.flies[0].x=22;t.state.flies[0].money-=3;
 assert.equal(await t.save(),true);
 assert.deepEqual(t.packets[1].bytes,t.packets[0].bytes,'retry must not silently replace an already committed sequence');
 assert.equal(t.remote.actors['FLY-A'].x,22,'retry recovery immediately flushes the latest step without waiting another five seconds');
 assert.deepEqual(t.packets.map(packet=>[packet.payload.baseSequence,packet.payload.sequence]),[[0,1],[0,1],[1,2]]);
 assert.equal(t.remote.actors['FLY-A'].x,22);assert.equal(t.remote.actors['FLY-A'].money,147);
 assert.equal(t.remote.actors['FLY-A'].brain.id,'BRAIN-A');
});

test('closing after a lost regular receipt retries it before sending the latest final delta and stops heartbeats',async()=>{
 const t=fixture({loseReceiptOnce:true});await t.start();
 t.state.simulationAgeSeconds+=120;t.state.flies[0].x=8;assert.equal(await t.save(),false);
 t.state.simulationAgeSeconds+=120;t.state.flies[0].x=35;
 await t.release();
 assert.deepEqual(t.packets.map(packet=>[packet.payload.sequence,packet.payload.release]),[[1,false],[1,false],[2,true]]);
 assert.deepEqual(t.packets[1].bytes,t.packets[0].bytes);
 assert.equal(t.remote.actors['FLY-A'].x,35);
 const before=t.calls.length;await t.heartbeat();t.intervals[2].callback();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(t.calls.length,before,'a stopped session must not keep the cloud paused');
 assert.equal(t.messages.at(-1).type,'released');
});

test('a final-save failure sends a small leave request and does not renew ownership forever',async()=>{
 const t=fixture({failEveryCheckpoint:true});await t.start();
 await t.release();assert.equal(t.calls.at(-1),'leave');
 const before=t.calls.length;await t.heartbeat();assert.equal(t.calls.length,before);
 assert.equal(t.messages.at(-1).type,'released');
});

test('a fenced worker stops simulation ownership instead of posting more checkpoints or heartbeats',async()=>{
 const t=fixture({fenceCheckpoint:true});await t.start();assert.equal(await t.save(),false);
 assert.ok(t.messages.some(message=>message.type==='fenced'));
 const before=t.calls.length;await t.heartbeat();assert.equal(await t.save(),false);assert.equal(t.calls.length,before);
});

test('persistent invalid checkpoint requests stop renewing ownership but retain exact retry bytes and recover after a durable receipt',async()=>{
 const options={rejectCheckpoint:true},t=fixture(options);await t.start();
 t.state.simulationAgeSeconds+=600;t.state.flies[0].x=12;
 assert.equal(await t.save(),false);t.setNow(60000);await t.heartbeat();assert.equal(t.calls.filter(path=>path==='heartbeat').length,1,'initial acknowledgment grace allows transient slow saves');
 t.setNow(62000);assert.equal(await t.save(),false);await t.heartbeat();
 assert.equal(t.calls.filter(path=>path==='heartbeat').length,1,'a reachable but broken writer cannot pause the cloud forever');
 assert.deepEqual(t.packets[1].bytes,t.packets[0].bytes);assert.equal(t.messages.some(message=>message.type==='saved'),false);assert.equal(t.remote.actors['FLY-A'].x,1);
 options.rejectCheckpoint=false;t.state.simulationAgeSeconds+=120;t.state.flies[0].x=28;t.setNow(70000);
 assert.equal(await t.save(),true);assert.deepEqual(t.packets[2].bytes,t.packets[0].bytes);assert.equal(t.remote.actors['FLY-A'].x,28,'after retrying the rejected packet, the latest step is saved immediately');
 await t.heartbeat();assert.equal(t.calls.filter(path=>path==='heartbeat').length,2,'only a newly acknowledged durable save restores renewal');
});

test('a stalled gzip preparation times out, releases checkpointBusy and cannot overwrite a later successful packet',async()=>{
 const t=fixture({holdCompressionOnce:true});await t.start();t.state.simulationAgeSeconds+=120;
 const stalled=t.save();await until(()=>t.calls.length===1);t.fireTimeout(55000);assert.equal(await stalled,false);assert.equal(t.packets.length,0);
 t.state.simulationAgeSeconds+=120;t.state.flies[0].x=45;assert.equal(await t.save(),true);assert.equal(t.remote.actors['FLY-A'].x,45);assert.deepEqual(t.packets.map(packet=>packet.payload.sequence),[1]);
});

test('an incompatible map claim requests current application code instead of silently becoming a permanent observer',async()=>{
 const t=fixture({updateRequired:true});await t.start();
 assert.equal(t.messages.some(message=>message.type==='observer'),false);
 assert.deepEqual(t.messages.find(message=>message.type==='update-required'),{type:'update-required',mapVersion:37,clientMapVersion:36,recovery:null});
 assert.equal(t.calls.length,1);assert.equal(t.drafts.length,0);
});

test('fencing preserves a bounded local recovery document before a later code update, without overwriting the live owner',async()=>{
 const options={fenceCheckpoint:true},t=fixture(options);await t.start();
 t.state.simulationAgeSeconds+=600;t.state.flies[0].x=45;t.state.flies[0].money=147;
 assert.equal(await t.save(),false);
 assert.equal(t.drafts.length,1);assert.equal(t.drafts[0].api,'https://city.test');
 const record=t.drafts[0].record;assert.equal(record.age,10600);assert.equal(record.savedAge,10000);
 assert.equal(record.document.actors['FLY-A'].brain.id,'BRAIN-A');assert.equal(record.document.actors['FLY-A'].x,45);
 assert.equal(record.document.actors['FLY-A'].money,147);assert.equal(record.sequence,0);
 assert.equal(t.remote.actors['FLY-A'].x,1,'fenced progress never replaces another owner on the server');
 options.updateRequired=true;await t.start();
 const update=t.messages.find(message=>message.type==='update-required');assert.deepEqual(update.recovery,{unsaved:true,saved:true,age:10600,savedAge:10000});
});

test('recovery storage failure is explicitly reported before an incompatible-map update',async()=>{
 const options={fenceCheckpoint:true,failRecovery:true},t=fixture(options);await t.start();t.state.simulationAgeSeconds+=600;
 await t.save();options.updateRequired=true;await t.start();
 assert.deepEqual(t.messages.find(message=>message.type==='unavailable').recovery,{unsaved:true,saved:false,age:10600,savedAge:10000});assert.equal(t.calls.filter(path=>path==='claim').length,1,'failed recovery must prevent a fresh claim from replacing the private document');
 assert.equal(t.state.simulationAgeSeconds,10600,'the in-memory state remains available when local storage is blocked');
});

test('temporary server unavailability keeps device simulation alive and retries the exact unacknowledged checkpoint',async()=>{
 const options={unavailable:true},t=fixture(options);await t.start();t.state.simulationAgeSeconds+=600;t.state.flies[0].x=18;
 assert.equal(await t.save(),false);await t.heartbeat();t.setNow(7000);await t.advance();
 assert.ok(t.messages.some(message=>message.type==='snapshot'&&message.snapshot.simulationAgeSeconds>10600));
 assert.equal(t.messages.some(message=>['fenced','unavailable','released'].includes(message.type)),false);
 options.unavailable=false;assert.equal(await t.save(),true);
 assert.deepEqual(t.packets[0].bytes,t.packets[1].bytes);assert.equal(t.remote.world.simulationAgeSeconds,t.state.simulationAgeSeconds);
});

test('a bounded server clock handover advances on the device after capturing the exact agreed delta base',async()=>{
 for(const requested of [900,1e9]){
  const t=fixture({catchupGameSeconds:requested});await t.start();
  const catchup=Math.min(1800,requested);assert.deepEqual(t.ticks,[catchup]);assert.equal(t.state.simulationAgeSeconds,10000+catchup);
  assert.equal(t.messages.find(message=>message.type==='snapshot').snapshot.simulationAgeSeconds,10000+catchup);
  assert.equal(await t.save(),true);assert.equal(t.remote.world.simulationAgeSeconds,10000+catchup);
  assert.equal(t.packets[0].payload.baseSequence,0);assert.equal(t.remote.actors['FLY-A'].brain.id,'BRAIN-A');
 }
});

test('hiding during the startup catchup waits for the atomic step and releases without starting a hidden owner',async()=>{
 const t=fixture({catchupGameSeconds:900,holdCatchup:true}),starting=t.start();await until(()=>t.ticks.length===1);
 const released=t.release();t.resolveTick();await starting;
 assert.equal(t.messages.some(message=>message.type==='started'),false);assert.equal(t.messages.some(message=>message.type==='snapshot'),false);
 t.fireTimeout(20);await released;
 assert.equal(t.messages.at(-1).type,'released');assert.equal(t.remote.world.simulationAgeSeconds,10900);
 const calls=t.calls.length;t.intervals[0].callback();t.intervals[2].callback();await new Promise(resolve=>setImmediate(resolve));assert.equal(t.calls.length,calls);
});


test('a dense overseas observer falls back to current poses before exceeding the server upload limit, without trimming progress',async()=>{
 const points=Array.from({length:96},(_,i)=>({x:i,y:1.1,z:i,at:10000+i}));
 const people=Array.from({length:3500},(_,i)=>({id:'FOREIGN-'+i,x:50,y:1.1,z:50,money:500,motion:{at:10000,speed:1.8,mode:'walk',timed:true,points},routeWaypoints:points,routeIndex:0}));
 const t=fixture({observer:{northF1:{foreignVisitors:people}}});await t.start();t.state.simulationAgeSeconds+=120;t.state.flies[0].money-=7;
 assert.equal(await t.save(),true);const packet=t.packets[0].payload;
 assert.ok(Buffer.byteLength(JSON.stringify(packet))<12*1024*1024);assert.equal(packet.observer.northF1.foreignVisitors.length,3500);
 assert.equal(packet.observer.northF1.foreignVisitors[0].motion,undefined);assert.equal(packet.observer.northF1.foreignVisitors[0].x,50);
 assert.equal(t.remote.actors['FLY-A'].money,143);assert.equal(t.remote.actors['FLY-A'].brain.id,'BRAIN-A');
 assert.equal(people[0].motion.points.length,96,'the device renderer and full simulation retain their complete motion');
});

test('a fragmented claim streams into the exact agreed base before the first save without Response.json buffering',async()=>{
 const t=fixture({streamClaim:true});await t.start();assert.ok(t.claimChunks>2);assert.equal(t.messages.find(m=>m.type==='lease').lease.token,'test-owner');assert.ok(t.messages.some(m=>m.type==='started'));
 t.state.simulationAgeSeconds+=120;t.state.flies[0].money-=4;assert.equal(await t.save(),true);assert.equal(t.remote.actors['FLY-A'].money,146);assert.equal(t.remote.actors['FLY-A'].brain.id,'BRAIN-A');assert.equal(t.packets[0].payload.baseSequence,0);
});

test('a stalled claim body aborts its idle read while preserving its early resume credential for the page',async()=>{
 const t=fixture({streamClaim:true,holdClaim:true}),starting=t.start();await until(()=>t.claimChunks>0);
 assert.equal(t.messages.find(m=>m.type==='lease').lease.token,'test-owner');t.fireTimeout(55000);await starting;
 assert.ok(t.messages.some(m=>m.type==='unavailable'));assert.equal(t.messages.some(m=>m.type==='started'),false);assert.equal(t.calls.includes('checkpoint'),false);assert.equal(t.state.flies[0].money,150);
});

test('a claim has a total transfer ceiling as well as its renewable idle timer',async()=>{
 const t=fixture({streamClaim:true,holdClaim:true}),starting=t.start();await until(()=>t.claimChunks>0);t.fireTimeout(LOCAL_HOST_TTL_MS-30000);await starting;
 assert.ok(t.messages.some(m=>m.type==='unavailable'));assert.equal(t.messages.some(m=>m.type==='started'),false);
});

test('daily quota blocks repeated network traffic while active device steps retain complete local recovery drafts',async()=>{
 const options={quotaUntil:100000},t=fixture(options);await t.start();t.state.simulationAgeSeconds+=600;t.state.flies[0].money=141;
 assert.equal(await t.save(),false);assert.equal(t.messages.find(m=>m.type==='quota').retryAt,100000);assert.equal(t.drafts.length,1);
 const calls=t.calls.length;t.setNow(7000);await t.advance();await t.heartbeat();await t.save();
 assert.equal(t.calls.length,calls,'no request may reach the exhausted service before reset');assert.equal(t.drafts.length,2);
 assert.equal(t.drafts.at(-1).record.document.actors['FLY-A'].brain.id,'BRAIN-A');assert.equal(t.drafts.at(-1).record.document.actors['FLY-A'].money,141);
 assert.ok(t.drafts.at(-1).record.age>10600);assert.equal(t.drafts.at(-1).record.savedAge,10000);assert.equal(t.remote.world.simulationAgeSeconds,10000);
 assert.equal(t.messages.some(m=>m.type==='saved'),false,'device-only recovery is not a cloud receipt');
 assert.equal(t.messages.some(m=>m.type==='fenced'||m.type==='released'),false);assert.ok(t.messages.some(m=>m.type==='snapshot'&&m.snapshot.simulationAgeSeconds>10600));
 options.quotaUntil=0;t.setNow(100001);assert.equal(await t.save(),true);assert.ok(t.messages.some(m=>m.type==='saved'));assert.deepEqual(t.packets[0].bytes,t.packets[1].bytes,'the interrupted checkpoint retries verbatim after reset');
});

test('a quota-denied initial claim cannot spin repeated claim requests before its reset deadline',async()=>{
 const options={quotaClaim:100000},t=fixture(options);await t.start();assert.equal(t.calls.length,1);assert.equal(t.messages.find(m=>m.type==='quota').retryAt,100000);
 await t.start();t.setNow(99999);await t.start();assert.equal(t.calls.length,1);assert.equal(t.drafts.length,0);
 options.quotaClaim=0;t.setNow(100001);await t.start();assert.equal(t.calls.length,2);assert.ok(t.messages.some(m=>m.type==='started'));
});

test('quota local-draft failures keep the live device document and report unsaved recovery rather than a cloud save',async()=>{
 const t=fixture({quotaUntil:100000,failRecovery:true});await t.start();t.state.simulationAgeSeconds+=600;
 await t.save();assert.deepEqual(t.messages.find(m=>m.type==='local-draft').recovery,{unsaved:true,saved:false,age:10600,savedAge:10000});
 assert.equal(t.state.flies[0].brain.id,'BRAIN-A');assert.equal(t.messages.some(m=>m.type==='saved'),false);
});

test('quota snapshots hold one atomic recovery write in flight while later five-second attempts do not accumulate clones',async()=>{
 const options={quotaUntil:100000,holdRecovery:false},t=fixture(options);await t.start();t.state.simulationAgeSeconds+=600;await t.save();
 options.holdRecovery=true;t.state.flies[0].money=130;const saving=t.save();await until(()=>t.drafts.length===2);
 t.state.flies[0].money=125;assert.equal(await t.save(),false);assert.equal(t.drafts.length,2);
 assert.equal(t.drafts[1].record.document.actors['FLY-A'].money,130,'an in-flight database write owns its captured immutable step');
 t.resolveRecovery();assert.equal(await saving,false);await t.save();assert.equal(t.drafts.length,3);assert.equal(t.drafts[2].record.document.actors['FLY-A'].money,125);
});

test('a failed final network save retains the full private device step before leaving',async()=>{
 const t=fixture({unavailable:true});await t.start();t.state.simulationAgeSeconds+=600;t.state.flies[0].money=123;
 await t.release();assert.equal(t.drafts.length,1);assert.equal(t.drafts[0].record.reason,'final_checkpoint_failed');assert.equal(t.drafts[0].record.document.actors['FLY-A'].money,123);assert.equal(t.drafts[0].record.document.actors['FLY-A'].brain.id,'BRAIN-A');assert.equal(t.calls.at(-1),'leave');assert.equal(t.messages.some(m=>m.type==='saved'),false);
});
test('failed local recovery storage blocks a new claim from overwriting the in-memory private step',async()=>{
 const t=fixture({unavailable:true,failRecovery:true});await t.start();t.state.simulationAgeSeconds+=600;t.state.flies[0].money=123;await t.release();const before=t.calls.length;await t.start();assert.equal(t.calls.length,before);assert.equal(t.state.flies[0].money,123);assert.equal(t.messages.at(-1).recovery.saved,false);
});

test('Chromium stream-error wrapping still falls back to compact observer without dropping private progress',async()=>{
 const points=Array.from({length:96},(_,i)=>({x:i,y:1.1,z:i,at:10000+i})),people=Array.from({length:3500},(_,i)=>({id:'FOREIGN-'+i,x:50,y:1.1,z:50,money:500,motion:{at:10000,speed:1.8,mode:'walk',timed:true,points},routeWaypoints:points,routeIndex:0}));
 const t=fixture({wrapStreamErrors:true,observer:{northF1:{foreignVisitors:people}}});await t.start();t.state.simulationAgeSeconds+=120;t.state.flies[0].money=133;assert.equal(await t.save(),true);assert.equal(t.remote.actors['FLY-A'].money,133);assert.equal(t.remote.actors['FLY-A'].brain.id,'BRAIN-A');assert.equal(t.packets[0].payload.observer.northF1.foreignVisitors.length,3500);assert.equal(t.packets[0].payload.observer.northF1.foreignVisitors[0].motion,undefined);
});


test('a device handoff reports download, restoration and clock catchup before publishing the exact private state',async()=>{
 const t=fixture({streamClaim:true,catchupGameSeconds:900});await t.start();
 assert.deepEqual(t.messages.filter(m=>m.type==='startup-progress').map(m=>m.stage),['connecting','download','restore','catchup']);
 assert.ok(t.messages.find(m=>m.type==='startup-progress'&&m.stage==='download').bytes>0);
 assert.equal(t.messages.at(-1).type,'snapshot');assert.equal(t.state.flies[0].brain.id,'BRAIN-A');assert.equal(await t.save(),true);assert.equal(t.remote.world.simulationAgeSeconds,10900);
});


test('a cached response cannot ignore a startup abort just because its final bytes were already delivered',async()=>{
 const t=fixture({abortCachedClaim:true});await t.start();assert.ok(t.messages.some(m=>m.type==='unavailable'));assert.equal(t.messages.some(m=>m.type==='started'),false);assert.equal(t.calls.includes('checkpoint'),false);assert.equal(t.state.restoredLocally,undefined);assert.equal(t.state.flies[0].brain.id,'BRAIN-A');
});
