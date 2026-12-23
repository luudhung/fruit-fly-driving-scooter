import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {ConnectionHealth,requestCitySnapshot,SNAPSHOT_TIMEOUT_MS,OBSERVER_TIMEOUT_MS} from '../src/connection-health.ts';
import {CityClock,CITY_VIEW_PREDICTION_SECONDS} from '../src/city-clock.ts';

test('a fresh delayed response is retrying; repeated failures, stale data and browser offline are distinct',()=>{
 const health=new ConnectionHealth();health.accepted(100,0);health.failed();
 assert.equal(health.view(25_000).reason,'delayed');assert.equal(health.view(25_000).state,'connecting');
 assert.equal(health.view(25_000,false).reason,'offline');
 assert.equal(health.view(45_000).reason,'stale');
 health.failed();health.failed();assert.equal(health.view(30_000).reason,'delayed');
 assert.equal(health.view(65_000).reason,'offline');
 health.accepted(200,31_000);assert.equal(health.view(31_000).reason,'live');assert.equal(health.view(31_000).failures,0);
});

test('successful responses cannot conceal a clock that has stopped advancing',()=>{
 const health=new ConnectionHealth();health.accepted(100,0);health.accepted(100,44_000);
 const view=health.view(45_000);assert.equal(view.reason,'stale');assert.equal(view.responseAgeMs,1000);assert.equal(view.advanceAgeMs,45_000);
 assert.match(view.detail,/Last observed simulation advance 45s ago/);assert.match(view.detail,/100\.00s/);
 health.accepted(90,46_000);assert.equal(health.view(46_000).simulationTime,100);
 health.accepted(101,47_000);assert.equal(health.view(47_000).reason,'live');
});

test('cold cached scenes never count as a live response and expose their original age',()=>{
 const health=new ConnectionHealth();health.cached(1000);health.failed();
 assert.equal(health.view(61_000).reason,'connecting');assert.equal(health.view(61_000).simulationTime,null);
 assert.match(health.view(61_000).detail,/Cached snapshot: 60s ago/);
 health.cached(NaN);assert.match(health.view(61_000).detail,/age unknown/);
});

test('the 25 second deadline remains active while the response body is pending',async()=>{
 let expire!:()=>void,started!:()=>void,canceled=false;
 const reading=new Promise<void>(resolve=>{started=resolve;});
 const request=requestCitySnapshot('https://city.test/state',{
  fetcher:async(_url,init)=>new Response(new ReadableStream({start(controller){
   init!.signal!.addEventListener('abort',()=>controller.error(new DOMException('deadline','AbortError')));
  }})),
  read:async response=>{started();return response.json();},usable:()=>true,
  schedule:(callback,delay)=>{assert.equal(delay,25_000);assert.equal(delay,SNAPSHOT_TIMEOUT_MS);expire=callback;return 0 as unknown as ReturnType<typeof setTimeout>;},
  cancel:()=>{canceled=true;},
 });
 const rejection=assert.rejects(request,{name:'AbortError'});await reading;assert.equal(canceled,false);expire();await rejection;assert.equal(canceled,true);
});

test('a complete slow body is accepted and cancels its deadline; invalid HTTP/data still reject',async()=>{
 let finish!:(value:unknown)=>void,canceled=false;
 const request=requestCitySnapshot('https://city.test/state',{
  fetcher:async()=>new Response('{}'),read:()=>new Promise(resolve=>{finish=resolve;}),usable:()=>true,
  schedule:()=>0 as unknown as ReturnType<typeof setTimeout>,cancel:()=>{canceled=true;},
 });
 await Promise.resolve();assert.equal(canceled,false);finish({simulationAgeSeconds:100});
 assert.deepEqual(await request,{simulationAgeSeconds:100});assert.equal(canceled,true);
 await assert.rejects(requestCitySnapshot('https://city.test/state',{fetcher:async()=>new Response('',{status:503}),read:async()=>({}),usable:()=>true}),/HTTP 503/);
 await assert.rejects(requestCitySnapshot('https://city.test/state',{fetcher:async()=>new Response('{}'),read:async()=>({}),usable:()=>false}),/invalid or empty/);
});

