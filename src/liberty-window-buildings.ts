import * as THREE from 'three';
import type {LibertyBounds} from './liberty-map-manifest.ts';
/** A byte per vertex limits simulated windows to actual building volumes.
 * Bridges, road decks, retaining walls and station columns receive zero. */
export class LibertyWindowBuildings{
 private readonly exclusions=new Map<string,LibertyBounds[]>();
 private readonly bins=new Map<string,LibertyBounds[]>();
 constructor(bounds:readonly LibertyBounds[]=[],exclusions:readonly LibertyBounds[]=[]){
  for(const [rows,index]of[[bounds,this.bins],[exclusions,this.exclusions]] as const)for(const b of rows)for(let x=Math.floor(b.min[0]/64);x<=Math.floor(b.max[0]/64);x++)for(let z=Math.floor(b.min[2]/64);z<=Math.floor(b.max[2]/64);z++){const k=x+','+z,list=index.get(k)||[];list.push(b);index.set(k,list);}
 }
 contains(x:number,y:number,z:number){const key=Math.floor(x/64)+','+Math.floor(z/64),inside=(b:LibertyBounds)=>x>=b.min[0]-.6&&x<=b.max[0]+.6&&y>=b.min[1]-.6&&y<=b.max[1]+.6&&z>=b.min[2]-.6&&z<=b.max[2]+.6;return!(this.exclusions.get(key)||[]).some(inside)&&(this.bins.get(key)||[]).some(inside);}
 apply(mesh:THREE.Mesh,scale:number){
  const g=mesh.geometry;if(g.hasAttribute('libertyWindowEligible'))return;const p=g.getAttribute('position');if(!p)return;const values=new Uint8Array(p.count),point=new THREE.Vector3();
  for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1/scale);values[i]=this.contains(point.x,point.y,point.z)?255:0;}
  g.setAttribute('libertyWindowEligible',new THREE.BufferAttribute(values,1,true));
 }
}
