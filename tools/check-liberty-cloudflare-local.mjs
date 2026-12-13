/** Actual workerd/SQLite roundtrip on a new localhost-only synthetic city.
 * Start Wrangler with --local, isolated --persist-to and NEURAL_ENABLED:0.
 * No API credentials, world snapshots or resident records enter the report. */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {MAP_VERSION} from '../worker/city-map.mjs';
import {projectLocalDocument,diffLocalDocument} from '../worker/local-host-delta.mjs';

const phase=process.argv[2]||'write',origin=new URL(process.argv[3]||'http://127.0.0.1:18789');
assert.equal(origin.protocol,'http:');assert.ok(['127.0.0.1','localhost'].includes(origin.hostname),'Only an isolated local Worker is allowed');
assert.ok(['write','resume'].includes(phase));
const out=path.resolve(process.argv[4]||'work/cloudflare-local-proof');await fs.mkdir(out,{recursive:true});
const credential=path.join(out,'local-only-resume.json'),reportFile=path.join(out,'report.json');
// Object field insertion order is not city state. The compact decoder may emit
// the same exact fields in shared-column order; array/waypoint order is retained.
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const digest=value=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const identity=state=>({population:state.flies.length,brainIds:digest(state.flies.map(f=>[f.id,f.alive,f.brain?.id])),finances:digest(state.flies.map(f=>[f.id,f.money,f.bankBalance,f.debt])),routes:digest(state.flies.map(f=>[f.id,f.routeWaypoints,f.movementTrace])),age:state.simulationAgeSeconds});
async function request(endpoint,body,gzip=false){const response=await fetch(new URL('/api/civilization/local/'+endpoint,origin),{method:'POST',headers:{'content-type':gzip?'application/x-city-delta+gzip':'application/json'},body:gzip?gzipSync(JSON.stringify(body)):JSON.stringify(body),signal:AbortSignal.timeout(180000)});const data=await response.json();return{status:response.status,data};}
if(phase==='write'){
 const report={status:'running',runtime:'real-local-workerd-and-SQLite',productionTouched:false};await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');
 const claim=await request('claim',{clientProtocol:3,clientMapVersion:MAP_VERSION});assert.equal(claim.status,200);assert.equal(claim.data.granted,true);assert.ok(claim.data.deltaFeatures.includes('flat-route-records-v1'));
 const {state,lease}=claim.data;const before=projectLocalDocument(state);report.initial=identity(state);
 const engine=await import('../worker/civilization-engine.mjs');engine.setCityProfile('liberty');engine.setNeuralSyncEnabled(false);engine.restoreState(structuredClone(state));await engine.tick({gameSeconds:120,syncBrain:false,serialized:true,perceptionBudget:256});
 const after=JSON.parse(JSON.stringify(engine.getRawState())),patch=diffLocalDocument(before,projectLocalDocument(after),{flatRouteRecords:true});report.patchBytes=Buffer.byteLength(JSON.stringify(patch));
 assert.ok(JSON.stringify(patch).includes('[3,'),'Exercise compact route records through the actual server');
 const body={token:lease.token,epoch:lease.epoch,sequence:1,baseSequence:0,patch};
 const saved=await request('checkpoint',body,true);assert.equal(saved.status,200,JSON.stringify(saved.data));assert.equal(saved.data.sequence,1);assert.equal(saved.data.ok,true);report.acceptedSequence=1;
 const duplicate=await request('checkpoint',body,true);assert.equal(duplicate.status,200);assert.equal(duplicate.data.duplicate,true);report.duplicateIdempotent=true;
 // An invalid route patch must not advance the durable receipt or change state.
 const id=after.flies[0].id,bad=[1,[['actors',[1,[[id,[1,[['routeWaypoints',[3,['__proto__'],[[1,'unsafe']]]]],[]]]],[]]]],[]];
 const rejected=await request('checkpoint',{...body,sequence:2,baseSequence:1,patch:bad},true);assert.equal(rejected.status,422);report.invalidPatchRejected=true;
 const expected=identity(after);await fs.writeFile(credential,JSON.stringify({resume:{token:lease.token,epoch:lease.epoch},expected}),{mode:0o600});
 report.status='passed-local-write-awaiting-process-restart';report.expected=expected;await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}else{
 const stored=JSON.parse(await fs.readFile(credential)),report=JSON.parse(await fs.readFile(reportFile));
 const claim=await request('claim',{clientProtocol:3,clientMapVersion:MAP_VERSION,resume:stored.resume});assert.equal(claim.status,200);assert.equal(claim.data.granted,true);assert.deepEqual(identity(claim.data.state),stored.expected);
 report.status='passed-local-workerd-save-and-cold-restart';report.coldRestartExact=true;report.final=identity(claim.data.state);await fs.writeFile(reportFile,JSON.stringify(report,null,2)+'\n');await fs.rm(credential);console.log(JSON.stringify(report));
}
