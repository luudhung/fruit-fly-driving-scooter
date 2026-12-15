import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const origin=process.argv[2]||'https://fruit-fly-driving-scooter.vercel.app',commit=process.argv[3]||'unrecorded',expected=JSON.parse(await fs.readFile('dist/maps/liberty-city/manifest.json'));
const digest=b=>createHash('sha256').update(b).digest('hex');
async function read(p){const r=await fetch(origin+p,{signal:AbortSignal.timeout(60000)});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer());}
const build=JSON.parse(await read('/liberty-build.json'));
assert.equal(build.release,expected.release);assert.equal(build.legacyMapReleasesIncluded,0);
const manifest=await read('/maps/liberty-city/manifest.json');assert.equal(digest(manifest),digest(await fs.readFile('dist/maps/liberty-city/manifest.json')));
const prefix='/maps/liberty-city/'+build.release+'/';
const inventoryBytes=await read(prefix+'release-files.json');const inventory=JSON.parse(inventoryBytes);
assert.equal(digest(inventoryBytes),digest(await fs.readFile('dist'+prefix+'release-files.json')));
const failures=[];let next=0,checked=0;
await Promise.all(Array.from({length:8},async()=>{for(;;){const record=inventory.records[next++];if(!record)return;try{const r=await fetch(origin+prefix+record.path,{method:'HEAD',signal:AbortSignal.timeout(60000)});assert.equal(r.status,200);const n=Number(r.headers.get('content-length'));if(n)assert.equal(n,record.bytes);checked++;}catch(e){failures.push({path:record.path,error:e.message});}}}));
assert.equal(failures.length,0,JSON.stringify(failures));assert.equal(checked,inventory.files);
const samples=[];
for(const record of inventory.records.filter(x=>/skyline|navigation|entrances|city-services|metro|source-pavement|roads\.bin|tiles\/code-4_6\.glb|far-tiles\/4_6\.glb/.test(x.path)).slice(0,10)){
 const bytes=await read(prefix+record.path);assert.equal(bytes.length,record.bytes);assert.equal(digest(bytes),record.sha256);samples.push(record.path);
}
const oldUrls=['/maps/liberty-city/bfa7a4b254b937be/recipes/source-pavement.json','/maps/liberty-city/c6ce6db759afc14e/a0825d63f73ae196/tiles/code-2_2.glb.lcpc','/maps/liberty-city/40e81add3848863e/a0825d63f73ae196/tiles/4_6.glb.lcpc','/maps/liberty-city/5f8bb748e5c8642b/a0825d63f73ae196/overview.glb.lcpc','/maps/liberty-city/63a1be789f6604a2/roads.bin','/maps/liberty-city/63a1be789f6604a2/overview.glb','/play.html','/bench.html','/upstream.html'];
const excluded=[];for(const url of oldUrls){const r=await fetch(origin+url,{method:'HEAD',signal:AbortSignal.timeout(60000)});assert.equal(r.status,404,url);excluded.push(url);}
const html=await read('/fulllife.html');assert.equal(digest(html),digest(await fs.readFile('dist/fulllife.html')));
const report={status:'passed',checkedAt:new Date().toISOString(),origin,commit,build,publicHtmlExact:true,manifestExact:true,inventoryExact:true,mapDependencyHeads:checked,contentSamplesExact:samples,excludedUrls404:excluded};
await fs.writeFile('work/rollout/current-public-verification.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
