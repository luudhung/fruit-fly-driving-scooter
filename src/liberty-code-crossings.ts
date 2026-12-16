import * as THREE from 'three';
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh';
import {LibertySourcePavement} from './liberty-source-pavement.ts';
type Junction={id:string;sourceTile:string;sourceMaterial:string;style:[number,number,number,number];start:number;count:number};
const MAGIC=0x434a434c,HEADER=20;
/** Source-shaped junction floors with analytic zebra bars around their edges.
 * UVs retain the authored alignment; the centre is clear driving asphalt.
 * The source floor is also the permanent collider, independent of streamed art. */
export class LibertyCodeCrossings{
 readonly pavement:LibertySourcePavement;
 readonly groups:readonly Junction[];
 private readonly uv:Float32Array;
 constructor(buffer:ArrayBuffer){
  const h=new DataView(buffer);
  if(buffer.byteLength<HEADER||h.getUint32(0,true)!==MAGIC||h.getUint32(4,true)!==1)throw Error('Invalid code junction header');
  const count=h.getUint32(8,true),bytes=h.getUint32(12,true),offset=h.getUint32(16,true);
  if(!count||count%3||count>150000||bytes>1024*1024||offset!==HEADER+Math.ceil(bytes/4)*4||buffer.byteLength!==offset+count*20)throw Error('Invalid code junction layout');
  const groups=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,HEADER,bytes))) as Junction[];
  if(!Array.isArray(groups)||!groups.length||groups.length>1000)throw Error('Invalid code junction groups');
  const p=new Float32Array(buffer,offset,count*3);this.uv=new Float32Array(buffer,offset+count*12,count*2);
  if(!p.every(Number.isFinite)||!this.uv.every(v=>Number.isFinite(v)&&Math.abs(v)<=10000))throw Error('Invalid code junction coordinates');
  let at=0;const ids=new Set<string>(),patches=[];
  for(const row of groups){
   if(!row.id||ids.has(row.id)||typeof row.sourceTile!=='string'||typeof row.sourceMaterial!=='string'||row.start!==at||!Number.isSafeInteger(row.count)||row.count<=0||row.count%3||at+row.count>count||!Array.isArray(row.style)||row.style.length!==4||!row.style.every(Number.isFinite)||row.style.slice(0,2).some(n=>!Number.isInteger(n)||n<4||n>100)||row.style.slice(2).some(n=>n<=0||n>.24))throw Error('Invalid code junction group');
   const triangles:[number[],number[],number[]][]=[];for(let i=at;i<at+row.count;i+=3)triangles.push([Array.from(p.subarray(i*3,i*3+3)),Array.from(p.subarray(i*3+3,i*3+6)),Array.from(p.subarray(i*3+6,i*3+9))]);
   patches.push({id:row.id,sourceTile:row.sourceTile,triangles});ids.add(row.id);at+=row.count;
  }
  if(at!==count)throw Error('Incomplete code junction groups');
  this.groups=groups;this.pavement=new LibertySourcePavement({version:1,coordinateSpace:'native-y-up',patches});
 }
 /** Diagnostic CPU equivalent, including spaces between painted bars. */
 static inCrossing(u:number,v:number,style:readonly number[]){u-=Math.floor(u);v-=Math.floor(v);return (Math.min(u,1-u)<style[2])!==(Math.min(v,1-v)<style[3]);}
 static painted(u:number,v:number,style:readonly number[]){u-=Math.floor(u);v-=Math.floor(v);const x=Math.min(u,1-u)<style[2],y=Math.min(v,1-v)<style[3];return y&&!x&&(u*style[0])%1<.52||x&&!y&&(v*style[1])%1<.52;}
 create(){
  const root=this.pavement.create(),g=root.groundGeometry,count=g.getAttribute('position').count,style=new Float32Array(count*4),chunks=new Map<string,number[]>();
  for(const row of this.groups){const indices=chunks.get(row.sourceTile)||[];for(let i=row.start;i<row.start+row.count;i++){style.set(row.style,i*4);indices.push(i);}chunks.set(row.sourceTile,indices);}
  // The unchanged source deck can overlap the general code street mesh. Bias
  // drawing only; tyre contact and authored heights remain untouched.
  root.traverse(o=>{if(o instanceof THREE.Mesh&&!o.userData.libertyCollision)for(const m of Array.isArray(o.material)?o.material:[o.material]){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-2;}});
  const uv=new THREE.BufferAttribute(this.uv,2),styles=new THREE.BufferAttribute(style,4),material=new THREE.MeshLambertMaterial({color:0xe3e4dd,transparent:true,depthWrite:false,alphaTest:.02});
  material.userData.libertyStreet=true;material.userData.libertyStreetRole='paint';
  material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec2 crossingUv; attribute vec4 crossingStyle; varying vec2 vCrossingUv; varying vec4 vCrossingStyle;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCrossingUv=crossingUv; vCrossingStyle=crossingStyle;');
   shader.fragmentShader='varying vec2 vCrossingUv; varying vec4 vCrossingStyle;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`vec2 q=fract(vCrossingUv); vec2 aa=max(fwidth(vCrossingUv),vec2(.00001));
vec2 edge=vec2(1.)-smoothstep(vCrossingStyle.zw-aa,vCrossingStyle.zw+aa,min(q,vec2(1.)-q));
vec2 phase=fract(vCrossingUv*vCrossingStyle.xy); vec2 bandAA=max(fwidth(vCrossingUv*vCrossingStyle.xy),vec2(.00001));
vec2 stripe=smoothstep(vec2(0.),bandAA,phase)*(vec2(1.)-smoothstep(vec2(.52)-bandAA,vec2(.52)+bandAA,phase));
diffuseColor.a*=max(edge.y*(1.-edge.x)*stripe.x,edge.x*(1.-edge.y)*stripe.y);
#include <alphatest_fragment>`);
  };material.customProgramCacheKey=()=> 'liberty-perimeter-crossings-v1';
  for(const[id,indices]of chunks){const draw=new THREE.BufferGeometry();for(const[name,a]of Object.entries(g.attributes))draw.setAttribute(name,a);draw.setAttribute('crossingUv',uv);draw.setAttribute('crossingStyle',styles);draw.setIndex(indices);draw.computeBoundingBox();draw.computeBoundingSphere();const mesh=new THREE.Mesh(draw,material);mesh.position.y=.055;mesh.name='Code perimeter crossings '+id;mesh.userData.libertyNoCollision=true;mesh.userData.libertyCodeCrossing=true;root.add(mesh);}
  g.boundsTree=new MeshBVH(g);root.traverse(o=>{if(o instanceof THREE.Mesh&&o.userData.libertyCollision)o.raycast=acceleratedRaycast;});
  root.name='Code Liberty source junctions';return root;
 }
 retire(mesh:THREE.Mesh,scale:number){
  if(mesh.userData.libertyCodeCrossing)return;
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if(materials.some(m=>m.userData.libertyAtlas))this.pavement.retire(mesh,scale,.08,.08);
  else if(materials.some(m=>m.userData.libertyStreetRole==='paint'))this.pavement.retire(mesh,scale,.14,.06);
 }
}
