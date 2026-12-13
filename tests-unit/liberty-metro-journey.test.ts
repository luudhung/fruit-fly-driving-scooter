import test from 'node:test';import assert from 'node:assert/strict';
import {LibertyMetroJourneyPlanner} from '../src/liberty-metro-journey.ts';
import type {LibertyCityServices} from '../src/liberty-city-services.ts';
const point=(x:number,z:number,y=0)=>({x,y,z});
test('a passenger boards scheduled physical trains and transfers only through a shared interchange',()=>{
 const services:LibertyCityServices={version:1,landmarks:[],bindings:{},audit:{unconnected:[]},metro:{stations:[{id:'A',name:'A',...point(0,0)},{id:'X',name:'X',...point(1000,0)},{id:'B',name:'B',...point(1000,1000)}],lines:[{id:'L1',name:'L1',color:1,segments:[{from:'A',to:'X',points:[point(0,0,9),point(1000,0,9)]}]},{id:'L2',name:'L2',color:2,segments:[{from:'X',to:'B',points:[point(1000,0,9),point(1000,1000,9)]}]}]}};
 const planner=new LibertyMetroJourneyPlanner(services,1,(a,b)=>[{...a},{...b}]),trip=planner.plan(point(-20,0),point(1000,1020),0);assert.ok(trip);assert.equal(trip!.rides?.length,2);for(const ride of trip!.rides!){assert.ok(ride.boardsAt<ride.departsAt);assert.ok(ride.departsAt<ride.arrivesAt);assert.equal(trip!.sample(ride.boardsAt+.01).metroTrainId,ride.trainId);}const trains=new Set(),visible=[];
 for(let at=0;at<trip!.arrivesAt;at+=120){const p=trip!.sample(at);assert.ok([p.x,p.y,p.z].every(Number.isFinite));if(p.onMetro){trains.add(p.metroTrainId?.split('-')[0]);assert.equal(p.visible,false);}else visible.push(p);}
 assert.deepEqual([...trains].sort(),['L1','L2']);assert.ok(visible.some(p=>p.x>990&&p.z<10&&p.y>10),'the transfer uses the elevated interchange');const end=trip!.sample(trip!.arrivesAt);assert.deepEqual([end.x,end.y,end.z],[1000,0,1020]);
});
