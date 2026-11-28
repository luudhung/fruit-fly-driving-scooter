import test from 'node:test';
import assert from 'node:assert/strict';
import {saveLocalRecoveryDraft} from '../worker/local-host-recovery.mjs';

function databaseFixture(){
 const records=new Map();let closed=0,fail=false,blocked=false;
 const database={open(){const request={};queueMicrotask(()=>{
  if(blocked){request.onblocked();return;}
  request.result={objectStoreNames:{contains:()=>true},close(){closed++;},transaction(){const transaction={objectStore(){return {put(record,key){const copy=structuredClone(record);queueMicrotask(()=>{if(fail)transaction.onabort();else{records.set(key,copy);transaction.oncomplete();}});}};}};return transaction;}};
  request.onsuccess();
 });return request;}};
 return {database,records,get closed(){return closed;},fail:()=>{fail=true;},block:()=>{blocked=true;}};
}

test('a recovery draft replaces only the latest document for its city and a failed transaction retains the prior saved draft',async()=>{
 const t=databaseFixture(),first={worldId:'A',age:100,document:{actors:{FLY:{brain:{id:'BRAIN-A'},money:50}}}};
 assert.equal(await saveLocalRecoveryDraft('https://city.test/',first,{database:t.database}),true);
 first.document.actors.FLY.money=1;assert.equal(t.records.get('https://city.test').document.actors.FLY.money,50,'the stored draft is an atomic clone');
 assert.equal(await saveLocalRecoveryDraft('https://city.test',{...first,age:200},{database:t.database}),true);
 assert.equal(t.records.size,1);assert.equal(t.records.get('https://city.test').age,200);
 t.fail();assert.equal(await saveLocalRecoveryDraft('https://city.test',{age:300},{database:t.database}),false);
 assert.equal(t.records.get('https://city.test').age,200);assert.equal(t.closed,3);
});

test('unavailable or blocked recovery storage returns promptly and never promises a durable save',async()=>{
 assert.equal(await saveLocalRecoveryDraft('https://city.test',{}, {database:null}),false);
 const t=databaseFixture();t.block();assert.equal(await saveLocalRecoveryDraft('https://city.test',{}, {database:t.database}),false);
 let expire,cleared=0;
 const pending=saveLocalRecoveryDraft('https://city.test',{}, {database:{open:()=>({})},schedule:(callback,ms)=>{assert.equal(ms,5000);expire=callback;return 1;},cancel:()=>cleared++});
 expire();assert.equal(await pending,false);assert.equal(cleared,1);
});
