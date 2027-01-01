/** Offline source-detail clearance. Never downloaded by the game. */
import fs from'node:fs/promises';import path from'node:path';import * as THREE from'three';import{MeshBVH}from'three-mesh-bvh';import{decodeSourceSurfaces}from'./liberty-surface-io.mjs';
/** Affine grade-following body volume, retaining thin columns between rays. */
export function libertyBodyCorridor(from,to,radius,bottom=.3,top=1.8){
 const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);if(!(length>.002)||!Number.isFinite(radius)||radius<=0||bottom<0||top<=bottom)throw Error('Invalid body corridor');
 const ux=dx/length,uz=dz/length,nx=-uz,nz=ux,slope=(to.y-from.y)/length,local=new THREE.Box3(new THREE.Vector3(-radius,bottom,.015),new THREE.Vector3(radius,top,length-.015)),triangle=new THREE.Triangle();
 const transform=(p,q)=>{const x=p.x-from.x,z=p.z-from.z,along=x*ux+z*uz;return q.set(x*nx+z*nz,p.y-from.y-slope*along,along);};
 return{intersects(t){transform(t.a,triangle.a);transform(t.b,triangle.b);transform(t.c,triangle.c);return local.intersectsTriangle(triangle);}};
}
export async function createLibertySourceClearance(manifestFile,{maximumCachedTiles=4}={}){
 // Streaming cells decide when to draw a tile, not where all its triangles
 // end. Source objects can extend into neighbouring cells (airport aprons do).
 // Clearance must conservatively inspect both actual and streaming bounds.
 const root=path.dirname(path.resolve(manifestFile)),manifest=JSON.parse(await fs.readFile(manifestFile)),tiles=manifest.tiles.map(t=>{const box=new THREE.Box3(new THREE.Vector3(...t.bounds.min),new THREE.Vector3(...t.bounds.max));if(t.streamingBounds)box.union(new THREE.Box3(new THREE.Vector3(...t.streamingBounds.min),new THREE.Vector3(...t.streamingBounds.max)));return{tile:t,box};}),cache=new Map(),stats={loadedTiles:0,queries:0,rays:0,volumeTests:0,peakCachedTiles:0},ray=new THREE.Ray();
 async function load(tile){let value=cache.get(tile.id);if(value){cache.delete(tile.id);cache.set(tile.id,value);return value;}const decoded=await decodeSourceSurfaces(await fs.readFile(path.join(root,tile.url))),geometries=[];
  for(const s of decoded.surfaces()){if(!s.indices.length)continue;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(s.positions,3));geometry.setIndex(new THREE.BufferAttribute(s.indices,1));geometry.computeBoundingBox();geometries.push({geometry,box:geometry.boundingBox.clone(),tree:new MeshBVH(geometry,{indirect:true,targetLeafSize:12})});}
  value=geometries;cache.set(tile.id,value);stats.loadedTiles++;while(cache.size>maximumCachedTiles){const key=cache.keys().next().value;for(const g of cache.get(key))g.geometry.dispose();cache.delete(key);}stats.peakCachedTiles=Math.max(stats.peakCachedTiles,cache.size);return value;
 }
 async function bodyClear(from,to,{radius=.24,heights=[.35,1.1,1.8]}={}){
  if(![from.x,from.y,from.z,to.x,to.y,to.z,radius,...heights].every(Number.isFinite)||radius<0)throw Error('Invalid body clearance');stats.queries++;
  const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);if(length<.002)return{clear:true,tiles:[],rays:0};const nx=-dz/length,nz=dx/length,box=new THREE.Box3().setFromPoints([new THREE.Vector3(from.x,from.y,from.z),new THREE.Vector3(to.x,to.y,to.z)]);box.min.add(new THREE.Vector3(-radius,Math.min(...heights),-radius));box.max.add(new THREE.Vector3(radius,Math.max(...heights),radius));
  const selected=tiles.filter(t=>t.box.intersectsBox(box)),inspected=[];let rays=0;
  const corridor=libertyBodyCorridor(from,to,radius,Math.min(...heights),Math.max(...heights));
  for(const{tile}of selected){const geometry=await load(tile);inspected.push(tile.id);for(const g of geometry){if(!g.box.intersectsBox(box))continue;stats.volumeTests++;if(g.tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:t=>corridor.intersects(t)}))return{clear:false,tiles:inspected,rays:0,bodyVolumeChecked:true,obstacle:{tile:tile.id,kind:'source-triangle-intersects-body-volume'}};}}
  for(const{tile}of selected){const geometry=await load(tile);inspected.push(tile.id);for(const side of[-radius,0,radius])for(const height of heights){const a=new THREE.Vector3(from.x+nx*side,from.y+height,from.z+nz*side),b=new THREE.Vector3(to.x+nx*side,to.y+height,to.z+nz*side),distance=a.distanceTo(b);ray.set(a,b.clone().sub(a).normalize());rays++;stats.rays++;for(const g of geometry){if(!g.box.intersectsBox(box))continue;const hit=g.tree.raycastFirst(ray,THREE.DoubleSide);if(hit&&hit.distance<distance-.03&&hit.distance>.015)return{clear:false,tiles:inspected,rays,obstacle:{tile:tile.id,point:hit.point.toArray(),distance:hit.distance,side,height}};}}}
  return{clear:selected.length>0,tiles:inspected,rays,bodyVolumeChecked:true};
 }
 async function nearestFacade(box,point){
  const probe=new THREE.Vector3(point.x,point.y,point.z),closest=new THREE.Vector3(),normal=new THREE.Vector3();let best=null;
  for(const{tile}of tiles.filter(t=>t.box.intersectsBox(box)))for(const g of await load(tile)){
   if(!g.box.intersectsBox(box))continue;
   g.tree.shapecast({intersectsBounds:b=>b.intersectsBox(box),intersectsTriangle:t=>{
    t.getNormal(normal);if(Math.abs(normal.y)>.35||Math.max(t.a.y,t.b.y,t.c.y)<point.y+.5)return false;
    t.closestPointToPoint(probe,closest);if(!box.containsPoint(closest))return false;const distance=closest.distanceTo(probe);if(best&&best.distance<=distance)return false;
    const sign=(probe.x-closest.x)*normal.x+(probe.z-closest.z)*normal.z<0?-1:1;
    best={point:{x:closest.x,y:closest.y,z:closest.z},normal:{x:normal.x*sign,z:normal.z*sign},distance};return false;
   }});
  }return best;
 }
 async function floorSurfaces(x,z,{nearY=4.9,range=1}={}){
  if(![x,z,nearY,range].every(Number.isFinite)||range<=0||range>10)throw Error('Invalid source floor probe');
  const probe=new THREE.Box3(new THREE.Vector3(x-.01,nearY-range,z-.01),new THREE.Vector3(x+.01,nearY+range,z+.01)),found=[];ray.set(new THREE.Vector3(x,nearY+range+.01,z),new THREE.Vector3(0,-1,0));
  for(const{tile}of tiles.filter(t=>t.box.intersectsBox(probe)))for(const g of await load(tile)){if(!g.box.intersectsBox(probe))continue;for(const hit of g.tree.raycast(ray,THREE.DoubleSide)){if(Math.abs(hit.face.normal.y)<.68||Math.abs(hit.point.y-nearY)>range||found.some(p=>Math.abs(p.y-hit.point.y)<.05))continue;found.push({x,y:hit.point.y,z,sourceTile:tile.id,sourceTriangle:hit.faceIndex});}}
  return found.sort((a,b)=>Math.abs(a.y-nearY)-Math.abs(b.y-nearY));
 }
 return{bodyClear,nearestFacade,floorSurfaces,stats,dispose(){for(const gs of cache.values())for(const g of gs)g.geometry.dispose();cache.clear();}};
}
