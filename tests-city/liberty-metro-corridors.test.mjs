import test from 'node:test';import assert from 'node:assert/strict';
import {createMetroCorridorRouter} from '../tools/liberty-metro-corridors.mjs';
import {roundMetroPath,createMetroSchedule} from '../worker/liberty-metro.mjs';
test('elevated metro keeps long level straights and rounds only the corners around a tall building',()=>{
 const router=createMetroCorridorRouter({height:32,bounds:{minX:-120,maxX:600,minZ:-120,maxZ:240},obstacles:[{minX:200,maxX:280,minZ:-20,maxZ:20,minY:0,maxY:90}]});
 const a=router.anchor({id:'A',x:0,z:0},0),b=router.anchor({id:'B',x:480,z:0},0),points=router.route(a,b,0);
 assert.ok(points.length<=8,'long straight corridors avoid repeated road wiggles');assert.ok(points.every(p=>p.y===32));
 for(let i=1;i<points.length;i++)assert.ok(points[i].x===points[i-1].x||points[i].z===points[i-1].z);
 for(const p of roundMetroPath(points))assert.equal(router.clear(p.x,p.z),true);
 const schedule=createMetroSchedule({id:'L',segments:[{from:'A',to:'B',points}]},{trainsPerDirection:1});for(let t=0;t<schedule.cycle;t+=.5)for(const slot of [0,1])assert.equal(schedule.state(t,slot).y,32);
});
test('a right-angle metro corner is a true circular fillet tangent to both straight sections',()=>{
 const p=roundMetroPath([{x:0,y:20,z:0},{x:100,y:20,z:0},{x:100,y:20,z:100}],{radius:16});
 const arc=p.slice(1,-1);assert.ok(arc.length>8);for(const q of arc)assert.ok(Math.abs(Math.hypot(q.x-84,q.z-16)-16)<1e-8);
 assert.ok(Math.abs(arc[0].z)<1e-8);assert.ok(Math.abs(arc.at(-1).x-100)<1e-8);
});
