import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import * as THREE from 'three';
import {buildProceduralRoads} from '../tools/build-liberty-procedural-roads.mjs';
import {createLibertyRoads} from '../src/liberty-procedural-roads.ts';
import {LibertyMapRenderer} from '../src/liberty-map-renderer.ts';
import {roadCoverageProbe} from '../tools/liberty-road-coverage.mjs';
const square=(x,y,z,kind='road')=>[{a:[x,y,z],b:[x,y,z+10],c:[x+10,y,z],kind},{a:[x+10,y,z],b:[x,y,z+10],c:[x+10,y,z+10],kind}];
test('code-generated roads preserve exact footprints, distinct bridge elevation and a disconnected shore gap',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-roads-'));try{
  await fs.mkdir(path.join(dir,'road-surfaces'));await fs.writeFile(path.join(dir,'manifest.json'),'{}');
  await fs.writeFile(path.join(dir,'road-surfaces/a.json'),JSON.stringify({triangles:[...square(0,0,0),...square(0,12,0),...square(30,0,0,'walk')]}));
  const report=await buildProceduralRoads(dir);assert.equal(report.triangles,6);const raw=await fs.readFile(path.join(dir,'roads.bin')),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),root=createLibertyRoads(buffer);root.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(new THREE.Vector3(5,20,5),new THREE.Vector3(0,-1,0));assert.deepEqual(ray.intersectObject(root,true).map(h=>h.point.y).filter((v,i,a)=>a.indexOf(v)===i),[12,0]);
  ray.set(new THREE.Vector3(20,20,5),new THREE.Vector3(0,-1,0));assert.equal(ray.intersectObject(root,true).length,0,'no invented surface spans the gap');
  const world=new LibertyMapRenderer(new THREE.Scene());await world.load({version:1,name:'test',bounds:{min:[-100,-10,-100],max:[100,30,100]},spawn:{position:[5,2,5]},tiles:[{id:'a',url:'unused.glb',bytes:1,bounds:{min:[-100,-10,-100],max:[100,30,100]}}]},'https://example.com/manifest.json');
  await world.addStaticAsset(root);assert.equal(root.children[0].visible,true,'the same procedural mesh must be drawn as well as used for collision');assert.equal(world.groundHeight(5,5,20),12);world.dispose();
  assert.equal(JSON.parse(await fs.readFile(path.join(dir,'manifest.json'))).roads.bytes,report.bytes);assert.throws(()=>createLibertyRoads(buffer.slice(0,21)),/Invalid/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('coverage checks find a missing sidewalk fragment without accepting another bridge grade',()=>{
 const p=[0,0,0,0,0,10,10,0,0],probe=roadCoverageProbe(p,[0,1,2]);
 assert.equal(probe.missing({a:[1,0,1],b:[1,0,2],c:[2,0,1]}),false);
 assert.equal(probe.missing({a:[8,0,8],b:[8,0,9],c:[9,0,8]}),true);
 assert.equal(probe.missing({a:[1,12,1],b:[1,12,2],c:[2,12,1]}),true);
 assert.equal(probe.stats().testedSamples,12);probe.dispose();
});
test('drawing chunks share floor buffers while one exact collision mesh keeps a tile border walkable',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-road-chunks-'));try{
  await fs.mkdir(path.join(dir,'road-surfaces'));await fs.writeFile(path.join(dir,'manifest.json'),'{}');await fs.writeFile(path.join(dir,'road-surfaces/a.json'),JSON.stringify({triangles:square(250,0,0)}));await buildProceduralRoads(dir);
  const b=await fs.readFile(path.join(dir,'roads.bin')),root=createLibertyRoads(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)),draws=root.children.filter(o=>o.visible);assert.equal(draws.length,2);assert.equal(draws[0].geometry.attributes.position,draws[1].geometry.attributes.position);assert.ok(draws.every(m=>m.geometry.boundingBox.max.x<=260));
  const world=new LibertyMapRenderer(new THREE.Scene(),{worldScale:.7});await world.load({version:1,name:'test',bounds:{min:[0,-5,-100],max:[1000,10,100]},spawn:{position:[255,2,5]},tiles:[{id:'a',url:'unused.glb',bytes:1,bounds:{min:[0,-5,-100],max:[1000,10,100]}}]},'http://example.com/map.json');await world.addStaticAsset(root);
  for(let x=250.1;x<260;x+=.1)assert.equal(world.groundHeight(x*.7,5*.7,2),0);assert.equal(world.stats.triangles,2,'hidden physics does not double the render triangle budget');assert.ok(root.groundGeometry.boundsTree);assert.ok(draws.every(m=>!m.geometry.boundsTree),'only one full collision tree is built');world.dispose();
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('render roads retain steep ramps and tiny sidewalk faces omitted by navigation or welding',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-road-slivers-'));try{
  await fs.mkdir(path.join(dir,'road-surfaces'));await fs.writeFile(path.join(dir,'manifest.json'),'{}');
  const triangles=[{a:[0,0,0],b:[0,9,10],c:[10,0,0],kind:'road'},
   {a:[30,0,0],b:[30,0,1],c:[30.004,0,0],kind:'walk'}];
  await fs.writeFile(path.join(dir,'road-surfaces/a.json'),JSON.stringify({triangles}));
  const report=await buildProceduralRoads(dir),raw=await fs.readFile(path.join(dir,'roads.bin'));
  const root=createLibertyRoads(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));root.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(new THREE.Vector3(2,20,2),new THREE.Vector3(0,-1,0));assert.ok(Math.abs(ray.intersectObject(root,true)[0].point.y-1.8)<1e-4);
  ray.set(new THREE.Vector3(30.001,2,.2),new THREE.Vector3(0,-1,0));assert.ok(ray.intersectObject(root,true).length,'narrow sidewalk is restored rather than erased by welding');
  assert.ok(report.coverage.restoredSourceTriangles>=1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
