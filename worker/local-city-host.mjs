import {loadLibertyNativeRuntime,nativeManifestURL} from './liberty-native-loader.mjs';
import {libertyObserverSnapshot} from './liberty-observer.mjs';
import {restoreState,setResidentGeography,setCityProfile,getRawState,getState,tick,setNeuralSyncEnabled,countries,playerTaxiCommand} from './civilization-engine.mjs';
import {LOCAL_HOST_TTL_MS,LOCAL_HOST_HEARTBEAT_MS,LOCAL_HOST_CHECKPOINT_MS} from './local-host-state.mjs';
import {projectLocalDocument,diffLocalDocument} from './local-host-delta.mjs';
import {MAP_VERSION} from './city-map.mjs';
import {saveLocalRecoveryDraft} from './local-host-recovery.mjs';
import {compactCheckpointObserver,encodeCheckpointObserver} from './local-observer.mjs';
import {readJsonStream,jsonValueStream} from './json-stream.mjs';
setNeuralSyncEnabled(false);
let nativeSource=null;
let observerProfile='default',flatRouteRecords=false;
let api='',session=null,running=false,busy=false,selectedId=null,checkpointBusy=false,controlBusy=false,lastSave=0,lastTick=0,stopping=false;
let baseline=null,pendingCheckpoint=null,latestPublished=null;
let recovery=null,quotaRetryAt=0,draftBusy=false;
// A heartbeat proves network reachability, not that the city is being saved.
// Let a broken writer's lease expire so the cloud can resume its last good step.
const SAVE_RENEWAL_GRACE_MS=Math.max(60000,LOCAL_HOST_CHECKPOINT_MS*12);
const CHECKPOINT_COMPRESSION_TIMEOUT_MS=55000;
const send=(type,extra={})=>postMessage({type,...extra});
const processedCommands=new Set();
function applyCommands(commands=[]){
 for(const command of commands){
  if(processedCommands.has(command.requestId))continue;
  const receipt=countries.requestConflict(command);
  if(receipt.accepted)processedCommands.add(command.requestId);
 }
 while(processedCommands.size>128)processedCommands.delete(processedCommands.values().next().value);
}
const quotaError=()=>Object.assign(Error('cloudflare_free_duration_exhausted'),{code:'cloudflare_free_duration_exhausted',retryAt:quotaRetryAt});
async function retainQuotaDraft(reason='cloudflare_free_duration_exhausted'){
 if(!session||!baseline||draftBusy||busy)return false;
 draftBusy=true;
 const owner=session,age=Number(getRawState().simulationAgeSeconds),savedAge=Number(baseline.world.simulationAgeSeconds);
 try{
  const document=structuredClone(projectLocalDocument(getRawState()));
  const saved=await saveLocalRecoveryDraft(api,{worldId:document.world.worldId,mapVersion:MAP_VERSION,epoch:owner.epoch,sequence:owner.sequence,savedAge,age,capturedAt:Date.now(),reason,document});
  if(session===owner){recovery={unsaved:age>savedAge,saved,age,savedAge};send('local-draft',{recovery});}
  return saved;
 }catch{if(session===owner){recovery={unsaved:age>savedAge,saved:false,age,savedAge};send('local-draft',{recovery});}return false;}
 finally{draftBusy=false;}
}
async function request(path,body,compressed=false){
 if(Date.now()<quotaRetryAt)throw quotaError();
 const controller=new AbortController(),claim=path.endsWith('/claim');
 let lastYield=performance.now(),lastProgress=-Infinity;
 let timeout=setTimeout(()=>controller.abort(),55000);
 // A large world on a mobile connection may legitimately take more than 55s.
 // Bound stalled reads and total transfer time separately; real incoming bytes
 // keep the idle timer alive. Finish before the durable lease expires, leaving
 // thirty seconds for initialization and its first acknowledged save.
 const maximum=claim?setTimeout(()=>controller.abort(),Math.max(55000,LOCAL_HOST_TTL_MS-30000)):null;
 const progress=(bytes,total)=>{if(claim&&performance.now()-lastProgress>=250){lastProgress=performance.now();send('startup-progress',{stage:'download',bytes:total});}if(bytes>0){clearTimeout(timeout);timeout=setTimeout(()=>controller.abort(),55000);}};
 try{
  const response=await fetch(api+path,{method:'POST',cache:'no-store',headers:{'content-type':compressed?'application/x-city-delta+gzip':'application/json'},body:compressed?body:JSON.stringify(body),signal:controller.signal});
  if(path.endsWith('/claim')&&response.ok){
   const token=response.headers.get('x-city-host-token'),epoch=Number(response.headers.get('x-city-host-epoch'));
   if(token&&Number.isSafeInteger(epoch))send('lease',{lease:{token,epoch}});
  }
  if(response.status===503){
   const rejection=await response.json().catch(()=>null);
   if(rejection?.error==='cloudflare_free_duration_exhausted'&&Number.isFinite(Number(rejection.retryAt))&&Number(rejection.retryAt)>Date.now()){
    quotaRetryAt=Number(rejection.retryAt);send('quota',{retryAt:quotaRetryAt});throw quotaError();
   }
  }
  if(response.status===409){
   const rejection=await response.json().catch(()=>null),reason=typeof rejection?.error==='string'?rejection.error:'local_session_replaced';
   running=false;
   if(session&&baseline){
    // Finish the current atomic device step before retaining its latest state.
    while(busy)await new Promise(resolve=>setTimeout(resolve,20));
    const age=Number(getRawState().simulationAgeSeconds),savedAge=Number(baseline.world.simulationAgeSeconds);
    if(age>savedAge)try{
     const document=structuredClone(projectLocalDocument(getRawState()));
     const saved=await saveLocalRecoveryDraft(api,{worldId:document.world.worldId,mapVersion:MAP_VERSION,epoch:session.epoch,sequence:session.sequence,savedAge,age,capturedAt:Date.now(),reason,document});
     recovery={unsaved:true,saved,age,savedAge};
    }catch{recovery={unsaved:true,saved:false,age,savedAge};}
   }
   session=null;baseline=null;pendingCheckpoint=null;send('fenced',{message:reason,recovery});throw Error(reason);
  }
  if(!response.ok)throw Error('session HTTP '+response.status);
  return claim?await readJsonStream(response.body,{onChunk:progress,nativeRecords:true,nativeObjects:true,internStrings:true,maxChunkBytes:65536,afterChunk:async()=>{
   // Cached responses can arrive as one huge chunk. Bound parser work and let
   // abort timers / pagehide messages run even when reads resolve immediately.
   if(performance.now()-lastYield>=12){await new Promise(resolve=>setTimeout(resolve,0));lastYield=performance.now();}
   if(controller.signal.aborted)throw controller.signal.reason||Error('claim transfer aborted');
  }}):await response.json();
 }finally{clearTimeout(timeout);if(maximum!==null)clearTimeout(maximum);}
}
async function packCheckpointAttempt(payload){
 const controller=new AbortController();let timeout,sourceError;
 try{
  let bytes=0;
  const counted=jsonValueStream(payload).pipeThrough(new TransformStream({transform(chunk,sink){
   bytes+=chunk.byteLength;
   if(bytes>12*1024*1024){sourceError=Object.assign(Error('progress delta exceeds the save limit; the device world is retained'),{code:'checkpoint_too_large'});throw sourceError;}
   sink.enqueue(chunk);
  }}));
  const stream=counted.pipeThrough(new CompressionStream('gzip'),{signal:controller.signal});
  // Race the whole preparation, not just fetch: an unresponsive compression
  // stream must not leave checkpointBusy locked while heartbeats stay healthy.
  return await Promise.race([new Response(stream).arrayBuffer(),new Promise((_,reject)=>{
   timeout=setTimeout(()=>{const error=Error('checkpoint compression timed out');controller.abort(error);reject(error);},CHECKPOINT_COMPRESSION_TIMEOUT_MS);
  })]);
 }catch(error){
  // Chromium's Response.arrayBuffer can replace a pipeline rejection with
  // TypeError('Failed to fetch'). Preserve the bounded writer's original error
  // so the existing observer-only fallback still runs; no private delta is cut.
  throw sourceError||error;
 }finally{clearTimeout(timeout);}
}
let compactObserverTransport=false;
async function packCheckpoint(payload){
 const compact=()=>({...payload,observer:encodeCheckpointObserver(compactCheckpointObserver(payload.observer,{positionsOnly:true}))});
 try{return await packCheckpointAttempt(compactObserverTransport&&payload.observer?compact():payload);}
 catch(error){
  if(error.code!=='checkpoint_too_large'||!payload.observer)throw error;
  // Shorten only display prediction and dictionary-encode repeated actor keys.
  // Every resident and every exact authoritative delta field remains intact.
  compactObserverTransport=true;return packCheckpointAttempt(compact());
 }
}
async function save(release=false){
 if(!session||!baseline||checkpointBusy)return false;
 if(Date.now()<quotaRetryAt){await retainQuotaDraft();return false;}
 checkpointBusy=true;
 const owner=session,retrying=Boolean(pendingCheckpoint);let sent=0;
 try{
  do{
   if(!pendingCheckpoint){
    const document=structuredClone(projectLocalDocument(getRawState()));
    const sequence=owner.sequence+1;
    const payload={token:owner.token,epoch:owner.epoch,sequence,baseSequence:owner.sequence,release,observer:compactCheckpointObserver(latestPublished),acknowledgedCommands:[...processedCommands],patch:diffLocalDocument(baseline,document,{flatRouteRecords})};
    const packed=await packCheckpoint(payload);
    if(session!==owner||!running&&!release)return false;
    pendingCheckpoint={document,sequence,packed,release};
   }
   if(session!==owner||!running&&!release)return false;
   const packet=pendingCheckpoint;
   const receipt=await request('/api/civilization/local/checkpoint',packet.packed,true);
   sent++;
   if(session!==owner)return false;
   if(receipt.sequence!==packet.sequence)throw Error('checkpoint sequence was not acknowledged');
   baseline=packet.document;owner.sequence=receipt.sequence;pendingCheckpoint=null;lastSave=Date.now();quotaRetryAt=0;
   applyCommands(receipt.commands);
   send('saved',{savedAt:lastSave,savedAge:baseline.world.simulationAgeSeconds});
   if(packet.release){running=false;session=null;baseline=null;send('released',{saved:true});return true;}
   // A lost regular-save response must first be retried verbatim; closing then
   // sends a separate final delta from that acknowledged base to the latest step.
   // A recovered receipt may describe an older step. Send the latest delta
   // immediately instead of waiting another five-second timer after the retry.
   if(!release&&(!retrying||sent>=2||baseline.world.simulationAgeSeconds>=getRawState().simulationAgeSeconds))return true;
  }while(session===owner);
  return false;
 }catch(error){if(error.code==='cloudflare_free_duration_exhausted')await retainQuotaDraft();console.warn('[local-city checkpoint]',String(error));send('sync-pending',{message:String(error)});return false;}
 finally{checkpointBusy=false;}
}
async function start(resume=null){
 if(recovery?.unsaved&&!recovery.saved){send('unavailable',{message:'Unsaved device progress remains in memory; recovery storage failed',recovery});return;}
 if(controlBusy||session)return;
 controlBusy=true;stopping=false;
 try{
  send('startup-progress',{stage:'connecting',bytes:0});
  const result=await request('/api/civilization/local/claim',{clientId:crypto.randomUUID(),clientProtocol:3,nativeResidentVersion:1,nativeVisitorVersion:1,nativeAirportVersion:2,nativeHandoverVersion:1,clientMapVersion:MAP_VERSION,resume});
  if(!result.granted){
   if(result.updateRequired){send('update-required',{mapVersion:result.mapVersion,clientMapVersion:MAP_VERSION,recovery});return;}
   send('observer');return;
  }
  flatRouteRecords=Array.isArray(result.deltaFeatures)&&result.deltaFeatures.includes('flat-route-records-v1');
  session=result.lease;quotaRetryAt=0;processedCommands.clear();pendingCheckpoint=null;
  recovery=null;
  // Capture the agreed server base before restoration adds local runtime data.
  send('startup-progress',{stage:'restore'});
  if(result.state.libertyGeography||result.state.libertyLifecycle||result.state.cityVisitors?.nativeLifecycle||result.state.cityVisitors?.visitors?.some(f=>f.nativeGeography)||result.state.libertyHandover?.status==='draining'||result.state.flies?.some(f=>f.nativeGeography)){
   send('startup-progress',{stage:'resident-geography'});
   const sourceId=result.state.libertyLifecycle?.sourceId||result.state.cityVisitors?.nativeLifecycle?.sourceId||result.state.libertyHandover?.sourceId;
   if(!nativeSource||nativeSource.runtime.sourceId!==sourceId)nativeSource=await loadLibertyNativeRuntime(nativeManifestURL(new URL('/liberty-residents/',self.location.href),result.state),{expectedId:sourceId,onProgress:stage=>send('startup-progress',{stage:'resident-geography',detail:stage})});
   setResidentGeography(nativeSource.runtime);
  }else setResidentGeography(null);
  baseline=structuredClone(projectLocalDocument(result.state));
  restoreState(result.state);
  // The server grants the durable lease before doing expensive city work. Its
  // short, bounded clock handover runs here, on the viewer's device, while the
  // agreed delta baseline stays at the exact saved state it sent.
  const catchup=Math.min(15*Math.max(1,Number(getRawState().timeScale||120)),Math.max(0,Number(session.catchupGameSeconds)||0));
  if(catchup&&!stopping){
   send('startup-progress',{stage:'catchup'});
   busy=true;
   try{await tick({gameSeconds:catchup,syncBrain:false,serialized:true,perceptionBudget:256});getRawState().updatedAt=new Date().toISOString();}
   finally{busy=false;}
  }
  if(stopping)return;
  lastTick=performance.now();lastSave=Date.now();running=true;
  send('started',{lease:{token:session.token,epoch:session.epoch}});publish();
 }catch(error){
  if(session)void request('/api/civilization/local/leave',{token:session.token,epoch:session.epoch}).catch(()=>{});
  session=null;running=false;baseline=null;pendingCheckpoint=null;send('unavailable',{message:String(error)});
 }
 finally{controlBusy=false;}
}
function publish(){
 const snapshot=getState({observer:true,compactObserver:true,selectedId});
 snapshot.runtime={platform:'browser-worker',sampledCatchup:{snapshotAgeSeconds:0}};
 latestPublished=snapshot;
 send('snapshot',{snapshot:observerProfile==='liberty'?libertyObserverSnapshot(snapshot):snapshot});
}
async function advance(){
 if(!running||busy)return;
 busy=true;
 try{
  const now=performance.now(),elapsed=Math.min(10,Math.max(0,(now-lastTick)/1000));
  if(elapsed<.5)return;
  lastTick=now;
  await tick({gameSeconds:elapsed*Number(getRawState().timeScale||120),syncBrain:false,serialized:true,perceptionBudget:256});
  getRawState().updatedAt=new Date().toISOString();publish();
 }catch(error){send('error',{message:String(error)});}
 finally{busy=false;}
}
async function heartbeat(){
 if(!session||!running||controlBusy||Date.now()<quotaRetryAt)return;
 if(Date.now()-lastSave>SAVE_RENEWAL_GRACE_MS){send('sync-pending',{message:'waiting for a durable checkpoint before renewing simulation ownership'});return;}
 controlBusy=true;
 try{
  const result=await request('/api/civilization/local/heartbeat',{token:session.token,epoch:session.epoch});
  applyCommands(result.commands);send('contact');
 }catch(error){send('sync-pending',{message:String(error)});}
 finally{controlBusy=false;}
}
self.onmessage=async({data})=>{
 if(data.type==='prepare-visual-reload'){
  stopping=true;running=false;
  while(busy||checkpointBusy||controlBusy||draftBusy)await new Promise(r=>setTimeout(r,20));
  const owner=session,complete=await save(true);
  let safe=complete||!owner&&(!recovery?.unsaved||recovery.saved);
  if(!safe&&owner&&session===owner)safe=await retainQuotaDraft('visual_map_update');
  if(safe&&session){await request('/api/civilization/local/leave',{token:session.token,epoch:session.epoch}).catch(()=>{});session=null;baseline=null;pendingCheckpoint=null;}
  // If BOTH cloud and device storage fail, keep the exact private step and
  // ownership in this worker. A scenery update cannot discard city progress.
  if(!safe)running=Boolean(session);
  stopping=false;send('command-result',{requestId:data.requestId,result:{ok:Boolean(safe),active:Boolean(running&&session)}});return;
 }
 if(data.type==='player-taxi'){
  while(busy)await new Promise(resolve=>setTimeout(resolve,20));
  const result=running&&session?playerTaxiCommand(data.body):{ok:false,error:'city_not_active'};
  send('command-result',{requestId:data.requestId,result});if(result.ok){publish();void save();}return;
 }
 if(data.type==='start'){observerProfile=data.observerProfile==='liberty'?'liberty':'default';setCityProfile(observerProfile==='liberty'?'liberty':'legacy');api=data.api;selectedId=data.selectedId||null;await start(data.resume);}
 if(data.type==='select'){selectedId=data.id;}
 if(data.type==='release'){
  stopping=true;running=false;
  while(busy||checkpointBusy||controlBusy)await new Promise(r=>setTimeout(r,20));
  const owner=session,complete=await save(true);
  if(!complete&&owner&&session===owner){
   // A network failure is as important as fencing/quota: retain the exact
   // private step before handing ownership back to the cloud.
   await retainQuotaDraft('final_checkpoint_failed');
   await request('/api/civilization/local/leave',{token:owner.token,epoch:owner.epoch}).catch(()=>{});
   session=null;baseline=null;pendingCheckpoint=null;
  }
  stopping=false;send('released',{saved:complete});
 }
 if(data.type==='snapshot')publish();
};
setInterval(()=>{void advance();},750);
setInterval(()=>{void heartbeat();},LOCAL_HOST_HEARTBEAT_MS);
// This cadence is real wall time, independent of network heartbeat latency.
setInterval(()=>{if(running)void save();},LOCAL_HOST_CHECKPOINT_MS);
