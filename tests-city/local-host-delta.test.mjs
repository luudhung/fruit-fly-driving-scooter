import test from 'node:test';
import assert from 'node:assert/strict';
import {projectLocalDocument,diffLocalDocument,applyLocalDelta,unaliasLocalDocument,viewLocalDelta,commitLocalDelta,localDocumentState} from '../worker/local-host-delta.mjs';
const state=()=>({worldId:'W',mapVersion:36,simulationAgeSeconds:100,timeScale:120,locations:[{id:'never-transfer'}],flies:[{id:'A',alive:true,x:0,z:0,health:100,money:10,brain:{id:'B',weights:Array.from({length:20000},(_,i)=>i/20000),dynamic:{reward:0}}}]});
test('five-second changes preserve private brain arrays and send only changed fields',()=>{
 const a=projectLocalDocument(state()),b=structuredClone(a);b.world.simulationAgeSeconds+=600;b.actors.A.x=7;b.actors.A.money=12;b.actors.A.brain.dynamic.reward=.3;
 const patch=diffLocalDocument(a,b),next=applyLocalDelta(a,patch);
 assert.deepEqual(next,b);assert.equal(next.actors.A.brain.weights,a.actors.A.brain.weights);
 assert.ok(JSON.stringify(patch).length<500);assert.ok(!('locations'in next.world));
 assert.equal(a.actors.A.x,0);assert.equal(a.world.simulationAgeSeconds,100);
});
test('negotiated route records preserve every exact coordinate, optional field, receipt and brain identity',()=>{
 const a=projectLocalDocument(state()),b=structuredClone(a);b.actors.A.money=7;b.actors.A.routeWaypoints=Array.from({length:144},(_,i)=>({x:i*1.371234567890123,y:i%3?1.1:5.45454545454545,z:-(i+1)*.73123456789,mode:i%4?'walk':'car',stage:i%4?'sidewalk':'road',...(i%7===0?{at:10000+i*120,heading:0,arriving:false,target:null}:{})}));
 const old=diffLocalDocument(a,b),packed=diffLocalDocument(a,b,{flatRouteRecords:true}),wire=JSON.parse(JSON.stringify(packed));assert.ok(JSON.stringify(packed).length<JSON.stringify(old).length*.8);assert.ok(JSON.stringify(packed).includes('[3,'));
 const next=applyLocalDelta(a,wire);assert.deepEqual(next,b);assert.equal(next.actors.A.brain,a.actors.A.brain);assert.equal(next.actors.A.money,7);assert.equal(a.actors.A.money,10);assert.deepEqual(JSON.parse(JSON.stringify(viewLocalDelta(a,wire))),b);const committed=structuredClone(a);viewLocalDelta(committed,wire);commitLocalDelta(committed,wire);assert.deepEqual(committed,b);
 // Reapplying the same unacknowledged packet must not reuse mutable decoded
 // records from the first result after it has advanced in memory.
 next.actors.A.routeWaypoints[0].x=999;assert.deepEqual(applyLocalDelta(a,wire),b);
});
test('route compaction is opt-in and never packs private brain/history documents',()=>{const a=projectLocalDocument(state());a.actors.A.brain.memory={routeWaypoints:[],movementTrace:[]};const b=structuredClone(a),points=Array.from({length:100},(_,i)=>({x:i,y:1,z:i,mode:'walk',stage:'sidewalk'}));b.actors.A.routeWaypoints=points;b.actors.A.brain.memory={episodes:points,routeWaypoints:points,movementTrace:points};const ordinary=JSON.stringify(diffLocalDocument(a,b));assert.ok(!ordinary.includes('[3,'));const packed=diffLocalDocument(a,b,{flatRouteRecords:true});assert.deepEqual(applyLocalDelta(a,packed),b);const actorPatch=packed[1].find(([k])=>k==='actors')[1][1].find(([k])=>k==='A')[1],brainPatch=actorPatch[1].find(([k])=>k==='brain')[1];assert.ok(!JSON.stringify(brainPatch).includes('[3,'));});
test('malformed compact records cannot pollute prototypes, exceed bounds or partially update an earlier field',()=>{const a=projectLocalDocument(state()),before=structuredClone(a),wrap=p=>[1,[['world',[1,[['simulationAgeSeconds',[0,200]]],[]]],['actors',[1,[['A',[1,[['routeWaypoints',p]],[]]]],[]]]],[]];for(const p of[[3,['__proto__'],[[1,'bad']]],[3,['x','x'],[[3,1,2]]],[3,['x'],[[2,1]]],[3,['x'],[[1]]],[3,['x'],[[1,{}]]],[3,['x'],[[1,Infinity]]],[3,['x'],Array(4097).fill([1,1])],[3,Array(17).fill('x'),[]]]){assert.throws(()=>viewLocalDelta(a,wrap(p)));assert.throws(()=>applyLocalDelta(a,wrap(p)));assert.deepEqual(a,before);}assert.equal({}.polluted,undefined);});
test('births, deaths, null values, field deletion and changed arrays survive JSON transport',()=>{
 const a=projectLocalDocument(state()),b=structuredClone(a);b.actors.A.alive=false;b.actors.A.health=0;b.actors.A.partner=null;delete b.actors.A.money;
 b.actors.C={id:'C',alive:true,x:3,z:4,health:100,brain:{id:'BC',parents:['B']}};b.world.events=[{id:'death-A'}];
 const next=applyLocalDelta(a,JSON.parse(JSON.stringify(diffLocalDocument(a,b))));assert.deepEqual(next,b);
 assert.equal(localDocumentState(next).flies.length,2);
 assert.notEqual(diffLocalDocument({world:{x:[]},actors:{}},{world:{x:Array(1)},actors:{}}),null);
});
test('malformed/prototype-mutating deltas are rejected without touching the agreed base',()=>{
 const a=projectLocalDocument(state());
 assert.throws(()=>applyLocalDelta(a,[1,[['__proto__',[0,{polluted:true}]]],[]]),/unsafe/);
 assert.throws(()=>applyLocalDelta(a,[1,[['actors',[0,{WRONG:{id:'A'}}]]],[]]),/actor dictionary/);
 assert.equal({}.polluted,undefined);assert.equal(a.actors.A.alive,true);
});

