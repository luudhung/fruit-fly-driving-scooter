import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {configureLibertyAtlas} from '../src/liberty-atlas-material.ts';

test('atlas shaders preserve repeating source UVs and mip derivatives without tinting the texture by its cell coordinates',()=>{
 const material=new THREE.MeshStandardMaterial();material.userData.libertyAtlas=true;configureLibertyAtlas(material);
 const shader={fragmentShader:'#include <color_fragment>\n#include <map_fragment>'} as Parameters<typeof material.onBeforeCompile>[0];
 material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
 assert.equal(material.vertexColors,true);assert.match(shader.fragmentShader,/fract\( vMapUv \)/);assert.match(shader.fragmentShader,/dFdx\( vMapUv \)/);assert.doesNotMatch(shader.fragmentShader,/diffuseColor \*= vColor/);
 assert.match(material.customProgramCacheKey(),/liberty-atlas-v1/);const hook=material.onBeforeCompile;configureLibertyAtlas(material);assert.equal(material.onBeforeCompile,hook);
});
test('normal overview vertex colors and existing city materials retain their original shaders',()=>{
 const material=new THREE.MeshBasicMaterial({vertexColors:true}),hook=material.onBeforeCompile,key=material.customProgramCacheKey();configureLibertyAtlas(material);assert.equal(material.onBeforeCompile,hook);assert.equal(material.customProgramCacheKey(),key);assert.equal(material.vertexColors,true);
});

test('lightweight diffuse lighting retains the identical atlas UV contract',()=>{
 const material=new THREE.MeshLambertMaterial();material.userData.libertyAtlas=true;configureLibertyAtlas(material);
 const shader={fragmentShader:'#include <color_fragment>\n#include <map_fragment>'} as Parameters<typeof material.onBeforeCompile>[0];material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
 assert.match(shader.fragmentShader,/textureGrad/);assert.match(shader.fragmentShader,/fract\( vMapUv \)/);assert.equal(material.vertexColors,true);
});
