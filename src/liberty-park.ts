import * as THREE from 'three';
import {MeshBVH} from 'three-mesh-bvh';
export type LibertyTrunk={x:number;y:number;z:number;radius:number;height:number};
/** Shared low-poly trees planted only on the actual Middle Park lawn mesh.
 * Sampling the grass BVH keeps paths, lakes, stairs and plazas clear. */
export function createLibertyPark(ground:THREE.BufferGeometry,limit=300){
 const root=new THREE.Group();root.name='Middle Park procedural trees';const trunks:LibertyTrunk[]=[];
 const tree=ground.boundsTree;if(!(tree instanceof MeshBVH))return{root,trunks};
 const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
 const height=(x:number,z:number)=>{ray.origin.set(x,100,z);return tree.raycastFirst(ray,THREE.DoubleSide)?.point.y??null;};
 let seed=0x4d484350;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const bins=new Map<string,LibertyTrunk[]>(),key=(x:number,z:number)=>`${Math.floor(x/10)},${Math.floor(z/10)}`;
 const shapes:Array<{height:number;radius:number;rotation:number}>=[];
 for(let attempt=0;attempt<12000&&trunks.length<limit;attempt++){
  const x=960+random()*290,z=620+random()*540,y=height(x,z);if(y===null)continue;
  if([[2.3,0],[-2.3,0],[0,2.3],[0,-2.3]].some(([dx,dz])=>{const h=height(x+dx,z+dz);return h===null||Math.abs(h-y)>.65;}))continue;
  let crowded=false;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const t of bins.get(key(x+dx*10,z+dz*10))||[])if(Math.hypot(t.x-x,t.z-z)<10.5)crowded=true;
  if(crowded)continue;
  const h=10+random()*7,r=2.8+random()*1.8,trunk={x,y:y+.025,z,radius:.28,height:h*.72};trunks.push(trunk);shapes.push({height:h,radius:r,rotation:random()*Math.PI});const k=key(x,z),list=bins.get(k)||[];list.push(trunk);bins.set(k,list);
 }
 if(!trunks.length)return{root,trunks};
 const stems=new THREE.InstancedMesh(new THREE.CylinderGeometry(.7,1,1,6),new THREE.MeshLambertMaterial({color:0x655342}),trunks.length);
 const crowns=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshLambertMaterial({color:0x487641}),trunks.length);
 const dummy=new THREE.Object3D(),color=new THREE.Color();
 for(let i=0;i<trunks.length;i++){
  const t=trunks[i],s=shapes[i];dummy.position.set(t.x,t.y+t.height/2,t.z);dummy.scale.set(t.radius,t.height,t.radius);dummy.rotation.set(0,s.rotation,0);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix);
  dummy.position.y=t.y+s.height*.73;dummy.scale.set(s.radius,s.height*.35,s.radius*.9);dummy.rotation.z=(random()-.5)*.2;dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix);color.setHSL(.27+random()*.045,.28+random()*.15,.22+random()*.09);crowns.setColorAt(i,color);
 }
 for(const mesh of [stems,crowns]){mesh.userData.libertyNoCollision=true;mesh.castShadow=false;mesh.receiveShadow=false;mesh.computeBoundingSphere();root.add(mesh);}return{root,trunks};
}
