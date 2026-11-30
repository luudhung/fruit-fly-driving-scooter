import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_HALF,BUILDINGS,APARTMENTS,ROADS,WATER,PARK,FERRIS_WHEEL,METRO_LINES,SKYLINE_PLOTS,SKY_LOUNGE,PETRONAS_TOWERS,LOCATIONS,overlaps,entrance,pedestrianRoute,clearSegment,metroStationGeometry,trainState,trainStates,blocked,onWaterCrossing} from '../worker/city-map.mjs';
test('the swapped twin towers have no intervening building and Tower Court homes stay around half the Empire height',()=>{
 assert.deepEqual(PETRONAS_TOWERS.west,{x:-118,z:-43.5});
 assert.ok(PETRONAS_TOWERS.east.x<PETRONAS_TOWERS.west.x);
 const span={x:(PETRONAS_TOWERS.east.x+PETRONAS_TOWERS.west.x)/2,z:-43.5,w:Math.abs(PETRONAS_TOWERS.east.x-PETRONAS_TOWERS.west.x),d:2};
 assert.deepEqual(ROADS.filter(road=>overlaps(span,road)).map(road=>road.x),[]);
 const gap={...span,w:span.w-PETRONAS_TOWERS.w,d:PETRONAS_TOWERS.d};
 assert.ok(BUILDINGS.every(building=>!overlaps(gap,building)), 'the entire alley below the bridge stays clear');
 assert.ok(clearSegment({x:span.x,z:-55},{x:span.x,z:-32}));
 assert.equal(BUILDINGS.find(building=>building.id==='APT-33').x,-171);
 for(const x of [-154,-102,-92])assert.ok(clearSegment({x,z:-54},{x,z:-34}));
 const courts=APARTMENTS.filter(b=>b.id.startsWith('TOWER-COURT-'));
 assert.equal(courts.length,2);assert.ok(courts.every(b=>b.h>=90&&b.h<=96&&b.capacity>=23&&b.capacity<=25));
 assert.ok(courts.every(b=>Math.hypot(b.x-SKYLINE_PLOTS.toronto.x,b.z-SKYLINE_PLOTS.toronto.z)<55));
});
test('all building footprints clear roads, water, park and each other',()=>{
 for(let i=0;i<BUILDINGS.length;i++){
  const b=BUILDINGS[i];
  for(const other of [...ROADS,...WATER,PARK,...BUILDINGS.slice(i+1)])assert.ok(!overlaps(b,other)||b.kind==='customs'&&WATER.includes(other)&&onWaterCrossing(b),`${b.id} overlap ${other.id||JSON.stringify(other)}`);
 }
});
test('routes reach real entrances without crossing solids or water',()=>{
 const homes=BUILDINGS.filter(b=>b.kind==='house'||b.kind==='apartment');
 const destinations=BUILDINGS.filter(b=>b.kind==='destination');
 for(let i=0;i<destinations.length;i++){
  const start=entrance(homes[(i*7)%homes.length]),end=entrance(destinations[i]),route=pedestrianRoute(start,end);
  assert.ok(route.length,`no route to ${destinations[i].id}`);
  assert.deepEqual({x:route.at(-1).x,z:route.at(-1).z},end);
  for(let j=1;j<route.length;j++)assert.ok(clearSegment(route[j-1],route[j]),`unsafe route to ${destinations[i].id}`);
 }
});
test('every metro station receives a train with a usable dwell',()=>{
 for(const line of METRO_LINES){const seen=new Set();for(let s=0;s<800;s++)for(const t of trainStates(line,s)){if(t.dwelling||t.alighting)seen.add(t.from);}assert.equal(seen.size,line.points.length);}
});
test('large park is free of streets, buildings and elevated metro; wheel queue is reachable',async()=>{
 const {LOCATIONS,PARK_PATHS}=await import('../worker/city-map.mjs');
 assert.ok(WORLD_HALF>=600);
 assert.ok(PARK.w*PARK.d>=35000);
 assert.ok(FERRIS_WHEEL.radius>=28);
 assert.ok(FERRIS_WHEEL.x-FERRIS_WHEEL.radius>PARK.x-PARK.w/2);
 assert.ok(FERRIS_WHEEL.x+FERRIS_WHEEL.radius<PARK.x+PARK.w/2);
 assert.ok(FERRIS_WHEEL.z>PARK.z-PARK.d/2&&FERRIS_WHEEL.z<PARK.z+PARK.d/2);
 for(const r of ROADS)assert.equal(overlaps(PARK,r),false);
 for(const line of METRO_LINES)for(let i=1;i<line.points.length;i++){
  const a=line.points[i-1],b=line.points[i];
  const segment={x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,w:Math.max(1,Math.abs(b[0]-a[0])),d:Math.max(1,Math.abs(b[1]-a[1]))};
  assert.equal(overlaps(PARK,segment),false);
 }
 const queue=LOCATIONS.find(l=>l.id==='ferris-wheel'),home=entrance(BUILDINGS.find(b=>b.kind==='apartment'));
 assert.ok(pedestrianRoute(home,queue).length);
 for(const path of PARK_PATHS)for(const water of WATER)assert.equal(overlaps(path,water),false);
});

