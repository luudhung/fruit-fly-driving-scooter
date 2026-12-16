import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {publishLibertyAssets} from '../tools/publish-liberty-assets.mjs';
import {parseLibertyManifest} from '../src/liberty-map-manifest.ts';
import {encodeLibertyCompactAsset,chooseLibertyCompactAsset} from '../tools/liberty-compact-assets.mjs';
import {decodeLibertyCompactAsset} from '../src/liberty-compact-assets.ts';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const arrayBuffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
const bounds={min:[0,0,0],max:[1,1,1]};
function glb(uri){
 const json=Buffer.from(JSON.stringify({asset:{version:'2.0'},images:[{uri}],scenes:[{nodes:[]}],scene:0})),length=Math.ceil(json.length/4)*4,bytes=Buffer.alloc(20+length,32);
 bytes.writeUInt32LE(0x46546c67,0);bytes.writeUInt32LE(2,4);bytes.writeUInt32LE(bytes.length,8);bytes.writeUInt32LE(length,12);bytes.writeUInt32LE(0x4e4f534a,16);json.copy(bytes,20);return bytes;
}
async function fixture(t){
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-compact-publish-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const source=path.join(temporary,'source'),destination=path.join(temporary,'destination');await fs.mkdir(source);
 const raw=new Map();
 const put=async(relative,bytes,compact=true,transform='identity')=>{
  raw.set(relative,bytes);const stored=compact?encodeLibertyCompactAsset(bytes,{transform}):bytes,url=relative+(compact?'.lcpc':'');
  await fs.mkdir(path.dirname(path.join(source,url)),{recursive:true});await fs.writeFile(path.join(source,url),stored);
  return{url,bytes:stored.length,...(compact?{compact:{format:'liberty-compact-v1',sourceUrl:relative,decodedBytes:bytes.length,decodedSha256:sha(bytes)}}:{})};
 };
 const tile=await put('tiles/example.glb',glb('../textures/shared.png'));await put('textures/shared.png',Buffer.from([137,80,78,71]),false);
 const graph={version:1,format:'liberty-navigation-packed-v2',labels:{0:'entrance-a',1:'entrance-b'},nodes:[[0,0,0],[1,0,1,2]],edges:[[0,1,[.3333333333333333,0,.5],2]]};
 const navigation=await put('navigation.json',Buffer.from(JSON.stringify(graph)),true,'navigation-v2');
 const road=Buffer.alloc(68);[0x4452434c,1,3,3,3].forEach((n,i)=>road.writeUInt32LE(n,i*4));[0,0,0,1,0,0,0,0,1].forEach((n,i)=>road.writeFloatLE(n,20+i*4));[0,1,2].forEach((n,i)=>road.writeUInt32LE(n,56+i*4));
 const roads=await put('roads.bin',road),collision=Buffer.alloc(104);[0x5642434c,1,3,3,1,4,1,1].forEach((n,i)=>collision.writeUInt32LE(n,i*4));createHash('sha256').update(road).digest().copy(collision,32);collision.writeUInt32LE(32,64);roads.bvh=await put('roads-collision.bin',collision);
 const mask=Buffer.alloc(17);[0x4d44434c,1,1,1].forEach((n,i)=>mask.writeUInt32LE(n,i*4));mask[16]=1;roads.drivingMask=await put('driving-mask.bin',mask);
 const manifest={version:1,name:'compact fixture',bounds,spawn:{position:[0,0,0],tileId:'stable-tile-id'},tiles:[{...tile,id:'stable-tile-id',bounds}],navigation,roads};
 const save=()=>fs.writeFile(path.join(source,'manifest.json'),JSON.stringify(manifest));await save();
 return{source,destination,manifest,raw,save};
}

