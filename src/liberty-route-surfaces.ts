import * as THREE from'three';import type{MeshBVH}from'three-mesh-bvh';import{createLibertyRoads}from'./liberty-procedural-roads.ts';import{installLibertyGroundBVH}from'./liberty-ground-bvh.ts';
export type LibertyRoutingSurfaces={roadsURL:string;bvhURL:string;maskURL:string;worldScale:number};
/** Shared immutable floor data in the route worker, away from rendering. */
export async function loadLibertyRouteSurfaces(source:LibertyRoutingSurfaces){
 const [raw,bvh,mask]=await Promise.all([source.roadsURL,source.bvhURL,source.maskURL].map(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Route floor unavailable');return r.arrayBuffer();})),group=createLibertyRoads(raw);await installLibertyGroundBVH(group.groundGeometry,raw,bvh);const flags=new Uint8Array(mask,16),tree=group.groundGeometry.boundsTree! as MeshBVH,ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0)),scale=source.worldScale;
 return(x:number,z:number,maxY:number)=>{ray.origin.set(x/scale,maxY/scale,z/scale);for(const hit of tree.raycast(ray,THREE.DoubleSide).sort((a,b)=>a.distance-b.distance))if(Math.abs(hit.face!.normal.y)>.65&&flags[hit.faceIndex!>>>3]&(1<<(hit.faceIndex!&7)))return hit.point.y*scale;return null;};
}
