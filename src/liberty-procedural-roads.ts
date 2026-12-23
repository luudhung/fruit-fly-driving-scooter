import * as THREE from 'three';
import {buildLibertyGroundDrawing,type LibertyGroundDrawing} from './liberty-ground-drawing.ts';
import {readLibertyGroundGeometry} from './liberty-ground-geometry.ts';
import {createLibertyGrassTexture,applyLibertyGrass} from './liberty-grass-material.ts';
export class LibertyGround extends THREE.Group{
 readonly groundGeometry:THREE.BufferGeometry;
 constructor(groundGeometry:THREE.BufferGeometry){super();this.groundGeometry=groundGeometry;}
}
/** Source-shaped streets assembled by code, with no downloaded road materials.
 * Separate source heights retain underpasses, flyovers, ramps and sidewalks. */
export function createLibertyRoads(buffer:ArrayBuffer,colors:{road?:number;walk?:number;greenery?:boolean}={},prepared?:LibertyGroundDrawing){
 const drawing=prepared??buildLibertyGroundDrawing(buffer),{geometry,roadCount}=readLibertyGroundGeometry(buffer);
 geometry.setAttribute('normal',new THREE.BufferAttribute(drawing.normal,3));const count=geometry.index!.count;
 geometry.addGroup(0,roadCount,0);geometry.addGroup(roadCount,count-roadCount,1);
 const materials=[new THREE.MeshLambertMaterial({color:colors.road??0x565b5e}),new THREE.MeshLambertMaterial({color:colors.walk??0x95968f})];
 if(colors.greenery){const texture=createLibertyGrassTexture();for(const material of materials)applyLibertyGrass(material,texture);}
 for(const material of materials)material.userData.libertyStreet=!colors.greenery;
 materials[0].userData.libertyStreetRole='road';materials[1].userData.libertyStreetRole='walk';
 // Keep one exact collision BVH, but split drawing into spatial chunks. Shared
 // attributes upload once; offscreen neighborhoods no longer submit all roads.
 const root=new LibertyGround(geometry);root.name='Procedural Liberty street network';
 for(let id=0;id<drawing.chunks.length;id++){
  const chunk=drawing.chunks[id],draw=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(geometry.attributes))draw.setAttribute(name,attribute);
  draw.setIndex(new THREE.BufferAttribute(drawing.index.subarray(chunk.start,chunk.start+chunk.count),1));
  draw.addGroup(0,chunk.roadCount,0);draw.addGroup(chunk.roadCount,chunk.count-chunk.roadCount,1);
  draw.boundingBox=new THREE.Box3(new THREE.Vector3(...chunk.min),new THREE.Vector3(...chunk.max));draw.boundingSphere=draw.boundingBox.getBoundingSphere(new THREE.Sphere());
  const mesh=new THREE.Mesh(draw,materials);mesh.name='Code ground '+id;mesh.castShadow=false;mesh.receiveShadow=false;root.add(mesh);
 }
 const collider=new THREE.Mesh(geometry,materials);collider.name='collision:procedural-ground';collider.userData.libertyCollision=true;collider.userData.libertyPavement=!colors.greenery;collider.userData.libertyRoadIndexCount=colors.greenery?0:roadCount;collider.visible=false;root.add(collider);return root;
}
