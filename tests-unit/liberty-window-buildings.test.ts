import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {LibertyWindowBuildings} from '../src/liberty-window-buildings.ts';
import {configureLibertyNightWindows} from '../src/liberty-night-windows.ts';
test('window mask follows actual scaled building volume and leaves remote bridges dark',()=>{
 const index=new LibertyWindowBuildings([{min:[100,10,100],max:[120,70,120]}]);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([100,15,110,120,60,110,150,30,110,110,80,110],3));
 const mesh=new THREE.Mesh(geometry);mesh.scale.setScalar(.7);mesh.updateMatrixWorld();index.apply(mesh,.7);
 assert.deepEqual([...geometry.getAttribute('libertyWindowEligible').array],[255,255,0,0]);
 const empty=new LibertyWindowBuildings(),bridge=new THREE.Mesh(geometry.clone());bridge.geometry.deleteAttribute('libertyWindowEligible');bridge.updateMatrixWorld();empty.apply(bridge,1);assert.deepEqual([...bridge.geometry.getAttribute('libertyWindowEligible').array],[0,0,0,0]);
});
test('only building-eligible fragments can receive simulated window emission',()=>{
 const m=new THREE.MeshLambertMaterial();m.userData.libertyAtlas=true;configureLibertyNightWindows(m,{value:1},.7);
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <emissivemap_fragment>'};m.onBeforeCompile(shader as never,{} as never);
 assert.match(shader.fragmentShader,/vLibertyWindowEligible > 0\.99/);assert.match(shader.vertexShader,/attribute float libertyWindowEligible/);
});

test('bridge exclusion wins even when a broad neighbouring building volume overlaps its girders',()=>{
 const index=new LibertyWindowBuildings([{min:[0,0,0],max:[50,100,50]}],[{min:[20,10,0],max:[30,60,50]}]);assert.equal(index.contains(25,30,25),false);assert.equal(index.contains(10,30,25),true);
});
