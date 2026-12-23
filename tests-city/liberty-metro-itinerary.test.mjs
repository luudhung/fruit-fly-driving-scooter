import test from'node:test';import assert from'node:assert/strict';
import{createLibertyMetroItineraryPlanner}from'../worker/liberty-metro-itinerary.mjs';import{metroFixture,metroSourceNavigation}from'./fixtures/liberty-metro.mjs';import{createLibertySourcePaths}from'../worker/liberty-source-paths.mjs';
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
test('source-reference metro streets retain the exact timetable and walking geometry through cold reconstruction',()=>{
 const navigation=metroSourceNavigation(),options={services:metroFixture(),revision,routeWalk:navigation.route,stationAllowed:()=>true},plain=createLibertyMetroItineraryPlanner(options),packed=createLibertyMetroItineraryPlanner({...options,sourcePaths:createLibertySourcePaths(navigation,1)}),a=plain.plan(point(-20,0),point(1000,1020),0),b=packed.plan(point(-20,0),point(1000,1020),0);assert.ok(a&&b);assert.equal(b.arrivesAt,a.arrivesAt);assert.deepEqual(b.rides,a.rides);assert.ok(b.legs.filter(l=>l.stage==='street').every(l=>l.sourceRoute&&!l.points));
 const copy=JSON.parse(JSON.stringify(b)),cold=createLibertyMetroItineraryPlanner({...options,sourcePaths:createLibertySourcePaths(metroSourceNavigation(),1)});assert.equal(cold.validate(copy),true);
 for(let t=0;t<=b.arrivesAt;t+=15){const expected=plain.sample(a,t),actual=cold.sample(copy,t);for(const k of['x','y','z'])assert.ok(Math.abs(actual[k]-expected[k])<1e-8);assert.equal(actual.trainId,expected.trainId);}
 assert.throws(()=>plain.validate(copy),/requires its navigation/);const bad=structuredClone(b);bad.legs.find(l=>l.sourceRoute).sourceRoute.points[1]=999999;assert.throws(()=>cold.validate(bad),/reference/);
});
test('access lower bound never promises a route or exceeds the duration of an actual physical ride',()=>{
 const planner=createLibertyMetroItineraryPlanner({services:metroFixture(),revision,routeWalk:(a,b)=>[a,b],stationAllowed:()=>true});
 for(const from of[point(-20,0),point(500,30),point(990,900)])for(const to of[point(1000,1020),point(10,10),point(940,600)])for(const walkingSpeed of[1,2.5,4]){const trip=planner.plan(from,to,1234,{walkingSpeed});if(trip)assert.ok(planner.minimumAccessSeconds(from,to,{walkingSpeed})<=(trip.arrivesAt-trip.startedAt)/trip.timeScale+1e-9);}
 assert.equal(createLibertyMetroItineraryPlanner({services:metroFixture(),revision,routeWalk:(a,b)=>[a,b]}).minimumAccessSeconds(point(0,0),point(1000,1000)),Infinity);
});
test('saved clock/source changes fail before they can teleport a resident or attach to another train',()=>{
 const services=metroFixture(),planner=createLibertyMetroItineraryPlanner({services,revision,routeWalk:(a,b)=>[a,b],stationAllowed:()=>true}),trip=planner.plan(point(-20,0),point(1000,1020),0);
 for(const mutate of[p=>p.revision='ffffffffffffffff',p=>p.legs[1].start+=10,p=>p.legs.find(l=>l.kind==='ride').slot=99,p=>p.legs[0].points[0].x+=50,p=>p.to.x+=10]){const bad=structuredClone(trip);mutate(bad);assert.throws(()=>planner.validate(bad));}
 const ride=planner.boardings(trip)[0],exit=planner.exitPlan(ride.fromStation,ride.lineId,ride.direction,ride.boardingStart);assert.ok(exit);assert.equal(planner.validate(exit),true);assert.equal(exit.legs.some(l=>l.kind==='ride'),false);const start=planner.sample(trip,ride.boardingStart),out=planner.sample(exit,exit.startedAt);assert.ok(Math.hypot(start.x-out.x,start.y-out.y,start.z-out.z)<.001);assert.equal(planner.sample(exit,exit.arrivesAt).y,0);
});
test('pinned street cache reuses geometry while every departure still gets its actual train timetable',()=>{
 const navigation=metroSourceNavigation(),provider=createLibertySourcePaths(navigation,1);let queries=0;const sourcePaths={...provider,route:(a,b)=>{queries++;return provider.route(a,b);}},options={services:metroFixture(),revision,routeWalk:navigation.route,stationAllowed:()=>true,sourcePaths},planner=createLibertyMetroItineraryPlanner(options),from=point(-20,0),to=point(1000,1020);
 const first=planner.plan(from,to,0),coldQueries=queries;assert.ok(first);assert.ok(coldQueries>0);const next=planner.plan(from,to,1250);assert.ok(next);assert.equal(queries,coldQueries,'spatial source legs are independent of departure time');const cold=createLibertyMetroItineraryPlanner({...options,sourcePaths:createLibertySourcePaths(metroSourceNavigation(),1)}).plan(from,to,1250);assert.deepEqual(next,cold,'rides and waits cannot come from the old departure');assert.ok(planner.streetCacheStats().hits>0);
 for(let i=0;i<600;i++)planner.plan(point(-20-i*.001,0),to,i);assert.ok(planner.streetCacheStats().entries<=512);assert.ok(planner.streetCacheStats().points<=65536);
});
test('a conservative commute duration bounds fresh timetable departures rather than reusing an old train',()=>{
 const planner=createLibertyMetroItineraryPlanner({services:metroFixture(),revision,routeWalk:(a,b)=>[a,b],stationAllowed:()=>true}),from=point(-20,0),to=point(1000,1020),first=planner.plan(from,to,0),bound=planner.commuteUpperBound(first);assert.ok(bound>=first.arrivesAt-first.startedAt);
 for(let now=0;now<14400;now+=47){const trip=planner.plan(from,to,now);assert.ok(trip);assert.ok(trip.arrivesAt-now<=bound+.001);}
});


