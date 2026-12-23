import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

function fixture(options:{storageBlocked?:boolean;workerBlocked?:boolean}={}){
 const workers:Array<{sent:unknown[];onmessage:((event:{data:unknown})=>void)|null;onerror:((event:{message:string})=>void)|null;terminate:()=>void;postMessage:(data:unknown)=>void}>=[];
 const beacons:Array<{url:string;body:Blob}>=[],fallbacks:unknown[]=[],snapshots:unknown[]=[],reloads:number[]=[];
 const document={hidden:false},storage=new Map<string,string>();let now=1000,beaconAccepted=true;
 class WorkerMock{
  sent:unknown[]=[];onmessage:((event:{data:unknown})=>void)|null=null;onerror:((event:{message:string})=>void)|null=null;
  constructor(){if(options.workerBlocked)throw Error('Worker blocked');workers.push(this);}postMessage(data:unknown){this.sent.push(data);}terminate(){}
 }
 const source=fs.readFileSync(new URL('../src/local-city-session.ts',import.meta.url),'utf8').replace('export class LocalCitySession','class LocalCitySession').replace("new URL('../worker/local-city-host.mjs',import.meta.url)","new URL('https://city.test/local-worker.js')");
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
 const Class=new Function('Worker','document','navigator','fetch','Date','console','sessionStorage',js+'\nreturn LocalCitySession;')(
  WorkerMock,document,{sendBeacon:(url:string,body:Blob)=>{beacons.push({url,body});return beaconAccepted;}},
  async(input:unknown,init:unknown)=>{fallbacks.push({input,init});return new Response('{}');},
  class extends Date{static now(){return now;}},{error:()=>{}},
  {getItem:(key:string)=>{if(options.storageBlocked)throw Error('Storage blocked');return storage.get(key)||null;},setItem:(key:string,value:string)=>{if(options.storageBlocked)throw Error('Storage blocked');storage.set(key,value);},removeItem:(key:string)=>storage.delete(key)},
 );
 const session=new Class('https://city.test',(snapshot:unknown)=>snapshots.push(snapshot),()=>reloads.push(now));
 return {session,workers,beacons,fallbacks,snapshots,reloads,document,storage,reload:()=>new Class('https://city.test',(snapshot:unknown)=>snapshots.push(snapshot),()=>reloads.push(now)),setNow:(value:number)=>{now=value;},rejectBeacon:()=>{beaconAccepted=false;},
  emit:(data:unknown)=>workers.at(-1)!.onmessage!({data})};
}

test('a heartbeat contact never clears SAVE PENDING; only a durable progress receipt clears it',()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});
 t.emit({type:'sync-pending',message:'save failed'});assert.equal(t.session.syncing,true);
 t.emit({type:'contact'});assert.equal(t.session.syncing,true);assert.equal(t.session.lastSavedAt,0);
 t.setNow(6000);t.emit({type:'saved',savedAge:12000});
 assert.equal(t.session.syncing,false);assert.equal(t.session.lastSavedAt,6000);assert.equal(t.session.lastSavedGameAge,12000);
});
test('visual reload waits for the worker handoff without sending an early leave beacon',async()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});const pending=t.session.prepareVisualReload();assert.equal(t.session.active,false);assert.equal(t.session.preparing,true);assert.equal(t.beacons.length,0);const message=t.workers[0].sent.at(-1) as {requestId:number;type:string};assert.equal(message.type,'prepare-visual-reload');t.emit({type:'command-result',requestId:message.requestId,result:{ok:true,active:false}});assert.equal(await pending,true);assert.equal(t.session.preparing,false);
});
test('failed visual handoff restores active simulation instead of allowing an unsafe reload',async()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});const pending=t.session.prepareVisualReload();const message=t.workers[0].sent.at(-1) as {requestId:number};t.emit({type:'command-result',requestId:message.requestId,result:{ok:false,active:true}});assert.equal(await pending,false);assert.equal(t.session.active,true);assert.equal(t.beacons.length,0);
});
test('an inactive fenced worker with unsaved unretained progress cannot be reloaded by a scenery update',async()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});t.emit({type:'fenced',recovery:{unsaved:true,saved:false,age:300,savedAge:200}});assert.equal(await t.session.prepareVisualReload(),false);assert.equal(t.session.localRecovery.age,300);
});

test('the large observer download is suppressed only while the device handoff or release is actually pending',()=>{
 const t=fixture();assert.equal(t.session.preparing,false);t.session.start(null);assert.equal(t.session.preparing,true);
 t.emit({type:'observer'});assert.equal(t.session.preparing,false,'a spectator must resume normal polling after another owner denies the claim');
 t.setNow(12000);t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});assert.equal(t.session.preparing,false);
 t.session.release();assert.equal(t.session.preparing,true);t.emit({type:'released'});assert.equal(t.session.preparing,false);
});