// Execute the real polling functions with controlled browser/render boundaries.
// This catches status regressions in the caller, beyond the health model alone.
function viewer(options:Record<string,any>={}){
 const source=fs.readFileSync(new URL('../src/fulllife.ts',import.meta.url),'utf8');
 const refresh=source.slice(source.indexOf('function refreshConnectionHealth()'),source.indexOf('window.setInterval(refreshConnectionHealth'));
 const once=source.slice(source.indexOf('let nextHealthProbeAt=0;'),source.indexOf('// ---------- Three.js city ----------'));
 const poll=source.slice(source.indexOf('let snapshotFetchPending=false;'),source.indexOf('addEventListener("visibilitychange"'));
 const setup=`
 const {ConnectionHealth,CityClock,CITY_VIEW_PREDICTION_SECONDS,OBSERVER_TIMEOUT_MS,options}=deps;
 let now=1000,snapshot=options.initial||null,selectedFlyId='FLY /A',calls=0,offlineCalls=0,renderCalls=0,starts=0;
 const deviceHostReady=options.hostReady!==false,mapStartupLabel='ĐANG MỞ BẢN ĐỒ 3D',mapStartupAt=0;
 const connectionHealth=new ConnectionHealth(),presentationClock=new CityClock(CITY_VIEW_PREDICTION_SECONDS);
 if(snapshot){connectionHealth.accepted(snapshot.simulationAgeSeconds,now);presentationClock.accept(snapshot.simulationAgeSeconds,now,120);}
 let lastLiveConnection=snapshot?{state:'authoritative',label:'1 ALIVE · CITY LIVE',title:'City status'}:null;
 const connection={dataset:{state:snapshot?'authoritative':'connecting'},title:'City status'},connectionLabel={textContent:''};
 const localCity={active:Boolean(options.localActive),syncing:Boolean(options.savePending),preparing:Boolean(options.localPreparing),updateRequired:options.updateRequired||null,startupStage:'connecting',startupSeconds:0,startupBytes:0,pollObserverDuringStartup:()=>Boolean(options.slowStartup),select:()=>{},start:()=>{starts++;}};
 const importedMapRequested=Boolean(options.liberty);
 const apiBase='https://city.test',document={hidden:false},navigator={onLine:true},events={textContent:''};
 const Date={now:()=>now,parse:deps.parseDate};const console={error:()=>{}};
 const residentDirectory={count:1,offline:()=>{offlineCalls++;}};
 const setConnection=(state,label)=>{connection.dataset.state=state;connectionLabel.textContent=label;};
 const usableSnapshot=value=>Boolean(value?.flies?.some(f=>f.alive)&&Number.isFinite(value.simulationAgeSeconds));
 const loadCachedSnapshot=()=>options.cache||null;
 const saveCachedSnapshot=()=>{if(options.cacheError)throw Error('local storage unavailable');};
 const readCitySnapshot=async response=>response.json();
 const requestCitySnapshot=async(url,request)=>{
   if(url.includes('/health?')){if(!options.healthReachable)throw Error('network timeout');return {ok:true,worldId:'test',simulationAgeSeconds:110};}
   calls++;options.urls?.push(url);if(options.request)return options.request();if(options.error)throw Error('network timeout');return options.payload;
 };

 const renderSnapshot=value=>{renderCalls++;if(options.renderError)throw Error('WebGL error');snapshot=value;presentationClock.accept(value.simulationAgeSeconds,now,120);setConnection(value.authoritative?'authoritative':'offline','1 ALIVE · CITY LIVE');};
 `;
 const result=`return {fetchSnapshot,refreshConnectionHealth,connection,connectionLabel,connectionHealth,presentationClock,navigator,setNow:value=>{now=value;},get snapshot(){return snapshot;},get selected(){return selectedFlyId;},get calls(){return calls;},get starts(){return starts;},get offlineCalls(){return offlineCalls;},get renderCalls(){return renderCalls;}};`;
 const compiled=ts.transpileModule(setup+refresh+once+poll+result,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
 return new Function('deps',compiled)({ConnectionHealth,CityClock,CITY_VIEW_PREDICTION_SECONDS,OBSERVER_TIMEOUT_MS,options,parseDate:Date.parse});
}
const snapshot={authoritative:true,simulationAgeSeconds:100,serverTime:'2026-11-14T00:00:00Z',flies:[{id:'FLY /A',alive:true}]};

test('first timeout retains the scene, selected resident and bounded presentation clock without marking the directory offline',async()=>{
 const v=viewer({initial:snapshot,error:true});v.setNow(20_000);await v.fetchSnapshot();
 assert.equal(v.snapshot,snapshot);assert.equal(v.selected,'FLY /A');assert.equal(v.renderCalls,0);assert.equal(v.offlineCalls,0);
 assert.match(v.connectionLabel.textContent,/SYNC DELAY · RETRYING/);assert.equal(v.connection.dataset.state,'connecting');
 assert.ok(v.presentationClock.read(20_000)>100);
 v.setNow(51_000);v.refreshConnectionHealth();assert.match(v.connectionLabel.textContent,/STALE SNAPSHOT/);
 assert.equal(v.connection.dataset.snapshotAgeSeconds,'50');assert.match(v.connection.title,/advance 50s ago/);
 assert.ok(v.presentationClock.read(61_000)>v.presentationClock.read(51_000),'routine Worker delays keep scheduled motion going');
 assert.equal(v.presentationClock.read(91_000),v.presentationClock.read(181_000),'presentation prediction must remain bounded');
});

test('cold cache is rendered once during retry and remains explicitly unconfirmed',async()=>{
 const v=viewer({cache:snapshot,error:true});await v.fetchSnapshot();await v.fetchSnapshot();
 assert.equal(v.renderCalls,1);assert.equal(v.snapshot.authoritative,false);assert.equal(v.connection.dataset.state,'connecting');
 assert.match(v.connection.title,/No live response yet/);assert.equal(v.connection.dataset.authoritativeSimulationSeconds,'unknown');
});

test('single-flight polling preserves selection and successful reconnection clears failure counters',async()=>{
 let release!:(payload:unknown)=>void;const urls:string[]=[];
 const options:Record<string,any>={initial:snapshot,error:true,urls};const v=viewer(options);await v.fetchSnapshot();
 options.error=false;options.request=()=>new Promise(resolve=>{release=resolve;});
 const first=v.fetchSnapshot();await v.fetchSnapshot();assert.equal(v.calls,2);assert.match(urls[1],/transport=compact&selected=FLY%20%2FA/);
 release({...snapshot,simulationAgeSeconds:200});await first;
 assert.equal(v.selected,'FLY /A');assert.equal(v.connectionHealth.view(1000).failures,0);assert.equal(v.connection.dataset.state,'authoritative');
});

test('render and local cache failures do not become civilization network failures',async()=>{
 const v=viewer({payload:snapshot,renderError:true,cacheError:true});await v.fetchSnapshot();
 assert.equal(v.connectionHealth.view(1000).failures,0);assert.equal(v.connection.dataset.state,'authoritative');
 assert.match(v.connectionLabel.textContent,/VISUAL DEGRADED/);assert.match(v.connection.title,/Last live response 0s ago/);
});

test('the Liberty observer asks for its source-city profile while retaining resident selection',async()=>{
 const urls:string[]=[];const v=viewer({liberty:true,urls,payload:snapshot});await v.fetchSnapshot();
 assert.equal(v.calls,1);assert.match(urls[0],/transport=compact&profile=liberty&selected=FLY%20%2FA/);
 assert.equal(v.connection.dataset.state,'authoritative');
});


test('a responsive health endpoint distinguishes a slow census without advancing the rendered city',async()=>{
 const v=viewer({initial:snapshot,error:true,healthReachable:true});
 v.setNow(50_000);
 await v.fetchSnapshot();
 await Promise.resolve();
 assert.match(v.connectionLabel.textContent,/STALE SNAPSHOT · CITY REACHABLE/);
 assert.equal(v.connectionHealth.view(50_000).simulationTime,100);
 assert.equal(v.renderCalls,0);
 assert.equal(v.connection.dataset.state,'connecting');
 v.navigator.onLine=false;v.refreshConnectionHealth();
 assert.match(v.connectionLabel.textContent,/OFFLINE · LAST GOOD/);
});

test('the observer deadline is separately configurable for slow transfers',async()=>{
 let scheduled=0;
 const payload=await requestCitySnapshot('https://city.test/state',{
  fetcher:async()=>new Response('{"ok":true}'),read:r=>r.json(),usable:value=>value.ok===true,
  deadlineMs:OBSERVER_TIMEOUT_MS,schedule:(_callback,delay)=>{scheduled=delay;return 0;},cancel:()=>{},
 });
 assert.equal(scheduled,45_000);
 assert.equal(payload.ok,true);
});


test('a first census carrying an already old Worker snapshot remains labeled stale',async()=>{
 const v=viewer({payload:{...snapshot,runtime:{sampledCatchup:{snapshotAgeSeconds:70}}}});
 await v.fetchSnapshot();
 assert.equal(v.connectionHealth.view(1000).reason,'stale');
 assert.equal(v.connection.dataset.snapshotAgeSeconds,'70');
});

test('a cached scene can be replaced by the authoritative world after checkpoint rollback',async()=>{
 const options={cache:snapshot,error:true,payload:{...snapshot,simulationAgeSeconds:90}};
 const v=viewer(options);await v.fetchSnapshot();
 assert.equal(v.snapshot.authoritative,false);
 options.error=false;await v.fetchSnapshot();
 assert.equal(v.snapshot.authoritative,true);
 assert.equal(v.snapshot.simulationAgeSeconds,90);
 assert.equal(v.presentationClock.read(1000),90);
});


test('local hosting keeps its live badge and avoids census polling during a save outage',async()=>{
 const v=viewer({initial:snapshot,localActive:true,savePending:true,error:true});
 v.navigator.onLine=false;v.setNow(500000);
 await v.fetchSnapshot();v.refreshConnectionHealth();
 assert.equal(v.calls,0);assert.equal(v.snapshot,snapshot);
 assert.equal(v.connection.dataset.state,'authoritative');
 assert.match(v.connectionLabel.textContent,/RUNNING ON THIS DEVICE.*SAVE PENDING/);
 assert.doesNotMatch(v.connectionLabel.textContent,/OFFLINE|RETRYING|STALE/);
});

test('an incompatible viewer exposes its update state without repeating observer or claim requests',async()=>{
 const v=viewer({initial:snapshot,updateRequired:{mapVersion:37,reloadBlocked:false,recovery:null},error:true});
 await v.fetchSnapshot();v.refreshConnectionHealth();assert.equal(v.calls,0);assert.equal(v.snapshot,snapshot);
 assert.equal(v.connectionLabel.textContent,'UPDATING CITY');assert.doesNotMatch(v.connectionLabel.textContent,/OFFLINE|RETRYING|STALE/);
});

test('an unsaved update blocked by local storage failure states that progress is still in this page',async()=>{
 const v=viewer({initial:snapshot,updateRequired:{mapVersion:37,reloadBlocked:true,recovery:{unsaved:true,saved:false,age:11000,savedAge:10000}}});
 await v.fetchSnapshot();v.refreshConnectionHealth();assert.equal(v.calls,0);
 assert.equal(v.connectionLabel.textContent,'UPDATE REQUIRED · UNSAVED PROGRESS');assert.match(v.connection.title,/Automatic reload was stopped/);
});

test('a pending device handoff retains the confirmed scene without a duplicate large observer download',async()=>{
 const v=viewer({initial:snapshot,localPreparing:true,error:true,healthReachable:true});
 v.setNow(100000);await v.fetchSnapshot();v.refreshConnectionHealth();
 assert.equal(v.calls,0);assert.equal(v.snapshot,snapshot);assert.match(v.connectionLabel.textContent,/ĐANG KẾT NỐI THÀNH PHỐ/);
 assert.equal(v.connectionHealth.view(100000).failures,0,'an in-progress handoff is not a failed observer response');
});

test('an exhausted Free service surfaces its reset time without decoding an invalid observer scene',async()=>{
 let read=false;
 await assert.rejects(requestCitySnapshot('https://city.test/state',{
  fetcher:async()=>Response.json({error:'cloudflare_free_duration_exhausted',retryAt:100000},{status:503}),
  read:async()=>{read=true;return {};},usable:()=>true,
 }),error=>{const quota=error as Error&{code?:string;retryAt?:number};return quota.code==='cloudflare_free_duration_exhausted'&&quota.retryAt===100000;});
 assert.equal(read,false);
});


test('a tablet preparing its map can display a public census before allocating the private simulator',async()=>{
 const v=viewer({liberty:true,hostReady:false,payload:snapshot});await v.fetchSnapshot();
 assert.equal(v.calls,1);assert.equal(v.starts,0);assert.equal(v.snapshot,snapshot);assert.match(v.connectionLabel.textContent,/ĐANG MỞ BẢN ĐỒ 3D/);
});
test('a slow private handoff can refresh the public city without claiming that the device is already running',async()=>{
 const v=viewer({initial:snapshot,localPreparing:true,slowStartup:true,payload:{...snapshot,simulationAgeSeconds:200}});await v.fetchSnapshot();
 assert.equal(v.calls,1);assert.equal(v.snapshot.simulationAgeSeconds,200);assert.match(v.connectionLabel.textContent,/ĐANG KẾT NỐI THÀNH PHỐ/);assert.doesNotMatch(v.connectionLabel.textContent,/RUNNING ON THIS DEVICE/);
});
