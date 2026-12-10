import test from 'node:test';import assert from 'node:assert/strict';
import {sealPavementHoles} from '../tools/liberty-pavement-holes.mjs';
const ring=(size=2,y=0)=>{const p=[0,y,0,0,y,10,10,y,10,10,y,0,4,y,4,4,y,4+size,4+size,y,4+size,4+size,y,4],i=[];for(let n=0;n<4;n++){const a=n,b=(n+1)%4,c=n+4,d=(n+1)%4+4;i.push(a,b,c,c,b,d);}return{p,i};};
test('only enclosed small pavement punctures are sealed; coastlines and large open water stay open',()=>{
 const {p,i}=ring(),r=sealPavementHoles(p,i);assert.equal(r.holes.length,1);assert.equal(r.indices.length-i.length,6);assert.equal(r.holes[0].area,4);
 assert.equal(sealPavementHoles(p,i.slice(6)).holes.length,0,'an open edge is not a hole');
 const large=ring(6);assert.equal(sealPavementHoles(large.p,large.i).holes.length,0,'large holes stay open');
 const layered=ring();layered.p[13]=4;assert.equal(sealPavementHoles(layered.p,layered.i).holes.length,0,'different deck levels cannot be joined by a patch');
});