test('hiding during the initial world download sends only the lease in a small leave beacon',async()=>{
 const t=fixture();t.session.start('FLY-A');t.document.hidden=true;
 t.emit({type:'lease',lease:{token:'A',epoch:1}});
 assert.equal(t.beacons.length,1);assert.equal(t.beacons[0].url,'https://city.test/api/civilization/local/leave');
 assert.deepEqual(JSON.parse(await t.beacons[0].body.text()),{token:'A',epoch:1});
 assert.ok(t.beacons[0].body.size<128);assert.deepEqual(t.workers[0].sent.at(-1),{type:'release'});assert.equal(t.session.active,false);
});

test('an active owner receives snapshots while a released or fenced session ignores late frames',()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});
 const first={simulationAgeSeconds:100};t.emit({type:'snapshot',snapshot:first});assert.deepEqual(t.snapshots,[first]);
 t.emit({type:'fenced'});t.emit({type:'snapshot',snapshot:{simulationAgeSeconds:200}});assert.deepEqual(t.snapshots,[first]);
 assert.equal(t.session.active,false);t.session.start(null);assert.equal(t.workers[0].sent.length,1,'fenced owners back off before reclaiming');
 t.setNow(12000);t.session.start(null);assert.equal(t.workers[0].sent.length,2);
});

test('a rejected leave beacon falls back to a small keepalive request without blocking exit',async()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});t.rejectBeacon();
 t.session.release();assert.equal(t.session.active,false);
 assert.equal(t.fallbacks.length,1);const sent=t.fallbacks[0] as {input:string;init:{keepalive:boolean;body:Blob}};
 assert.equal(sent.init.keepalive,true);assert.deepEqual(JSON.parse(await sent.init.body.text()),{token:'A',epoch:1});
 assert.deepEqual(t.workers[0].sent.at(-1),{type:'release'});
});

test('reload retains only the same-tab resume credential and a closing worker cannot receive a second start',()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});
 t.session.release();t.session.release();t.session.start(null);
 assert.equal(t.beacons.length,1);assert.equal(t.workers[0].sent.length,2,'one start, one release; no start may be lost while the worker is closing');
 const next=t.reload();next.start(null);
 assert.deepEqual((t.workers[1].sent[0] as {resume:unknown}).resume,{token:'A',epoch:1});
 t.emit({type:'started',lease:{token:'B',epoch:2}});
 t.workers[0].onmessage!({data:{type:'released'}});
 assert.equal(JSON.parse([...t.storage.values()][0]).token,'B','a late old-tab cleanup cannot delete the new owner credential');
});

test('hiding before the initial download completes stays inactive even when started arrives after release',()=>{
 const t=fixture();t.session.start(null);t.document.hidden=true;
 t.emit({type:'lease',lease:{token:'A',epoch:1}});t.emit({type:'started',lease:{token:'A',epoch:1}});
 assert.equal(t.session.active,false);assert.equal(t.beacons.length,1);
});

test('an advertised map upgrade reloads once and stops obsolete claims rather than polling forever',()=>{
 const t=fixture();t.session.start(null);t.emit({type:'update-required',mapVersion:37});
 assert.deepEqual(t.reloads,[1000]);assert.equal(t.session.active,false);assert.equal(t.session.updateRequired.reloadBlocked,false);
 t.setNow(60000);t.session.start(null);assert.equal(t.workers[0].sent.length,1);
 const reloaded=t.reload();reloaded.start(null);t.emit({type:'update-required',mapVersion:37});
 assert.equal(reloaded.updateRequired.reloadBlocked,true);assert.equal(t.reloads.length,1,'a cached old bundle cannot cause an infinite reload loop');
 const newer=t.reload();newer.start(null);t.emit({type:'update-required',mapVersion:38});assert.equal(t.reloads.length,2,'a later map may trigger its own single update');
});

test('unsaved progress blocks automatic reload unless the recovery document was durably retained on this device',()=>{
 for(const saved of [false,true]){
  const t=fixture();t.session.start(null);t.emit({type:'update-required',mapVersion:37,recovery:{unsaved:true,saved,age:11000,savedAge:10000}});
  assert.equal(t.reloads.length,saved?1:0);assert.equal(t.session.updateRequired.reloadBlocked,!saved);
  assert.equal(t.session.updateRequired.recovery.age,11000);
 }
});

