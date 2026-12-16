import * as THREE from'three';
export function installLibertyDrivingMask(root:THREE.Object3D,buffer:ArrayBuffer){
 const d=new DataView(buffer);if(buffer.byteLength<16||d.getUint32(0,true)!==0x4d44434c||d.getUint32(4,true)!==1||d.getUint32(12,true)!==Math.ceil(d.getUint32(8,true)/8)||buffer.byteLength!==16+d.getUint32(12,true))throw Error('Invalid driving floor mask');const mask=new Uint8Array(buffer,16);root.traverse(o=>{if(o instanceof THREE.Mesh&&o.userData.libertyPavement){if((o.geometry.index?.count||0)/3!==d.getUint32(8,true))throw Error('Driving floor mask geometry mismatch');o.userData.libertyDrivingMask=mask;}});
}

/** Only original source tunnel floors gain dry support below the sea surface. */
export function installLibertyDryMask(root:THREE.Object3D,buffer:ArrayBuffer){
 const d=new DataView(buffer);if(buffer.byteLength<16||d.getUint32(0,true)!==0x4d44434c||d.getUint32(4,true)!==1||d.getUint32(12,true)!==Math.ceil(d.getUint32(8,true)/8)||buffer.byteLength!==16+d.getUint32(12,true))throw Error('Invalid dry floor mask');const mask=new Uint8Array(buffer,16);root.traverse(o=>{if(o instanceof THREE.Mesh&&o.userData.libertyPavement){if((o.geometry.index?.count||0)/3!==d.getUint32(8,true))throw Error('Dry floor mask geometry mismatch');o.userData.libertyDryMask=mask;const p=o.geometry.getAttribute('position'),index=o.geometry.index!;let minimum=Infinity;for(let face=0;face<index.count/3;face++)if(mask[face>>>3]&(1<<(face&7)))for(let k=0;k<3;k++)minimum=Math.min(minimum,p.getY(index.getX(face*3+k)));if(Number.isFinite(minimum))root.userData.libertyMinimumNativeFloor=minimum;}});
}
