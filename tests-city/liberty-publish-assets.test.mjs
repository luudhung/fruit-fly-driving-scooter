import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {publishLibertyAssets} from '../tools/publish-liberty-assets.mjs';

test('publication copies only referenced browser dependencies and preserves old files and immutable releases',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-publish-')),source=path.join(root,'export'),dest=path.join(root,'public');
 try{
  await fs.mkdir(path.join(source,'tiles'),{recursive:true});await fs.mkdir(path.join(source,'textures'));await fs.mkdir(dest);
  await fs.writeFile(path.join(dest,'old-city.keep'),'unchanged');await fs.writeFile(path.join(source,'original.blend'),'source must stay private');
  const json=Buffer.from(JSON.stringify({asset:{version:'2.0'},images:[{uri:'../textures/a.webp'}]}));
  const padded=Buffer.alloc(Math.ceil(json.length/4)*4,32);json.copy(padded);const glb=Buffer.alloc(20+padded.length);glb.writeUInt32LE(0x46546c67,0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(padded.length,12);glb.writeUInt32LE(0x4e4f534a,16);padded.copy(glb,20);
  await fs.writeFile(path.join(source,'tiles/a.glb'),glb);await fs.writeFile(path.join(source,'textures/a.webp'),'texture');
  await fs.writeFile(path.join(source,'navigation.json'),'{}');await fs.writeFile(path.join(source,'entrances.json'),'[]');await fs.writeFile(path.join(source,'anchor-access.json'),'{}');
  await fs.writeFile(path.join(source,'roads.bin'),'road');await fs.writeFile(path.join(source,'roads-collision.bin'),'bvh');
  const bounds={min:[-10,0,-10],max:[10,20,10]};
  await fs.writeFile(path.join(source,'manifest.json'),JSON.stringify({version:1,name:'test',bounds,spawn:{position:[0,2,0]},tiles:[{id:'a',url:'tiles/a.glb',bytes:glb.length,bounds}],roads:{url:'roads.bin',bytes:4,bvh:{url:'roads-collision.bin',bytes:3}},navigation:{url:'navigation.json'},entrances:'entrances.json',anchorAccess:{url:'anchor-access.json',bytes:2}}));
  const published=await publishLibertyAssets(source,dest),manifest=JSON.parse(await fs.readFile(path.join(dest,'manifest.json'),'utf8'));
  assert.equal(published.files,7);assert.match(manifest.tiles[0].url,new RegExp('^'+published.release+'/tiles/a.glb$'));assert.equal(manifest.roads.bvh.url,published.release+'/roads-collision.bin');assert.equal(manifest.anchorAccess.url,published.release+'/anchor-access.json');assert.equal(await fs.readFile(path.join(dest,manifest.anchorAccess.url),'utf8'),'{}');
  assert.equal(await fs.readFile(path.join(dest,'old-city.keep'),'utf8'),'unchanged');assert.equal(await fs.readFile(path.join(source,'original.blend'),'utf8'),'source must stay private');
  await assert.rejects(fs.access(path.join(dest,published.release,'original.blend')));
  assert.equal((await publishLibertyAssets(source,dest)).release,published.release);
  await fs.writeFile(path.join(dest,published.release,'textures/a.webp'),'tampered');
  await assert.rejects(publishLibertyAssets(source,dest),/Refusing to overwrite/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
