import test from'node:test';import assert from'node:assert/strict';
import{jsonValueStream,readJsonStream}from'../worker/json-stream.mjs';
import{localHostClaimStream,readLocalHostCheckpoint}from'../worker/local-host-state.mjs';
const encoder=new TextEncoder();
function pieces(text,width=7){const bytes=encoder.encode(text);return new ReadableStream({pull(c){if(!bytes.length)return c.close();const p=pieces.parts.get(c)||0;if(p>=bytes.length){pieces.parts.delete(c);c.close();return;}c.enqueue(bytes.slice(p,p+width));pieces.parts.set(c,p+width);}});}pieces.parts=new WeakMap();

test('bounded ordinary JSON streams preserve nested values, Unicode, escapes, arrays and prototype-named own data',async()=>{
 const input=JSON.parse('{"__proto__":{"ok":true},"constructor":"data","values":[null,true,false,0,-2.5,1e30,"🌈","quote\\\"\\n\\t","\\u0000"],"state":{"flies":[{"id":"R1","brain":{"id":"B1"}}]}}');
 input.long='🌈"\\'.repeat(100000);input.skip=undefined;
 const stream=jsonValueStream(input),reader=stream.getReader(),parts=[];let largest=0;
 while(true){const n=await reader.read();if(n.done)break;parts.push(n.value);largest=Math.max(largest,n.value.byteLength);}
 assert.ok(largest<=65536);const text=new TextDecoder().decode(Buffer.concat(parts));assert.deepEqual(JSON.parse(text),JSON.parse(JSON.stringify(input)));
 assert.deepEqual(await readJsonStream(pieces(text,97)),JSON.parse(JSON.stringify(input)));assert.equal({}.ok,undefined);
});

test('legacy huge headers decode incrementally and can skip an observer graph before materializing it',async()=>{
 const observer={foreignVisitors:Array.from({length:2000},(_,i)=>({id:'V'+i,photo:'x'.repeat(300)}))},state={worldId:'W',mapVersion:48,simulationAgeSeconds:100,northF1:{previousTours:[{charters:[{guests:[{id:'F1',brain:{id:'F1-BRAIN',memory:{note:'keep me'}}}]}]}]},flies:[{id:'R1',alive:true,health:90,x:2,z:3,money:67,brain:{id:'B1',weights:[1,2,3]}}]};
 const {flies,...world}=state,header=JSON.stringify({observer,state:world});const text=header.slice(0,-2)+'\n,"flies":[\n'+JSON.stringify(flies[0])+'\n]}}\n';let chunks=0,progress=[];
 const ignored=await readJsonStream(pieces(text,4096),{skipRootKeys:['observer'],onChunk(){chunks++;}});assert.equal(ignored.observer,undefined);assert.deepEqual(ignored.state,state);assert.ok(chunks>100);
 const decoded=await readLocalHostCheckpoint(pieces(text,13),(stage,info)=>progress.push({stage,...info}),{includeObserver:false});assert.deepEqual(decoded.state,state);assert.equal(decoded.observer,undefined);assert.ok(progress.some(p=>p.stage==='header'));
});

test('new claim streams remain regular JSON and retain the exact living authoritative delta base',async()=>{
 const state={worldId:'W',mapVersion:48,simulationAgeSeconds:50,locations:[{id:'private-dynamic'}],northF1:{event:{charters:[{guests:[{id:'G',money:40,brain:{id:'GB',weights:[1,2]}}]}]}},flies:[{id:'A',alive:true,money:55,brain:{id:'B'}},{id:'OLD',alive:false,brain:{id:'OLD-BRAIN'}}]};
 const body=await new Response(localHostClaimStream(state,{token:'secret',epoch:3})).text();const ordinary=JSON.parse(body),incremental=await readLocalHostCheckpoint(pieces(body,11));assert.deepEqual(incremental,ordinary);assert.equal(ordinary.state.flies.length,1);assert.equal(ordinary.state.flies[0].brain.id,'B');assert.equal(ordinary.state.northF1.event.charters[0].guests[0].brain.id,'GB');assert.equal(ordinary.state.locations,undefined);
});

test('malformed/truncated JSON, trailing data and invalid escapes are rejected, including ignored projections',async()=>{
 for(const text of ['{"x":1','{"x":1,}','[1,]','{"x":+1}','{"x":01}','{"x":true} {}','{"observer":{"x":"\\q"},"state":{}}','{"observer":"\\u00x0"}','[true false]','{"x":NaN}','"unclosed'])await assert.rejects(readJsonStream(pieces(text,1),{skipRootKeys:['observer']}));
 for(const text of ['0','false','null','[]','{}','{"x":-0,"y":1e-4}'])assert.deepEqual(await readJsonStream(pieces(text,1)),JSON.parse(text));
});

