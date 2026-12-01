import {ancestorNameRecord} from '../../worker/expired-world-data.mjs';
import {readJsonStream,jsonValueStream} from '../../worker/json-stream.mjs';
const META_KEY = "snapshot:meta";
const CHUNK_SIZE = 1_500_000;
const MAX_CHUNKS = 128;
const chunkKey = index => `snapshot:chunk:${index}`;
const encoder = new TextEncoder();

function streamFrom(iterator) {
  return new ReadableStream({
    async pull(controller) {
      const {value, done} = await iterator.next();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

// V3 remains ordinary JSON. Every branch, including the world header and
// event visitors, is encoded in bounded chunks. Resident records stay last.
async function* objectPrefix(value){
 let last;
 for await(const part of jsonValueStream(value)){if(last)yield last;last=part;}
 if(last?.byteLength)yield last.subarray(0,last.byteLength-1);
}
async function* snapshotJson(state){
 const {flies,...world}=state;
 yield* objectPrefix(world);yield encoder.encode((Object.keys(world).length?',':'')+'"flies":[');
 let index=0;for(const fly of flies){if(index++)yield encoder.encode(',');yield* jsonValueStream(fly);}
 yield encoder.encode(']}');
}

async function readStoredSnapshot(storage,{lazy=false}={}) {
  const meta = await storage.get(META_KEY);
  if (meta == null) return null;
  const count = Number(meta.chunks);
  if (!Number.isInteger(count) || count < 1 || count > MAX_CHUNKS) {
    throw new Error("Invalid civilization snapshot metadata");
  }
  const keys = Array.from({length: count}, (_, index) => chunkKey(index));
  if(lazy)return {meta,json:streamFrom((async function*(){for(const key of keys){const part=await storage.get(key,{noCache:true});if(!part)throw Error(`Missing civilization snapshot chunk: ${key}`);yield part instanceof ArrayBuffer?new Uint8Array(part):new Uint8Array(part.buffer,part.byteOffset,part.byteLength);}})()).pipeThrough(new DecompressionStream('gzip'))};
  const stored = await storage.get(keys, {noCache: true});
  const parts = keys.map(key => {
    const part = stored.get(key);
    if (part instanceof ArrayBuffer) return new Uint8Array(part);
    if (ArrayBuffer.isView(part)) return new Uint8Array(part.buffer, part.byteOffset, part.byteLength);
    throw new Error(`Missing civilization snapshot chunk: ${key}`);
  });
  return {meta, json: streamFrom(parts.values()).pipeThrough(new DecompressionStream("gzip"))};
}

async function readFramedJson(stream,mapResident=null,livingOnly=false){
 let residents;
 const state=await readJsonStream(stream,{
  onContainer(path,value){if(path.length===1&&path[0]==='flies')residents=value;},
  onValue(path,value){if(path.length===2&&path[0]==='flies'){
   residents.pop();if(livingOnly&&!value.alive)return;
   const mapped=mapResident?mapResident(value):value;if(mapped!=null)residents.push(mapped);
  }},
 });
 if(!state||!Array.isArray(state.flies))throw Error('Invalid resident list');return state;
}

/** An accepted living journal is complete on its own. Read only the
 * base header to validate its generation; historical private brains stay in
 * storage until an explicit export/compaction streams them. */
export async function loadSnapshotHeader(storage,{identityOnly=false}={}){
  const saved=await readStoredSnapshot(storage,{lazy:true});if(!saved)return null;
  if(![2,3].includes(saved.meta.version))return loadSnapshot(storage,{mapResident:f=>f.alive?f:null});
  const state=await readJsonStream(saved.json,{keepRootKeys:identityOnly?['worldId','mapVersion','simulationAgeSeconds','timeScale']:null,stopBeforeRootKey:'flies'});
  if(!state||typeof state!=='object')throw Error('Missing civilization snapshot header');
  state.flies=[];
  return {state,lastWallClockMs:Number(saved.meta.lastWallClockMs||Date.now()),savedAtMs:Number(saved.meta.savedAtMs||0),stats:{chunks:saved.meta.chunks,compressedBytes:saved.meta.compressedBytes,historyCleanupVersion:saved.meta.historyCleanupVersion||0}};
}

export async function loadSnapshot(storage, {mapResident=null,livingOnly=false}={}) {
  const saved = await readStoredSnapshot(storage);
  if (!saved) return null;
  const {meta, json} = saved;
  const state=await readFramedJson(json,mapResident,livingOnly);
  return {
    state,
    lastWallClockMs: Number(meta.lastWallClockMs || Date.now()),
    savedAtMs: Number(meta.savedAtMs || 0),
    stats: {chunks: meta.chunks, compressedBytes: meta.compressedBytes,historyCleanupVersion:meta.historyCleanupVersion||0},
  };
}

async function saveSnapshotStream(storage,json,world,lastWallClockMs){
  const stream=json.pipeThrough(new CompressionStream("gzip"));
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer());
  const chunks=Math.ceil(compressed.byteLength/CHUNK_SIZE);
  if(chunks>MAX_CHUNKS)throw new Error(`Civilization snapshot needs ${chunks} chunks`);
  const stats={chunks,compressedBytes:compressed.byteLength,historyCleanupVersion:Number(world.historyCleanupVersion||0)};
  // Compression completes before any base chunks are replaced. Transactional
  // publication keeps either complete generation readable after a failed write.
  await storage.transaction(async transaction=>{
    const oldMeta=await transaction.get(META_KEY);
    for(let index=0;index<chunks;index++){
      const start=index*CHUNK_SIZE;
      await transaction.put(chunkKey(index),compressed.slice(start,start+CHUNK_SIZE).buffer,{noCache:true});
    }
    for(let index=chunks;index<Number(oldMeta?.chunks||0);index++)await transaction.delete(chunkKey(index));
    await transaction.put(META_KEY,{version:3,codec:"gzip-json",...stats,
      simulationAgeSeconds:world.simulationAgeSeconds,lastWallClockMs,savedAtMs:Date.now()});
  });
  return stats;
}

export async function saveSnapshot(storage,state,lastWallClockMs){
  return saveSnapshotStream(storage,streamFrom(snapshotJson(state)),state,lastWallClockMs);
}

/** Decode old and current archives without retaining historical brain records.
 * Backpressure bounds the pending residents to one decompression chunk. */
async function* storedResidentRecords(saved){
 let residents,queue=[],resume=null,wake=null,finished=false,failure=null,cancelled=false;
 const notify=()=>{const ready=wake;wake=null;ready?.();};
 const pending=readJsonStream(saved.json,{
  keepRootKeys:['flies'],
  onContainer(path,value){if(path.length===1&&path[0]==='flies')residents=value;},
  onValue(path,value){if(path.length===2&&path[0]==='flies'){residents.pop();queue.push(value);}},
  async afterChunk(){if(cancelled)throw Error('Archive consumer cancelled');if(queue.length){notify();await new Promise(resolve=>{resume=resolve;});}},
 }).catch(error=>{if(!cancelled)failure=error;}).finally(()=>{finished=true;notify();});
 try{
  while(!finished||queue.length){
   if(!queue.length){if(finished)break;await new Promise(resolve=>{wake=resolve;});continue;}
   while(queue.length)yield queue.shift();
   const next=resume;resume=null;next?.();
  }
  if(failure)throw failure;
 }finally{cancelled=true;resume?.();await pending;}
}

export async function* archiveRecordStream(storage){
  const saved=await readStoredSnapshot(storage);
  if(saved)yield* storedResidentRecords(saved);
}

async function* mappedResidentRecords(saved,actors,cleanHistory=false,ancestors={}){
  const seen=new Set();
  if(saved)for await(const old of storedResidentRecords(saved)){
    if(seen.has(old.id))throw Error(`Duplicate archived resident: ${old.id}`);
    seen.add(old.id);
    const actor=Object.hasOwn(actors,old.id)?actors[old.id]:Object.hasOwn(ancestors,old.id)?{...ancestorNameRecord(old),...ancestors[old.id]}:old;yield cleanHistory&&!actor.alive?ancestorNameRecord(actor):actor;
  }
  for(const [id,actor]of Object.entries(actors))if(!seen.has(id))yield cleanHistory&&!actor.alive?ancestorNameRecord(actor):actor;
}

async function* mappedSnapshotJson(saved,document){
 const {flies,...world}=document.world;
 yield* objectPrefix(world);yield encoder.encode((Object.keys(world).length?',':'')+'"flies":[');
 let count=0;
 for await(const resident of mappedResidentRecords(saved,document.actors,document.world.historyCleanupVersion===1,document.world.ancestors||{})){
  if(count++)yield encoder.encode(',');yield* jsonValueStream(resident);
 }
 yield encoder.encode(']}');
}

/** Compact a current live document over the archived base without hydrating
 * historical models into the engine. Deaths/births replace or append by stable
 * ID; every omitted historical resident and private brain remains untouched. */
export async function saveSnapshotMapped(storage,document,lastWallClockMs){
  const saved=await readStoredSnapshot(storage,{lazy:true});
  return saveSnapshotStream(storage,streamFrom(mappedSnapshotJson(saved,document)),document.world,lastWallClockMs);
}

export async function exportSnapshot(storage, worldId) {
  const saved = await readStoredSnapshot(storage);
  if (!saved) throw new Error("No saved civilization snapshot");
  return streamFrom((async function* () {
    const header = JSON.stringify({exportedAt: new Date().toISOString(), worldId});
    yield encoder.encode(header.slice(0, -1) + ',"state":');
    yield* saved.json;
    yield encoder.encode('}');
  })());
}


/** Stream a consistent accepted living document over the untouched archived base.
 * Resident replacement happens one record at a time; old living brains are never
 * retained alongside their already-loaded current replacements. */
export async function exportSnapshotMapped(storage,worldId,document){
  const saved=await readStoredSnapshot(storage);
  if(!saved)throw Error('No saved civilization snapshot');
  const head=JSON.stringify({exportedAt:new Date().toISOString(),worldId});
  return streamFrom((async function*(){
    yield encoder.encode(head.slice(0,-1)+',"state":');
    yield* mappedSnapshotJson(saved,document);
    yield encoder.encode('}');
  })());
}
