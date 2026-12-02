import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as Budget from '../cloudflare/src/neural/duration-budget.mjs';
const DAY=86_400_000,AT=Date.UTC(2026,11,2,12);
const {NEURAL_DURATION_BUDGET_KEY:KEY,NEURAL_DURATION_QUANTUM_MS:Q,neuralDailyWallLimit,neuralDurationBudget,nextNeuralBudgetAt,reserveNeuralDuration,settleNeuralDuration}=Budget;

test('free neural duration configuration cannot exceed one hour and resets by UTC date',()=>{
 assert.equal(neuralDailyWallLimit(undefined),3_600_000);assert.equal(neuralDailyWallLimit(99_000_000),3_600_000);assert.equal(neuralDailyWallLimit(1),Q);
 const record={version:1,dayStartMs:Math.floor(AT/DAY)*DAY,usedMs:3_600_000,reservation:null};
 assert.equal(nextNeuralBudgetAt(record,AT),record.dayStartMs+DAY+1500);
 assert.equal(neuralDurationBudget(record,record.dayStartMs+DAY).usedMs,0);
 assert.equal(nextNeuralBudgetAt(record,record.dayStartMs+DAY),record.dayStartMs+DAY);
 const corrupt={...record,usedMs:NaN};assert.ok(nextNeuralBudgetAt(corrupt,AT)>AT,'invalid current-day usage fails closed');
});

test('a crash keeps its reservation charged and completed work is settled exactly once',()=>{
 const first=reserveNeuralDuration(null,AT,'A');assert.equal(first.usedMs,Q);
 const reloaded=JSON.parse(JSON.stringify(first)),second=reserveNeuralDuration(reloaded,AT+1000,'B');assert.equal(second.usedMs,Q*2);
 const done=settleNeuralDuration(second,second.reservation,AT+3000);assert.equal(done.usedMs,Q+2000,'only the proven completed reservation is refunded');
 assert.deepEqual(settleNeuralDuration(done,second.reservation,AT+9000),done);
 assert.deepEqual(settleNeuralDuration(second,first.reservation,AT+9000),second,'an old completion cannot refund a newer quantum');
});

test('a completed quantum spanning midnight charges its new UTC day portion',()=>{
 const start=Math.floor(AT/DAY)*DAY+DAY-2000,reserved=reserveNeuralDuration(null,start,'MIDNIGHT');
 const done=settleNeuralDuration(reserved,reserved.reservation,start+5000);
 assert.equal(done.dayStartMs,start+2000);assert.equal(done.usedMs,3000);assert.equal(done.reservation,null);
});

function fixture({limit=90_000,active=false,duration=1000,incomplete=false}={}){
 let clock=AT,alarmAt=null,shardCalls=0,worldCalls=0,neuralInputs=0,applied=0;
 const entries=new Map();
 const storage={get:async k=>structuredClone(entries.get(k)),put:async(k,v)=>entries.set(k,structuredClone(v)),delete:async k=>entries.delete(k),getAlarm:async()=>alarmAt,setAlarm:async v=>{alarmAt=v;}};
 const world={localHostingStatus:async()=>{worldCalls++;return {active};},getNeuralInputs:async()=>{neuralInputs++;return {worldId:'W',agents:[{brain_id:'BRAIN-000000'}]};},applyNeuralBatch:async()=>{applied++;},neuralCycleFailed:async()=>{}};
 const shard={stepBatch:async()=>{shardCalls++;assert.ok(entries.get(KEY)?.reservation,'reservation must be durable before shard computation');clock+=duration;return {outputs:[{brain_id:'BRAIN-000000'}],complete:!incomplete,graphBytes:1};}};
 let source=fs.readFileSync(new URL('../cloudflare/src/neural/objects.mjs',import.meta.url),'utf8');source=source.slice(source.indexOf('export class FlyWireNeuralCoordinator')).replace('export class','class');
 const helpers={...Budget,DurableObject:class{constructor(ctx,env){this.ctx=ctx;this.env=env;}},COMBINED_CAP:2000,MAX_AGENTS:2000,SHARDS:16,SOURCE_SHA:'kept',brainShard:()=>0,Date:class extends Date{static now(){return clock;}},crypto:{randomUUID:()=>String(clock)+'-'+shardCalls}};
 const Class=new Function(...Object.keys(helpers),source+'\nreturn FlyWireNeuralCoordinator;')(...Object.values(helpers));
 const coordinator=new Class({storage},{NEURAL_DAILY_WALL_MS:String(limit),CIV_WORLD_ID:'W',CIVILIZATION:{getByName:()=>world},NEURAL_BRAINS:{getByName:()=>shard}});
 return {coordinator,entries,get alarm(){return alarmAt;},get calls(){return {shardCalls,worldCalls,neuralInputs,applied};},get now(){return clock;},advance(ms){clock+=ms;},setActive(value){active=value;}};
}

test('ensureRunning cannot pull an exhausted partial cycle forward before its UTC reset',async()=>{
 const t=fixture();t.entries.set(KEY,{version:1,dayStartMs:Math.floor(AT/DAY)*DAY,usedMs:90_000,reservation:null});t.entries.set('cycle',{id:'SAVED-CYCLE',cursor:4,agents:[],completed:12});
 await t.coordinator.ensureRunning();const deferred=t.alarm;assert.ok(deferred>AT);await t.coordinator.ensureRunning();assert.equal(t.alarm,deferred);
 await t.coordinator.alarm();assert.equal(t.alarm,deferred);assert.deepEqual(t.calls,{shardCalls:0,worldCalls:0,neuralInputs:0,applied:0});assert.equal(t.entries.get('cycle').id,'SAVED-CYCLE');
});

test('a browser owner pauses without spending shard allowance or modifying its saved cycle',async()=>{
 const t=fixture({active:true});const cycle={id:'RESUMABLE',cursor:3,agents:[],completed:8};t.entries.set('cycle',cycle);
 await t.coordinator.alarm();assert.equal(t.calls.shardCalls,0);assert.equal(t.entries.has(KEY),false);assert.deepEqual(t.entries.get('cycle'),cycle);assert.equal(t.alarm,AT+60_000);assert.equal(t.coordinator.running,false);
});

test('budget exhaustion pauses a partially computed cycle and resumes that same cursor and identities after midnight',async()=>{
 const t=fixture({duration:60_000,incomplete:true});
 await t.coordinator.alarm();assert.equal(t.calls.shardCalls,1);assert.equal(t.entries.get(KEY).usedMs,60_000);const saved=structuredClone(t.entries.get('cycle'));assert.equal(saved.cursor,0);assert.equal(saved.agents[0].brain_id,'BRAIN-000000');
 const deferred=t.alarm;assert.ok(deferred>t.now);await t.coordinator.ensureRunning();assert.equal(t.alarm,deferred);
 await t.coordinator.alarm();assert.equal(t.calls.shardCalls,1);assert.deepEqual(t.entries.get('cycle'),saved);
 t.advance(deferred-t.now);await t.coordinator.alarm();assert.equal(t.calls.shardCalls,2);assert.equal(t.calls.neuralInputs,1,'resume existing sensory/cycle data instead of restarting');assert.deepEqual(t.entries.get('cycle'),saved);assert.equal(t.entries.get(KEY).usedMs,60_000);assert.equal(t.coordinator.running,false);
});
