import {MeshoptEncoder} from 'meshoptimizer';
import {Color,SRGBColorSpace} from 'three';
/** A source tile rebuilt as retained art plus actual texture-free code faces.
 * Every retained vertex/UV/index is copied; code groups are batched in one draw.
 * Compression is lossless. No gltfpack quantization or LOD error is introduced. */
export async function encodeLibertyCodeSurfaceTile(source,rows,{id='tile'}={}){
 await MeshoptEncoder.ready;
 const views=[],accessors=[],parts=[],meshes=[],nodes=[],materials=structuredClone(source.materials||[]);let bytes=0,fallback=0,retainedTriangles=0,codeTriangles=0;
 function add(array,width,type,index=false,normalized=false){
  const count=array.length/width,size=array.BYTES_PER_ELEMENT,stride=index?size:Math.ceil(width*size/4)*4;
  if(!Number.isInteger(count)||count<1)throw Error('Empty or invalid code surface accessor');
  const tight=new Uint8Array(array.buffer,array.byteOffset,array.byteLength),raw=new Uint8Array(count*stride);for(let i=0;i<count;i++)raw.set(tight.subarray(i*width*size,(i+1)*width*size),i*stride);
  const mode=index?'TRIANGLES':'ATTRIBUTES',encoded=MeshoptEncoder.encodeGltfBuffer(raw,count,stride,mode,1),pad=(-bytes)&3;if(pad){parts.push(Buffer.alloc(pad));bytes+=pad;}fallback=(fallback+3)&~3;
  const vi=views.length;views.push({buffer:1,byteOffset:fallback,byteLength:raw.length,...(!index?{byteStride:stride}:{}),target:index?34963:34962,extensions:{KHR_meshopt_compression:{buffer:0,byteOffset:bytes,byteLength:encoded.length,byteStride:stride,count,mode}}});parts.push(Buffer.from(encoded));bytes+=encoded.length;fallback+=raw.length;
  const a={bufferView:vi,componentType:type,type:width===1?'SCALAR':'VEC'+width,count,...(normalized?{normalized:true}:{})};
  if(width===3){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<array.length;i++){const k=i%3;a.min[k]=Math.min(a.min[k],array[i]);a.max[k]=Math.max(a.max[k],array[i]);}}
  accessors.push(a);return accessors.length-1;
 }
 const cp=[],cn=[],cc=[],ci=[],shared=new Map();
 for(const{surface:s,compiled:r}of rows)if(s.rawAttributes&&r.retainedIndices.length){const key=s.attributeIdentity;let g=shared.get(key);if(!g){g={surface:s,ids:[],remap:new Map(),attributes:null};shared.set(key,g);}for(const i of r.retainedIndices)if(!g.remap.has(i)){g.remap.set(i,g.ids.length);g.ids.push(i);}}
 for(const{surface:s,compiled:r}of rows){
  if(r.retainedIndices.length){
   const group=s.rawAttributes?shared.get(s.attributeIdentity):null,ids=group?.ids||[],remap=group?.remap||new Map(),indices=Uint32Array.from(r.retainedIndices,i=>{let v=remap.get(i);if(v===undefined){v=ids.length;ids.push(i);remap.set(i,v);}return v;});
   const pick=(a,w)=>{const out=new a.constructor(ids.length*w);for(let i=0;i<ids.length;i++)for(let k=0;k<w;k++)out[i*w+k]=a[ids[i]*w+k];return out;};
   let attributes;
   if(s.rawAttributes){if(!group.attributes)group.attributes=Object.fromEntries(Object.entries(s.rawAttributes()).map(([key,a])=>[key,add(pick(a.data,a.width),a.width,a.componentType,false,a.normalized)]));attributes=group.attributes;if(s.mirrored)for(let i=0;i<indices.length;i+=3){const b=indices[i+1];indices[i+1]=indices[i+2];indices[i+2]=b;}}
   else{attributes={POSITION:add(pick(s.positions,3),3,5126)};if(s.normals)attributes.NORMAL=add(pick(s.normals,3),3,5126);if(s.uv)attributes.TEXCOORD_0=add(pick(s.uv,2),2,5126);if(s.cells)attributes.COLOR_0=add(pick(s.cells,s.cellWidth),s.cellWidth,5126);}
   const primitive={attributes,indices:add(indices,1,5125,true),material:s.materialIndex,mode:4};nodes.push({name:'retained-source:'+s.name,mesh:meshes.length,...(s.rawAttributes?{matrix:s.localMatrix}:{})});meshes.push({primitives:[primitive]});retainedTriangles+=indices.length/3;
  }
  for(const g of r.groups){
   const base=cp.length/3,color=new Color().setRGB(...g.style.srgb.map(v=>v/255),SRGBColorSpace),style=g.style.kind==='brick'?1:g.style.kind==='masonry'?2:3;
   for(const v of g.positions)cp.push(v);for(const v of g.normals)cn.push(v);for(let i=0;i<g.positions.length/3;i++)cc.push(style,Math.round(color.r*255),Math.round(color.g*255),Math.round(color.b*255));for(const i of g.indices)ci.push(base+i);codeTriangles+=g.indices.length/3;
  }
 }
 if(ci.length){const material=materials.length;materials.push({name:'Liberty code facade',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.88},extras:{libertyCodeFacade:true}});nodes.push({name:'code-facades:'+id,mesh:meshes.length});meshes.push({primitives:[{attributes:{POSITION:add(Float32Array.from(cp),3,5126),NORMAL:add(Float32Array.from(cn),3,5126),_LIBERTY_FACADE_CODE:add(Uint8Array.from(cc),4,5121)},indices:add(Uint32Array.from(ci),1,5125,true),material,mode:4}]});}
 if(!meshes.length)throw Error('Code tile lost every original primitive');
 const children=nodes.map((_,i)=>i),root=nodes.length;nodes.push({name:'tile:'+id,children,extras:{libertyTileId:id,libertySourceCodeTile:true}});
 const json={asset:{version:'2.0',generator:'Liberty source-to-code compiler v1'},buffers:[{byteLength:bytes},{byteLength:fallback,extensions:{KHR_meshopt_compression:{fallback:true}}}],bufferViews:views,accessors,materials,textures:source.textures,images:source.images,samplers:source.samplers,extensionsUsed:[...new Set([...(source.extensionsUsed||[]),'KHR_meshopt_compression'])],extensionsRequired:[...new Set([...(source.extensionsRequired||[]),'KHR_meshopt_compression'])],meshes,nodes,scenes:[{nodes:[root]}],scene:0};
 // Match source-relative image locations: caller writes beside the source tile.
 const raw=Buffer.from(JSON.stringify(json)),j=Buffer.concat([raw,Buffer.alloc((-raw.length)&3,32)]),bin=Buffer.concat([...parts,Buffer.alloc((-bytes)&3)]),head=Buffer.alloc(20),bh=Buffer.alloc(8);head.writeUInt32LE(0x46546c67);head.writeUInt32LE(2,4);head.writeUInt32LE(28+j.length+bin.length,8);head.writeUInt32LE(j.length,12);head.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);
 return{bytes:Buffer.concat([head,j,bh,bin]),stats:{retainedTriangles,codeTriangles,codeDraws:ci.length?1:0,totalTriangles:retainedTriangles+codeTriangles,decodedGeometryBytes:fallback,codeTextures:0}};
}
