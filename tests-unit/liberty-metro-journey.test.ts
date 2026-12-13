import test from 'node:test';import assert from 'node:assert/strict';
import {LibertyMetroJourneyPlanner} from '../src/liberty-metro-journey.ts';
import type {LibertyCityServices} from '../src/liberty-city-services.ts';
import{metroFixture}from'../tests-city/fixtures/liberty-metro.mjs';
const point=(x:number,z:number,y=0)=>({x,y,z});
test('a passenger boards scheduled physical trains and transfers only through a shared interchange',()=>{
 const services=metroFixture() as LibertyCityServices;
 const planner=new LibertyMetroJourneyPlanner(services,1,(a,b)=>[{...a},{...b}],()=>true),trip=planner.plan(point(-20,0),point(1000,1020),0);assert.ok(trip);assert.equal(trip!.rides?.length,2);for(const ride of trip!.rides!){assert.ok(ride.boardsAt<ride.departsAt);assert.ok(ride.departsAt<ride.arrivesAt);assert.equal(trip!.sample(ride.boardsAt+.01).metroTrainId,ride.trainId);}const trains=new Set(),visible=[];
 for(let at=0;at<trip!.arrivesAt;at+=120){const p=trip!.sample(at);assert.ok([p.x,p.y,p.z].every(Number.isFinite));if(p.onMetro){trains.add(p.metroTrainId?.split('-')[0]);assert.equal(p.visible,false);}else visible.push(p);}
 assert.deepEqual([...trains].sort(),['L1','L2']);assert.ok(visible.some(p=>p.x>990&&p.z<10&&p.y>10),'the transfer uses the elevated interchange');const end=trip!.sample(trip!.arrivesAt);assert.deepEqual([end.x,end.y,end.z],[1000,0,1020]);
});
test('the chosen 15-second game clock preserves physical metro duration and uses no fixed 120x train clock',()=>{
 const services=metroFixture() as LibertyCityServices,fastClock=new LibertyMetroJourneyPlanner(services,1,(a,b)=>[a,b],()=>true,120),nativeClock=new LibertyMetroJourneyPlanner(services,1,(a,b)=>[a,b],()=>true,15),from=point(-20,0),to=point(1000,1020),a=fastClock.plan(from,to,0)!,b=nativeClock.plan(from,to,0)!;assert.ok(Math.abs(a.arrivesAt/120-b.arrivesAt/15)<1e-8);for(let seconds=0;seconds<a.arrivesAt/120;seconds+=.5){const x=a.sample(seconds*120),y=b.sample(seconds*15);assert.ok(Math.hypot(x.x-y.x,x.y-y.y,x.z-y.z)<1e-6);assert.equal(x.metroTrainId,y.metroTrainId);}fastClock.setTimeScale(15);const switched=fastClock.plan(from,to,0)!;assert.equal(switched.arrivesAt,b.arrivesAt);assert.deepEqual(switched.rides,b.rides);assert.deepEqual(switched.sample(1500),b.sample(1500));
});
