import test from 'node:test';
import assert from 'node:assert/strict';
import {WEST_INFILL_HOMES,BUILDINGS,APARTMENTS,ROADS,WATER,DISTRICT_PROMENADES,METRO_LINES,contains,overlaps,entrance,blocked,pedestrianRoute,vehicleRoute,clearSegment,metroStationGeometry}from'../worker/city-map.mjs';
import{WEST_HOUSING_BOUNDS,WEST_HOUSING_ROADS,planWestHousing,SPACEPORT_HOUSING_CLEARANCE}from'../worker/west-housing-map.mjs';
import{SPACEPORT}from'../worker/spaceport-map.mjs';
import{INDUSTRIAL_RESERVED}from'../worker/industry-map.mjs';
import{COUNTRY_IDS,countryAt}from'../worker/country-map.mjs';
import{districtAt}from'../worker/district-economy.mjs';
import{apartmentHouseholdCapacity}from'../worker/housing-capacity.mjs';
const protectedLand=[SPACEPORT_HOUSING_CLEARANCE,{...SPACEPORT,w:SPACEPORT.w+22,d:SPACEPORT.d+22},...INDUSTRIAL_RESERVED,...DISTRICT_PROMENADES];
const walk=route=>{assert.ok(route.length>1,'home needs a physical route');for(let i=1;i<route.length;i++)assert.ok(clearSegment(route[i-1],route[i]),'walk must clear every solid and river');};

test('West City fills remaining buildable parcels with real differently sized affordable apartment households',()=>{
 assert.ok(WEST_INFILL_HOMES.length>=125);assert.ok(new Set(WEST_INFILL_HOMES.map(h=>h.h)).size>=30);
 assert.ok(Math.max(...WEST_INFILL_HOMES.map(h=>h.h))>=125);assert.ok(Math.min(...WEST_INFILL_HOMES.map(h=>h.h))<=36);
 for(const home of WEST_INFILL_HOMES){
  assert.equal(BUILDINGS.find(b=>b.id===home.id),home);assert.equal(APARTMENTS.find(b=>b.id===home.id),home);
  assert.equal(countryAt(home),COUNTRY_IDS.hansdrex);assert.equal(districtAt(home),'west');assert.equal(home.kind,'apartment');
  assert.equal(home.capacity,apartmentHouseholdCapacity(home.h));assert.equal(home.capacityUnit,'households');assert.equal(home.rent,6);assert.equal(home.purchaseValue,1276);
  assert.equal(blocked(entrance(home)),false);assert.ok(home.capacity>=10&&home.capacity<=30);
 }
 assert.ok(WEST_INFILL_HOMES.reduce((n,h)=>n+h.capacity,0)>=2600);
});

test('infill preserves every protected use and leaves no further viable parcel in the completed West plan',()=>{
 for(const home of WEST_INFILL_HOMES){
  for(const obstacle of [...ROADS,...WATER,...protectedLand,...BUILDINGS.filter(b=>b!==home)])assert.equal(overlaps(home,obstacle),false,`${home.id} overlaps ${obstacle.id||JSON.stringify(obstacle)}`);
 }
 for(const road of WEST_HOUSING_ROADS){
  assert.ok(ROADS.some(r=>r.id===road.id));
  for(const obstacle of [...WATER,...BUILDINGS])assert.equal(overlaps(road,obstacle),false,`${road.id} cuts ${obstacle.id}`);
 }
 const original=BUILDINGS.filter(b=>!b.id.startsWith('WEST-INFILL-')).map(b=>({...b})),before=structuredClone(original);
 const first=planWestHousing({buildings:original,roads:ROADS,water:WATER,reserved:protectedLand.filter(r=>r!==SPACEPORT_HOUSING_CLEARANCE)});assert.deepEqual(original,before);
 assert.deepEqual(first.homes.map(h=>[h.id,h.x,h.z,h.w,h.d,h.h]),WEST_INFILL_HOMES.map(h=>[h.id,h.x,h.z,h.w,h.d,h.h]));
 assert.equal(planWestHousing({buildings:BUILDINGS,roads:ROADS,water:WATER,reserved:protectedLand.filter(r=>r!==SPACEPORT_HOUSING_CLEARANCE)}).homes.length,0,'all remaining viable twelve-by-fourteen metre sites have already been allocated');
});

