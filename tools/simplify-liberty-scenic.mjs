#!/usr/bin/env node
import fs from 'node:fs/promises';
import {MeshoptSimplifier} from 'meshoptimizer';

export function readGLB(raw){const length=raw.readUInt32LE(12);return{doc:JSON.parse(raw.subarray(20,20+length).toString()),binary:raw.subarray(28+length)};}
export async function simplifyScenic(input,output,{ratio=.008,error=1,minTriangles=48,mapping=null}={}){
 await MeshoptSimplifier.ready;const {doc,binary}=readGLB(await fs.readFile(input));
 const read=index=>{const a=doc.accessors[index],v=doc.bufferViews[a.bufferView],size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],types={5120:[Int8Array,127],5121:[Uint8Array,255],5122:[Int16Array,32767],5123:[Uint16Array,65535],5125:[Uint32Array,4294967295],5126:[Float32Array,1]},[Type,max]=types[a.componentType],stride=(v.byteStride||size*Type.BYTES_PER_ELEMENT)/Type.BYTES_PER_ELEMENT,offset=binary.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),raw=new Type(binary.buffer,offset,(a.count-1)*stride+size),result=new Float32Array(a.count*size);for(let i=0;i<a.count;i++)for(let j=0;j<size;j++)result[i*size+j]=a.normalized?Math.max(-1,raw[i*stride+j]/max):raw[i*stride+j];return result;};
 const parents=new Map();doc.nodes.forEach((n,i)=>n.children?.forEach(c=>parents.set(c,i)));const world=index=>{const n=doc.nodes[index],parent=parents.has(index)?world(parents.get(index)):{s:[1,1,1],t:[0,0,0]},s=n.scale||[1,1,1],t=n.translation||[0,0,0];if(n.rotation&&n.rotation.some((v,i)=>Math.abs(v-(i===3?1:0))>1e-6)||n.matrix)throw Error('Unexpected rotating source node');return{s:s.map((v,i)=>v*parent.s[i]),t:t.map((v,i)=>v*parent.s[i]+parent.t[i])};};
 const chunks=[],views=[],accessors=[];let bytes=0,sourceTriangles=0,triangles=0,objects=0;const groups=new Map();
 const add=(array,type,componentType=5126)=>{
  const pad=(-bytes)&3;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}
  const view=views.length;views.push({buffer:0,byteOffset:bytes,byteLength:array.byteLength});chunks.push(Buffer.from(array.buffer,array.byteOffset,array.byteLength));bytes+=array.byteLength;
  const size={SCALAR:1,VEC2:2,VEC3:3}[type],a={bufferView:view,componentType,type,count:array.length/size};
  if(type==='VEC3'&&componentType===5126){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<array.length;i++) {a.min[i%3]=Math.min(a.min[i%3],array[i]);a.max[i%3]=Math.max(a.max[i%3],array[i]);}}
  accessors.push(a);return accessors.length-1;
 };
 let keptComponents=0;
 for(const [nodeIndex,node] of doc.nodes.entries()){if(node.mesh===undefined)continue;objects++;const transform=world(nodeIndex);
  for(const primitive of doc.meshes[node.mesh].primitives){
   const a=primitive.attributes,p=read(a.POSITION),uv=read(a.TEXCOORD_0),rawColor=read(a.COLOR_0),stride=doc.accessors[a.COLOR_0].type==='VEC4'?4:3,c=new Float32Array(p.length),n=read(a.NORMAL),position=[],attributes=[],normals=[],colors=[],indices=[],weld=new Map(),cutouts=[],pages=[];const sourceIndices=primitive.indices===undefined?Array.from({length:p.length/3},(_,i)=>i):read(primitive.indices);sourceTriangles+=sourceIndices.length/3;
   for(let i=0;i<p.length;i++)p[i]=p[i]*transform.s[i%3]+transform.t[i%3];for(let i=0;i<p.length/3;i++)c.set(rawColor.subarray(i*stride,i*stride+3),i*3);
   const materialMap=mapping?.materials[primitive.material];
   if(mapping)for(let i=0;i<p.length/3;i++){const x=Math.floor(c[i*3]*materialMap.width/64),y=Math.floor(c[i*3+1]*materialMap.width/64),slot=materialMap.slots[x+','+y];if(!slot)throw Error('Missing atlas slot');c.set(slot.color,i*3);cutouts[i]=slot.cutout;pages[i]=slot.page;}
   const weldedCutouts=[],weldedPages=[];
   for(const i of sourceIndices){
    const key=[...p.subarray(i*3,i*3+3)].map(v=>Math.round(v*1000)).join(',')+'|'+[...uv.subarray(i*2,i*2+2)].map(v=>Math.round(v*10000)).join(',')+'|'+[...c.subarray(i*3,i*3+3)].join(',')+'|'+(pages[i]??0);
    let index=weld.get(key);if(index===undefined){index=position.length/3;weld.set(key,index);position.push(...p.subarray(i*3,i*3+3));attributes.push(...uv.subarray(i*2,i*2+2),...n.subarray(i*3,i*3+3));normals.push(...n.subarray(i*3,i*3+3));colors.push(...c.subarray(i*3,i*3+3));weldedCutouts.push(Boolean(cutouts[i]));weldedPages.push(pages[i]??0);}indices.push(index);
   }
   if(mapping){
    const parent=Int32Array.from({length:position.length/3},(_,i)=>i),root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;},join=(a,b)=>{a=root(a);b=root(b);if(a!==b)parent[b]=a;},same=new Map();
    for(let i=0;i<parent.length;i++){const k=position.slice(i*3,i*3+3).map(v=>Math.round(v*100)).join(',');if(same.has(k))join(i,same.get(k));else same.set(k,i);}
    for(let i=0;i<indices.length;i+=3){join(indices[i],indices[i+1]);join(indices[i+1],indices[i+2]);}
    const components=new Map();for(let i=0;i<parent.length;i++){const id=root(i);let b=components.get(id);if(!b){b={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],opaque:false};components.set(id,b);}for(let k=0;k<3;k++){b.min[k]=Math.min(b.min[k],position[i*3+k]);b.max[k]=Math.max(b.max[k],position[i*3+k]);}b.opaque||=!weldedCutouts[i];}
    const allowed=new Set();for(const [id,b]of components){const h=b.max[1]-b.min[1],w=Math.max(b.max[0]-b.min[0],b.max[2]-b.min[2]);const inside=mapping.buildings.some(v=>b.min[0]>=v.min[0]-3&&b.max[0]<=v.max[0]+3&&b.min[2]>=v.min[2]-3&&b.max[2]<=v.max[2]+3&&b.max[1]>=v.min[1]+3);if((h>2.5&&w>4||inside&&(h>6&&w>.35||h<=2.5&&w>4))&&(b.opaque||w>12||h>25)){allowed.add(id);keptComponents++;}}
    const kept=[];for(let i=0;i<indices.length;i+=3)if(allowed.has(root(indices[i])))kept.push(indices[i],indices[i+1],indices[i+2]);indices.length=0;for(const index of kept)indices.push(index);
   }
   const seams=new Map(),locks=new Uint8Array(position.length/3);
   for(let i=0;i<position.length/3;i++){
    const k=position.slice(i*3,i*3+3).map(v=>Math.round(v*1000)).join(','),slot=colors.slice(i*3,i*3+3).join(',')+'|'+weldedPages[i];
    const previous=seams.get(k);if(!previous)seams.set(k,{slot,indices:[i]});else {previous.indices.push(i);if(previous.slot!==slot){previous.mixed=true;for(const index of previous.indices)locks[index]=2;}else if(previous.mixed)locks[i]=2;}
   }
   const target=Math.max(Math.min(indices.length,minTriangles*3),Math.floor(indices.length*ratio/3)*3);
   const reduced=indices.length>target?MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(indices),Float32Array.from(position),3,Float32Array.from(attributes),5,[.005,.005,.05,.05,.05],locks,target,error,['ErrorAbsolute','Sparse','Permissive'])[0]:indices;
   for(let j=0;j<reduced.length;j+=3){const page=mapping?weldedPages[reduced[j]]:primitive.material;let group=groups.get(page);if(!group){group={p:[],uv:[],n:[],c:[],index:[],remap:new Map()};groups.set(page,group);}for(let k=0;k<3;k++){const old=reduced[j+k],key=nodeIndex+':'+primitive.material+':'+old;let index=group.remap.get(key);if(index===undefined){index=group.p.length/3;group.remap.set(key,index);group.p.push(...position.slice(old*3,old*3+3));group.n.push(...normals.slice(old*3,old*3+3));group.c.push(...colors.slice(old*3,old*3+3));group.uv.push(...attributes.slice(old*5,old*5+2));}group.index.push(index);}}triangles+=reduced.length/3;
  }
 }
 const primitives=[];for(const [material,g] of groups)if(g.index.length)primitives.push({attributes:{POSITION:add(Float32Array.from(g.p),'VEC3'),NORMAL:add(Float32Array.from(g.n),'VEC3'),TEXCOORD_0:add(Float32Array.from(g.uv),'VEC2'),COLOR_0:add(Float32Array.from(g.c),'VEC3')},indices:add(Uint32Array.from(g.index),'SCALAR',5125),material,mode:4});
 const result={...doc,bufferViews:views,accessors,buffers:[{byteLength:bytes}],meshes:[{primitives}],nodes:[{name:mapping?.tile??doc.asset.extras?.tile??'tile',mesh:0}],scenes:[{nodes:[0]}],scene:0};
 if(mapping){result.images=Array.from({length:mapping.pages},(_,i)=>({uri:'../textures/scenic-complete-'+i+'.webp'}));result.textures=result.images.map((_,i)=>({sampler:0,extensions:{EXT_texture_webp:{source:i}}}));result.materials=result.images.map((_,i)=>({name:'scenic-complete-'+i,doubleSided:true,alphaMode:'MASK',alphaCutoff:.5,extras:{libertyAtlas:true},pbrMetallicRoughness:{baseColorTexture:{index:i},metallicFactor:0,roughnessFactor:1}}));result.extensionsUsed=['EXT_texture_webp'];result.extensionsRequired=['EXT_texture_webp'];}
 let json=Buffer.from(JSON.stringify(result));json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);let data=Buffer.concat(chunks);data=Buffer.concat([data,Buffer.alloc((-data.length)&3)]);
 const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+data.length,8);header.writeUInt32LE(json.length,12);header.write('JSON',16);const bin=Buffer.alloc(8);bin.writeUInt32LE(data.length);bin.write('BIN\0',4);await fs.writeFile(output,Buffer.concat([header,json,bin,data]));return{sourceTriangles,triangles,objects,keptComponents};
}
if(process.argv[1]?.endsWith('simplify-liberty-scenic.mjs'))console.log(JSON.stringify(await simplifyScenic(process.argv[2],process.argv[3],process.argv[4]?{ratio:.02,error:.15,minTriangles:12,mapping:JSON.parse(await fs.readFile(process.argv[4]))}:{})));