test('park-edge housing and iconic skyline survive the v11 downtown expansion',()=>{
 const ids=new Set(BUILDINGS.filter(b=>b.kind==='landmark').map(b=>b.id));
 for(const id of ['empire','toronto','petronas','burj-khalifa','marina-bay'])assert.ok(ids.has(id),`missing landmark ${id}`);
 const west=PARK.x-PARK.w/2,east=PARK.x+PARK.w/2,north=PARK.z-PARK.d/2,south=PARK.z+PARK.d/2;
 const nearPark=APARTMENTS.filter(b=>{
   const dx=Math.max(west-b.x,b.x-east,0),dz=Math.max(north-b.z,b.z-south,0);
   return Math.hypot(dx,dz)<28;
 });
 assert.ok(nearPark.length>=12,`expected park-edge apartment wall, got ${nearPark.length}`);
});

test('the three skyline landmarks occupy separate districts with pedestrian access',()=>{
 const {toronto,empire,'burj-khalifa':khalifa}=SKYLINE_PLOTS;
 assert.deepEqual(toronto,{x:-11,z:43.5});
 assert.ok(empire.x>PARK.x+PARK.w/2&&empire.z>PARK.z+PARK.d/2);
 assert.ok(khalifa.x>PARK.x+PARK.w/2&&khalifa.z<PARK.z-PARK.d/2);
 for(const [id,plot] of Object.entries(SKYLINE_PLOTS)){
  const building=BUILDINGS.find(item=>item.id===id);
  assert.deepEqual({x:building.x,z:building.z},plot);
  const door=entrance(building);
  assert.equal(blocked(door),false);
  assert.ok(pedestrianRoute({x:2,z:0},door).length,`${id} has no access from the main city`);
 }
 const rooftop=LOCATIONS.find(location=>location.id==='rooftop');
 assert.deepEqual({x:rooftop.x,z:rooftop.z},{x:SKY_LOUNGE.x,z:SKY_LOUNGE.z});
});

test('downtown is dense around Central Park and tapers toward detached-house districts',()=>{
 // This compares the original main-city skyline, rather than independent West
 // and North cities whose tall residential districts have their own planning.
 const blocks=BUILDINGS.filter(b=>(b.kind==='block'||b.kind==='apartment')&&Math.abs(b.x)<=380&&Math.abs(b.z)<=410);
 assert.ok(blocks.length>=45,`expected dense downtown, got ${blocks.length} blocks`);
 const distanceFromPark=(b)=>{
   const dx=Math.max(Math.abs(b.x-PARK.x)-PARK.w/2,0),dz=Math.max(Math.abs(b.z-PARK.z)-PARK.d/2,0);
   return Math.hypot(dx,dz);
 };
 const near=blocks.filter(b=>distanceFromPark(b)<65),outer=blocks.filter(b=>distanceFromPark(b)>155);
 assert.ok(near.length>=8&&outer.length>=8);
 const avg=a=>a.reduce((s,b)=>s+b.h,0)/a.length;
 assert.ok(avg(near)>avg(outer)+25,`expected park-edge skyline taller than outskirts: ${avg(near)} vs ${avg(outer)}`);
 const houses=BUILDINGS.filter(b=>b.kind==='house');
 assert.ok(houses.length>=20,`expected detached outer-ring houses, got ${houses.length}`);
});

test('metro stations expose physical ground access and elevated platforms',()=>{
 for(const line of METRO_LINES)for(let i=0;i<line.points.length;i++){
   const g=metroStationGeometry(line,i);
   assert.ok(Number.isFinite(g.access.x)&&Number.isFinite(g.platform.x));
   assert.equal(blocked(g.access),false,`${line.id} station ${i} access is blocked`);
   assert.ok(g.platform.y>g.access.y+4,`${line.id} station ${i} should require stairs`);
   assert.ok(['x','z'].includes(g.axis));
 }
});

test('Central Park interior is a walkable free-roam district, not sidewalk-only',()=>{
 const start={x:PARK.x-PARK.w/2+12,z:PARK.z+PARK.d/2-14};
 const end={x:PARK.x+PARK.w/2-12,z:PARK.z-PARK.d/2+14};
 assert.equal(blocked(start),false);assert.equal(blocked(end),false);
 const route=pedestrianRoute(start,end);
 assert.ok(route.length>2);
 assert.deepEqual({x:route.at(-1).x,z:route.at(-1).z},end);
 for(let i=1;i<route.length;i++)assert.ok(clearSegment(route[i-1],route[i]));
});

