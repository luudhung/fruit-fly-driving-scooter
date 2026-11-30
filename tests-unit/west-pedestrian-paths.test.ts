import test from'node:test';import assert from'node:assert/strict';import * as THREE from'three';
import{buildWestPedestrianPaths}from'../src/west-pedestrian-paths.ts';import{WEST_PEDESTRIAN_PATHS}from'../worker/west-pedestrian-paths.mjs';
import{buildRoadSurfaceLayout}from'../src/road-surface-layout.ts';import{ROADS}from'../worker/city-map.mjs';import{intersection}from'../src/surface-rectangles.ts';

test('West entrance lanes stay in one static draw call and never overlap curb or road surface paint',()=>{
 const root=new THREE.Group(),sidewalks=buildRoadSurfaceLayout(ROADS).sidewalks,mesh=buildWestPedestrianPaths(root,sidewalks);assert.equal(root.children.length,1);assert.ok(mesh instanceof THREE.InstancedMesh);assert.equal(mesh.userData.homes,WEST_PEDESTRIAN_PATHS.length);assert.equal(mesh.userData.realLights,0);assert.equal(mesh.matrixAutoUpdate,false);assert.equal(mesh.instanceMatrix.usage,THREE.StaticDrawUsage);assert.ok(mesh.boundingSphere&&mesh.boundingBox);assert.ok(mesh.count>0);
 for(const slab of mesh.userData.surfaces){for(const cut of [...ROADS,...sidewalks])assert.equal(intersection(slab,cut),null);}
 for(let i=0;i<mesh.userData.surfaces.length;i++)for(let j=i+1;j<mesh.userData.surfaces.length;j++)assert.equal(intersection(mesh.userData.surfaces[i],mesh.userData.surfaces[j]),null,'shared alleys cannot submit duplicate coplanar slabs');
 root.traverse(o=>assert.ok(!(o instanceof THREE.Light)));const matrix=new THREE.Matrix4();mesh.getMatrixAt(0,matrix);assert.ok(Math.abs(matrix.elements[13]-.14)<1e-6);
});
