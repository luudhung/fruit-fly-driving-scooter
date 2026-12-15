/** Decode static source surfaces for the procedural compiler. No images/renderer required. */
import {MeshoptDecoder} from 'meshoptimizer';
import {Matrix4,Vector3,Quaternion,Matrix3} from 'three';
import {decodeLibertyCompactAssetNode} from './liberty-compact-assets.mjs';
const types={5120:['getInt8',1,127],5121:['getUint8',1,255],5122:['getInt16',2,32767],5123:['getUint16',2,65535],5125:['getUint32',4,4294967295],5126:['getFloat32',4,1]};
const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
export async function decodeSourceSurfaces(input){
 await MeshoptDecoder.ready;
 const raw=decodeLibertyCompactAssetNode(input,{maxDecodedBytes:128*1024*1024,maxStoredBytes:128*1024*1024});
 if(raw.length<28||raw.readUInt32LE(0)!==0x46546c67||raw.readUInt32LE(4)!==2||raw.readUInt32LE(8)!==raw.length)throw Error('Invalid source GLB');
 let json,binary;
 for(let at=12;at<raw.length;){const size=raw.readUInt32LE(at),kind=raw.readUInt32LE(at+4);if(at+8+size>raw.length)throw Error('Truncated GLB chunk');const data=raw.subarray(at+8,at+8+size);if(kind===0x4e4f534a)json=JSON.parse(data);else if(kind===0x004e4942)binary=data;at+=8+size;}
 if(!json||!binary||json.animations?.length||json.skins?.length)throw Error('Expected a static embedded source scene');
 const views=new Map(),accessors=new Map();
 const rawAccessors=new Map();
 function view(index){
  if(views.has(index))return views.get(index);
  const v=json.bufferViews[index],e=v.extensions?.KHR_meshopt_compression??v.extensions?.EXT_meshopt_compression;let bytes;
  if(e){bytes=new Uint8Array(e.count*e.byteStride);MeshoptDecoder.decodeGltfBuffer(bytes,e.count,e.byteStride,binary.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter??'NONE');}
  else {if(v.buffer!==0)throw Error('External source buffer');bytes=binary.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);}
  if(bytes.byteLength!==v.byteLength)throw Error('Source view length mismatch');views.set(index,bytes);return bytes;
 }
 function accessor(index){
  if(accessors.has(index))return accessors.get(index);
  const a=json.accessors[index],v=json.bufferViews[a.bufferView];if(a.sparse)throw Error('Sparse source accessor not supported');
  const [get,size,max]=types[a.componentType]??[],width=widths[a.type];if(!size||!width)throw Error('Unknown source accessor');
  const bytes=view(a.bufferView),d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),stride=v.byteStride||size*width,offset=a.byteOffset||0,out=new Float64Array(a.count*width);
  if(offset+(a.count-1)*stride+size*width>bytes.length)throw Error('Source accessor exceeds view');
  for(let i=0;i<a.count;i++)for(let j=0;j<width;j++){const n=d[get](offset+i*stride+j*size,true);out[i*width+j]=a.normalized?Math.max(-1,n/max):n;}
  accessors.set(index,out);return out;
 }
 function rawAccessor(index){
  if(rawAccessors.has(index))return rawAccessors.get(index);const a=json.accessors[index],v=json.bufferViews[a.bufferView],bytes=view(a.bufferView),[get,size]=types[a.componentType],width=widths[a.type],Types={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},data=new Types[a.componentType](a.count*width),d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),stride=v.byteStride||size*width;
  for(let i=0;i<a.count;i++)for(let k=0;k<width;k++)data[i*width+k]=d[get]((a.byteOffset||0)+i*stride+k*size,true);const result={data,width,componentType:a.componentType,normalized:Boolean(a.normalized)};rawAccessors.set(index,result);return result;
 }
 function* surfaces(){
  const stack=(json.scenes?.[json.scene??0]?.nodes??[]).map(index=>({index,parent:new Matrix4()}));
  while(stack.length){const {index,parent}=stack.pop(),node=json.nodes[index];
   const local=node.matrix?new Matrix4().fromArray(node.matrix):new Matrix4().compose(new Vector3().fromArray(node.translation??[0,0,0]),new Quaternion().fromArray(node.rotation??[0,0,0,1]),new Vector3().fromArray(node.scale??[1,1,1]));
   const matrix=parent.clone().multiply(local),m=matrix.elements,normalMatrix=new Matrix3().getNormalMatrix(matrix);
   for(const child of node.children??[])stack.push({index:child,parent:matrix});
   if(node.mesh===undefined)continue;
   for(const [primitiveIndex,primitive]of json.meshes[node.mesh].primitives.entries()){
    if((primitive.mode??4)!==4)throw Error('Non-triangle source surface');
    const attr=primitive.attributes,p=accessor(attr.POSITION),positions=new Float32Array(p.length),normal=attr.NORMAL===undefined?null:accessor(attr.NORMAL),normals=normal?new Float32Array(normal.length):null;
    for(let i=0;i<p.length;i+=3){const x=p[i],y=p[i+1],z=p[i+2];positions[i]=m[0]*x+m[4]*y+m[8]*z+m[12];positions[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13];positions[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14];if(normals){const n=new Vector3(normal[i],normal[i+1],normal[i+2]).applyMatrix3(normalMatrix).normalize();normals.set(n.toArray(),i);}}
    const indices=primitive.indices===undefined?Uint32Array.from({length:p.length/3},(_,i)=>i):Uint32Array.from(accessor(primitive.indices));
    if(matrix.determinant()<0)for(let i=0;i<indices.length;i+=3){const b=indices[i+1];indices[i+1]=indices[i+2];indices[i+2]=b;}
    const material=json.materials?.[primitive.material]??{},texture=json.textures?.[material.pbrMetallicRoughness?.baseColorTexture?.index],image=json.images?.[texture?.extensions?.KHR_texture_basisu?.source??texture?.extensions?.EXT_texture_webp?.source??texture?.source];
    yield{name:node.name??'node:'+index,nodeIndex:index,meshIndex:node.mesh,primitiveIndex,materialIndex:primitive.material,material,texture:image?.uri??null,positions,normals,indices,localMatrix:matrix.toArray(),mirrored:matrix.determinant()<0,attributeIdentity:JSON.stringify(attr),rawAttributes:()=>Object.fromEntries(Object.entries(attr).map(([key,index])=>[key,rawAccessor(index)])),uv:attr.TEXCOORD_0===undefined?null:Float32Array.from(accessor(attr.TEXCOORD_0)),cells:attr.COLOR_0===undefined?null:accessor(attr.COLOR_0),cellWidth:attr.COLOR_0===undefined?0:widths[json.accessors[attr.COLOR_0].type]};
   }
  }
 }
 return{json,surfaces};
}
