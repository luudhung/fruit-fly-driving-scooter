import test from 'node:test';import assert from 'node:assert/strict';import {LibertyReleaseGuard} from '../src/liberty-release-guard.ts';
test('a map replacement notifies once despite concurrent tile failures, and never on an unchanged or invalid build',async()=>{
 let release='1111111111111111',loads=0;const changes:string[]=[],requests:RequestInit[]=[];const guard=new LibertyReleaseGuard(release,async next=>{changes.push(next);},(async(_url,init)=>{loads++;requests.push(init!);await Promise.resolve();return Response.json({release});}) as typeof fetch);
 await guard.check();assert.deepEqual(changes,[]);release='2222222222222222';await Promise.all([guard.check(),guard.check(),guard.check()]);assert.deepEqual(changes,[release]);await guard.check();assert.equal(changes.length,1);release='not-a-release';await guard.check();assert.equal(changes.length,1);assert.equal(loads,4);assert.ok(requests.every(r=>r.cache==='no-store'));
});
test('network and HTTP failures preserve the running scene and can be retried',async()=>{
 let mode=0,calls=0;const guard=new LibertyReleaseGuard('1111111111111111',async()=>{calls++;},(async()=>{if(mode++===0)throw Error('offline');if(mode===2)return new Response('',{status:503});return Response.json({release:'3333333333333333'});}) as typeof fetch);await guard.check();await guard.check();assert.equal(calls,0);await guard.check();assert.equal(calls,1);
});
test('the native browser fetch keeps its Window receiver when stored on the guard',async()=>{
 let notified=false;const fetcher=async function(this:unknown){assert.equal(this,globalThis);return Response.json({release:'3333333333333333'});};const guard=new LibertyReleaseGuard('1111111111111111',async()=>{notified=true;},fetcher as typeof fetch);await guard.check();assert.equal(notified,true);
});
