import test from'node:test';import assert from'node:assert/strict';
import{createLibertyMetroItineraryPlanner}from'../worker/liberty-metro-itinerary.mjs';import{metroFixture}from'./fixtures/liberty-metro.mjs';
const point=(x,z,y=0)=>({x,y,z}),revision='1234567890abcdef';
test('serialized source itinerary boards actual trains, crosses built lifts and concourses, and survives cold reconstruction',()=>{
 const services=metroFixture(),options={services,revision,routeWalk:(a,b)=>[a,b],stationAllowed:()=>true},planner=createLibertyMetroItineraryPlanner(options),trip=planner.plan(point(-20,0),point(1000,1020),0);assert.ok(trip);assert.equal(planner.validate(trip),true);assert.equal(planner.boardings(trip).length,2);const copy=JSON.parse(JSON.stringify(trip)),resumed=createLibertyMetroItineraryPlanner(options);assert.equal(resumed.validate(copy),true);
 const seen=new Set();for(let t=trip.startedAt;t<=trip.arrivesAt;t+=12){const a=planner.sample(trip,t),b=resumed.sample(copy,t);assert.deepEqual(b,a);if(a.onTrain){seen.add(a.lineId);assert.ok(a.trainId.startsWith(a.lineId+'-'));}const next=planner.sample(trip,t+.001);assert.ok(Math.hypot(a.x-next.x,a.y-next.y,a.z-next.z)<.002);}
 assert.deepEqual([...seen].sort(),['L1','L2']);assert.deepEqual(planner.sample(trip,trip.arrivesAt).x,1000);assert.deepEqual(planner.sample(trip,trip.arrivesAt).z,1020);assert.ok(trip.legs.some(l=>l.stage==='lift'));assert.ok(trip.legs.some(l=>l.stage==='concourse'));
 for(const leg of trip.legs){const a=planner.sample(trip,leg.end-.00001),b=planner.sample(trip,leg.end+.00001);assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.001,'no jump at boarding, alighting, lift or transfer');}
});
test('blocked street stations and absent physical platform lifts cannot create a ride',()=>{
 const services=metroFixture();assert.equal(createLibertyMetroItineraryPlanner({services,revision,routeWalk:(a,b)=>[a,b]}).plan(point(-20,0),point(1000,1020),0),null);
 for(const station of services.metro.stations)station.landings=[];assert.equal(createLibertyMetroItineraryPlanner({services,revision,routeWalk:(a,b)=>[a,b],stationAllowed:()=>true}).plan(point(-20,0),point(1000,1020),0),null);
});
test('saved clock/source changes fail before they can teleport a resident or attach to another train',()=>{
 const services=metroFixture(),planner=createLibertyMetroItineraryPlanner({services,revision,routeWalk:(a,b)=>[a,b],stationAllowed:()=>true}),trip=planner.plan(point(-20,0),point(1000,1020),0);
 for(const mutate of[p=>p.revision='ffffffffffffffff',p=>p.legs[1].start+=10,p=>p.legs.find(l=>l.kind==='ride').slot=99,p=>p.legs[0].points[0].x+=50,p=>p.to.x+=10]){const bad=structuredClone(trip);mutate(bad);assert.throws(()=>planner.validate(bad));}
 const ride=planner.boardings(trip)[0],exit=planner.exitPlan(ride.fromStation,ride.lineId,ride.direction,ride.boardingStart);assert.ok(exit);assert.equal(planner.validate(exit),true);assert.equal(exit.legs.some(l=>l.kind==='ride'),false);const start=planner.sample(trip,ride.boardingStart),out=planner.sample(exit,exit.startedAt);assert.ok(Math.hypot(start.x-out.x,start.y-out.y,start.z-out.z)<.001);assert.equal(planner.sample(exit,exit.arrivesAt).y,0);
});