test('publisher copies only compact dependencies and loads their immutable release URLs',async t=>{
 const f=await fixture(t),result=await publishLibertyAssets(f.source,f.destination),manifest=JSON.parse(await fs.readFile(path.join(f.destination,'manifest.json')));
 assert.equal(result.files,6,'encoded GLB, external image, nav, road, BVH and mask');
 assert.equal(manifest.tiles[0].id,'stable-tile-id');assert.equal(manifest.navigation.compact.sourceUrl,'navigation.json');
 const report=JSON.parse(await fs.readFile(path.join(f.destination,result.release,'release-files.json')));
 for(const record of report.records){
  const file=path.join(f.destination,result.release,record.path),stored=await fs.readFile(file);
  assert.equal(record.bytes,stored.length);assert.equal(record.sha256,sha(stored));
  const sourceUrl=record.path.replace(/\.lcpc$/,'');
  assert.deepEqual(Buffer.from(await decodeLibertyCompactAsset(arrayBuffer(stored))),f.raw.get(sourceUrl));
  if(record.path.endsWith('.lcpc')){assert.equal(record.decodedBytes,f.raw.get(sourceUrl).length);assert.equal(record.decodedSha256,sha(f.raw.get(sourceUrl)));await assert.rejects(fs.access(path.join(f.destination,result.release,sourceUrl)));}
 }
 for(const asset of [manifest.tiles[0],manifest.navigation,manifest.roads,manifest.roads.bvh,manifest.roads.drivingMask]){
  assert.ok(asset.url.startsWith(result.release+'/'));assert.ok(asset.url.endsWith('.lcpc'));
  const bytes=await fs.readFile(path.join(f.destination,asset.url));assert.equal(bytes.length,asset.bytes);
  assert.deepEqual(Buffer.from(await decodeLibertyCompactAsset(arrayBuffer(bytes),{compact:asset.compact})),f.raw.get(asset.compact.sourceUrl));
 }
 assert.deepEqual(await publishLibertyAssets(f.source,f.destination),result,'same input publishes the same immutable release');
});
test('reviewed source pavement is a required immutable browser dependency',async t=>{
 const f=await fixture(t),bytes=Buffer.from(JSON.stringify({version:1,coordinateSpace:'native-y-up',patches:[]}));await fs.mkdir(path.join(f.source,'recipes'));await fs.writeFile(path.join(f.source,'recipes/pavement.json'),bytes);f.manifest.pavementPatches={url:'recipes/pavement.json',bytes:bytes.length};await f.save();const result=await publishLibertyAssets(f.source,f.destination),m=JSON.parse(await fs.readFile(path.join(f.destination,'manifest.json')));assert.equal(result.files,7);assert.equal(m.pavementPatches.url,result.release+'/recipes/pavement.json');assert.deepEqual(await fs.readFile(path.join(f.destination,m.pavementPatches.url)),bytes);
});

test('publisher rejects mismatched stored size, decoded metadata and corrupted payloads',async t=>{
 const f=await fixture(t),original=structuredClone(f.manifest);
 f.manifest.roads.bytes++;await f.save();await assert.rejects(publishLibertyAssets(f.source,f.destination),/byte count mismatch/);
 Object.assign(f.manifest,structuredClone(original));f.manifest.roads.compact.decodedSha256='0'.repeat(64);await f.save();await assert.rejects(publishLibertyAssets(f.source,f.destination),/metadata mismatch/);
 Object.assign(f.manifest,structuredClone(original));await f.save();
 const file=path.join(f.source,f.manifest.roads.url),bytes=await fs.readFile(file);bytes[32]^=1;await fs.writeFile(file,bytes);
 await assert.rejects(publishLibertyAssets(f.source,f.destination),/metadata mismatch/);
});

test('compact GLB external dependencies cannot escape the map directory',async t=>{
 const f=await fixture(t),asset=f.manifest.tiles[0],raw=glb('../../escape.png'),stored=encodeLibertyCompactAsset(raw);
 asset.bytes=stored.length;asset.compact.decodedBytes=raw.length;asset.compact.decodedSha256=sha(raw);await fs.writeFile(path.join(f.source,asset.url),stored);await f.save();
 await assert.rejects(publishLibertyAssets(f.source,f.destination),/escapes export directory/);
});

test('manifest validation preserves separate stored and decoded sizes',async t=>{
 const f=await fixture(t);assert.equal(parseLibertyManifest(f.manifest),f.manifest);
 const bad=structuredClone(f.manifest);bad.tiles[0].compact.decodedBytes=-1;assert.throws(()=>parseLibertyManifest(bad),/Invalid Liberty City tile/);
 const badNav=structuredClone(f.manifest);badNav.navigation.compact.decodedSha256='bad';assert.throws(()=>parseLibertyManifest(badNav),/Invalid Liberty City manifest/);
});

test('code junction templates are fingerprinted and published as required release assets',async t=>{
 const f=await fixture(t),raw=Buffer.from('LCJC source junction fixture'),asset=chooseLibertyCompactAsset(raw,{sourceUrl:'recipes/junctions.lcjc',minBytesSaved:-1000}),url='recipes/junctions.lcjc'+(asset.compact?'.lcpc':'');await fs.mkdir(path.join(f.source,'recipes'));await fs.writeFile(path.join(f.source,url),asset.bytes);f.manifest.codeCrossings={url,bytes:asset.bytes.length,...(asset.compact?{compact:asset.compact}:{})};await f.save();const r=await publishLibertyAssets(f.source,f.destination),m=JSON.parse(await fs.readFile(path.join(f.destination,'manifest.json')));assert.equal(r.files,7);assert.equal(m.codeCrossings.url,r.release+'/'+url);assert.deepEqual(Buffer.from(await decodeLibertyCompactAsset(arrayBuffer(await fs.readFile(path.join(f.destination,m.codeCrossings.url))),{compact:m.codeCrossings.compact})),raw);
 f.manifest.codeCrossings.bytes++;await f.save();await assert.rejects(publishLibertyAssets(f.source,f.destination),/byte count mismatch/);
});