test('every West metro entrance stays clear and new homes walk to the real station and drive to the existing street network',()=>{
 const lines=METRO_LINES.filter(l=>['M9','M11'].includes(l.id)),stations=[];
 for(const line of lines)for(let i=0;i<line.points.length;i++)for(const direction of [1,-1]){
  const g=metroStationGeometry(line,i,direction);assert.equal(g.accessViolations,0,`${line.id}/${i}/${direction}`);assert.equal(blocked(g.access),false);stations.push(g.access);
  for(const p of [...g.stairs,...g.sharedStairs,...g.crossover])assert.ok(!WEST_INFILL_HOMES.some(b=>contains(b,p,.35)),'new buildings cannot enclose station staircases');
 }
 // Exercise every new entrance, including fine infill between old occupied lots.
 for(const home of WEST_INFILL_HOMES){
  const from=entrance(home),station=stations.toSorted((a,b)=>Math.hypot(a.x-from.x,a.z-from.z)-Math.hypot(b.x-from.x,b.z-from.z))[0];walk(pedestrianRoute(from,station));
 }
 const samples=[WEST_INFILL_HOMES[0],WEST_INFILL_HOMES.at(-1),...[-1000,-600,-460].map(x=>WEST_INFILL_HOMES.toSorted((a,b)=>Math.hypot(a.x-x,a.z+500)-Math.hypot(b.x-x,b.z+500))[0])];
 for(const home of samples){walk(pedestrianRoute(entrance(home),{x:-430,z:6.2}));assert.ok(vehicleRoute(entrance(home),{x:-520,z:260}).length>1,`${home.id} needs a route onto the established West streets`);}
});

test('an existing saved city receives the new real leases without relocating, charging or replacing any household',async()=>{
 const {freshState,restoreState,assignApartment}=await import('../worker/civilization-engine.mjs');
 const s=freshState();s.mapVersion=45;s.housing.apartmentBlocks=s.housing.apartmentBlocks.filter(b=>!b.id.startsWith('WEST-INFILL-'));
 for(const id of Object.keys(s.urbanWorld.buildings||{}))if(id.startsWith('WEST-INFILL-'))delete s.urbanWorld.buildings[id];
 const oldResidents=s.flies.map(f=>[f.id,f.brain.id,f.householdId,f.housingUnitId,f.money,f.savings,f.homeX,f.homeZ]),oldHouseholds=structuredClone(s.housing.households);
 const restored=restoreState(structuredClone(s));
 assert.deepEqual(restored.flies.map(f=>[f.id,f.brain.id,f.householdId,f.housingUnitId,f.money,f.savings,f.homeX,f.homeZ]),oldResidents);
 assert.deepEqual(restored.housing.households,oldHouseholds);
 const added=restored.housing.apartmentBlocks.filter(b=>b.id.startsWith('WEST-INFILL-'));assert.equal(added.length,WEST_INFILL_HOMES.length);assert.ok(added.every(b=>b.capacity>=10&&b.capacity<=30&&b.occupants.length===0&&b.rent===6));
 const person=restored.flies.find(f=>f.homeDistrict!=='riverside'),before=[person.id,person.brain.id,person.money,person.savings],chosen=added[0];restored.housing.apartmentBlocks=[chosen];
 assert.equal(assignApartment(person),true);assert.equal(person.housingUnitId,chosen.id);assert.equal(person.homeId,'west-gardens-homes');assert.equal(person.homeX,chosen.x);assert.equal(person.homeZ,chosen.z);assert.ok(chosen.occupants.includes(person.householdId));assert.deepEqual([person.id,person.brain.id,person.money,person.savings],before);
});
