import test from 'node:test';import assert from 'node:assert/strict';
import {libertyElapsedProbability,libertyPhysiologySteps} from '../worker/liberty-clock.mjs';
test('illness/mortality hazard has the same survival probability across real-time clock rates and catchup partitions',()=>{
 for(const p of [0,.000006,.00022,.055,1]){
  const short=libertyElapsedProbability(p,15),full=libertyElapsedProbability(p,120),catchup=libertyElapsedProbability(p,3600);
  assert.ok(Math.abs((1-short)**8-(1-full))<1e-12);assert.ok(Math.abs((1-full)**30-(1-catchup))<1e-12);
 }
 assert.equal(libertyElapsedProbability(1,0),0);assert.equal(libertyPhysiologySteps(86400),720);
 for(const n of [-1,NaN,Infinity])assert.throws(()=>libertyPhysiologySteps(n));
 for(const p of [-.1,1.1,NaN])assert.throws(()=>libertyElapsedProbability(p,15));
});
