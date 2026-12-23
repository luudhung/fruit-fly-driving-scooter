import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import{libertyStreetBodyClear}from'./liberty-street-body-clearance.mjs';
import {createLibertyRoads} from '../src/liberty-procedural-roads.ts';
import {installLibertyGroundBVH} from '../src/liberty-ground-bvh.ts';
class Heap{
 values=[];
 push(v){let i=this.values.length;this.values.push(v);while(i){const p=(i-1)>>1;if(this.values[p][0]<=v[0])break;this.values[i]=this.values[p];i=p;}this.values[i]=v;}
 pop(){const v=this.values[0],last=this.values.pop();if(this.values.length){let i=0;while(i*2+1<this.values.length){let c=i*2+1;if(c+1<this.values.length&&this.values[c+1][0]<this.values[c][0])c++;if(this.values[c][0]>=last[0])break;this.values[i]=this.values[c];i=c;}this.values[i]=last;}return v;}
}
/** Offline repair oracle: every graph link is supported by real exported floors.
 * Columns retain multiple levels so an overpass cannot become a street turn. */
export async function createLibertyFloorRouter(root,{step=3,maxExpansions=450000}={}){
 const manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'))),asset=manifest.roads;
 const raw=await fs.readFile(path.join(root,asset.url)),b=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),ground=createLibertyRoads(b);
 const prepared=await fs.readFile(path.join(root,asset.bvh.url));await installLibertyGroundBVH(ground.groundGeometry,b,prepared.buffer.slice(prepared.byteOffset,prepared.byteOffset+prepared.byteLength));
 const drivingMask=manifest.roads.drivingMask?new Uint8Array((await fs.readFile(path.join(root,manifest.roads.drivingMask.url))).subarray(16)):null;
 const tree=ground.groundGeometry.boundsTree,ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0)),columns=new Map();
 function surfaces(x,z){const key=x+','+z;let value=columns.get(key);if(value)return value;ray.origin.set(x,600,z);value=[];for(const hit of tree.raycast(ray,THREE.DoubleSide))if(hit.point.y>=-.49&&Math.abs(hit.face.normal.y)>.68&&!value.some(p=>p.road===(hit.faceIndex*3<roadCount)&&Math.abs(p.y-hit.point.y)<.12))value.push({x,y:hit.point.y,z,road:hit.faceIndex*3<roadCount,driving:drivingMask?Boolean(drivingMask[hit.faceIndex>>>3]&(1<<(hit.faceIndex&7))):hit.faceIndex*3<roadCount});if(Number.isInteger(x/step)&&Number.isInteger(z/step))columns.set(key,value);return value;}
 function near(p){let best=null,d=Infinity;for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){const x=(Math.round(p.x/step)+dx)*step,z=(Math.round(p.z/step)+dz)*step;for(const s of surfaces(x,z)){const cost=Math.hypot(s.x-p.x,s.z-p.z)+Math.abs(s.y-p.y)*3;if(cost<d&&Math.abs(s.y-p.y)<4){best=s;d=cost;}}}return best;}
 const key=p=>p.x+','+p.z+','+Math.round(p.y*5),distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 function clear(a,b){const count=Math.ceil(distance(a,b)/.75);for(let i=1;i<count;i++){const t=i/count,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t;if(!surfaces(x,z).some(p=>Math.abs(p.y-y)<.5))return false;}return true;}
 function route(from,to){
  const start=near(from),end=near(to);if(!start||!end)return[];const heap=new Heap(),cost=new Map([[key(start),0]]),parent=new Map(),done=new Set(),all=new Map([[key(start),start]]);heap.push([distance(start,end),start]);let goal=null;
  while(heap.values.length&&done.size<maxExpansions){const [,a]=heap.pop(),ak=key(a);if(done.has(ak))continue;done.add(ak);if(a.x===end.x&&a.z===end.z&&Math.abs(a.y-end.y)<.5){goal=a;break;}
   for(const dx of [-1,0,1])for(const dz of [-1,0,1]){if(!dx&&!dz)continue;const x=a.x+dx*step,z=a.z+dz*step;for(const b of surfaces(x,z)){if(Math.abs(b.y-a.y)>Math.hypot(dx,dz)*step*.35+.25)continue;const bk=key(b);if(done.has(bk))continue;const c=cost.get(ak)+Math.hypot(dx,dz)*step+Math.abs(b.y-a.y)*.3;if(c>=(cost.get(bk)??Infinity)||!clear(a,b))continue;cost.set(bk,c);parent.set(bk,ak);all.set(bk,b);heap.push([c+distance(b,end),b]);}}
  }
  if(!goal)return[];let cursor=key(goal),result=[];while(cursor){const p=all.get(cursor);result.push({x:p.x,y:p.y,z:p.z});cursor=parent.get(cursor);}result.reverse();
  return clear(from,result[0])&&clear(result.at(-1),to)?[from,...result,to]:[];
 }
 const roadCount=new DataView(b).getUint32(16,true);
 function intersectsRoad(box){return tree.shapecast({intersectsBounds:a=>a.intersectsBox(box),intersectsTriangle:(t,index)=>index*3<roadCount&&t.intersectsBox(box)});}
 return{route,surfaces,clear,intersectsRoad,streetBodyClear:(a,b,options)=>libertyStreetBodyClear(tree,a,b,options),get cachedColumns(){return columns.size;}};
}
