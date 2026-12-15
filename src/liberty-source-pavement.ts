import * as THREE from 'three';
import {createLibertyRoads} from './liberty-procedural-roads.ts';
type Triangle=[number[],number[],number[]];
export type LibertySourcePavementData={version:1;coordinateSpace:'native-y-up';patches:{id:string;sourceTile:string;triangles:Triangle[]}[]};
/** Reviewed source-authored street surfaces missed by material classification.
 * Exact source triangles supply the floor; no rectangle spans an unknown gap. */
export class LibertySourcePavement{
 readonly data:LibertySourcePavementData;
 private readonly triangles:Triangle[]=[];
 private readonly bounds=new THREE.Box3();
 constructor(value:unknown){
  const d=value as LibertySourcePavementData;if(d?.version!==1||d.coordinateSpace!=='native-y-up'||!Array.isArray(d.patches)||d.patches.length>1000)throw Error('Invalid source pavement');
  const ids=new Set<string>();for(const p of d.patches){if(!p.id||ids.has(p.id)||typeof p.sourceTile!=='string'||!Array.isArray(p.triangles)||!p.triangles.length||p.triangles.length>10000)throw Error('Invalid source pavement patch');ids.add(p.id);
   for(const t of p.triangles){if(!Array.isArray(t)||t.length!==3||!t.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))throw Error('Invalid source pavement triangle');const a=new THREE.Vector3(...t[0]),b=new THREE.Vector3(...t[1]),c=new THREE.Vector3(...t[2]),n=b.clone().sub(a).cross(c.clone().sub(a));if(n.length()<1e-8||n.y/n.length()<.7)throw Error('Source pavement must face upward');this.triangles.push(t);for(const v of [a,b,c])this.bounds.expandByPoint(v);}
  }if(this.triangles.length>50000)throw Error('Oversized source pavement');this.data=d;
 }
 contains(x:number,y:number,z:number,tolerance=.025){
  if(x<this.bounds.min.x-tolerance||x>this.bounds.max.x+tolerance||y<this.bounds.min.y-tolerance||y>this.bounds.max.y+tolerance||z<this.bounds.min.z-tolerance||z>this.bounds.max.z+tolerance)return false;
  for(const[a,b,c]of this.triangles){const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-9)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;if(Math.abs(y-(u*a[1]+v*b[1]+(1-u-v)*c[1]))>tolerance)continue;if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)return true;
   // Original quantized node transforms and baked Float32 source coordinates
   // differ by micrometres at shared boundaries. This only retires artwork;
   // collision always uses the unchanged source triangles above.
   for(const[p,q]of[[a,b],[b,c],[c,a]]){const dx=q[0]-p[0],dz=q[2]-p[2],t=Math.max(0,Math.min(1,((x-p[0])*dx+(z-p[2])*dz)/(dx*dx+dz*dz)));if(Math.hypot(x-p[0]-dx*t,z-p[2]-dz*t)<=.002)return true;}
  }return false;
 }
 create(){
  const n=this.triangles.length*3,b=new ArrayBuffer(20+n*12+n*4),h=new DataView(b);[0x4452434c,1,n,n,n].forEach((v,i)=>h.setUint32(i*4,v,true));const p=new Float32Array(b,20,n*3),index=new Uint32Array(b,20+n*12,n);let at=0;for(const t of this.triangles)for(const v of t){p.set(v,at*3);index[at]=at;at++;}const root=createLibertyRoads(b);root.name='Source-authored code pavement patches';return root;
 }
 retire(mesh:THREE.Mesh,scale:number){
  const g=mesh.geometry,p=g.getAttribute('position');if(!p||Array.isArray(mesh.material))return;const count=g.index?.count??p.count,kept:number[]=[],point=new THREE.Vector3();let removed=0;
  for(let at=0;at<count;at+=3){const ids=[0,1,2].map(k=>g.index?g.index.getX(at+k):at+k),matches=ids.every(i=>{point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1/scale);return this.contains(point.x,point.y,point.z);});if(matches)removed++;else kept.push(...ids);}
  if(!removed)return;const next=new THREE.BufferGeometry();for(const[name,a]of Object.entries(g.attributes))next.setAttribute(name,a);next.setIndex(kept);next.computeBoundingBox();next.computeBoundingSphere();mesh.geometry=next;mesh.userData.libertyRetiredPavementTriangles=removed;if(!kept.length){mesh.visible=false;mesh.userData.libertyNoCollision=true;}
 }
}
