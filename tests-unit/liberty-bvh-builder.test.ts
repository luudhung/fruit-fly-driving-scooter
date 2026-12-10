import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker as NodeWorker} from 'node:worker_threads';
import * as THREE from 'three';
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh';
import {LibertyBVHBuilder,type LibertyBVHPort,type LibertyBVHRequest} from '../src/liberty-bvh-builder.ts';

function nativeWorker():LibertyBVHPort{
 const url=new URL('../src/liberty-bvh-worker.ts',import.meta.url).href;
 const worker=new NodeWorker(`const {parentPort}=require('node:worker_threads');globalThis.self={onmessage:null,postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};import(${JSON.stringify(url)}).then(()=>parentPort.on('message',data=>self.onmessage({data})));`,{eval:true});
 const port:LibertyBVHPort={onmessage:null,onerror:null,postMessage:(data,transfer)=>worker.postMessage(data,transfer as ArrayBuffer[]),terminate:()=>{void worker.terminate();}};
 worker.on('message',data=>port.onmessage?.({data}));worker.on('error',error=>port.onerror?.({message:error instanceof Error?error.message:String(error)}));return port;
}
function fakePort(){
 const port:LibertyBVHPort&{messages:LibertyBVHRequest[];terminated:boolean}={onmessage:null,onerror:null,messages:[],terminated:false,postMessage(data,transfer){this.messages.push(structuredClone(data,{transfer}));},terminate(){this.terminated=true;}};return port;
}
function complete(port:ReturnType<typeof fakePort>){
 const data=port.messages.at(-1)!,geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(data.position,3));if(data.index)geometry.setIndex(new THREE.BufferAttribute(data.index,1));
 for(const group of data.groups)geometry.addGroup(group.start,group.count,group.materialIndex);geometry.setDrawRange(data.drawRange.start,data.drawRange.count);
 const serialized=MeshBVH.serialize(new MeshBVH(geometry,{indirect:true,targetLeafSize:12}));port.onmessage?.({data:{serialized}});
}
const rayHit=(geometry:THREE.BufferGeometry)=>{
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.updateMatrixWorld();if(geometry.boundsTree)mesh.raycast=acceleratedRaycast;
 const ray=new THREE.Raycaster(new THREE.Vector3(0,2,0),new THREE.Vector3(0,-1,0));ray.firstHitOnly=true;return ray.intersectObject(mesh).map(hit=>({distance:hit.distance,faceIndex:hit.faceIndex}));
};

test('a real worker builds collision without detaching glTF position, UV, normalized COLOR_0 or index accessors sharing one buffer',async()=>{
 const buffer=new ArrayBuffer(96),positions=new Float32Array(buffer,0,9),uv=new Float32Array(buffer,36,6),color=new Uint16Array(buffer,60,9),indices=new Uint16Array(buffer,78,3);
 positions.set([-10,0,-10,0,0,10,10,0,-10]);uv.set([-2,0,3,4,1,2]);color.set([100,200,300,100,200,300,100,200,300]);indices.set([0,1,2]);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.setAttribute('color',new THREE.BufferAttribute(color,3,true));geometry.setIndex(new THREE.BufferAttribute(indices,1));
 const before=new Uint8Array(buffer).slice(),expected=rayHit(geometry),builder=new LibertyBVHBuilder(nativeWorker);
 try{
  const pending=builder.build(geometry);assert.equal(buffer.byteLength,96);assert.equal(geometry.boundsTree,undefined);await pending;
  assert.equal(geometry.getAttribute('position').array,positions);assert.equal(geometry.getAttribute('uv').array,uv);assert.equal(geometry.getAttribute('color').array,color);assert.equal(geometry.index!.array,indices);
  assert.deepEqual(new Uint8Array(buffer),before);assert.equal(geometry.getAttribute('color').normalized,true);assert.deepEqual(rayHit(geometry),expected);assert.equal(geometry.boundsTree!.indirect,true);
 }finally{builder.dispose();}
});

