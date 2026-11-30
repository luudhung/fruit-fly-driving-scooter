import * as THREE from 'three';
import {WEST_PEDESTRIAN_PATHS,WEST_PEDESTRIAN_PATH_WIDTH} from '../worker/west-pedestrian-paths.mjs';
import {ROADS} from '../worker/city-map.mjs';
import {subtractRects,type Rect} from './surface-rectangles.ts';
import {createRoadMaterial} from './road-lighting.ts';

/** Checked entrance alleys are static geometry, shared by navigation and view. */
export function buildWestPedestrianPaths(parent:THREE.Object3D,sidewalks:readonly Rect[]=[]){
 const sources:Rect[]=[];
 for(const path of WEST_PEDESTRIAN_PATHS)for(let i=1;i<path.points.length;i++){
  const a=path.points[i-1],b=path.points[i],dx=Math.abs(b.x-a.x),dz=Math.abs(b.z-a.z);
  if(dx+dz<1e-5)continue;
  sources.push({x:(a.x+b.x)/2,z:(a.z+b.z)/2,w:dx||WEST_PEDESTRIAN_PATH_WIDTH,d:dz||WEST_PEDESTRIAN_PATH_WIDTH});
 }
 // The paths meet the existing curb, without submitting a second coplanar
 // surface over either its paving or the neighbouring road paint.
 const cuts=[...ROADS,...sidewalks].filter(r=>r.x-r.w/2<-420&&r.x+r.w/2>-1100&&r.z-r.d/2<430&&r.z+r.d/2>-550);
 const surfaces=subtractRects(sources,cuts),mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.08,1),createRoadMaterial(0xb6b5ad),surfaces.length),transform=new THREE.Object3D();
 mesh.name='West City apartment pedestrian entrance lanes';
 for(const[i,r]of surfaces.entries()){transform.position.set(r.x,.14,r.z);transform.scale.set(r.w,1,r.d);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);}
 mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);mesh.instanceMatrix.needsUpdate=true;mesh.matrixAutoUpdate=false;mesh.updateMatrix();mesh.computeBoundingBox();mesh.computeBoundingSphere();
 mesh.userData={homes:WEST_PEDESTRIAN_PATHS.length,width:WEST_PEDESTRIAN_PATH_WIDTH,surfaces,realLights:0};parent.add(mesh);return mesh;
}