test('streaming encoding honors JSON toJSON omission, array nulls and boxed primitive values',async()=>{
 let calls=0;const value={omitted:{toJSON(){calls++;return undefined;}},list:[{toJSON(){return undefined;}},undefined],number:new Number(4),string:new String('hi'),boolean:new Boolean(false),custom:{toJSON(key){return {key};}}};
 const text=await new Response(jsonValueStream(value)).text();assert.equal(calls,1);assert.deepEqual(JSON.parse(text),{list:[null,null],number:4,string:'hi',boolean:false,custom:{key:'custom'}});
});

test('selective header reads cancel before a large archive and streaming record consumers can detach completed records',async()=>{
 const text='{"worldId":"W","mapVersion":48,"discard":{"large":"'+'x'.repeat(100000)+'"},"flies":[INVALID OLD PRIVATE ARCHIVE'+'y'.repeat(100000)+']}';let read=0,cancelled=false;
 const b=encoder.encode(text),stream=new ReadableStream({pull(c){if(read>=b.length){c.close();return;}c.enqueue(b.slice(read,read+97));read+=97;},cancel(){cancelled=true;}});
 const header=await readJsonStream(stream,{keepRootKeys:['worldId','mapVersion'],stopBeforeRootKey:'flies'});assert.deepEqual(header,{worldId:'W',mapVersion:48});assert.ok(cancelled);assert.ok(read<b.length+97);
 const actors=Array.from({length:300},(_,i)=>({id:'R'+i,alive:i%2===0}));let array;
 const decoded=await readJsonStream(jsonValueStream({flies:actors}),{onContainer(path,v){if(path.length===1&&path[0]==='flies')array=v;},onValue(path,v){if(path.length===2&&path[0]==='flies'&&!v.alive)array.pop();}});
 assert.equal(decoded.flies.length,150);assert.deepEqual(decoded.flies,actors.filter(f=>f.alive));
});

test('checkpoint flat-record decoding retains escapes, exact receipt paths and chunk boundaries',async()=>{
 const input={state:{receipts:Array.from({length:1200},(_,i)=>({id:'R'+i,tax:i/10,note:'quote " / \\ / } / héllo'})),flies:[{id:'A',alive:true,brain:{id:'B'}}]}};
 const text=JSON.stringify(input);
 for(const size of [1,97,16384]){
  const seen=[];const decoded=await readJsonStream(pieces(text,size),{nativeRecords:true,onValue(path,value){if(path.length===3&&path[1]==='receipts')seen.push(value.id);}});
  assert.deepEqual(decoded,input);assert.equal(seen.length,1200);assert.equal(seen[1199],'R1199');
 }
 await assert.rejects(readJsonStream(pieces('{"state":{"rows":[{"id":1,}]}}',1024),{nativeRecords:true}),SyntaxError);
});

test('bounded nested records and shared string values keep exact private values across chunk boundaries',async()=>{
 const state={worldId:'W',flies:Array.from({length:30},(_,i)=>({id:'R'+i,alive:true,brain:{id:'B'+i,memory:[{text:'a repeated private memory { \\" }',value:i/7}]},name:'Cư dân 🌈',health:88})),event:{guests:Array.from({length:40},(_,i)=>({id:'G'+i,brain:{reward:i/9},visits:[{name:'Công viên',at:123.123456789}]}))}};
 const text=JSON.stringify({observer:{note:'unchanged'},state});for(const width of [1,97,65536]){let header=0,actors=0;const result=await readJsonStream(pieces(text,width),{nativeRecords:true,nativeObjects:true,internStrings:true,onContainer(path){if(path.join('.')==='state.flies')header++;},onValue(path){if(path.length===3&&path[0]==='state'&&path[1]==='flies')actors++;}});assert.deepEqual(result,{observer:{note:'unchanged'},state});assert.equal(header,1);assert.equal(actors,30);}
 await assert.rejects(readJsonStream(pieces('{"state":{"rows":[{"id":1,"nested":[1,]}]}}',65536),{nativeObjects:true,internStrings:true}),SyntaxError);
});


test('one cached megachunk is cooperatively sliced without changing any nested private record or UTF-8 value',async()=>{
 const input={state:{flies:Array.from({length:3000},(_,i)=>({id:'R'+i,brain:{id:'B'+i,memory:{text:'Nhà 🌈 '.repeat(30),value:i/7}},money:i/9}))}};
 const text=JSON.stringify(input),total=encoder.encode(text).length;let largest=0,bytes=0,yields=0;
 const parsed=await readJsonStream(pieces(text,total),{nativeRecords:true,nativeObjects:true,internStrings:true,maxChunkBytes:65536,onChunk(n,sum){largest=Math.max(largest,n);bytes=sum;},afterChunk:async()=>{yields++;await new Promise(resolve=>setImmediate(resolve));}});
 assert.ok(yields>10);assert.equal(yields,Math.ceil(total/65536));assert.equal(largest,65536);assert.equal(bytes,total);assert.deepEqual(parsed,input);
});
