const OUTPUT_CHARS=16384;

/** Ordinary JSON with bounded transport chunks, without a whole-world string. */
export function jsonValueStream(value){
 const ancestors=new Set();
 // Most large saves consist of many small receipt/waypoint records. Native
 // encoding of a bounded flat record avoids a generator call for every key,
 // separator and number, while retaining the same 16K transport chunks.
 const flatValue=v=>v===null||typeof v!=='object'&&typeof v!=='bigint';
 function smallRecord(v){
  const values=Array.isArray(v)?v.length<=256?v:null:Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null?Object.keys(v).length<=64?Object.values(v):null:null;
  if(!values)return false;let chars=0;
  for(const item of values){if(!flatValue(item))return false;if(typeof item==='string')chars+=item.length;if(chars>8192)return false;}
  return true;
 }
 const prepare=(input,key)=>{let v=input;if(v&&typeof v==='object'&&typeof v.toJSON==='function')v=v.toJSON(key);if(v instanceof Number||v instanceof String||v instanceof Boolean)v=v.valueOf();return v;};
 function* tokens(input,key='',prepared=false){
  const v=prepared?input:prepare(input,key);
  if(v===undefined||typeof v==='function'||typeof v==='symbol'){yield 'null';return;}
  if(v===null||typeof v!=='object'){yield JSON.stringify(v);return;}
  if(ancestors.has(v))throw TypeError('Converting circular structure to JSON');ancestors.add(v);
  if(smallRecord(v)){yield JSON.stringify(v);ancestors.delete(v);return;}
  if(Array.isArray(v)){
   yield '[';for(let i=0;i<v.length;i++){if(i)yield ',';yield* tokens(v[i],String(i));}yield ']';
  }else{
   yield '{';let count=0;
   for(const name of Object.keys(v)){
    const child=prepare(v[name],name);if(child===undefined||typeof child==='function'||typeof child==='symbol')continue;
    if(count++)yield ',';yield JSON.stringify(name);yield ':';yield* tokens(child,name,true);
   }yield '}';
  }
  ancestors.delete(v);
 }
 function* chunks(){
  let parts=[],size=0;
  for(const token of tokens(value))for(let start=0;start<token.length;){
   const end=Math.min(token.length,start+OUTPUT_CHARS-size);parts.push(token.slice(start,end));size+=end-start;start=end;
   if(size===OUTPUT_CHARS){yield parts.join('');parts=[];size=0;}
  }
  if(size)yield parts.join('');
 }
 const iterator=chunks();
 return new ReadableStream({pull(controller){try{const next=iterator.next();if(next.done)controller.close();else controller.enqueue(next.value);}catch(error){controller.error(error);}},cancel(){iterator.return?.();}}).pipeThrough(new TextEncoderStream());
}

/** Incrementally decode ordinary JSON, including legacy unbroken world headers.
 * Only one scalar token is retained as text. Ignored root projections never
 * allocate their object graph; nesting, delimiters and strings remain checked. */
