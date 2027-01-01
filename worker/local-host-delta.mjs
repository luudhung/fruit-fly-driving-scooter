const unsafe=new Set(['__proto__','prototype','constructor']);
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const safe=key=>{if(unsafe.has(key))throw Error('unsafe delta key');};
/** A shallow projection; callers freeze their own baseline with structuredClone. */
export function projectLocalDocument(state){
 const {flies,locations,...world}=state;
 return {world,actors:Object.fromEntries(flies.map(f=>[f.id,f]))};
}
export function localDocumentState(document){return {...document.world,flies:Object.values(document.actors)};}
function equal(a,b){
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a)&&a.length!==b.length)return false;
 const keys=Object.keys(a).filter(k=>a[k]!==undefined),other=Object.keys(b).filter(k=>b[k]!==undefined);
 if(keys.length!==other.length)return false;
 return keys.every(k=>own(b,k)&&equal(a[k],b[k]));
}
function difference(a,b){
 if(Object.is(a,b))return null;
 if(Array.isArray(a)&&Array.isArray(b)){
  if(b.length>500000)return equal(a,b)?null:[0,b];
  const entries=[];
  for(let index=0;index<b.length;index++){
   const patch=index<a.length?difference(a[index],b[index]):[0,b[index]];
   if(patch)entries.push([index,patch]);
  }
  if(!entries.length&&a.length===b.length)return null;
  // Replacing a wholly changed primitive list is smaller than indexing every
  // element; nested visitor records retain sparse patches and shared brains.
  if(entries.length===b.length&&entries.length&&entries.every(([,patch])=>patch[0]===0))return [0,b];
  // Sliding route/trace windows can change every point's array index. For a
  // bounded flat list, compare the exact wire sizes instead of expanding each
  // coordinate into a larger indexed patch. Nested private brains never enter
  // this fast path, and the replacement retains every exact coordinate/value.
  const scalar=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=128;
  const flat=v=>scalar(v)||object(v)&&Object.keys(v).length<=12&&Object.values(v).every(scalar);
  if(b.length>0&&b.length<=512&&entries.length>=b.length/3&&b.every(flat)){
   if(JSON.stringify(b).length+4<JSON.stringify([2,b.length,entries]).length)return [0,b];
  }
  return [2,b.length,entries];
 }
 if(object(a)&&object(b)){
  const entries=[],deleted=[];
  for(const key of Object.keys(a))if(a[key]!==undefined&&(!own(b,key)||b[key]===undefined)){safe(key);deleted.push(key);}
  for(const key of Object.keys(b)){
   if(b[key]===undefined)continue;safe(key);
   const patch=own(a,key)?difference(a[key],b[key]):[0,b[key]];
   if(patch)entries.push([key,patch]);
  }
  return entries.length||deleted.length?[1,entries,deleted]:null;
 }
 return equal(a,b)?null:[0,b];
}
const routeFields=new Set(['routeWaypoints','movementTrace']);
const routeScalar=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=512;
function flatRecords(value){
 if(!Array.isArray(value)||value.length<4||value.length>4096||!value.every(p=>object(p)&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Object.keys(p).length<=16&&Object.values(p).every(routeScalar)))return null;
 const keys=[...new Set(value.flatMap(p=>Object.keys(p)))];if(keys.length>16||keys.some(k=>unsafe.has(k)))return null;
 const rows=value.map(p=>{let mask=0;const values=[];for(let i=0;i<keys.length;i++)if(own(p,keys[i])){mask|=1<<i;values.push(p[keys[i]]);}return[mask,...values];});
 const packed=[3,keys,rows];return JSON.stringify(packed).length+32<JSON.stringify([0,value]).length?packed:null;
}
function compactRoutes(patch,path=[]){
 if(!patch||path.at(-1)==='brain')return patch;if(patch[0]===0)return routeFields.has(path.at(-1))?flatRecords(patch[1])||patch:patch;
 if(patch[0]===1)return[1,patch[1].map(([k,p])=>[k,compactRoutes(p,[...path,k])]),patch[2]];
 if(patch[0]===2)return[2,patch[1],patch[2].map(([i,p])=>[i,compactRoutes(p,[...path,i])])];return patch;
}
export function diffLocalDocument(previous,next,{flatRouteRecords=false}={}){const patch=difference(previous,next);return flatRouteRecords?compactRoutes(patch):patch;}
function validateFlatRecords(p){
 if(p.length!==3||!Array.isArray(p[1])||p[1].length<1||p[1].length>16||p[1].some(k=>typeof k!=='string'||k.length>128)||new Set(p[1]).size!==p[1].length||!Array.isArray(p[2])||p[2].length>4096)throw Error('invalid flat route delta');
 for(const k of p[1])safe(k);const maximum=(1<<p[1].length)-1;
 for(const row of p[2]){if(!Array.isArray(row)||!Number.isSafeInteger(row[0])||row[0]<0||row[0]>maximum)throw Error('invalid flat route presence mask');let count=0;for(let mask=row[0];mask;mask&=mask-1)count++;if(row.length!==count+1||!row.slice(1).every(routeScalar))throw Error('invalid flat route values');}
}
function decodeFlatRecords(p){return p[2].map(row=>{const record={};let offset=1;for(let i=0;i<p[1].length;i++)if(row[0]&(1<<i))record[p[1][i]]=row[offset++];return record;});}
/** Match ordinary JSON ownership when an engine hands off shared references.
 * Subsequent network patches are already unaliased JSON. No values are removed. */