test('changing a nested visitor in a saved tour patches its array index and preserves every other brain and transaction',()=>{
 const a=projectLocalDocument(state());
 a.world.previousTours=[{id:'TOUR',guests:Array.from({length:100},(_,i)=>({id:`VIS-${i}`,money:200+i,brain:{id:`VB-${i}`,weights:Array.from({length:1000},(_,j)=>j/1000)},position:{x:i,z:2},receipts:[{id:`PAID-${i}`,amount:50}]}))}];
 const b=structuredClone(a);b.world.previousTours[0].guests[19].position.x=44;b.world.previousTours[0].guests[19].money-=50;b.world.previousTours[0].guests[19].receipts.push({id:'AIRFARE-19',amount:50});
 const patch=diffLocalDocument(a,b),wire=JSON.parse(JSON.stringify(patch)),next=applyLocalDelta(a,wire);
 assert.deepEqual(next,b);assert.ok(JSON.stringify(patch).length<500);assert.equal(next.world.previousTours[0].guests[19].brain,a.world.previousTours[0].guests[19].brain);assert.equal(next.world.previousTours[0].guests[18],a.world.previousTours[0].guests[18]);
 assert.equal(a.world.previousTours[0].guests[19].money,219);assert.equal(a.world.previousTours[0].guests[19].receipts.length,1);
});

test('indexed arrays support trim, append, insertion, reorder and nested array edits across JSON transport',()=>{
 const a={world:{items:[{id:'a',values:[1,2,3]},{id:'b',values:[4,5]},{id:'c',values:[]}]},actors:{}};
 for(const items of [[],a.world.items.slice(0,2),[...a.world.items,{id:'d',values:[6]}],[{id:'new',values:[8]},...a.world.items],[a.world.items[2],a.world.items[0],a.world.items[1]],[{id:'a',values:[1,9,3]},a.world.items[1],a.world.items[2]]]){
  const b={world:{items},actors:{}},patch=JSON.parse(JSON.stringify(diffLocalDocument(a,b))),next=applyLocalDelta(a,patch);
  assert.deepEqual(next,b);assert.equal(a.world.items.length,3);assert.deepEqual(a.world.items[0].values,[1,2,3]);
 }
 assert.deepEqual(applyLocalDelta(a,[1,[['world',[1,[['items',[0,[{id:'legacy'}]]]],[]]]],[]]),{world:{items:[{id:'legacy'}]},actors:{}},'old whole-array replacement patches remain valid');
});

test('array opcodes reject holes, duplicate or invalid indices, excessive lengths and recursive patches without mutating the base',()=>{
 const base={world:{items:[{n:1},{n:2}]},actors:{}},wrap=p=>[1,[['world',[1,[['items',p]],[]]]],[]];
 for(const bad of [[2,-1,[]],[2,2.5,[]],[2,500001,[]],[2,3,[]],[2,3,[[2,null]]],[2,4,[[3,[0,4]]]],
  [2,2,[[0,[0,1]],[0,[0,2]]]],[2,2,[[-1,[0,1]]]],[2,2,[[2,[0,1]]]],[2,2,[[.5,[0,1]]]],[2,2,[['__proto__',[0,{}]]]],[2,2,[[1]]],[2,2,[[1,[2,0,[]]]]]])assert.throws(()=>applyLocalDelta(base,wrap(bad)),/array/);
 let deep=[0,1];for(let i=0;i<70;i++)deep=[2,1,[[0,deep]]];let nested=1;for(let i=0;i<70;i++)nested=[nested];
 assert.throws(()=>applyLocalDelta({world:{items:nested},actors:{}},wrap(deep)),/structural bounds/);
 assert.deepEqual(base,{world:{items:[{n:1},{n:2}]},actors:{}});assert.equal({}.polluted,undefined);
});