export async function readJsonStream(stream,{skipRootKeys=[],keepRootKeys=null,stopBeforeRootKey=null,nativeRecords=false,nativeObjects=false,internStrings=false,maxChunkBytes=Infinity,onContainer=()=>{},onValue=()=>{},onChunk=()=>{},afterChunk=()=>{}}={}){
 const ignored=new Set(skipRootKeys),kept=keepRootKeys&&new Set(keepRootKeys),stop=Symbol('partial JSON header'),stack=[];let result,rootSet=false,done=false,bytes=0;
 let mode=null,parts=[],escaped=false,unicodeLeft=0,retain=true,scalar='';
 const decoder=new TextDecoder(),strings=internStrings?new Map():null;
 const sharedString=v=>{if(!strings||v.length<4||v.length>4096)return v;const previous=strings.get(v);if(previous!==undefined)return previous;if(strings.size<131072)strings.set(v,v);return v;};
 function shareRecord(value){if(typeof value==='string')return sharedString(value);if(value&&typeof value==='object')for(const key of Object.keys(value))value[key]=shareRecord(value[key]);return value;}
 const fail=()=>{throw SyntaxError('Invalid streamed JSON');};
 const parent=()=>stack.at(-1);
 const ignores=f=>stack.length===1&&f.kind==='object'&&(ignored.has(f.key)||kept&&!kept.has(f.key));
 const willSkip=()=>{const f=parent();return Boolean(f&&(f.skip||f.phase==='value'&&ignores(f)));};
 const pathFor=f=>f.kind==='array'?[...f.path,f.count]:[...f.path,f.key];
 function attach(value,container=false){
  if(strings&&typeof value==='string')value=sharedString(value);
  const f=parent();let path=[];
  if(!f){if(rootSet)fail();rootSet=true;result=value;}
  else{
   if(f.phase!=='value'&&!(f.kind==='array'&&f.phase==='first'))fail();
   path=f.skip?[]:pathFor(f);
   const skip=f.skip||ignores(f);
   if(!skip){if(f.kind==='array')f.value.push(value);else Object.defineProperty(f.value,f.key,{value,writable:true,enumerable:true,configurable:true});}
   f.phase='comma';if(f.kind==='array')f.count++;
   if(!container&&!skip)onValue(path,value,bytes);
  }
  if(!f&&!container){done=true;onValue([],value,bytes);}
  return path;
 }
 function token(type,value){
  const f=parent();
  if(stopBeforeRootKey&&stack.length===1&&f.kind==='object'&&f.phase==='value'&&f.key===stopBeforeRootKey)throw stop;
  if(type==='string'&&f?.kind==='object'&&(f.phase==='key'||f.phase==='first')){f.key=value;f.phase='colon';return;}
  if(type===':' ){if(f?.kind!=='object'||f.phase!=='colon')fail();f.phase='value';return;}
  if(type===','){if(!f||f.phase!=='comma')fail();f.phase=f.kind==='object'?'key':'value';return;}
  if(type==='}'||type===']'){
   if(!f||f.kind!==(type==='}'?'object':'array')||!['comma','first'].includes(f.phase))fail();
   stack.pop();if(!f.skip)onValue(f.path,f.value,bytes);if(!stack.length)done=true;return;
  }
  if(type==='{'||type==='['){
   const skip=willSkip(),kind=type==='{'?'object':'array',value=skip?null:kind==='object'?{}:[],path=attach(value,true);
   if(stack.length>=256)throw RangeError('JSON nesting exceeds bounds');
   const frame={kind,value,path,skip,phase:'first',key:null,count:0};stack.push(frame);if(!skip)onContainer(path,value,bytes);return;
  }
  if(type==='string'||type==='scalar'){attach(value);return;}fail();
 }
 function finishScalar(){
  if(!scalar)fail();let value;
  if(scalar==='true')value=true;else if(scalar==='false')value=false;else if(scalar==='null')value=null;
  else{if(!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(scalar))fail();value=Number(scalar);}
  token('scalar',value);scalar='';mode=null;
 }
 function consume(text){
  let i=0,start=0;
  while(i<text.length){
   if(mode==='string'){
    start=i;
    while(i<text.length){
     const c=text.charCodeAt(i++);
     if(unicodeLeft){if(!/[0-9a-fA-F]/.test(String.fromCharCode(c)))fail();unicodeLeft--;continue;}
     if(escaped){escaped=false;if(c===117)unicodeLeft=4;else if(![34,92,47,98,102,110,114,116].includes(c))fail();continue;}
     if(c===92){escaped=true;continue;}
     if(c===34){
      if(retain)parts.push(text.slice(start,i-1));
      const raw=retain?parts.join(''):null;
      token('string',retain?JSON.parse('"'+raw+'"'):null);parts=[];mode=null;break;
     }
     if(c<32)fail();
    }
    if(mode==='string'&&retain)parts.push(text.slice(start,i));
    continue;
   }
   if(mode==='scalar'){
    start=i;while(i<text.length&&!/[ \t\r\n,\]}]/.test(text[i]))i++;
    scalar+=text.slice(start,i);if(scalar.length>1024)fail();
    if(i<text.length)finishScalar();else continue;
   }
   if(i>=text.length)break;
   const c=text[i++];if(c===' '||c==='\t'||c==='\r'||c==='\n')continue;if(done)fail();
   if(c==='"'){mode='string';parts=[];escaped=false;unicodeLeft=0;retain=!willSkip()&&!parent()?.skip;continue;}
   if(c==='{'&&nativeObjects&&stack.length>=2&&!willSkip()){
    // Parse one bounded complete nested record natively. V8 can retain compact
    // object shapes instead of allocating a dictionary table per guest/brain.
    // Callers opt in only when descendant callbacks are unnecessary.
    let quoted=false,escape=false,end=0,depth=1;
    for(let j=i;j<Math.min(text.length,i+65536);j++){
     const q=text[j];if(quoted){if(escape)escape=false;else if(q==='\\')escape=true;else if(q==='"')quoted=false;continue;}
     if(q==='"')quoted=true;else if(q==='{'||q==='['){depth++;if(depth+stack.length>256)throw RangeError('JSON nesting exceeds bounds');}else if(q==='}'||q===']'){if(--depth===0){end=j+1;break;}}
    }
    if(end){attach(strings?shareRecord(JSON.parse(text.slice(i-1,end))):JSON.parse(text.slice(i-1,end)));i=end;continue;}
   }
   if(c==='{'&&nativeRecords&&stack.length>=2&&!willSkip()){
    // Optional checkpoint fast path. Flat records have no descendant container
    // callbacks; their complete record still emits onValue at its exact path.
    let quoted=false,escape=false,end=0;
    for(let j=i;j<Math.min(text.length,i+16384);j++){
     const q=text[j];if(quoted){if(escape)escape=false;else if(q==='\\')escape=true;else if(q==='"')quoted=false;continue;}
     if(q==='"')quoted=true;else if(q==='{'||q==='[')break;else if(q==='}'){end=j+1;break;}
    }
    if(end){attach(strings?shareRecord(JSON.parse(text.slice(i-1,end))):JSON.parse(text.slice(i-1,end)));i=end;continue;}
   }
   if('{[}]:,'.includes(c)){token(c);continue;}
   if(c==='-'||c>='0'&&c<='9'||'tfn'.includes(c)){mode='scalar';scalar=c;continue;}fail();
  }
 }
 if(!(maxChunkBytes>0))throw RangeError('JSON chunk size must be positive');
 const chunkSize=Math.max(1,Math.floor(maxChunkBytes));
 const reader=stream.getReader();
 try{
  while(true){const next=await reader.read();if(next.done)break;for(let offset=0;offset<next.value.byteLength;offset+=chunkSize){const chunk=next.value.subarray(offset,offset+chunkSize);bytes+=chunk.byteLength;onChunk(chunk.byteLength,bytes);consume(decoder.decode(chunk,{stream:true}));await afterChunk();}}
  consume(decoder.decode());if(mode==='scalar')finishScalar();if(mode||stack.length||!done)throw SyntaxError('Incomplete streamed JSON');return result;
 }catch(error){await reader.cancel(error===stop?undefined:error).catch(()=>{});if(error===stop)return result;throw error;}finally{reader.releaseLock();}
}
