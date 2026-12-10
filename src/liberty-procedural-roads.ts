import * as THREE from 'three';
import {createLibertyGrassTexture,applyLibertyGrass} from './liberty-grass-material.ts';
export class LibertyGround extends THREE.Group{
 readonly groundGeometry:THREE.BufferGeometry;
 constructor(groundGeometry:THREE.BufferGeometry){super();this.groundGeometry=groundGeometry;}
}
/** Source-shaped streets assembled by code, with no downloaded road materials.
 * Separate source heights retain underpasses, flyovers, ramps and sidewalks. */
export function createLibertyRoads(buffer:ArrayBuffer,colors:{road?:number;walk?:number;greenery?:boolean}={}){
 const data=new DataView(buffer);
 if(buffer.byteLength<20||data.getUint32(0,true)!==0x4452434c||data.getUint32(4,true)!==1)throw Error('Invalid Liberty procedural roads');
 const vertices=data.getUint32(8,true),count=data.getUint32(12,true),roadCount=data.getUint32(16,true);
 if(vertices>2000000||count>6000000||count%3||roadCount%3||roadCount>count||buffer.byteLength!==20+vertices*12+count*4)throw Error('Invalid Liberty road buffers');
 const positions=new Float32Array(buffer,20,vertices*3),indices=new Uint32Array(buffer,20+vertices*12,count);
 if(!positions.every(Number.isFinite)||!indices.every(i=>i<vertices))throw Error('Invalid Liberty road coordinates');
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeVertexNormals();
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
