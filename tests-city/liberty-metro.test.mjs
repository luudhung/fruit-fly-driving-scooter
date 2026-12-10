import test from 'node:test';import assert from 'node:assert/strict';
import {roundMetroPath,createMetroSchedule,sampleMetroPolyline} from '../worker/liberty-metro.mjs';
const point=(x,z)=>({x,y:10,z});
test('rounded metro corners retain endpoints and give the train the same continuous rail path',()=>{
 const p=[point(0,0),point(100,0),point(100,100)],curve=roundMetroPath(p,{radius:20});assert.deepEqual(curve[0],p[0]);assert.deepEqual(curve.at(-1),p.at(-1));assert.ok(curve.some(p=>p.x>80&&p.x<100&&p.z>0&&p.z<20));assert.ok(!curve.some(p=>p.x===100&&p.z===0));
 const line={id:'L',segments:[{from:'A',to:'B',points:p}]},schedule=createMetroSchedule(line);for(let t=0;t<schedule.cycle;t+=.5){const train=schedule.state(t);assert.ok(Number.isFinite(train.heading));const rail=sampleMetroPolyline(schedule.path,train.distance,train.trackOffset);assert.ok(Math.hypot(rail.x-train.x,rail.z-train.z)<.00001);}
});
test('opposing trains stop at shared interchange stations without teleporting at departure',()=>{
 const line={id:'L',segments:[{from:'A',to:'X',points:[point(0,0),point(100,0)]},{from:'X',to:'B',points:[point(100,0),point(100,100)]}]},s=createMetroSchedule(line),stops=new Set();for(let t=0;t<s.cycle;t+=.25){const a=s.state(t);if(a.dwelling)stops.add(a.stationId);const b=s.state(t+.01);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.5,'position jumped at station boundary');}assert.deepEqual([...stops].sort(),['A','B','X']);assert.ok(Math.hypot(s.state(20,0).x-s.state(20,1).x,s.state(20,0).z-s.state(20,1).z)>4);for(const leg of s.legs){const a=s.state(leg.end-0.001),b=s.state(leg.end+0.001);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.1);}
});
