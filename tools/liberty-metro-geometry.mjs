import fs from 'node:fs/promises';import path from 'node:path';
import * as THREE from 'three';import {MeshBVH} from 'three-mesh-bvh';
import {readGLB} from './simplify-liberty-scenic.mjs';
/** Offline geometry oracle uses the complete visible city, including buildings
 * missing from facility/entrance aliases. It is never downloaded by the game. */
export async function createMetroGeometryOracle(directory){
 const assets=[];
 for(const name of (await fs.readdir(path.join(directory,'tiles'))).filter(n=>n.endsWith('.compact.glb'))){
  const {doc,binary}=readGLB(await fs.readFile(path.join(directory,'tiles',name))),positions=[],indices=[];
  for(const primitive of doc.meshes[0].primitives){
   const a=doc.accessors[primitive.attributes.POSITION],v=doc.bufferViews[a.bufferView],p=new Float32Array(binary.buffer,binary.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*3),base=positions.length/3;
   for(const value of p)positions.push(value);
   const b=doc.accessors[primitive.indices],iv=doc.bufferViews[b.bufferView],Type=b.componentType===5125?Uint32Array:Uint16Array,ix=new Type(binary.buffer,binary.byteOffset+(iv.byteOffset||0)+(b.byteOffset||0),b.count);for(const value of ix)indices.push(value+base);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeBoundingBox();if(!indices.length)continue;
  assets.push({box:g.boundingBox.clone(),tree:new MeshBVH(g,{indirect:true,targetLeafSize:12})});
 }
 const bins=new Map(),size=256;for(const a of assets)for(let x=Math.floor(a.box.min.x/size);x<=Math.floor(a.box.max.x/size);x++)for(let z=Math.floor(a.box.min.z/size);z<=Math.floor(a.box.max.z/size);z++){const key=x+','+z,list=bins.get(key)||[];list.push(a);bins.set(key,list);}
 let queries=0;
 function intersects(box,testTriangle=t=>t.intersectsBox(box)){queries++;const seen=new Set();for(let x=Math.floor(box.min.x/size);x<=Math.floor(box.max.x/size);x++)for(let z=Math.floor(box.min.z/size);z<=Math.floor(box.max.z/size);z++)for(const a of bins.get(x+','+z)||[]){if(seen.has(a)||!a.box.intersectsBox(box))continue;seen.add(a);if(a.tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:testTriangle}))return true;}return false;}
 function corridorClear(x,z,height,padding=9){return !intersects(new THREE.Box3(new THREE.Vector3(x-padding,height-1.3,z-padding),new THREE.Vector3(x+padding,height+3.1,z+padding)));}
 function intersectsTrain(p){
  const transform=new THREE.Matrix4().makeRotationY(p.heading);transform.setPosition(p.x,p.y+1.475,p.z);const inverse=transform.clone().invert(),local=new THREE.Box3(new THREE.Vector3(-1.55,-1.125,-3.8),new THREE.Vector3(1.55,1.125,3.8)),world=local.clone().applyMatrix4(transform),triangle=new THREE.Triangle();
  return intersects(world,t=>{triangle.a.copy(t.a).applyMatrix4(inverse);triangle.b.copy(t.b).applyMatrix4(inverse);triangle.c.copy(t.c).applyMatrix4(inverse);return local.intersectsTriangle(triangle);});
 }
 return{intersects,intersectsTrain,corridorClear,get stats(){return{tiles:assets.length,queries};}};
}