test('preexisting arrays above the indexed length cap retain legacy replacement compatibility',()=>{
 const a={world:{values:Array(500001).fill(0)},actors:{}},b=structuredClone(a);b.world.values[500000]=9;
 const patch=diffLocalDocument(a,b),worldPatch=patch[1].find(([key])=>key==='world')[1],arrayPatch=worldPatch[1].find(([key])=>key==='values')[1];
 assert.equal(arrayPatch[0],0);assert.deepEqual(applyLocalDelta(a,JSON.parse(JSON.stringify(patch))),b);assert.equal(a.world.values[500000],0);
});

test('sliding dense route windows choose the smaller exact representation without resending a private brain',()=>{
 const a=projectLocalDocument(state());a.actors.A.routeWaypoints=Array.from({length:480},(_,i)=>({x:i*1.37,y:1.1,z:i*.77,at:10000+i*120}));const b=structuredClone(a);b.actors.A.routeWaypoints=b.actors.A.routeWaypoints.slice(1);b.actors.A.routeWaypoints.push({x:800,y:2,z:900,at:200000});
 const patch=diffLocalDocument(a,b),text=JSON.stringify(patch),next=applyLocalDelta(a,JSON.parse(text));assert.deepEqual(next,b);assert.ok(text.length<JSON.stringify(b.actors.A.routeWaypoints).length+150);assert.equal(next.actors.A.brain,a.actors.A.brain);assert.equal(a.actors.A.routeWaypoints[0].x,0);
});


test('a lazy private delta serializes exactly while the agreed document changes only after durable publication',()=>{
 const a=projectLocalDocument(state()),before=structuredClone(a),b=structuredClone(a);b.world.simulationAgeSeconds+=600;b.world.rows=[{id:'one',points:[1,2]}];b.actors.A.health=88;b.actors.A.brain.dynamic.reward=2;delete b.actors.A.money;b.actors.C={id:'C',alive:true,x:1,z:2,health:100,brain:{id:'BC'}};
 const patch=diffLocalDocument(a,b),view=viewLocalDelta(a,patch);assert.deepEqual(JSON.parse(JSON.stringify(view)),b);assert.deepEqual(a,before);assert.equal(Object.hasOwn(view.actors,'missing'),false);assert.equal(Object.hasOwn(view.actors.A,'money'),false);assert.throws(()=>{view.world.simulationAgeSeconds=3;},/read-only/);
 const weights=a.actors.A.brain.weights;assert.equal(commitLocalDelta(a,patch),a);assert.deepEqual(a,b);assert.equal(a.actors.A.brain.weights,weights);
});
test('lazy nested flight arrays preserve map, some, every and filter semantics before a journal commit',()=>{
 const a=projectLocalDocument(state());a.world.airport={flights:[{id:'A',passengers:['guest-1'],boarded:false},{id:'B',passengers:['guest-2'],boarded:false}]};const before=structuredClone(a),b=structuredClone(a);b.world.airport.flights[0].boarded=true;b.world.airport.flights.push({id:'C',passengers:['guest-3'],boarded:false});
 const view=viewLocalDelta(a,diffLocalDocument(a,b)),flights=view.world.airport.flights;
 assert.deepEqual(flights.map(f=>[f.id,f.boarded]),[['A',true],['B',false],['C',false]]);assert.equal(new Map(flights.map(f=>[f.id,f])).size,3);assert.equal(flights.some(f=>f.boarded),true);assert.equal(flights.every(f=>!f.boarded),false);assert.deepEqual(flights.filter(f=>!f.boarded).map(f=>f.id),['B','C']);assert.equal(2 in flights,true);assert.equal(3 in flights,false);assert.deepEqual(a,before);
});

test('lazy validation rejects an invalid late node or overlapping edits before touching any earlier private field',()=>{
 const a=projectLocalDocument(state()),before=structuredClone(a);
 for(const patch of [[1,[['world',[1,[['simulationAgeSeconds',[0,200]]],[]]],['actors',[1,[['__proto__',[0,{}]]],[]]]],[]],[1,[['world',[1,[['simulationAgeSeconds',[0,200]]],['simulationAgeSeconds']]]],[]]])assert.throws(()=>viewLocalDelta(a,patch));assert.deepEqual(a,before);
});


test('an engine handoff separates shared references exactly as ordinary JSON before later in-place publication',()=>{
 const shared={position:{x:1,z:2},brain:{id:'B',weights:[1,2,3]}};const a=unaliasLocalDocument({world:{first:shared,second:shared},actors:{}}),b=JSON.parse(JSON.stringify(a));assert.notEqual(a.world.first,a.world.second);assert.notEqual(a.world.first.position,a.world.second.position);
 b.world.first.position.x=8;const p=diffLocalDocument(a,b);viewLocalDelta(a,p);commitLocalDelta(a,p);assert.deepEqual(a,b);assert.equal(a.world.second.position.x,1);assert.deepEqual(a.world.second.brain.weights,[1,2,3]);
});
