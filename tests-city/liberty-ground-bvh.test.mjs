import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import * as THREE from 'three';import {MeshBVH} from 'three-mesh-bvh';
import {buildProceduralRoads} from '../tools/build-liberty-procedural-roads.mjs';import {buildGroundBVH} from '../tools/build-liberty-ground-bvh.mjs';import {createLibertyRoads} from '../src/liberty-procedural-roads.ts';import {installLibertyGroundBVH} from '../src/liberty-ground-bvh.ts';import {LibertyMapRenderer} from '../src/liberty-map-renderer.ts';
test('offline collision preserves bridge grades and rejects a different road binary or truncated tree',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-ground-bvh-'));try{
  await fs.mkdir(path.join(dir,'road-surfaces'));await fs.writeFile(path.join(dir,'manifest.json'),'{}');const triangles=[];
  for(const y of [0,12])triangles.push({a:[0,y,0],b:[0,y,10],c:[10,y,0],kind:'road'},{a:[10,y,0],b:[0,y,10],c:[10,y,10],kind:'road'});
  await fs.writeFile(path.join(dir,'road-surfaces/a.json'),JSON.stringify({triangles}));await buildProceduralRoads(dir);await buildGroundBVH(dir,'roads');
  const array=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),source=array(await fs.readFile(path.join(dir,'roads.bin'))),bvh=array(await fs.readFile(path.join(dir,'roads-collision.bin'))),root=createLibertyRoads(source);
  await installLibertyGroundBVH(root.groundGeometry,source,bvh);assert.ok(root.groundGeometry.boundsTree instanceof MeshBVH);
  const world=new LibertyMapRenderer(new THREE.Scene(),{worldScale:.7});await world.load({version:1,name:'test',bounds:{min:[-100,-5,-100],max:[100,30,100]},spawn:{position:[5,2,5]},tiles:[{id:'a',url:'unused.glb',bytes:1,bounds:{min:[-100,-5,-100],max:[100,30,100]}}]},'http://example.com/map.json');await world.addStaticAsset(root);assert.ok(Math.abs(world.groundHeight(3.5,3.5,20)-8.4)<1e-5);assert.ok(Math.abs(world.groundHeight(3.5,3.5,5))<1e-6);world.dispose();
  const second=createLibertyRoads(source),different=source.slice(0);new Uint8Array(different)[different.byteLength-1]^=1;
  await assert.rejects(installLibertyGroundBVH(second.groundGeometry,different,bvh),/fingerprint/);await assert.rejects(installLibertyGroundBVH(second.groundGeometry,source,bvh.slice(0,-1)),/size|root/);
  const manifest=JSON.parse(await fs.readFile(path.join(dir,'manifest.json')));assert.equal(manifest.roads.bvh.bytes,bvh.byteLength);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
