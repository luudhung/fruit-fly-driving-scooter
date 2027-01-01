import * as THREE from 'three';
import {createLibertyRoads} from './liberty-procedural-roads.ts';
type Triangle=[number[],number[],number[]];
export type LibertySourcePavementData={version:1;coordinateSpace:'native-y-up';patches:{id:string;sourceTile:string;triangles:Triangle[];retireTriangles?:Triangle[];resurface?:{below:number;above:number}}[];paint?:{color:number;triangles:Triangle[]}[]};
/** Reviewed source-authored street surfaces missed by material classification.
 * Exact source triangles supply the floor; no rectangle spans an unknown gap. */
export class LibertySourcePavement{
 readonly data:LibertySourcePavementData;
 private readonly triangles:Triangle[]=[];
 private readonly bins=new Map<string,Triangle[]>();
 private readonly bounds=new THREE.Box3();
 private readonly replacements:Array<{triangles:Triangle[];below:number;above:number;minX:number;maxX:number;minZ:number;maxZ:number}>=[];
 constructor(value:unknown){
  const d=value as LibertySourcePavementData;
  if(d?.version!==1||d.coordinateSpace!=='native-y-up'||!Array.isArray(d.patches)||d.patches.length>1000)throw Error('Invalid source pavement');
  const ids=new Set<string>(),masks:Triangle[]=[];
  for(const p of d.patches){
   if(!p.id||ids.has(p.id)||typeof p.sourceTile!=='string'||!Array.isArray(p.triangles)||!p.triangles.length||p.triangles.length>10000||p.retireTriangles!==undefined&&(!Array.isArray(p.retireTriangles)||p.retireTriangles.length>10000))throw Error('Invalid source pavement patch');
   ids.add(p.id);for(const t of p.triangles){this.indexTriangle(t);this.triangles.push(t);}masks.push(...(p.retireTriangles||[]));
   if(p.resurface){if(![p.resurface.below,p.resurface.above].every(n=>Number.isFinite(n)&&n>=0&&n<=1.5)||p.triangles.length>1000)throw Error('Invalid bounded street resurfacing');const points=p.triangles.flat();this.replacements.push({triangles:p.triangles,...p.resurface,minX:Math.min(...points.map(v=>v[0])),maxX:Math.max(...points.map(v=>v[0])),minZ:Math.min(...points.map(v=>v[2])),maxZ:Math.max(...points.map(v=>v[2]))});}
  }
  if(this.triangles.length>50000||masks.length>50000)throw Error('Oversized source pavement');
  // The old packed artwork can be centimetres away from the original scene.
  // Its retirement stencil is never drawn and never becomes physical ground.
  for(const t of masks){this.validateTriangle(t);if(!t.every(p=>this.contains(p[0],p[1],p[2],.08,.08)))throw Error('Retirement stencil outside its original source floor');}
  for(const t of masks)this.indexTriangle(t);
  if(d.paint!==undefined){if(!Array.isArray(d.paint)||d.paint.length>8)throw Error('Invalid source paint');let count=0;for(const row of d.paint){if(!Number.isSafeInteger(row.color)||row.color<0||row.color>0xffffff||!Array.isArray(row.triangles))throw Error('Invalid source paint');count+=row.triangles.length;for(const t of row.triangles){this.validateTriangle(t);if(!t.every(p=>this.contains(p[0],p[1],p[2],.04,.01)))throw Error('Source paint outside restored pavement');}}if(count>10000)throw Error('Oversized source paint');}
  this.data=d;
 }
 /** A local resurfacing replaces only the worn pavement's nearby vertical
  * band. An underpass/roof at another height remains a separate real surface. */
 replacementAt(x:number,z:number){for(const row of this.replacements){if(x<row.minX||x>row.maxX||z<row.minZ||z>row.maxZ)continue;for(const[a,b,c]of row.triangles){const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-9)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;if(u>=-1e-8&&v>=-1e-8&&u+v<=1+1e-8)return{y:u*a[1]+v*b[1]+(1-u-v)*c[1],below:row.below,above:row.above};}}return null;}
 private replacedPoint(x:number,y:number,z:number){const r=this.replacementAt(x,z);return Boolean(r&&y>=r.y-r.below&&y<=r.y+r.above);}
 retireRoadDrawing(root:THREE.Object3D){if(!this.replacements.length)return;root.traverse(o=>{if(!(o instanceof THREE.Mesh)||o.userData.libertyCollision||!o.geometry.index)return;const g=o.geometry as THREE.BufferGeometry,b=g.boundingBox;if(b&&!this.replacements.some(r=>r.maxX>=b.min.x&&r.minX<=b.max.x&&r.maxZ>=b.min.z&&r.minZ<=b.max.z))return;const p=g.getAttribute('position'),ix=g.index!,kept:number[]=[],groups=[];for(const group of g.groups){const start=kept.length;for(let at=group.start;at<group.start+group.count;at+=3){const ids=[ix.getX(at),ix.getX(at+1),ix.getX(at+2)];if(!ids.every(i=>this.replacedPoint(p.getX(i),p.getY(i),p.getZ(i))))kept.push(...ids);}if(kept.length>start)groups.push({start,count:kept.length-start,materialIndex:group.materialIndex});}if(kept.length===ix.count)return;const next=new THREE.BufferGeometry();for(const[name,a]of Object.entries(g.attributes))next.setAttribute(name,a);next.setIndex(kept);for(const r of groups)next.addGroup(r.start,r.count,r.materialIndex);next.boundingBox=g.boundingBox;next.boundingSphere=g.boundingSphere;o.geometry=next;o.visible=kept.length>0;});}
 private validateTriangle(t:Triangle){
  if(!Array.isArray(t)||t.length!==3||!t.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))throw Error('Invalid source pavement triangle');
  const a=new THREE.Vector3(...t[0]),b=new THREE.Vector3(...t[1]),c=new THREE.Vector3(...t[2]),n=b.clone().sub(a).cross(c.clone().sub(a));
  if(n.length()<1e-8||n.y/n.length()<.7)throw Error('Source pavement must face upward');
 }
 private indexTriangle(t:Triangle){
  this.validateTriangle(t);
  for(const v of t)this.bounds.expandByPoint(new THREE.Vector3(...v));
  const minX=Math.floor((Math.min(...t.map(p=>p[0]))-.1)/32),maxX=Math.floor((Math.max(...t.map(p=>p[0]))+.1)/32),minZ=Math.floor((Math.min(...t.map(p=>p[2]))-.1)/32),maxZ=Math.floor((Math.max(...t.map(p=>p[2]))+.1)/32);
  if((maxX-minX+1)*(maxZ-minZ+1)>4096)throw Error('Oversized source pavement face');
  for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){const key=x+','+z,list=this.bins.get(key)||[];list.push(t);this.bins.set(key,list);}
 }

 contains(x:number,y:number,z:number,tolerance=.025,edgeTolerance=.002){
  if(x<this.bounds.min.x-tolerance||x>this.bounds.max.x+tolerance||y<this.bounds.min.y-tolerance||y>this.bounds.max.y+tolerance||z<this.bounds.min.z-tolerance||z>this.bounds.max.z+tolerance)return false;
  for(const[a,b,c]of this.bins.get(Math.floor(x/32)+','+Math.floor(z/32))||[]){const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-9)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;if(Math.abs(y-(u*a[1]+v*b[1]+(1-u-v)*c[1]))>tolerance)continue;if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)return true;
   // Original quantized node transforms and baked Float32 source coordinates
   // differ by micrometres at shared boundaries. This only retires artwork;
   // collision always uses the unchanged source triangles above.
   for(const[p,q]of[[a,b],[b,c],[c,a]]){const dx=q[0]-p[0],dz=q[2]-p[2],t=Math.max(0,Math.min(1,((x-p[0])*dx+(z-p[2])*dz)/(dx*dx+dz*dz)));if(Math.hypot(x-p[0]-dx*t,z-p[2]-dz*t)<=edgeTolerance)return true;}
  }return false;
 }
 create(){
  const n=this.triangles.length*3,b=new ArrayBuffer(20+n*12+n*4),h=new DataView(b);[0x4452434c,1,n,n,n].forEach((v,i)=>h.setUint32(i*4,v,true));const p=new Float32Array(b,20,n*3),index=new Uint32Array(b,20+n*12,n);let at=0;for(const t of this.triangles)for(const v of t){p.set(v,at*3);index[at]=at;at++;}const root=createLibertyRoads(b);root.name='Source-authored code pavement patches';for(const row of this.data.paint||[]){if(!row.triangles.length)continue;const g=new THREE.BufferGeometry(),coords=row.triangles.flat(2);for(let i=1;i<coords.length;i+=3)coords[i]+=.045;g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));g.computeVertexNormals();const mesh=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:row.color}));mesh.name='Code restored street lane markings';mesh.userData.libertyNoCollision=true;mesh.material.userData.libertyStreet=true;mesh.material.userData.libertyStreetRole='paint';root.add(mesh);}return root;
 }
 retire(mesh:THREE.Mesh,scale:number,tolerance=.025,edgeTolerance=.002){
  const g=mesh.geometry,p=g.getAttribute('position');if(!p||Array.isArray(mesh.material))return;const count=g.index?.count??p.count,kept:number[]=[],point=new THREE.Vector3(),cache=new Uint8Array(p.count);let removed=0;
  for(let at=0;at<count;at+=3){const ids=[0,1,2].map(k=>g.index?g.index.getX(at+k):at+k),matches=ids.every(i=>{if(!cache[i]){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(1/scale);cache[i]=this.replacedPoint(point.x,point.y,point.z)||this.contains(point.x,point.y,point.z,tolerance,edgeTolerance)?2:1;}return cache[i]===2;});if(matches)removed++;else kept.push(...ids);}
  if(!removed)return;const next=new THREE.BufferGeometry(),used=[...new Set(kept)];
  // Removed artwork must release its unused vertex buffers as well as indices.
  // Copy raw typed components so normalized atlas colours/UVs stay bit-exact.
  const compact=used.length<p.count*.75&&!Object.keys(g.morphAttributes).length;
  for(const[name,a]of Object.entries(g.attributes)){
   if(!compact){next.setAttribute(name,a);continue;}
   const source=a instanceof THREE.InterleavedBufferAttribute?a.data.array:a.array,stride=a instanceof THREE.InterleavedBufferAttribute?a.data.stride:a.itemSize,offset=a instanceof THREE.InterleavedBufferAttribute?a.offset:0;
   const values=new (source.constructor as {new(length:number):THREE.TypedArray})(used.length*a.itemSize);
   for(let i=0;i<used.length;i++)for(let c=0;c<a.itemSize;c++)values[i*a.itemSize+c]=source[used[i]*stride+offset+c];
   next.setAttribute(name,new THREE.BufferAttribute(values,a.itemSize,a.normalized));
  }
  if(compact){const remap=new Map(used.map((id,i)=>[id,i]));next.setIndex(kept.map(i=>remap.get(i)!));}else next.setIndex(kept);
  next.computeBoundingBox();next.computeBoundingSphere();mesh.geometry=next;mesh.userData.libertyRetiredPavementTriangles=(mesh.userData.libertyRetiredPavementTriangles||0)+removed;if(!kept.length){mesh.visible=false;mesh.userData.libertyNoCollision=true;}
 }
}