export function unaliasLocalDocument(document){
 const seen=new WeakSet(),ancestors=new WeakSet();
 function visit(value){if(!value||typeof value!=='object')return value;if(ancestors.has(value))throw Error('cyclic city document');if(seen.has(value))value=structuredClone(value);seen.add(value);ancestors.add(value);
  for(const key of Object.keys(value)){const child=value[key],next=visit(child);if(next!==child)value[key]=next;}ancestors.delete(value);return value;}
 return visit(document);
}
/** Validate without duplicating every changed actor's large property table.
 * The lazy view is read-only until the journal commit has completed. */
export function viewLocalDelta(document,patch){
 let nodes=0;
 function validate(value,p,depth=0){
  if(++nodes>500000||depth>64)throw Error('delta exceeds structural bounds');if(p===null)return;
  if(!Array.isArray(p))throw Error('invalid delta node');if(p[0]===0&&p.length===2)return;
    if(p[0]===3){validateFlatRecords(p);nodes+=p[2].length;if(nodes>500000)throw Error('delta exceeds structural bounds');return;}
  if(p[0]===2){
   if(p.length!==3||!Array.isArray(value)||!Number.isSafeInteger(p[1])||p[1]<0||p[1]>500000||!Array.isArray(p[2]))throw Error('invalid array delta');
   if(p[2].length>500000-nodes)throw Error('delta exceeds structural bounds');
   const indices=new Set();let extensions=0;
   for(const entry of p[2]){if(!Array.isArray(entry)||entry.length!==2||!Number.isSafeInteger(entry[0])||entry[0]<0||entry[0]>=p[1]||indices.has(entry[0]))throw Error('invalid array index');indices.add(entry[0]);if(entry[0]>=value.length){if(!Array.isArray(entry[1])||entry[1][0]!==0||entry[1].length!==2)throw Error('invalid array extension');extensions++;}validate(value[entry[0]],entry[1],depth+1);}
   if(extensions!==Math.max(0,p[1]-value.length))throw Error('incomplete array extension');return;
  }
  if(p[0]!==1||p.length!==3||!Array.isArray(p[1])||!Array.isArray(p[2])||!object(value))throw Error('invalid object delta');
  const changed=new Set(),deleted=new Set();for(const key of p[2]){if(typeof key!=='string'||deleted.has(key))throw Error('invalid delta key');safe(key);deleted.add(key);}
  for(const entry of p[1]){if(!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=='string'||changed.has(entry[0])||deleted.has(entry[0]))throw Error('invalid delta entry');safe(entry[0]);changed.add(entry[0]);validate(value[entry[0]],entry[1],depth+1);}
 }
 const flatViews=new WeakMap();
 function view(value,p){
    if(p===null)return value;if(p[0]===0)return p[1];if(p[0]===3){if(!flatViews.has(p))flatViews.set(p,decodeFlatRecords(p));return flatViews.get(p);}
  const array=p[0]===2,entries=array?p[2]:p[1],target=array?new Array(p[1]):{};
  const child=key=>entries.findLast(e=>e[0]===key);
  return new Proxy(target,{
   get(_t,key,receiver){if(array&&key==='length')return p[1];if(typeof key!=='string')return Reflect.get(target,key,receiver);const index=array?/^(0|[1-9][0-9]*)$/.test(key)?Number(key):null:key;if(index===null)return Reflect.get(target,key,receiver);const entry=child(index);if(entry)return view(value[index],entry[1]);if(!array&&p[2].includes(key))return undefined;return array&&index>=p[1]?undefined:value[index];},
   has(_t,key){if(typeof key!=='string')return Reflect.has(target,key);if(array){if(/^(0|[1-9][0-9]*)$/.test(key))return Number(key)<p[1];return Reflect.has(target,key);}return !p[2].includes(key)&&(Boolean(child(key))||key in value);},
   ownKeys(){if(array)return [...Array.from({length:p[1]},(_,i)=>String(i)),'length'];return [...new Set([...Object.keys(value).filter(k=>!p[2].includes(k)),...entries.map(e=>e[0])])];},
   getOwnPropertyDescriptor(_t,key){if(array&&key==='length')return Reflect.getOwnPropertyDescriptor(target,key);const present=array?/^(0|[1-9][0-9]*)$/.test(String(key))&&Number(key)<p[1]:Boolean(child(key))||own(value,key)&&!p[2].includes(key);return present?{configurable:true,enumerable:true}:undefined;},
   set(){throw Error('read-only delta view');},deleteProperty(){throw Error('read-only delta view');},
  });
 }
 validate(document,patch);const result=view(document,patch);
 if(!object(result)||!object(result.world)||!object(result.actors))throw Error('invalid city document');
 for(const [id,f]of Object.entries(result.actors))if(!object(f)||id!==f.id)throw Error('invalid actor dictionary');
 return result;
}
/** Call only after viewLocalDelta validates and durable append succeeds. No
 * old private document is modified while an upload can still be rejected. */
