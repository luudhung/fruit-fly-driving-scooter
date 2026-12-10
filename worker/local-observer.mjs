/** Upload a short observer prediction window, not every old point in a timed
 * terminal walk. The exact complete simulation document stays in the delta. */
export function compactCheckpointObserver(snapshot,{positionsOnly=false}={}){
 if(!snapshot||typeof snapshot!=='object')return snapshot;
 const now=Number(snapshot.simulationAgeSeconds||0),horizon=now+Math.max(1,Number(snapshot.timeScale||120))*15;
 const actor=p=>{
  if(!p||typeof p!=='object')return p;
  const result={...p},motion=p.motion;
  if(positionsOnly){delete result.motion;delete result.routeWaypoints;delete result.movementTrace;result.routeIndex=0;return result;}
  if(Array.isArray(motion?.points)){
   let start=0;
   if(motion.timed){const next=motion.points.findIndex(point=>Number(point.at)>=now);start=next<0?Math.max(0,motion.points.length-2):Math.max(0,next-1);}
   const after=motion.timed?motion.points.findIndex((point,index)=>index>start&&Number(point.at)>horizon):-1;
   const end=motion.timed?Math.min(motion.points.length,Math.max(start+8,after<0?motion.points.length:after+1)):start+8;
   result.motion={...motion,points:motion.points.slice(start,end)};
  }
  if(Array.isArray(p.routeWaypoints)){
   const index=Math.max(0,Number(p.routeIndex)||0);result.routeWaypoints=p.routeWaypoints.slice(index,index+8);result.routeIndex=0;
  }
  return result;
 };
 const result={...snapshot};
 if(Array.isArray(snapshot.flies))result.flies=snapshot.flies.map(actor);
 for(const key of ['cityVisitors','northF1','worldCup']){
  const group=snapshot[key];if(!group||typeof group!=='object')continue;
  const list=key==='cityVisitors'?'visitors':'foreignVisitors';
  if(Array.isArray(group[list]))result[key]={...group,[list]:group[list].map(actor)};
 }
 return result;
}

// Wire-only dictionary encoding removes repeated field names across thousands
// of event guests. Every JSON value is retained; the private delta is untouched.
const RECORDS='city-observer-records-v1',unsafeKeys=new Set(['__proto__','constructor','prototype']);
function encodeRecords(records){
 if(!Array.isArray(records)||records.length<32)return records;
 const schemas=[],indices=new Map(),rows=[];
 for(const record of records){
  if(!record||typeof record!=='object'||Array.isArray(record))return records;
  const entries=Object.entries(record).filter(([,v])=>v!==undefined),keys=entries.map(([key])=>key),signature=JSON.stringify(keys);
  let schema=indices.get(signature);if(schema===undefined){schema=schemas.length;indices.set(signature,schema);schemas.push(keys);}
  rows.push([schema,...entries.map(([,value])=>value)]);
 }
 return{format:RECORDS,schemas,rows};
}
function validateRecords(value){
 if(value?.format!==RECORDS)return value;
 if(!Array.isArray(value.schemas)||value.schemas.length>1024||!Array.isArray(value.rows)||value.rows.length>100000)throw Error('Invalid observer records');
 for(const keys of value.schemas)if(!Array.isArray(keys)||keys.length>256||new Set(keys).size!==keys.length||keys.some(key=>typeof key!=='string'||unsafeKeys.has(key)))throw Error('Invalid observer schema');
 for(const row of value.rows){if(!Array.isArray(row)||!Number.isSafeInteger(row[0])||row[0]<0||row[0]>=value.schemas.length)throw Error('Invalid observer row');if(row.length!==value.schemas[row[0]].length+1)throw Error('Invalid observer row length');}
 return value;
}
function recordAt(value,index){const row=value.rows[index];return Object.fromEntries(value.schemas[row[0]].map((key,i)=>[key,row[i+1]]));}
function decodeRecords(value){validateRecords(value);return value?.format===RECORDS?value.rows.map((_,i)=>recordAt(value,i)):value;}
function streamRecords(value){
 validateRecords(value);if(value?.format!==RECORDS)return value;
 // jsonValueStream walks array indices. Decode only the current actor instead
 // of materializing another complete 10MB observer beside the private world.
 return new Proxy(new Array(value.rows.length),{get(target,key,receiver){if(typeof key==='string'&&/^(0|[1-9][0-9]*)$/.test(key)){const i=Number(key);return i<value.rows.length?recordAt(value,i):undefined;}return Reflect.get(target,key,receiver);}});
}
function mapObserverRecords(snapshot,convert){
 if(!snapshot||typeof snapshot!=='object')return snapshot;
 const result={...snapshot};if(snapshot.flies!==undefined)result.flies=convert(snapshot.flies);
 for(const [key,list]of [['cityVisitors','visitors'],['northF1','foreignVisitors'],['worldCup','foreignVisitors']])if(snapshot[key]?.[list]!==undefined)result[key]={...snapshot[key],[list]:convert(snapshot[key][list])};
 return result;
}
export const encodeCheckpointObserver=snapshot=>mapObserverRecords(snapshot,encodeRecords);
export const decodeCheckpointObserver=snapshot=>mapObserverRecords(snapshot,decodeRecords);

export const validateCheckpointObserver=snapshot=>mapObserverRecords(snapshot,validateRecords);
export const checkpointObserverForStream=snapshot=>mapObserverRecords(snapshot,streamRecords);
