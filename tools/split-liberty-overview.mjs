import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';
import {decodeLibertyCompactAssetNode} from './liberty-compact-assets.mjs';
const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16},sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4},hash=b=>createHash('sha256').update(b).digest('hex');
/** Split the whole-city shared meshopt buffers into independently decodable
 * regions. No simplification, filtering, quantization or coordinate changes.
 * This is the streaming container for subsequent code facade replacement. */
export async function splitLibertyOverview(input,{allowedIds=null,write=async()=>{}}={}){
 await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);const raw=decodeLibertyCompactAssetNode(input,{maxDecodedBytes:128*1024*1024,maxStoredBytes:128*1024*1024});
 if(raw.readUInt32LE(0)!==0x46546c67||raw.readUInt32LE(4)!==2||raw.readUInt32LE(8)!==raw.length)throw Error('Invalid overview GLB');
 const jsonLength=raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,20+jsonLength)),binary=raw.subarray(28+jsonLength);
 if(doc.animations?.length||doc.skins?.length||!doc.meshes?.length)throw Error('Only a static overview is supported');
 const views=new Map(),regions=new Map(),records=[];
 function view(i){if(views.has(i))return views.get(i);const v=doc.bufferViews[i],e=v.extensions?.KHR_meshopt_compression||v.extensions?.EXT_meshopt_compression;let bytes;
  if(e){if(e.buffer!==0)throw Error('External overview compression buffer');bytes=new Uint8Array(e.count*e.byteStride);MeshoptDecoder.decodeGltfBuffer(bytes,e.count,e.byteStride,binary.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter||'NONE');}
  else{if(v.buffer!==0)throw Error('External overview buffer');bytes=binary.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);}
  if(bytes.byteLength!==v.byteLength)throw Error('Decoded overview view length mismatch');views.set(i,bytes);return bytes;
 }
 for(const node of doc.nodes){if(node.mesh===undefined)continue;const id=node.extras?.libertyTileId||(node.name?.startsWith('tile:')?node.name.slice(5):null);if(!id||allowedIds&&!allowedIds.has(id))continue;if(!/^-?\d+_-?\d+$/.test(id)||node.children?.length||node.matrix||node.translation||node.scale||node.rotation)throw Error('Overview must contain baked regional leaf geometry');const list=regions.get(id)||[];list.push(node);regions.set(id,list);}
 for(const[id,nodes]of regions){
  const accessors=[],bufferViews=[],parts=[],accessorMap=new Map(),attributes=[],meshes=[],outputNodes=[];let storedBytes=0,fallbackBytes=0,triangles=0;const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  function copyAccessor(old,index=false){
   if(accessorMap.has(old))return accessorMap.get(old);const a=doc.accessors[old],v=doc.bufferViews[a.bufferView],size=sizes[a.componentType],width=widths[a.type];if(!size||!width||a.sparse||a.count<1)throw Error('Unsupported source overview accessor');
   const sourceStride=v.byteStride||size*width,stride=index?size:Math.ceil(size*width/4)*4,source=view(a.bufferView),offset=a.byteOffset||0,bytes=new Uint8Array(a.count*stride);
   if(offset+(a.count-1)*sourceStride+size*width>source.length)throw Error('Source overview accessor exceeds view');
   for(let i=0;i<a.count;i++)bytes.set(source.subarray(offset+i*sourceStride,offset+i*sourceStride+size*width),i*stride);
   const mode=index?'INDICES':'ATTRIBUTES',encoded=MeshoptEncoder.encodeGltfBuffer(bytes,a.count,stride,mode,1),pad=(-storedBytes)&3;if(pad){parts.push(Buffer.alloc(pad));storedBytes+=pad;}fallbackBytes=(fallbackBytes+3)&~3;
   const vi=bufferViews.length;bufferViews.push({buffer:1,byteOffset:fallbackBytes,byteLength:bytes.byteLength,...(!index?{byteStride:stride}:{}),...(v.target?{target:v.target}:{}),extensions:{KHR_meshopt_compression:{buffer:0,byteOffset:storedBytes,byteLength:encoded.length,byteStride:stride,count:a.count,mode}}});
   parts.push(Buffer.from(encoded));storedBytes+=encoded.length;fallbackBytes+=bytes.length;const copy={...a,bufferView:vi,byteOffset:0};accessors.push(copy);accessorMap.set(old,accessors.length-1);
   // Hash decoded values, excluding per-view padding, to verify every source
   // attribute/index independently of container or compression layout.
   const tight=Buffer.alloc(a.count*size*width);for(let i=0;i<a.count;i++)tight.set(bytes.subarray(i*stride,i*stride+size*width),i*size*width);attributes.push({sourceAccessor:old,outputAccessor:accessors.length-1,type:a.type,componentType:a.componentType,count:a.count,normalized:Boolean(a.normalized),decodedSha256:hash(tight)});
   return accessors.length-1;
  }
  for(const node of nodes){const sourceMesh=doc.meshes[node.mesh],primitives=sourceMesh.primitives.map(primitive=>{if((primitive.mode??4)!==4||primitive.indices===undefined||primitive.targets)throw Error('Unsupported overview primitive');const attrs=Object.fromEntries(Object.entries(primitive.attributes).map(([k,v])=>[k,copyAccessor(v)])),position=doc.accessors[primitive.attributes.POSITION];if(!position.min||!position.max)throw Error('Overview region requires source position bounds');for(let k=0;k<3;k++){bounds.min[k]=Math.min(bounds.min[k],position.min[k]);bounds.max[k]=Math.max(bounds.max[k],position.max[k]);}triangles+=doc.accessors[primitive.indices].count/3;return{...primitive,attributes:attrs,indices:copyAccessor(primitive.indices,true)};});outputNodes.push({...node,mesh:meshes.length});meshes.push({...sourceMesh,primitives});}
  const result={...doc,buffers:[{byteLength:storedBytes},{byteLength:fallbackBytes,extensions:{KHR_meshopt_compression:{fallback:true}}}],bufferViews,accessors,meshes,nodes:outputNodes,scenes:[{nodes:outputNodes.map((_,i)=>i)}],scene:0};
  // Regional files live one level below the original overview. Keep every
  // authored image and its atlas cell coordinates unchanged.
  if(result.images)result.images=result.images.map(i=>i.uri?{...i,uri:'../'+i.uri}:i);
  result.extensionsUsed=[...new Set([...(doc.extensionsUsed||[]),'KHR_meshopt_compression'])];result.extensionsRequired=[...new Set([...(doc.extensionsRequired||[]),'KHR_meshopt_compression'])];
  const json=Buffer.from(JSON.stringify(result)),jp=(-json.length)&3,bp=(-storedBytes)&3,jsonBytes=Buffer.concat([json,Buffer.alloc(jp,32)]),data=Buffer.concat([...parts,Buffer.alloc(bp)]),header=Buffer.alloc(20),bin=Buffer.alloc(8);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+jsonBytes.length+data.length,8);header.writeUInt32LE(jsonBytes.length,12);header.writeUInt32LE(0x4e4f534a,16);bin.writeUInt32LE(data.length);bin.writeUInt32LE(0x004e4942,4);const bytes=Buffer.concat([header,jsonBytes,bin,data]);
  const record={id,bytes:bytes.length,gpuBytes:fallbackBytes,triangles,bounds,sourceAttributeHashes:attributes,sha256:hash(bytes)};await write(id,bytes,record);records.push(record);
 }
 return{sourceSha256:hash(raw),sourceDecodedBufferBytes:doc.buffers.reduce((s,b)=>s+Number(b.extensions?.KHR_meshopt_compression?.fallback?b.byteLength:0),0),sourceGeometryUnchanged:true,records};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=path.resolve(process.argv[2]||'public/maps/liberty-city'),m=JSON.parse(await fs.readFile(path.join(root,'manifest.json'))),out=path.resolve(process.argv[3]||'work/regional-overview');await fs.mkdir(out,{recursive:true});
 const sourceURL=process.argv.find(v=>v.startsWith('--source-url='))?.slice('--source-url='.length)||m.overview?.url;if(!sourceURL)throw Error('Provide --source-url for the archived monolithic overview when the current map uses regional streaming');
 const report=await splitLibertyOverview(await fs.readFile(path.join(root,sourceURL)),{allowedIds:new Set(m.tiles.map(t=>t.id)),write:async(id,bytes)=>fs.writeFile(path.join(out,id+'.glb'),bytes)});
 await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({regions:report.records.length,sourceDecodedBufferBytes:report.sourceDecodedBufferBytes,largestRegionDecodedBytes:Math.max(...report.records.map(r=>r.gpuBytes)),totalBytes:report.records.reduce((s,r)=>s+r.bytes,0),sourceGeometryUnchanged:true}));
}