test('real worker collision handles non-indexed and interleaved geometry and respects its draw range',async()=>{
 const builder=new LibertyBVHBuilder(nativeWorker);
 try{
  for(const interleaved of [false,true]){
   const geometry=new THREE.BufferGeometry(),positions=[-10,0,-10,0,0,10,10,0,-10,-10,1,-10,0,1,10,10,1,-10];
   if(interleaved){const data=new Float32Array(24);for(let i=0;i<6;i++)data.set([...positions.slice(i*3,i*3+3),99],i*4);geometry.setAttribute('position',new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(data,4),3,0));}
   else geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
   geometry.setDrawRange(0,3);const expected=rayHit(geometry);await builder.build(geometry);assert.deepEqual(rayHit(geometry),expected);assert.equal(geometry.index,null);assert.equal(expected[0].distance,2);
  }
 }finally{builder.dispose();}
});

test('one reused worker serializes two tile builds and enforces a bounded queue',async()=>{
 const port=fakePort(),builder=new LibertyBVHBuilder(()=>port),a=new THREE.PlaneGeometry(),b=new THREE.PlaneGeometry();
 const first=builder.build(a),second=builder.build(b);assert.equal(port.messages.length,1);await assert.rejects(builder.build(new THREE.PlaneGeometry()),/queue exceeds/);
 complete(port);await first;assert.equal(port.messages.length,2);complete(port);await second;assert.ok(a.boundsTree);assert.ok(b.boundsTree);assert.equal(port.terminated,false);builder.dispose();assert.equal(port.terminated,true);
});

test('aborting active work terminates its worker, rejects promptly, and starts queued work on a fresh worker',async()=>{
 const ports:ReturnType<typeof fakePort>[]=[],builder=new LibertyBVHBuilder(()=>{const port=fakePort();ports.push(port);return port;}),controller=new AbortController();
 const a=new THREE.PlaneGeometry(),b=new THREE.PlaneGeometry(),first=builder.build(a,controller.signal),second=builder.build(b);controller.abort();
 await assert.rejects(first,{name:'AbortError'});assert.equal(ports[0].terminated,true);assert.equal(ports.length,2);assert.equal(a.boundsTree,undefined);complete(ports[1]);await second;assert.ok(b.boundsTree);builder.dispose();
});

test('disposing active and queued builds settles both promises and ignores late replies',async()=>{
 const port=fakePort(),builder=new LibertyBVHBuilder(()=>port),a=new THREE.PlaneGeometry(),b=new THREE.PlaneGeometry(),first=builder.build(a),second=builder.build(b);
 builder.dispose();await assert.rejects(first,{name:'AbortError'});await assert.rejects(second,{name:'AbortError'});assert.equal(port.terminated,true);complete(port);assert.equal(a.boundsTree,undefined);assert.equal(b.boundsTree,undefined);await assert.rejects(builder.build(a),{name:'AbortError'});
});

test('cancelling a queued tile does not terminate the worker building another tile',async()=>{
 const port=fakePort(),builder=new LibertyBVHBuilder(()=>port),controller=new AbortController(),a=new THREE.PlaneGeometry(),b=new THREE.PlaneGeometry();
 const first=builder.build(a),second=builder.build(b,controller.signal);controller.abort();await assert.rejects(second,{name:'AbortError'});
 assert.equal(port.terminated,false);assert.equal(port.messages.length,1);complete(port);await first;assert.ok(a.boundsTree);assert.equal(b.boundsTree,undefined);assert.equal(port.messages.length,1);builder.dispose();
});

test('worker failures reject the tile instead of silently doing a large build on the UI thread',async()=>{
 const port=fakePort(),builder=new LibertyBVHBuilder(()=>port),geometry=new THREE.PlaneGeometry(),pending=builder.build(geometry);port.onerror?.({message:'worker unavailable'});
 await assert.rejects(pending,/worker unavailable/);assert.equal(geometry.boundsTree,undefined);assert.equal(port.terminated,true);builder.dispose();
});
