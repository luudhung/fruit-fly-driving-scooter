import * as THREE from 'three';
import {MeshBVH} from 'three-mesh-bvh';
/** Validate the geometry fingerprint before installing offline collision data. */
export async function installLibertyGroundBVH(geometry:THREE.BufferGeometry,source:ArrayBuffer,buffer:ArrayBuffer){
 if(buffer.byteLength<64)throw Error('Invalid Liberty ground collision header');const d=new DataView(buffer);
 const roots=d.getUint32(16,true),width=d.getUint32(20,true),count=d.getUint32(24,true);
 if(d.getUint32(0,true)!==0x5642434c||d.getUint32(4,true)!==1||d.getUint32(8,true)!==geometry.getAttribute('position').count||d.getUint32(12,true)!==geometry.index?.count||!roots||roots>16||![2,4].includes(width)||count!==geometry.index.count/3||buffer.byteLength<64+roots*4)throw Error('Invalid Liberty ground collision layout');
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',source));if(digest.some((v,i)=>v!==d.getUint8(32+i)))throw Error('Liberty collision fingerprint mismatch');
 const data:ArrayBuffer[]=[];let offset=64+roots*4;
 for(let i=0;i<roots;i++){const length=d.getUint32(64+i*4,true);if(!length||length%32||offset+length>buffer.byteLength)throw Error('Invalid Liberty collision root');data.push(buffer.slice(offset,offset+length));offset+=length;}
 if(offset+count*width!==buffer.byteLength)throw Error('Invalid Liberty collision buffer size');
 const raw=buffer.slice(offset),indirect=width===2?new Uint16Array(raw):new Uint32Array(raw);
 const serialized={version:d.getUint32(28,true),roots:data,index:geometry.index.array as Uint32Array,indirectBuffer:indirect};
 geometry.boundsTree=MeshBVH.deserialize(serialized,geometry,{setIndex:false});
 geometry.boundingBox=geometry.boundsTree.getBoundingBox(new THREE.Box3());
}
