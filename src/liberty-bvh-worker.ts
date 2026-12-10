import {BufferAttribute,BufferGeometry} from 'three';
import {MeshBVH} from 'three-mesh-bvh';
import type {LibertyBVHRequest,LibertyBVHReply} from './liberty-bvh-builder.ts';

const port=self as unknown as {onmessage:((event:{data:LibertyBVHRequest})=>void)|null;postMessage:(data:LibertyBVHReply,transfer?:Transferable[])=>void};
port.onmessage=({data})=>{
 try{
  const geometry=new BufferGeometry();geometry.setAttribute('position',new BufferAttribute(data.position,3));
  if(data.index)geometry.setIndex(new BufferAttribute(data.index,1));
  for(const group of data.groups)geometry.addGroup(group.start,group.count,group.materialIndex);
  geometry.setDrawRange(data.drawRange.start,data.drawRange.count);
  const bvh=new MeshBVH(geometry,{indirect:true,targetLeafSize:12});
  // All these buffers belong to the worker snapshot, never the visible glTF.
  const serialized=MeshBVH.serialize(bvh,{cloneBuffers:false});
  const transfer=new Set<ArrayBuffer>(serialized.roots as ArrayBuffer[]);
  if(serialized.index)transfer.add(serialized.index.buffer as ArrayBuffer);
  if(serialized.indirectBuffer)transfer.add(serialized.indirectBuffer.buffer as ArrayBuffer);
  port.postMessage({serialized},[...transfer]);
 }catch(error){port.postMessage({error:error instanceof Error?error.message:String(error)});}
};
