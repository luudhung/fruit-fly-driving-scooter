import test from 'node:test';import assert from 'node:assert/strict';
import {roundMetroPath,createMetroSchedule,sampleMetroPolyline} from '../worker/liberty-metro.mjs';
const point=(x,z)=>({x,y:10,z});
test('rounded metro corners retain endpoints and give the train the same continuous rail path',()=>{
 const p=[point(0,0),point(100,0),point(100,100)],curve=roundMetroPath(p,{radius:20});assert.deepEqual(curve[0],p[0]);assert.deepEqual(curve.at(-1),p.at(-1));assert.ok(curve.some(p=>p.x>80&&p.x<100&&p.z>0&&p.z<20));assert.ok(!curve.some(p=>p.x===100&&p.z===0));
 const line={id:'L',segments:[{from:'A',to:'B',points:p}]},schedule=createMetroSchedule(line,{trainsPerDirection:1});for(let t=0;t<schedule.cycle;t+=.5){const train=schedule.state(t);assert.ok(Number.isFinite(train.heading));const rail=sampleMetroPolyline(schedule.path,train.distance,train.trackOffset);assert.ok(Math.hypot(rail.x-train.x,rail.z-train.z)<.00001);}
});
test('opposing trains stop at shared interchange stations without teleporting at departure',()=>{
 const line={id:'L',segments:[{from:'A',to:'X',points:[point(0,0),point(100,0)]},{from:'X',to:'B',points:[point(100,0),point(100,100)]}]},s=createMetroSchedule(line,{trainsPerDirection:1}),stops=new Set();for(let t=0;t<s.cycle;t+=.25){const a=s.state(t);if(a.dwelling)stops.add(a.stationId);const b=s.state(t+.01);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.5,'position jumped at station boundary');}assert.deepEqual([...stops].sort(),['A','B','X']);assert.ok(Math.hypot(s.state(20,0).x-s.state(20,1).x,s.state(20,0).z-s.state(20,1).z)>4);for(const leg of s.legs){const a=s.state(leg.end-0.001),b=s.state(leg.end+0.001);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.1);}
});

test('authored GTA train paths retain the original bends, elevations and track center',()=>{
 const points=[{x:0,y:20,z:0},{x:0,y:21,z:50},{x:25,y:22,z:75},{x:60,y:22,z:90}];
 const schedule=createMetroSchedule({id:'R1',authored:true,trackOffset:0,segments:[{from:'A',to:'B',points}]});
 assert.equal(schedule.state(10).trackOffset,0);assert.equal(schedule.state(10,1).trackOffset,0);
 for(const p of schedule.path.points){let error=Infinity;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));error=Math.min(error,Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t));}assert.ok(error<1e-6);}
});
test('a source station remains attached to its own authored path occurrence when later track revisits the same place',()=>{
 const line={id:'LOOP',authored:true,trackOffset:0,segments:[{from:'A',to:'X',points:[point(0,0),point(100,0)]},{from:'X',to:'B',points:[point(100,0),point(100,100),point(0,100)]},{from:'B',to:'C',points:[point(0,100),point(0,0),point(100,0),point(200,0)]}]},s=createMetroSchedule(line);assert.ok(Math.abs(s.stops[1].distance-100)<1e-8);assert.ok(Math.abs(s.stops[2].distance-300)<1e-8);assert.ok(s.stops[2].distance>s.stops[1].distance);
});
