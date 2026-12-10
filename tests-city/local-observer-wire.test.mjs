import test from 'node:test';import assert from 'node:assert/strict';
import {encodeCheckpointObserver,decodeCheckpointObserver,checkpointObserverForStream,validateCheckpointObserver} from '../worker/local-observer.mjs';
test('dictionary transport retains every actor, optional field and public value while reducing repeated keys',()=>{
 const actors=Array.from({length:6000},(_,i)=>({id:'GUEST-'+i,name:'Guest '+i,kind:'visitor',alive:true,x:i,y:1.1,z:2,health:95,money:123,action:'visiting city',onPlane:false,indoors:false,visitorPhase:'touring',currentLocationId:'PARK',targetLocationId:i%2?'SHOP':undefined,parkedCar:i%2?null:{x:i,z:2,heading:0},children:[]})),snapshot={simulationAgeSeconds:100,population:6000,northF1:{revenue:200,foreignVisitors:actors},flies:actors.slice(0,45)};
 const before=JSON.stringify(snapshot),packed=encodeCheckpointObserver(snapshot),wire=JSON.stringify(packed),decoded=decodeCheckpointObserver(JSON.parse(wire));assert.deepEqual(decoded,JSON.parse(before));assert.ok(wire.length<before.length*.65);assert.equal(JSON.stringify(snapshot),before);assert.equal(decoded.northF1.foreignVisitors.length,6000);
});
test('invalid schema keys, duplicate keys, row shapes and oversized records fail closed',()=>{
 const wrap=value=>({flies:{format:'city-observer-records-v1',...value}});
 for(const value of [{schemas:[['__proto__']],rows:[[0,{}]]},{schemas:[['id','id']],rows:[[0,'A','B']]},{schemas:[['id']],rows:[[2,'A']]},{schemas:[['id']],rows:[[0]]},{schemas:[['id']],rows:Array(100001).fill([0,'A'])}])assert.throws(()=>decodeCheckpointObserver(wrap(value)),/observer/);
 assert.equal({}.polluted,undefined);
});

 test('public JSON streams normal actor objects while the durable observer stays dictionary encoded',async()=>{const {jsonValueStream}=await import('../worker/json-stream.mjs');const flies=Array.from({length:3000},(_,i)=>({id:'ACTOR-'+i,x:i,z:2,alive:true})),wire=encodeCheckpointObserver({flies});const held=validateCheckpointObserver(wire);assert.equal(Array.isArray(held.flies),false);const lazy=checkpointObserverForStream(held);assert.equal(Array.isArray(lazy.flies),true);const decoded=await new Response(jsonValueStream(lazy)).json();assert.deepEqual(decoded.flies,flies);assert.equal(held.flies.format,'city-observer-records-v1');});
