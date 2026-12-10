import * as THREE from'three';
export function installLibertyDrivingMask(root:THREE.Object3D,buffer:ArrayBuffer){
 const d=new DataView(buffer);if(buffer.byteLength<16||d.getUint32(0,true)!==0x4d44434c||d.getUint32(4,true)!==1||d.getUint32(12,true)!==Math.ceil(d.getUint32(8,true)/8)||buffer.byteLength!==16+d.getUint32(12,true))throw Error('Invalid driving floor mask');const mask=new Uint8Array(buffer,16);root.traverse(o=>{if(o instanceof THREE.Mesh&&o.userData.libertyPavement){if((o.geometry.index?.count||0)/3!==d.getUint32(8,true))throw Error('Driving floor mask geometry mismatch');o.userData.libertyDrivingMask=mask;}});
}
