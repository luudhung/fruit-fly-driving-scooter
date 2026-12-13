import {readJsonStream,jsonValueStream} from './json-stream.mjs';
export const LOCAL_HOST_TTL_MS=120000;
export const LOCAL_HOST_HEARTBEAT_MS=5000;
export const LOCAL_HOST_CHECKPOINT_MS=5000;

/** Archived residents remain on the server. The browser receives every living
 * resident and the current simulation state required for deterministic ticks. */
export function localHostSnapshot(state){
 const projected={...state,flies:state.flies.filter(f=>f.alive),locations:undefined};
 return projected;
}
export function mergeLocalHostCheckpoint(current,incoming,lease,now){
 if(!incoming||!Array.isArray(incoming.flies)||incoming.flies.length===0||incoming.worldId!==current.worldId||incoming.mapVersion!==current.mapVersion)throw Error('incompatible local world');
 const age=Number(incoming.simulationAgeSeconds),base=Number(current.simulationAgeSeconds);
 const maximum=lease.baseAge+Math.max(1,(now-lease.startedAt)/1000+30)*Math.max(1,Number(current.timeScale||120));
 if(!Number.isFinite(age)||age<base||age>maximum)throw Error('local clock outside session bounds');
 const records=new Map(incoming.flies.map(f=>[f.id,f]));
 if(records.size!==incoming.flies.length||incoming.flies.some(f=>typeof f.id!=='string'||!Number.isFinite(f.x)||!Number.isFinite(f.z)||!Number.isFinite(f.health)))throw Error('invalid local residents');
 const removed=current.flies.filter(f=>f.alive&&!records.has(f.id));
 const recordedDeaths=Math.max(0,Number(incoming.deaths||0)-Number(current.deaths||0));
 if(removed.length&&(incoming.historyCleanupVersion!==1||removed.length>recordedDeaths||removed.some(f=>!Object.hasOwn(incoming.ancestors||{},f.id))))throw Error('missing living resident');
 const prior=new Map(current.flies.map(f=>[f.id,f]));
 for(const f of incoming.flies){
  const old=prior.get(f.id);
  if(old&&old.brain?.id!==f.brain?.id)throw Error('resident brain identity changed');
 }
 const removedIds=new Set(removed.map(f=>f.id));
 const flies=current.flies.filter(f=>!removedIds.has(f.id)).map(f=>records.get(f.id)||f);
 for(const f of incoming.flies)if(!prior.has(f.id))flies.push(f);
 return {...incoming,flies,locations:current.locations};
}

/** All transports remain ordinary JSON; large event guests and projections are
 * encoded in bounded chunks too, rather than hidden inside one giant header. */
export function localHostClaimStream(state,lease){
 const {flies,locations,...world}=state;
 return jsonValueStream({granted:true,deltaFeatures:['flat-route-records-v1'],lease,state:{...world,flies:flies.filter(f=>f.alive)}});
}
/** Encode the accepted private step in bounded JSON chunks. Adapters holding a
 * mutable document keep their mutation lock until its encoding has completed. */
export function localHostCheckpointStream(state,metadata){
 const {locations,...world}=state;
 return jsonValueStream({...metadata,state:world});
}
export async function readLocalHostCheckpoint(stream,onProgress=()=>{},{includeObserver=true,onState=()=>{}}={}){
 let header=false;
 const envelope=await readJsonStream(stream,{
  nativeRecords:true,nativeObjects:true,internStrings:true,
  skipRootKeys:includeObserver?[]:['observer'],
  onContainer(path,value,bytes){
   if(path.length===2&&path[0]==='state'&&path[1]==='flies'){
    header=true;onProgress('header',{headerBytes:bytes});
   }
  },
  onValue(path,value,bytes){
   if(path.length===3&&path[0]==='state'&&path[1]==='flies'&&(path[2]+1)%100===0)onProgress('actors',{actors:path[2]+1});
  },
 });
 if(!envelope||!envelope.state||!Array.isArray(envelope.state.flies)||!header)throw Error('incomplete local checkpoint');
 onState(envelope.state);return envelope;
}
