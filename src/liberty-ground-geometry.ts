import {BufferGeometry,BufferAttribute} from 'three';
/** Decode collision/routing inputs without constructing rendering chunks,
 * normals, materials or textures. Views retain the original immutable bytes. */
export function readLibertyGroundGeometry(buffer:ArrayBuffer){
 const data=new DataView(buffer);
 if(buffer.byteLength<20||data.getUint32(0,true)!==0x4452434c||data.getUint32(4,true)!==1)throw Error('Invalid Liberty procedural roads');
 const vertices=data.getUint32(8,true),count=data.getUint32(12,true),roadCount=data.getUint32(16,true);
 if(vertices>2000000||count>6000000||count%3||roadCount%3||roadCount>count||buffer.byteLength!==20+vertices*12+count*4)throw Error('Invalid Liberty road buffers');
 const positions=new Float32Array(buffer,20,vertices*3),indices=new Uint32Array(buffer,20+vertices*12,count);
 if(!positions.every(Number.isFinite)||!indices.every(i=>i<vertices))throw Error('Invalid Liberty road coordinates');
 const geometry=new BufferGeometry();geometry.setAttribute('position',new BufferAttribute(positions,3));geometry.setIndex(new BufferAttribute(indices,1));return{geometry,roadCount};
}