test('terminal access ramps feed the actual lift in both directions and in a resumed exit itinerary',()=>{
 const services=metroFixture(),origin=services.metro.stations[0],target=services.metro.stations.at(-1);
 for(const st of[origin,target]){st.streetLift={x:st.x+4,y:st.y+1.1,z:st.z};st.accessPath=[{x:st.x,y:st.y,z:st.z},{x:st.x+2,y:st.y+1.1,z:st.z},st.streetLift];}
 const planner=createLibertyMetroItineraryPlanner({services,revision,routeWalk:(a,b)=>[a,b],stationAllowed:()=>true}),trip=planner.plan(origin,target,0);
 assert.ok(trip);assert.equal(planner.validate(trip),true);const access=trip.legs.filter(l=>l.stage==='station-access');assert.equal(access.length,2);assert.deepEqual(access[0].points[0],point(origin.x,origin.z,origin.y));assert.deepEqual(access[0].points.at(-1),origin.streetLift);
 assert.deepEqual(access[1].points[0],target.streetLift);assert.deepEqual(access[1].points.at(-1),point(target.x,target.z,target.y));
 const lifted=trip.legs.find(l=>l.stage==='lift');assert.deepEqual(lifted.points[0],origin.streetLift);assert.equal(planner.validate(JSON.parse(JSON.stringify(trip))),true);
 const ride=trip.rides.at(-1),exit=planner.exitPlan(ride.toStation,ride.lineId,ride.direction,ride.arrivesAt);assert.ok(exit);assert.equal(planner.validate(exit),true);assert.ok(exit.legs.some(l=>l.stage==='station-access'));assert.deepEqual(planner.sample(exit,exit.arrivesAt).x,target.x);
});
