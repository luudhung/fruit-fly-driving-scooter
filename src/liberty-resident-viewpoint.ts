import * as THREE from 'three';
/** A short unobstructed camera orbit around an actual projected resident. */
export function libertyResidentViewpoint(target:THREE.Vector3,blocked:(from:THREE.Vector3,to:THREE.Vector3)=>boolean){
 for(const height of [2.2,3.2,5.5,8])for(const radius of [4,7,11])for(let i=0;i<16;i++){
  const angle=i*Math.PI/8,position=target.clone().add(new THREE.Vector3(Math.sin(angle)*radius,height,Math.cos(angle)*radius));
  if(!blocked(target,position)&&!blocked(position,target))return position;
 }
 return target.clone().add(new THREE.Vector3(0,2.2,0));
}
