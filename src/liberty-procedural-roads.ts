import * as THREE from 'three';
import {readLibertyGroundGeometry} from './liberty-ground-geometry.ts';
import {createLibertyGrassTexture,applyLibertyGrass} from './liberty-grass-material.ts';
export class LibertyGround extends THREE.Group{
 readonly groundGeometry:THREE.BufferGeometry;
 constructor(groundGeometry:THREE.BufferGeometry){super();this.groundGeometry=groundGeometry;}
}
/** Source-shaped streets assembled by code, with no downloaded road materials.
 * Separate source heights retain underpasses, flyovers, ramps and sidewalks. */
export function createLibertyRoads(buffer:ArrayBuffer,colors:{road?:number;walk?:number;greenery?:boolean}={}){
 const {geometry,roadCount}=readLibertyGroundGeometry(buffer);geometry.computeVertexNormals();const positions=geometry.getAttribute('position').array as Float32Array,indices=geometry.index!.array as Uint32Array,count=indices.length;
 geometry.addGroup(0,roadCount,0);geometry.addGroup(roadCount,count-roadCount,1);
 const materials=[new THREE.MeshLambertMaterial({color:colors.road??0x565b5e}),new THREE.MeshLambertMaterial({color:colors.walk??0x95968f})];
 if(colors.greenery){const texture=createLibertyGrassTexture();for(const material of materials)applyLibertyGrass(material,texture);}
 for(const material of materials)material.userData.libertyStreet=!colors.greenery;
 materials[0].userData.libertyStreetRole='road';materials[1].userData.libertyStreetRole='walk';
 // Keep one exact collision BVH, but split drawing into spatial chunks. Shared
 // attributes upload once; offscreen neighborhoods no longer submit all roads.
 const chunks=new Map<string,{road:number[];walk:number[];box:THREE.Box3}>(),point=new THREE.Vector3();
 for(let i=0;i<count;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3,x=(positions[a]+positions[b]+positions[c])/3,z=(positions[a+2]+positions[b+2]+positions[c+2])/3,key=`${Math.floor(x/256)},${Math.floor(z/256)}`;
  let chunk=chunks.get(key);if(!chunk){chunk={road:[],walk:[],box:new THREE.Box3()};chunks.set(key,chunk);}
  (i<roadCount?chunk.road:chunk.walk).push(indices[i],indices[i+1],indices[i+2]);
  for(const j of [a,b,c])chunk.box.expandByPoint(point.set(positions[j],positions[j+1],positions[j+2]));
 }
 const root=new LibertyGround(geometry);root.name='Procedural Liberty street network';
 for(const [id,chunk] of chunks){
  const draw=new THREE.BufferGeometry();for(const [name,attribute] of Object.entries(geometry.attributes))draw.setAttribute(name,attribute);draw.setIndex([...chunk.road,...chunk.walk]);draw.addGroup(0,chunk.road.length,0);draw.addGroup(chunk.road.length,chunk.walk.length,1);draw.boundingBox=chunk.box;draw.boundingSphere=chunk.box.getBoundingSphere(new THREE.Sphere());
  const mesh=new THREE.Mesh(draw,materials);mesh.name='Code ground '+id;mesh.castShadow=false;mesh.receiveShadow=false;root.add(mesh);
 }
 const collider=new THREE.Mesh(geometry,materials);collider.name='collision:procedural-ground';collider.userData.libertyCollision=true;collider.userData.libertyPavement=!colors.greenery;collider.userData.libertyRoadIndexCount=colors.greenery?0:roadCount;collider.visible=false;root.add(collider);return root;
}
