/** Independent-process memory and exact-route parity against the actual
 * published source graph, approved repairs and verified access policy. */
import fs from'node:fs/promises';import path from'node:path';import{fileURLToPath}from'node:url';import{execFile}from'node:child_process';import{promisify}from'node:util';import{createHash}from'node:crypto';import assert from'node:assert/strict';
import{decodeLibertyCompactAssetNode}from'./liberty-compact-assets.mjs';
import{readLibertyRoutingSource}from'../src/liberty-routing-source.ts';
import{LibertyRoadRepairs}from'../src/liberty-road-repairs.ts';
import{createLibertyAnchorAccess}from'../worker/liberty-anchor-access.mjs';
import{createLibertyNavigation,unpackLibertyGraph}from'../worker/liberty-world.mjs';
import{buildLibertyRoutingTables,createLibertyTableNavigation,routingTableIndex,routingTableNode}from'../worker/liberty-routing-tables.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const columnProof=t=>Object.fromEntries([...['positions','nodeModes','viaOffsets','viaPositions','edgeModes','costs','offsets','neighbors','arcEdges'].map(key=>[key,createHash('sha256').update(new Uint8Array(t[key].buffer,t[key].byteOffset,t[key].byteLength)).digest('hex')]),...Object.entries(t.components).map(([key,a])=>['component:'+key,createHash('sha256').update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)).digest('hex')]),['labels',hash(t.labels)],['bins',hash([...t.bins].map(([key,a])=>[key,[...a]]))]]);
const phase=process.argv[2];
if(!['reference','tables','direct'].includes(phase)){
 const runs=await Promise.all(['reference','tables','direct'].map(async mode=>{const result=await promisify(execFile)(process.execPath,['--expose-gc',fileURLToPath(import.meta.url),mode],{maxBuffer:8*1024*1024});return JSON.parse(result.stdout);}));
 const[a,b,c]=runs;assert.deepEqual(c.routes,a.routes);assert.deepEqual(c.nearest,a.nearest);assert.deepEqual(c.components,a.components);assert.equal(c.edges,a.edges);assert.equal(c.sourceFormat,'packed-columns');assert.deepEqual(c.columnProof,b.columnProof);assert.deepEqual(b.routes,a.routes);assert.deepEqual(b.nearest,a.nearest);assert.deepEqual(b.components,a.components);assert.equal(b.edges,a.edges);assert.ok(b.retained.heapUsed+b.retained.arrayBuffers<a.retained.heapUsed+a.retained.arrayBuffers,'Indexed source graph must actually reduce measured retained JS/array memory');
 const report={status:'passed-exact-source-routing-and-memory',scope:'Same published source coordinates/topology, approved repair edges and verified door access. Separate Node processes; not GPU or full game memory.',reference:a,tables:b,direct:c,retainedBytesSaved:a.retained.heapUsed+a.retained.arrayBuffers-b.retained.heapUsed-b.retained.arrayBuffers};await fs.writeFile('work/direct-routing-parity.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,routePairs:a.routes.length,retainedBytesSaved:report.retainedBytesSaved,tableBytes:b.stats.tableBytes,searchBytes:b.stats.searchBytes,directRetained:c.retained}));
}else{
 global.gc();const before=process.memoryUsage();let nav;
 async function load(){const root='public/maps/liberty-city',manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'))),read=async asset=>decodeLibertyCompactAssetNode(await fs.readFile(path.join(root,asset.url))),repairs=new LibertyRoadRepairs(JSON.parse(await read(manifest.roadRepairs))),accessData=JSON.parse(await read(manifest.anchorAccess));
  if(phase==='direct'){const loaded=await readLibertyRoutingSource(new Response(await fs.readFile(path.join(root,manifest.navigation.url))),{extraEdges:get=>repairs.edgesFor(get)},{compact:manifest.navigation.compact,expectedStoredBytes:manifest.navigation.bytes});assert.equal(loaded.fingerprint,accessData.fingerprints.navigation);const t=loaded.tables,access=createLibertyAnchorAccess(accessData,{nodeById:id=>{const index=routingTableIndex(t,id);return index<0?null:routingTableNode(t,index);}});const nav=createLibertyTableNavigation(t,{anchorAllowed:access.allowed,maxExpansions:250000,maxCachedRoutes:0});nav.sourceFormat=loaded.format;nav.columnProof=columnProof(t);return nav;}
  const source=JSON.parse(await read(manifest.navigation));
  if(phase==='reference'){const graph=repairs.apply(source),access=createLibertyAnchorAccess(accessData,graph);return createLibertyNavigation(graph,{anchorAllowed:access.allowed,maxExpansions:250000,maxCachedRoutes:0});}
  const t=buildLibertyRoutingTables(source,{extraEdges:get=>repairs.edgesFor(get)}),access=createLibertyAnchorAccess(accessData,{nodeById:id=>{const index=routingTableIndex(t,id);return index<0?null:routingTableNode(t,index);}});const nav=createLibertyTableNavigation(t,{anchorAllowed:access.allowed,maxExpansions:250000,maxCachedRoutes:0});nav.columnProof=columnProof(t);return nav;
 }
 const start=performance.now();nav=await load();global.gc();global.gc();const loaded=process.memoryUsage(),retained=Object.fromEntries(['heapUsed','arrayBuffers','external','rss'].map(k=>[k,loaded[k]-before[k]]));
 const proof=JSON.parse(await fs.readFile('validation/liberty-integration/browser-anchor-routing.json')),cases=proof.cases;const routes=[],nearest=[];let routeMs=0;
 for(const c of cases){const mode=c.mode||'walk';nearest.push([nav.nearest(c.from,mode),nav.nearest(c.to,mode)]);const at=performance.now(),r=nav.route(c.from,c.to,mode);routeMs+=performance.now()-at;routes.push({mode,hash:hash(r),points:r.length});}
 console.log(JSON.stringify({phase,columnProof:nav.columnProof||null,sourceFormat:nav.sourceFormat||'source-json',loadMs:performance.now()-start-routeMs,retained,routes,nearest,routeMs,components:nav.stats().components,edges:nav.stats().edges,stats:nav.stats()}));
}
