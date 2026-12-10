import * as THREE from 'three';
import {MeshBVH} from 'three-mesh-bvh';

// Check the actual simplified floor, independently of material and tile bounds.
// A missing source face is restored at its original height; this never spans a
// source gap or connects a bridge to the road below it.
export function roadCoverageProbe(positions,indices,{heightTolerance=.08}={}){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(positions),3));
 geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(indices),1));
 const tree=indices.length?new MeshBVH(geometry):null;
 const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
 let testedSamples=0,missingSamples=0;
 return{
  missing(triangle){
   const a=triangle.a,b=triangle.b,c=triangle.c;
   const area=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
   if(Math.abs(area)<1e-8)return false;
   let missing=false;
   for(const w of [[1/3,1/3,1/3],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]]){
    const p=[0,1,2].map(i=>a[i]*w[0]+b[i]*w[1]+c[i]*w[2]);
    ray.origin.set(p[0],p[1]+heightTolerance,p[2]);testedSamples++;
    if(!tree?.raycastFirst(ray,THREE.DoubleSide,0,heightTolerance*2)){missingSamples++;missing=true;}
   }
   return missing;
  },
  stats(){return{testedSamples,missingSamples,heightTolerance};},
  dispose(){geometry.dispose();},
 };
}
