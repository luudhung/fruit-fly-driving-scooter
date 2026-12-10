import * as THREE from 'three';
import {computeBoundsTree,MeshBVH,type SerializedBVH} from 'three-mesh-bvh';

export type LibertyBVHRequest={position:Float32Array;index:Uint32Array|null;groups:THREE.BufferGeometry['groups'];drawRange:{start:number;count:number}};
export type LibertyBVHReply={serialized?:SerializedBVH;error?:string};
export type LibertyBVHPort={postMessage:(data:LibertyBVHRequest,transfer:Transferable[])=>void;terminate:()=>void;onmessage:((event:{data:LibertyBVHReply})=>void)|null;onerror:((event:{message:string})=>void)|null};
type Job={geometry:THREE.BufferGeometry;signal?:AbortSignal;resolve:()=>void;reject:(reason:unknown)=>void;abort:()=>void};
const abortError=()=>new DOMException('Liberty City collision indexing was cancelled','AbortError');

/** One worker per imported world; only the two in-flight tiles may queue work.
 * Copy position/index into isolated buffers because glTF accessors can share
 * their backing buffer with atlas colors, UVs and already resident geometry. */
export class LibertyBVHBuilder{
 private readonly factory:(()=>LibertyBVHPort)|null;
 private port:LibertyBVHPort|null=null;
 private active:Job|null=null;
 private queue:Job[]=[];
 private disposed=false;
 constructor(factory?:()=>LibertyBVHPort){
  this.factory=factory??(typeof Worker==='undefined'?null:()=>new Worker(new URL('./liberty-bvh-worker.ts',import.meta.url),{type:'module'}) as unknown as LibertyBVHPort);
 }
 build(geometry:THREE.BufferGeometry,signal?:AbortSignal):Promise<void>{
  if(this.disposed||signal?.aborted)return Promise.reject(abortError());
  if(geometry.boundsTree||!geometry.getAttribute('position'))return Promise.resolve();
  if(this.queue.length+Number(Boolean(this.active))>=2)return Promise.reject(Error('Liberty City collision indexing queue exceeds its bound'));
  return new Promise<void>((resolve,reject)=>{
   const job:Job={geometry,signal,resolve,reject,abort:()=>this.cancel(job)};
   signal?.addEventListener('abort',job.abort,{once:true});this.queue.push(job);this.pump();
  });
 }
 private cancel(job:Job){
  if(this.active===job){this.stopWorker();this.finish(job,abortError());}
  else{const index=this.queue.indexOf(job);if(index<0)return;this.queue.splice(index,1);job.signal?.removeEventListener('abort',job.abort);job.reject(abortError());}
 }
 private stopWorker(){this.port?.terminate();this.port=null;}
 private finish(job:Job,error?:unknown){
  if(this.active!==job)return;this.active=null;job.signal?.removeEventListener('abort',job.abort);
  if(error)job.reject(error);else job.resolve();this.pump();
 }
 private pump(){
  if(this.disposed||this.active)return;
  const job=this.queue.shift();if(!job)return;this.active=job;
  if(job.signal?.aborted){this.finish(job,abortError());return;}
  if(job.geometry.boundsTree){this.finish(job);return;}
  if(!this.factory){
   // Workerless runtimes (including Node tests) keep the same collision result.
   // Yield before each build; browsers with Worker support never use this path.
   setTimeout(()=>{if(this.active!==job)return;try{computeBoundsTree.call(job.geometry,{indirect:true,targetLeafSize:12});this.finish(job);}catch(error){this.finish(job,error);}},0);return;
  }
  try{
   const port=this.port??(this.port=this.factory());
   port.onmessage=({data})=>{
    if(this.port!==port||this.active!==job)return;
    try{
     if(data.error)throw Error(data.error);if(!data.serialized)throw Error('Liberty City collision worker returned no index');
     // Indirect indexing preserves original triangle/vertex order, including UVs
     // and COLOR_0. No visible geometry buffer was detached or replaced.
     job.geometry.boundsTree=MeshBVH.deserialize(data.serialized,job.geometry,{setIndex:false});
     if(!job.geometry.boundingBox)job.geometry.boundingBox=job.geometry.boundsTree.getBoundingBox(new THREE.Box3());
     this.finish(job);
    }catch(error){this.stopWorker();this.finish(job,error);}
   };
   port.onerror=event=>{if(this.port!==port||this.active!==job)return;this.stopWorker();this.finish(job,Error(event.message||'Liberty City collision worker failed'));};
   const attribute=job.geometry.getAttribute('position');
   const position=attribute instanceof THREE.BufferAttribute&&attribute.array instanceof Float32Array&&attribute.itemSize===3&&!attribute.normalized
    ?attribute.array.slice():Float32Array.from({length:attribute.count*3},(_,i)=>i%3===0?attribute.getX(Math.floor(i/3)):i%3===1?attribute.getY(Math.floor(i/3)):attribute.getZ(Math.floor(i/3)));
   const index=job.geometry.index?Uint32Array.from(job.geometry.index.array):null;
   const data:LibertyBVHRequest={position,index,groups:job.geometry.groups.map(group=>({...group})),drawRange:{...job.geometry.drawRange}};
   port.postMessage(data,index?[position.buffer,index.buffer]:[position.buffer]);
  }catch(error){this.stopWorker();this.finish(job,error);}
 }
 dispose(){
  if(this.disposed)return;this.disposed=true;this.stopWorker();
  const jobs=[...(this.active?[this.active]:[]),...this.queue];this.active=null;this.queue=[];
  for(const job of jobs){job.signal?.removeEventListener('abort',job.abort);job.reject(abortError());}
 }
}
