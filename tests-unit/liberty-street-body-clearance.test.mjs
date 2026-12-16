import test from'node:test';import assert from'node:assert/strict';import*as THREE from'three';import{MeshBVH}from'three-mesh-bvh';import{libertyStreetBodyClear}from'../tools/liberty-street-body-clearance.mjs';
test('retiring a street photo cannot make its real upper-deck plane disappear from a doorway body proof',()=>{
 const a={x:0,y:0,z:0},b={x:10,y:0,z:0};for(const[y,expected]of[[0,true],[1,false],[3,true]]){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([4,y,-2,4,y,2,6,y,-2,6,y,-2,4,y,2,6,y,2],3));const tree=new MeshBVH(g);assert.equal(libertyStreetBodyClear(tree,a,b,{radius:.24,heights:[.35,1.1,1.8]}),expected);g.dispose();}
});
