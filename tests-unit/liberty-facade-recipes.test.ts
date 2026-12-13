import {test}from'node:test';import assert from'node:assert/strict';import*as THREE from'three';
import{LibertyFacadeRecipes}from'../src/liberty-facade-recipes.ts';import{configureLibertyFacadeMaterial}from'../src/liberty-facade-material.ts';import{configureLibertyAtlas}from'../src/liberty-atlas-material.ts';import{LibertyWindowBuildings}from'../src/liberty-window-buildings.ts';
const recipe={version:1,atlases:[{name:'atlas-test.webp',size:1024,cellPixels:64,slots:{'1,0':{kind:'glass',srgb:[120,140,160],sourceImage:'named_windows.tga'}}}]};
function facade(){const m=new THREE.MeshLambertMaterial({map:new THREE.Texture()});m.map!.userData.libertyTextureURL='https://local.test/immutable/textures/atlas-test.webp|srgb';m.userData.libertyAtlas=true;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([100,15,110,120,60,110,150,30,110],3));g.setAttribute('color',new THREE.Float32BufferAttribute([66/1024,2/1024,60/1024,130/1024,2/1024,60/1024,66/1024,2/1024,60/1024],3));return new THREE.Mesh(g,m);}
test('named source glass becomes a code style; neighbouring artwork remains source art',()=>{
 const mesh=facade();new LibertyFacadeRecipes(recipe).apply(mesh);const a=mesh.geometry.getAttribute('libertyFacadeCode');assert.equal(a.getX(0),3);assert.equal(a.getX(1),0);assert.equal(a.normalized,false);assert.equal(a.getX(2),3);assert.equal(mesh.material.userData.libertyFacadeRecipes,true);
});
test('building eligibility remains independent from glass material attribution',()=>{
 const mesh=facade();mesh.updateMatrixWorld();new LibertyWindowBuildings([{min:[99,0,99],max:[121,70,121]}],[{min:[140,0,100],max:[160,70,120]}]).apply(mesh,1);new LibertyFacadeRecipes(recipe).apply(mesh);
 assert.deepEqual([...mesh.geometry.getAttribute('libertyWindowEligible').array],[255,255,0]);assert.equal(mesh.geometry.getAttribute('libertyFacadeCode').getX(2),3,'a glass recipe does not override bridge exclusion');
});
test('corrupt recipe dimensions, palette and out-of-bounds slots are rejected before allocating buffers',()=>{
 for(const modify of[(r:any)=>r.atlases[0].size=NaN,(r:any)=>r.atlases[0].slots['1,0'].srgb[0]=256,(r:any)=>r.atlases[0].slots['100,0']=r.atlases[0].slots['1,0'],(r:any)=>r.atlases[0].name='../a.webp']){const r=structuredClone(recipe);modify(r);assert.throws(()=>new LibertyFacadeRecipes(r));}
});
test('atlas and procedural facade shaders compose; lights do not depend on old texture dark pixels',()=>{
 const mesh=facade(),m=mesh.material;new LibertyFacadeRecipes(recipe).apply(mesh);configureLibertyAtlas(m);configureLibertyFacadeMaterial(m,{value:1},.7);
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <color_fragment>\n#include <map_fragment>\n#include <alphamap_fragment>\n#include <emissivemap_fragment>'};m.onBeforeCompile(shader as never,{} as never);
 assert.match(shader.fragmentShader,/textureGrad/);assert.match(shader.fragmentShader,/vFacadeEligible>0\.99/);assert.match(shader.fragmentShader,/diffuseColor.rgb=mix\(frameColor,cleanGlass,glass\)/);assert.match(shader.fragmentShader,/facadeWindow=glass\*occupied\*resolved/);assert.doesNotMatch(shader.fragmentShader,/libertyRoomHash|libertyWindowNight/);
 const hook=m.onBeforeCompile;configureLibertyFacadeMaterial(m,{value:0},.7);assert.equal(m.onBeforeCompile,hook);
});
test('retiring alpha night decals exposes original wall geometry and never deletes an excluded bridge face',()=>{
 const mesh=facade(),g=mesh.geometry;
 g.setAttribute('position',new THREE.Float32BufferAttribute([0,1,0,1,1,0,0,2,0, 0,1,0,1,1,0,0,2,0, 0,1,0,1,1,0,0,2,0],3));
 const data=new Float32Array(9*4);for(let i=0;i<9;i++){data[i*4]=(i<3?66:130)/1024;data[i*4+1]=2/1024;data[i*4+2]=60/1024;data[i*4+3]=123;}
 g.setAttribute('color',new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(data,4),3,0));
 g.setAttribute('libertyWindowEligible',new THREE.Uint8BufferAttribute([255,255,255,255,255,255,0,0,0],1,true));
 g.setIndex([0,1,2,3,4,5,6,7,8]);
 const r={version:1,atlases:[{name:'atlas-test.webp',size:1024,cellPixels:64,slots:{'2,0':{kind:'old-window-light',srgb:[130,120,90],sourceImage:'nightwin_alpha.tga'}}}]};
 new LibertyFacadeRecipes(r).apply(mesh);
 assert.equal(mesh.userData.libertyRetiredWindowTriangles,1);assert.equal(mesh.geometry.index!.count,6);assert.equal(mesh.geometry.getAttribute('position').count,6);assert.equal(g.index!.count,9,'shared input geometry remains unchanged');
 assert.equal(mesh.geometry.getAttribute('color').getX(0),66/1024);assert.equal(mesh.geometry.getAttribute('libertyWindowEligible').getX(3),0);
});
