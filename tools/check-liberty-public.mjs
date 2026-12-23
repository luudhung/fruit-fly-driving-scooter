/** Read-only production verification. Never calls the city/private-state API. */
import fs from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{execFileSync}from'node:child_process';
const origin=process.argv[2]||'https://fruit-fly-driving-scooter.vercel.app',output=process.argv[3]||'work/rollout/latest-public-verification.json',local=process.argv.find(a=>a.startsWith('--dist='))?.slice(7)||'dist',digest=b=>createHash('sha256').update(b).digest('hex'),expected=JSON.parse(await fs.readFile(local+'/liberty-build.json'));
const gitDirectory=process.argv.find(a=>a.startsWith('--git-dir='))?.slice(10);
let networkRetries=0;
async function request(url,method='GET'){
 for(let attempt=0;;attempt++)try{
  const r=await fetch(origin+url,{method,signal:AbortSignal.timeout(30000)});
  if(r.status>=500)throw Error('Temporary HTTP '+r.status);
  const bytes=method==='HEAD'?null:Buffer.from(await r.arrayBuffer());
  return{status:r.status,headers:r.headers,bytes};
 }catch(error){if(attempt>=3)throw error;networkRetries++;await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));}
}
async function read(url){const r=await request(url);assert.equal(r.status,200,url);return r.bytes;}
const build=JSON.parse(await read('/liberty-build.json'));assert.deepEqual(build,expected);assert.equal(build.legacyMapReleasesIncluded,0);const manifest=await read('/maps/liberty-city/manifest.json');assert.equal(digest(manifest),digest(await fs.readFile(local+'/maps/liberty-city/manifest.json')));const prefix='/maps/liberty-city/'+build.release+'/',inventoryBytes=await read(prefix+'release-files.json'),inventory=JSON.parse(inventoryBytes);assert.equal(digest(inventoryBytes),digest(await fs.readFile(local+prefix+'release-files.json')));assert.equal(inventory.files,build.mapDependencies);
const failures=[];let next=0,checked=0;await Promise.all(Array.from({length:6},async()=>{for(;;){const record=inventory.records[next++];if(!record)return;try{const r=await request(prefix+record.path,'HEAD');assert.equal(r.status,200);const n=Number(r.headers.get('content-length'));if(n)assert.equal(n,record.bytes);checked++;}catch(e){failures.push({path:record.path,error:e.message});}}}));assert.equal(failures.length,0,JSON.stringify(failures));assert.equal(checked,inventory.files);
const samples=[];for(const record of inventory.records.filter(x=>/code-junctions|source-pavement|overview|skyline|navigation|entrances|city-services|roads\.bin|mask|anchor-access/.test(x.path))){const bytes=await read(prefix+record.path);assert.equal(bytes.length,record.bytes);assert.equal(digest(bytes),record.sha256);samples.push(record.path);}
const old=['/maps/liberty-city/bccddf56ac2ab8e4/skyline-bridge-cables.glb','/maps/liberty-city/bccddf56ac2ab8e4/roads.bin.lcpc','/maps/liberty-city/d6ead45a22516d3c/recipes/source-pavement.json','/maps/liberty-city/63a1be789f6604a2/roads.bin','/maps/liberty-city/63a1be789f6604a2/overview.glb','/play.html','/bench.html','/upstream.html'];for(const url of old){const r=await request(url,'HEAD');assert.equal(r.status,404,url);}
const html=await read('/fulllife.html');assert.equal(digest(html),digest(await fs.readFile(local+'/fulllife.html')));const report={status:'passed',checkedAt:new Date().toISOString(),origin,commit:execFileSync('git',[...(gitDirectory?['--git-dir='+gitDirectory]:[]),'rev-parse','HEAD'],{encoding:'utf8'}).trim(),build,publicHtmlExact:true,manifestExact:true,inventoryExact:true,mapDependencyHeads:checked,contentSamplesExact:samples,excludedUrls404:old,networkRetries,privateWorldTouched:false};await fs.mkdir(path.dirname(output),{recursive:true});await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
