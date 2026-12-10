import {cleanupPastWorld} from '../../worker/expired-world-data.mjs';
import {projectLocalDocument,viewLocalDelta,commitLocalDelta,localDocumentState} from '../../worker/local-host-delta.mjs';
import {readLocalHostCheckpoint} from '../../worker/local-host-state.mjs';
import {jsonValueStream,readJsonStream} from '../../worker/json-stream.mjs';
// Retain bounded deltas longer so five-second saves stay below Free SQL write
// quotas; replay still decodes one entry at a time, never the whole journal.
const META='local-save:meta',CHUNK=1000000,MAX_ENTRIES=32,MAX_JOURNAL_BYTES=12000000;
const values=meta=>meta?[...(meta.overlayKeys||[]),...(meta.entries||[]).map(e=>e.key)]:[];
function overlayStream(document,observer){
 return jsonValueStream({observer:observer||null,state:localDocumentState(document)});
}
const gzip=stream=>new Response(stream.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
const unpack=buffer=>new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
function mergedState(base,document){
 const incoming=localDocumentState(document),records=new Map(incoming.flies.map(f=>[f.id,f]));
 const flies=base.flies.map(f=>records.get(f.id)||f),ids=new Set(base.flies.map(f=>f.id));
 for(const f of incoming.flies)if(!ids.has(f.id))flies.push(f);
 return {...incoming,flies,locations:base.locations};
}
export async function loadLocalHostJournal(storage,base,baseSavedAtMs=0,onStage=()=>{},{includeObserver=true}={}){
 const meta=await storage.get(META);
 if(!meta)return null;
 onStage('metadata',{overlayChunks:meta.overlayKeys?.length,deltaCount:meta.entries?.length,journalBytes:meta.journalBytes,sequence:meta.sequence});
 if(meta.version!==1||meta.worldId!==base.worldId||!Number.isSafeInteger(meta.mapVersion)||!Number.isSafeInteger(base.mapVersion))throw Error('incompatible local save journal');
 // The full base may have committed immediately before cleanup was interrupted.
 if(Number(base.simulationAgeSeconds)>Number(meta.age)||(Number(base.simulationAgeSeconds)===Number(meta.age)&&baseSavedAtMs>meta.savedAtMs))return {stale:true,meta};
 // The living overlay contains the complete current world schema. A map upgrade
 // can commit it before the cold historical archive is compacted. Replay that
 // acknowledged newer overlay instead of rejecting every subsequent cold boot.
 if(meta.mapVersion<base.mapVersion)throw Error('incompatible local save journal');
 const parts=[];
 for(const key of meta.overlayKeys){const b=await storage.get(key,{noCache:true});if(!b)throw Error('missing local save overlay');parts.push(b);}
 onStage('overlay read',{compressedBytes:parts.reduce((n,p)=>n+p.byteLength,0)});
 let overlay=await readLocalHostCheckpoint(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip')),onStage,{includeObserver});
 if(overlay.state.worldId!==meta.worldId||overlay.state.mapVersion!==meta.mapVersion)throw Error('local save overlay schema mismatch');
 onStage('overlay parsed',{actors:overlay.state.flies.length});
 let document=projectLocalDocument(overlay.state),observer=overlay.observer||null,sequence=meta.overlaySequence;
 // Replayed COW branches must be collectible, including the original overlay.
 // Otherwise its full old visitor graph stays pinned beside every newer step.
 overlay=null;parts.length=0;
 for(const entry of meta.entries){
  const packed=await storage.get(entry.key,{noCache:true});if(!packed)throw Error('missing local save delta');
  const delta=await readJsonStream(unpack(packed),{nativeRecords:true,nativeObjects:true,internStrings:true,skipRootKeys:includeObserver?[]:['observer']});
  if(delta.baseSequence!==sequence||delta.sequence!==sequence+1)throw Error('non-contiguous local save journal');
  viewLocalDelta(document,delta.patch);document=commitLocalDelta(document,delta.patch);sequence=delta.sequence;if(includeObserver)observer=delta.observer||observer;onStage('delta applied',{sequence});
 }
 if(sequence!==meta.sequence||Number(document.world.simulationAgeSeconds)!==Number(meta.age))throw Error('local save journal metadata mismatch');
 // Every accepted delta is relative to the exact saved overlay. Pruning first
 // deletes object branches and shifts array indices that later entries still
 // reference, making a valid journal fail (or apply to the wrong visitor).
 // An expired owner needs no observer graph, but its baseline must still be
 // replayed intact before disposable history is removed for background work.
 if(!includeObserver)document=projectLocalDocument(cleanupPastWorld(localDocumentState(document)));
 return {state:mergedState(base,document),document,observer,meta,lastWallClockMs:meta.lastWallClockMs,savedAtMs:meta.savedAtMs};
}
export async function clearLocalHostJournal(storage){
 await storage.transaction(async tx=>{const meta=await tx.get(META);for(const key of values(meta))await tx.delete(key);await tx.delete(META);});
}
export async function saveLocalHostBase(storage,document,lease,{observer=null,lastWallClockMs=Date.now(),savedAtMs=Date.now(),sequence=lease?.sequence||0,epoch=lease?.epoch||0,pendingCommands=[]}={}){
 const bytes=new Uint8Array(await gzip(overlayStream(document,observer))),generation=crypto.randomUUID();
 const overlayKeys=Array.from({length:Math.ceil(bytes.byteLength/CHUNK)},(_,i)=>`local-save:overlay:${generation}:${i}`);
 const meta={version:1,generation,worldId:document.world.worldId,mapVersion:document.world.mapVersion,epoch,
  overlayKeys,overlaySequence:sequence,entries:[],sequence,age:document.world.simulationAgeSeconds,lastWallClockMs,savedAtMs,journalBytes:0,pendingCommands};
 await storage.transaction(async tx=>{
  const old=await tx.get(META);
  for(const [i,key]of overlayKeys.entries())await tx.put(key,bytes.slice(i*CHUNK,(i+1)*CHUNK).buffer,{noCache:true});
  await tx.put(META,meta);
  if(lease)await tx.put('localHostLease',lease);else await tx.delete('localHostLease');
  for(const key of values(old))await tx.delete(key);
 });
 return meta;
}
export async function appendLocalHostDelta(storage,document,body,lease,observer){
 const previous=await storage.get(META);
 if(!previous||previous.epoch!==body.epoch||previous.sequence!==body.baseSequence)throw Error('local save base changed');
 const entry={baseSequence:body.baseSequence,sequence:body.sequence,patch:body.patch,observer:observer||null};
 const bytes=await gzip(jsonValueStream(entry));
 const stateAtMs=Number.isFinite(body.stateAtMs)?Math.min(Date.now(),Math.max(Number(previous.lastWallClockMs||0),body.stateAtMs)):Date.now();
 if(previous.entries.length>=MAX_ENTRIES||previous.journalBytes+bytes.byteLength>MAX_JOURNAL_BYTES){
  return saveLocalHostBase(storage,document,lease,{observer,lastWallClockMs:stateAtMs,sequence:body.sequence,epoch:body.epoch,pendingCommands:body.releaseCommands||[]});
 }
 const key=`local-save:delta:${previous.generation}:${body.sequence}`,now=Date.now();
 const meta={...previous,sequence:body.sequence,age:document.world.simulationAgeSeconds,lastWallClockMs:stateAtMs,savedAtMs:now,
  pendingCommands:body.releaseCommands||previous.pendingCommands||[],entries:[...previous.entries,{key,sequence:body.sequence}],journalBytes:previous.journalBytes+bytes.byteLength};
 await storage.transaction(async tx=>{
  const actual=await tx.get(META);
  if(!actual||actual.generation!==previous.generation||actual.sequence!==body.baseSequence)throw Error('local save commit lost its base');
  await tx.put(key,bytes,{noCache:true});await tx.put(META,meta);
  if(lease)await tx.put('localHostLease',lease);else await tx.delete('localHostLease');
 });
 return meta;
}

export function localHostExportStream(base,document,worldId){
 const {locations,...state}=mergedState(base,document);
 return jsonValueStream({exportedAt:new Date().toISOString(),worldId,state});
}
