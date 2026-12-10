import * as THREE from 'three';
import type {MetroPoint} from './liberty-city-services.ts';
export type LibertyBridgeWalk={id:string;name:string;width:number;points:MetroPoint[]};

/** A single opaque, untextured promenade at its authored elevation. */
export function createLibertyBridgeWalk(walk:LibertyBridgeWalk){
 if(walk.points.length<2||!(walk.width>0&&walk.width<15)||walk.points.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw Error('Invalid bridge promenade');
 const positions:number[]=[],indices:number[]=[];
 walk.points.forEach((p,i)=>{const a=walk.points[Math.max(0,i-1)],b=walk.points[Math.min(walk.points.length-1,i+1)],length=Math.hypot(b.x-a.x,b.z-a.z)||1,dx=-(b.z-a.z)/length*walk.width/2,dz=(b.x-a.x)/length*walk.width/2;positions.push(p.x-dx,p.y,p.z-dz,p.x+dx,p.y,p.z+dz);if(i){const n=i*2;indices.push(n-2,n,n-1,n-1,n,n+1);}});
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new THREE.MeshLambertMaterial({color:0xaaa69a,side:THREE.DoubleSide});material.userData.libertyStreet=true;material.userData.libertyStreetRole='walk';
 const root=new THREE.Group();root.name='Code bridge promenade '+walk.id;
 root.add(new THREE.Mesh(geometry,material));
 const collider=new THREE.Mesh(geometry,material);collider.visible=false;collider.name='collision:bridge-promenade';collider.userData.libertyCollision=true;collider.userData.libertyPavement=true;root.add(collider);return root;
}
