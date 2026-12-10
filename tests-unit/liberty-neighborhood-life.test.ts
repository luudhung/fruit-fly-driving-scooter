import test from 'node:test';import assert from 'node:assert/strict';import {LibertyNeighborhoodLife} from '../src/liberty-neighborhood-life.ts';
import type{LibertyEntrance}from'../src/liberty-life-projection.ts';
const entries:LibertyEntrance[]=Array.from({length:100},(_,i)=>({id:'E'+i,x:(i%20)*40,y:2,z:Math.floor(i/20)*400,district:['alderney','algonquin','bohan','broker','dukes'][Math.floor(i/20)],kind:'civic',walkComponent:String(Math.floor(i/20)),walkComponentSize:5000}));
test('households spread over every borough and retain stable doors independent of camera and census order',()=>{
 const city=new LibertyNeighborhoodLife(entries,['cafe']),counts=new Map();for(let i=0;i<1000;i++){const p={id:'R'+i,housingUnitId:'HOME'+i},home=city.resolve(p.housingUnitId,p)!;counts.set(home.district,(counts.get(home.district)||0)+1);assert.equal(city.resolve(p.housingUnitId,p),home);assert.equal(city.resolve('cafe',p)?.walkComponent,home.walkComponent);}assert.equal(counts.size,5);for(const count of counts.values())assert.ok(count>120&&count<280);
 const a={id:'A',housingUnitId:'SAME'},b={id:'B',housingUnitId:'SAME'};assert.equal(city.resolve('SAME',a),city.resolve('SAME',b));
});
test('isolated ornamental floor islands never receive a permanent household',()=>{
 const city=new LibertyNeighborhoodLife([...entries,{id:'BAD',x:0,y:30,z:0,district:'isolated',walkComponentSize:2}]);for(let i=0;i<300;i++)assert.notEqual(city.resolve('H'+i,{id:'R'+i,homeId:'H'+i})?.id,'BAD');
});

test('local venues share the household street component for both walking and driving when available',()=>{
 const doors=entries.map((e,i)=>({...e,carComponent:i%2?'east':'west'})),city=new LibertyNeighborhoodLife(doors,['cafe']);for(let i=0;i<100;i++){const p={id:'R'+i,homeId:'H'+i},home=city.resolve(p.homeId,p)!,venue=city.resolve('cafe',p)!;assert.equal(venue.walkComponent,home.walkComponent);assert.equal(venue.carComponent,home.carComponent);}
});