export function commitLocalDelta(document,patch){
 function apply(value,p){if(p===null)return value;if(p[0]===0)return p[1];if(p[0]===3)return decodeFlatRecords(p);if(p[0]===2){for(const [i,child]of p[2])value[i]=apply(value[i],child);value.length=p[1];}else{for(const key of p[2])delete value[key];for(const [key,child]of p[1])value[key]=apply(value[key],child);}return value;}
 return apply(document,patch);
}
/** Copy only changed branches, preserving large immutable private brain arrays. */
export function applyLocalDelta(document,patch){
 let nodes=0;
 function apply(value,p,depth=0){
  if(++nodes>500000||depth>64)throw Error('delta exceeds structural bounds');
  if(p===null)return value;
  if(!Array.isArray(p))throw Error('invalid delta node');
  if(p[0]===0&&p.length===2)return p[1];
  if(p[0]===3){validateFlatRecords(p);nodes+=p[2].length;if(nodes>500000)throw Error('delta exceeds structural bounds');return decodeFlatRecords(p);}
  if(p[0]===2){
   if(p.length!==3||!Array.isArray(value)||!Number.isSafeInteger(p[1])||p[1]<0||p[1]>500000||!Array.isArray(p[2]))throw Error('invalid array delta');
   if(p[2].length>500000-nodes)throw Error('delta exceeds structural bounds');
   const indices=new Set();let extensions=0;
   for(const entry of p[2]){
    if(!Array.isArray(entry)||entry.length!==2||!Number.isSafeInteger(entry[0])||entry[0]<0||entry[0]>=p[1]||indices.has(entry[0]))throw Error('invalid array index');
    indices.add(entry[0]);if(entry[0]>=value.length){if(!Array.isArray(entry[1])||entry[1][0]!==0||entry[1].length!==2)throw Error('invalid array extension');extensions++;}
   }
   if(extensions!==Math.max(0,p[1]-value.length))throw Error('incomplete array extension');
   const result=value.slice(0,p[1]);result.length=p[1];
   for(const [index,child]of p[2])result[index]=apply(value[index],child,depth+1);
   return result;
  }
  if(p[0]!==1||p.length!==3||!Array.isArray(p[1])||!Array.isArray(p[2])||!object(value))throw Error('invalid object delta');
  const result={...value};
  for(const key of p[2]){if(typeof key!=='string')throw Error('invalid delta key');safe(key);delete result[key];}
  for(const entry of p[1]){
   if(!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=='string')throw Error('invalid delta entry');
   const [key,child]=entry;safe(key);result[key]=apply(value[key],child,depth+1);
  }
  return result;
 }
 const result=apply(document,patch);
 if(!object(result)||!object(result.world)||!object(result.actors))throw Error('invalid city document');
 for(const [id,f]of Object.entries(result.actors))if(!object(f)||id!==f.id)throw Error('invalid actor dictionary');
 return result;
}
