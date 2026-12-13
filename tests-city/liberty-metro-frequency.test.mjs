import test from'node:test';import assert from'node:assert/strict';
import{createMetroSchedule,LIBERTY_METRO_BASE_SPEED,LIBERTY_METRO_SPEED}from'../worker/liberty-metro.mjs';
const p=x=>({x,y:30,z:0}),line={id:'L',name:'Long line',color:1,segments:[{from:'A',to:'X',points:[p(0),p(1000)]},{from:'X',to:'B',points:[p(1000),p(2000)]}]};
test('five trains per direction are uniformly phased and metro travel speed is exactly 1.5x',()=>{
 const s=createMetroSchedule(line);assert.equal(s.speed,LIBERTY_METRO_BASE_SPEED*1.5);assert.equal(s.speed,LIBERTY_METRO_SPEED);assert.equal(s.slots.length,10);assert.equal(s.trainsPerDirection,5);
 const phases=s.slots.map(i=>s.phaseFor(i)).sort((a,b)=>a-b);for(let n=0;n<phases.length;n++)assert.ok(Math.abs(((phases[(n+1)%10]+(n===9?s.cycle:0))-phases[n])-s.headway)<1e-8);
 for(let t=.01;t<s.cycle;t+=.37){const states=s.slots.map(i=>s.state(t,i));assert.equal(states.filter(p=>p.direction===1).length,5);assert.equal(states.filter(p=>p.direction===-1).length,5);for(const p of states)if(p.distance>60&&p.distance<s.path.length-60)assert.equal(Math.sign(p.trackOffset),p.direction);}
});
test('each source train remains continuous at stations, terminal crossovers and cycle wrap',()=>{
 const s=createMetroSchedule(line);assert.equal(s.crossovers.length,2);
 for(const slot of s.slots)for(const leg of s.legs){const at=leg.end-s.phaseFor(slot),a=s.state(at-.00001,slot),b=s.state(at+.00001,slot);assert.equal(a.id,b.id);assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.002);}
 assert.throws(()=>createMetroSchedule({...line,segments:[{from:'A',to:'B',points:[p(0),p(100)]}]}),/too short/);
});
test('the next physical departure uses every train and leaves enough actual door-open time to board',()=>{
 const s=createMetroSchedule(line),seen=new Set();for(const [from,to]of[['A','B'],['B','A'],['X','A'],['X','B']])for(let time=0;time<s.cycle;time+=.31){const ride=s.nextRide(from,to,time,{boardingSeconds:2});assert.ok(ride);assert.ok(ride.boardAt>=time+2-1e-8);assert.ok(ride.boardAt+.5<=ride.departure+1e-8);assert.ok(ride.boardAt-time<=s.headway+2.5);const train=s.state(ride.boardAt,ride.slot);assert.equal(train.id,ride.trainId);assert.equal(train.stationId,from);assert.equal(train.dwelling,true);assert.equal(s.state(ride.arrival+.000001,ride.slot).stationId,to);seen.add(ride.slot);}
 assert.equal(seen.size,10);assert.equal(s.nextRide('missing','B',0),null);assert.equal(s.nextRide('A','B',0,{boardingSeconds:10}),null);
});