test('without session storage the update remains explicit and never risks an unbounded reload loop',()=>{
 const t=fixture({storageBlocked:true});t.session.start(null);t.emit({type:'update-required',mapVersion:37});
 assert.equal(t.reloads.length,0);assert.equal(t.session.updateRequired.reloadBlocked,true);
});

test('quota defers handoff and later census attempts without discarding an active worker or its recovery status',()=>{
 const t=fixture();t.session.start(null);t.emit({type:'quota',retryAt:100000});t.emit({type:'unavailable'});
 assert.equal(t.session.quotaUntil,100000);assert.equal(t.session.preparing,false);assert.equal(t.session.active,false);
 t.setNow(99999);t.session.start(null);assert.equal(t.workers[0].sent.length,1);
 t.setNow(100001);t.session.start(null);assert.equal(t.workers[0].sent.length,2);t.emit({type:'started',lease:{token:'A',epoch:1}});
 t.emit({type:'quota',retryAt:200000});t.emit({type:'local-draft',recovery:{unsaved:true,saved:true,age:12000,savedAge:11000}});
 assert.equal(t.session.active,true);assert.equal(t.session.syncing,true);assert.equal(t.session.localRecovery.saved,true);
 t.emit({type:'saved',savedAge:12000});assert.equal(t.session.quotaUntil,0);assert.equal(t.session.localRecovery,null);assert.equal(t.session.syncing,false);
});

test('a quota-limited owner leaves locally without retrying a small network beacon',()=>{
 const t=fixture();t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});t.emit({type:'quota',retryAt:100000});
 t.session.release();assert.equal(t.beacons.length,0);assert.equal((t.workers[0].sent.at(-1) as {type:string}).type,'release');
});

test('taxi commands correlate independent receipts and require active ownership',async()=>{
 const t=fixture();assert.equal((await t.session.taxi({action:'account'})).error,'city_not_active');
 t.session.start(null);t.emit({type:'started',lease:{token:'A',epoch:1}});
 const a=t.session.taxi({action:'account'}),b=t.session.taxi({action:'reserve'});
 const messages=t.workers[0].sent.filter((m:any)=>m.type==='player-taxi') as any[];
 t.emit({type:'command-result',requestId:messages[1].requestId,result:{ok:true,ride:'B'}});
 t.emit({type:'command-result',requestId:messages[0].requestId,result:{ok:true,account:'A'}});
 assert.equal((await a).account,'A');assert.equal((await b).ride,'B');
 t.emit({type:'sync-pending',message:'transport timeout'});assert.equal(t.session.lastError,'transport timeout');
 t.emit({type:'saved',savedAge:200});assert.equal(t.session.lastError,'');
});


test('a hung startup resumes throttled public viewing without replacing or terminating its private worker',()=>{
 const t=fixture();t.session.start(null);t.setNow(20999);assert.equal(t.session.pollObserverDuringStartup(),false);
 t.setNow(21000);assert.equal(t.session.pollObserverDuringStartup(),true);assert.equal(t.session.preparing,true);
 t.setNow(50999);assert.equal(t.session.pollObserverDuringStartup(),false);t.setNow(51000);assert.equal(t.session.pollObserverDuringStartup(),true);
 t.session.start(null);assert.equal(t.workers.length,1);assert.equal(t.workers[0].sent.length,1);
 t.emit({type:'started',lease:{token:'A',epoch:1}});assert.equal(t.session.pollObserverDuringStartup(),false);assert.equal(t.session.active,true);
});
test('startup diagnostics retain bytes, stage and a transport failure without treating it as a save',()=>{
 const t=fixture();t.session.start(null);t.emit({type:'startup-progress',stage:'download',bytes:1048576});t.setNow(6000);
 assert.equal(t.session.startupSeconds,5);assert.equal(t.session.startupBytes,1048576);assert.equal(t.session.startupStage,'download');
 t.emit({type:'startup-progress',stage:'restore'});assert.equal(t.session.startupBytes,1048576);assert.equal(t.session.startupStage,'restore');
 t.emit({type:'unavailable',message:'Transfer aborted'});assert.equal(t.session.preparing,false);assert.equal(t.session.lastError,'Transfer aborted');assert.equal(t.session.lastSavedAt,0);
});

test('a browser which rejects worker construction stays available as an observer with retry backoff',()=>{
 const t=fixture({workerBlocked:true});t.session.start(null);assert.equal(t.session.preparing,false);assert.equal(t.session.active,false);assert.equal(t.session.lastError,'Error: Worker blocked');assert.equal(t.workers.length,0);
});
