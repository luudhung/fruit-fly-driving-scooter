import * as THREE from'three';import type{MeshBVH}from'three-mesh-bvh';import{readLibertyGroundGeometry}from'./liberty-ground-geometry.ts';import{installLibertyGroundBVH}from'./liberty-ground-bvh.ts';
import{readLibertyCompactResponse}from'./liberty-compact-assets.ts';
import{LibertyRoadRepairs,type LibertyRoadRepairData}from'./liberty-road-repairs.ts';
export type LibertyRoutingSurfaces={roadsURL:string;bvhURL:string;maskURL:string;worldScale:number;repairs?:LibertyRoadRepairData;buffers?:{roads:ArrayBuffer;bvh:ArrayBuffer;mask:ArrayBuffer}};
/** Shared immutable floor data in the route worker, away from rendering. */
export async function loadLibertyRouteSurfaces(source:LibertyRoutingSurfaces){
 const [raw,bvh,mask]=source.buffers?[source.buffers.roads,source.buffers.bvh,source.buffers.mask]:await Promise.all([source.roadsURL,source.bvhURL,source.maskURL].map(async url=>readLibertyCompactResponse(await fetch(url)))),geometry=readLibertyGroundGeometry(raw).geometry;await installLibertyGroundBVH(geometry,raw,bvh);const flags=new Uint8Array(mask,16),tree=geometry.boundsTree! as MeshBVH,ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0)),scale=source.worldScale;
 const repairs=source.repairs?new LibertyRoadRepairs(source.repairs):null;
 const floor=(x:number,z:number,maxY:number)=>{ray.origin.set(x/scale,maxY/scale,z/scale);for(const hit of tree.raycast(ray,THREE.DoubleSide).sort((a,b)=>a.distance-b.distance))if(Math.abs(hit.face!.normal.y)>.65&&(flags[hit.faceIndex!>>>3]&(1<<(hit.faceIndex!&7))||repairs?.contains(hit.point.x,hit.point.y,hit.point.z)))return hit.point.y*scale;return null;};
 const hash=async(b:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
 return Object.assign(floor,{fingerprints:{roads:await hash(raw),bvh:await hash(bvh),mask:await hash(mask)}});
}
