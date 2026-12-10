import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createLibertyGrassTexture,applyLibertyGrass} from '../src/liberty-grass-material.ts';
test('grass shares one small, repeatable dark texture across materials without adding meshes',()=>{
 const a=createLibertyGrassTexture(),b=createLibertyGrassTexture(),pixels=a.image.data as Uint8Array;assert.equal(pixels.byteLength,256*256*4);assert.deepEqual(pixels,b.image.data);let green=0;for(let i=1;i<pixels.length;i+=4)green+=pixels[i];assert.ok(green/(pixels.length/4)<80,'low-saturation moss palette stays dark');
 const road=new THREE.MeshLambertMaterial(),walk=new THREE.MeshLambertMaterial();applyLibertyGrass(road,a);applyLibertyGrass(walk,a);assert.equal(road.map,walk.map);assert.equal(a.wrapS,THREE.RepeatWrapping);assert.equal(a.generateMipmaps,true);a.dispose();b.dispose();road.dispose();walk.dispose();
});
