import test from'node:test';import assert from'node:assert/strict';
import{prepareLibertyGroundDrawing}from'../src/liberty-ground-builder.ts';
import{buildLibertyGroundDrawing}from'../src/liberty-ground-drawing.ts';
function source(){const raw=new ArrayBuffer(68),h=new DataView(raw);[0x4452434c,1,3,3,3].forEach((n,i)=>h.setUint32(i*4,n,true));new Float32Array(raw,20,9).set([0,4,0,0,4,10,10,4,0]);new Uint32Array(raw,56,3).set([0,1,2]);return raw;}
test('ground preparation transfers the source out and back without a copy or a live worker left behind',async()=>{
 const previous=globalThis.Worker,workers:any[]=[];
 class Port{
  onmessage:any;onerror:any;onmessageerror:any;terminated=false;
  constructor(){workers.push(this);}
  postMessage(value:any,transfer:Transferable[]){
   assert.deepEqual(transfer,[value.buffer]);const message=structuredClone(value,{transfer});
   queueMicrotask(()=>{const drawing=buildLibertyGroundDrawing(message.buffer);const reply=structuredClone({buffer:message.buffer,drawing},{transfer:[message.buffer,drawing.normal.buffer as ArrayBuffer,drawing.index.buffer as ArrayBuffer]});this.onmessage({data:reply});});
  }
  terminate(){this.terminated=true;}
 }
 Object.assign(globalThis,{Worker:Port});
 try{const raw=source(),expected=raw.slice(0),promise=prepareLibertyGroundDrawing(raw);assert.equal(raw.byteLength,0);const result=await promise;assert.deepEqual(result.buffer,expected);assert.deepEqual(result.drawing,buildLibertyGroundDrawing(expected));assert.equal(workers.length,1);assert.equal(workers[0].terminated,true);}
 finally{if(previous===undefined)delete(globalThis as any).Worker;else globalThis.Worker=previous;}
});
test('a failed road worker rejects and releases its worker rather than leaving map startup pending',async()=>{
 const previous=globalThis.Worker;let terminated=false;
 class Port{onmessage:any;onerror:any;onmessageerror:any;postMessage(){queueMicrotask(()=>this.onerror({message:'test road failure'}));}terminate(){terminated=true;}}
 Object.assign(globalThis,{Worker:Port});try{await assert.rejects(prepareLibertyGroundDrawing(source()),/test road failure/);assert.equal(terminated,true);}
 finally{if(previous===undefined)delete(globalThis as any).Worker;else globalThis.Worker=previous;}
});