test('Riverside has exactly one-third the urban core footprint and a long connected river',async()=>{
 const {RIVERSIDE,RIVER,BRIDGES,SPORTS_VENUES,LOCATIONS}=await import('../worker/city-map.mjs');
 assert.equal(RIVERSIDE.w*RIVERSIDE.d,720*720/3);assert.ok(RIVER.d>=1000&&RIVER.w>=90);assert.equal(BRIDGES.length,4);
 assert.ok(BUILDINGS.filter(b=>b.x>480&&b.h>=50).length>=6);
 for(const v of SPORTS_VENUES){assert.ok(LOCATIONS.some(l=>l.id===v.id));assert.ok(!BUILDINGS.some(b=>overlaps(b,v)));}
});
test('people and vehicles reach the far bank through real bridges, including a mid-bridge replan',async()=>{
 const {LOCATIONS,vehicleRoute,parkingPoint,BRIDGES}=await import('../worker/city-map.mjs');
 const origin={x:310,z:0},dest=LOCATIONS.find(l=>l.id==='riverside-office');
 for(const route of [pedestrianRoute(origin,dest),pedestrianRoute(dest,origin),pedestrianRoute({x:430,z:0},dest),pedestrianRoute({x:450,z:0},origin),vehicleRoute(origin,dest)]){
  assert.ok(route.length,'interdistrict route missing');
  for(let i=1;i<route.length;i++)assert.ok(clearSegment(route[i-1],route[i]),'route enters water or solid');
 }
 assert.ok(parkingPoint(dest).x>480);
 assert.equal(blocked({x:430,z:80}),true,'river away from bridges must block');
 assert.equal(blocked({x:430,z:0}),false);
});

test('the east-bank bridge approaches continue straight without park trees or building footprints',async()=>{
 const {BRIDGES,SPORTS_VENUES,contains}=await import('../worker/city-map.mjs');
 const park=SPORTS_VENUES.find(v=>v.id==='riverside-park');
 for(const bridge of BRIDGES.filter(b=>!b.atGrade)){
  for(let x=500;x<=850;x+=2){
   const point={x,z:bridge.z};assert.ok(ROADS.some(r=>contains(r,point,.01)),`missing road at ${x},${bridge.z}`);
   assert.equal(contains(park,point,2),false);assert.equal(blocked(point),false,`obstruction at ${x},${bridge.z}`);
  }
 }
});


test('the river cuts both lands apart all the way to the map edges',async()=>{
 const {RIVER,onWaterCrossing,WORLD_HALF}=await import('../worker/city-map.mjs');
 assert.ok(RIVER.z-RIVER.d/2<=-WORLD_HALF&&RIVER.z+RIVER.d/2>=WORLD_HALF);
 for(let z=-WORLD_HALF+5;z<WORLD_HALF-5;z+=2)if(!onWaterCrossing({x:RIVER.x,z}))assert.equal(blocked({x:RIVER.x,z}),true,`land bypass at ${z}`);
});
test('all metro stairs run along clear sidewalks and every interchange stays above trains',async()=>{
 const {metroTransferWaypoints,METRO_INTERCHANGES}=await import('../worker/metro-planner.mjs');
 for(const line of METRO_LINES)for(let i=0;i<line.points.length;i++){
  const g=metroStationGeometry(line,i);assert.equal(g.accessViolations,0,`${line.id} ${i} obstructs a street or building`);
  assert.ok(g.stairs.length>=5);assert.ok(!ROADS.some(r=>Math.abs(g.access.x-r.x)<r.w/2&&Math.abs(g.access.z-r.z)<r.d/2));
  const a=g.stairs[0],b=g.stairs[1];assert.ok(Math.abs(a.z-b.z)<.01||Math.abs(a.x-b.x)<.01,'ground stairs follow a city axis even when the corner platform faces another axis');
 }
 for(const station of METRO_INTERCHANGES){const a=METRO_LINES.find(l=>l.id===station.lineId);for(const id of station.lines.filter(id=>id!==a.id)){
  const b=METRO_LINES.find(l=>l.id===id),bi=b.points.findIndex(p=>p[0]===station.x&&p[1]===station.z),points=metroTransferWaypoints(a,station.index,b,bi);
  assert.ok(points?.length);assert.ok(points.slice(0,-1).every(p=>p.y>=Math.max(a.height,b.height)+4));
 }}
});
test('bridge pedestrians use the separate sidewalk and bank underpasses have real headroom',async()=>{
 const {BRIDGES,UNDERPASSES,roadTravelY}=await import('../worker/city-map.mjs');
 const route=pedestrianRoute({x:310,z:20},{x:560,z:20});
 let crossings=0;for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i];if((a.x-430)*(b.x-430)<0){const z=a.z+(b.z-a.z)*(430-a.x)/(b.x-a.x);assert.ok(BRIDGES.some(bridge=>Math.abs(z-bridge.z)>=4.7&&Math.abs(z-bridge.z)<=7.2));crossings++;}}assert.ok(crossings,'must actually cross the river');
 for(const t of UNDERPASSES){assert.equal(roadTravelY(t,'x'),1.1);assert.ok(roadTravelY(t,'z')<-5);assert.equal(roadTravelY({x:t.x,z:t.z+t.halfLength},'z'),1.1);}
});
