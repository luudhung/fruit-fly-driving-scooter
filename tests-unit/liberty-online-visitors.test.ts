import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs/promises';import*as THREE from'three';
// @ts-expect-error Node-only offline asset decoder has no browser declarations.
import{decodeLibertyCompactAssetNode as decode}from'../tools/liberty-compact-assets.mjs';
import{LibertyOnlineVisitors}from'../src/liberty-online-visitors.ts';import{LibertyAviationRenderer}from'../src/liberty-aviation.ts';
const root='public/maps/liberty-city',manifest=JSON.parse(await fs.readFile(root+'/manifest.json','utf8')),services=JSON.parse(decode(await fs.readFile(root+'/'+manifest.services.url))),raw=JSON.parse(decode(await fs.readFile(root+'/'+manifest.entrances))),scale=.7;
const entrances=raw.map((e:any)=>({...e,x:e.x*scale,y:e.y*scale,z:e.z*scale,carAccess:e.carAccess?{x:e.carAccess.x*scale,y:e.carAccess.y*scale,z:e.carAccess.z*scale}:null}));
const start=13*3600,create=()=>new LibertyOnlineVisitors({release:manifest.release,worldScale:scale,timeScale:120,airport:services.airport,entrances,residents:1050,persistentVisitors:0,gameNow:start,routeStatus:()=> 'unrequested'});
test('a stalled public census does not stop or reseed the independent online cohort clock',()=>{
 const s=create();try{const first=s.snapshot()[0],mind=s.person(first.id)!.brain;s.tick(1000,start);s.tick(2000,start);assert.equal(s.clock,start+120);assert.equal(s.snapshot()[0].sessionGameNow,start+120);assert.equal(s.person(first.id)!.brain,mind);s.tick(62000,start);assert.equal(s.clock,start+360,'a background gap is bounded rather than skipping a whole physical visit');}finally{s.close();}
});
test('online source cohort fills a bounded 3000-person audience with busy source city centres and independent visitor minds',()=>{
 const s=create();try{const stats=s.stats;assert.equal(stats.reservedPeople,3000);assert.equal(stats.incomingSeats,96);assert.equal(stats.visitors,1854);assert.ok(stats.byHotspot['times-square']>600);assert.ok(stats.byHotspot.airport>150);assert.ok(stats.sourceAddresses>500);assert.equal(stats.namedAddresses,22);
  const guests=[...s.tourism.presence.guests.values()];assert.equal(new Set(guests.map(g=>g.brain)).size,1854);assert.equal(new Set(guests.map(g=>g.brain.id)).size,1854);assert.ok(guests.every(g=>s.place(g.currentLocationId!)&&Number.isFinite(g.money)));assert.equal(s.stats.externalInflow,s.stats.guestCash);
 }finally{s.close();}assert.equal(s.stats.visitors,0);
});
test('real marked stands and both runways gate successive airport arrivals; population slots never exceed the audience cap',()=>{
 const s=create(),scene=new THREE.Scene(),aviation=new LibertyAviationRenderer(scene,scale,services.airport);try{
  assert.equal(new Set(s.flights.map(f=>f.runwayId)).size,2);const original=new Set(s.snapshot().map(g=>g.id));
  for(let second=0;second<=115;second+=.5){const now=start+second*120;s.tick(second*1000,now);aviation.sync(s.flights);aviation.update(now);s.updateFlights(aviation.states,now);assert.ok(s.stats.reservedPeople<=3000);if(second<16)assert.equal(s.stats.arrivedByFlight,0);}
  assert.equal(s.stats.arrivedByFlight,96);assert.equal(s.stats.visitors,1950);assert.equal(s.stats.presentPeople,3000);assert.equal(s.stats.incomingSeats,0);assert.ok([...original].every(id=>s.person(id)));const arrivals=[...s.tourism.presence.guests.values()].filter(g=>g.arrivalFlightId);assert.equal(arrivals.length,96);assert.ok(arrivals.every(g=>s.place(g.currentLocationId!)?.airportTerminal&&!g.onPlane));assert.ok(s.flights.some(f=>f.arrivalPassengerIds?.length));
 }finally{s.close();aviation.dispose();}
});
test('session taxi carries one actual airport guest, rejects wrong floors, pays once and waits for the physical door before venue spending',()=>{
 const s=create();try{
  const g=[...s.tourism.presence.guests.values()].find(g=>s.place(g.currentLocationId!)?.airportTerminal)!,origin=s.place(g.currentLocationId!)!,destination=s.places.find(p=>p.purpose==='food'&&p.carAccess)!,pickup=origin.carAccess!,target=destination.carAccess!,brain=g.brain,driverId='test-driver';
  const receipt=s.taxi({action:'hail',driverId,personId:g.id,rideId:'ride-a',pickup,waiting:origin,destination:target,targetLocationId:destination.id});assert.equal(receipt.ok,true);const wallet=g.money,fare=receipt.ride!.fare;
  assert.equal(s.taxi({action:'board',driverId,personId:g.id,rideId:'ride-a',position:{...pickup,y:pickup.y+8}}).ok,false);assert.equal(s.taxi({action:'board',driverId,personId:g.id,rideId:'ride-a',position:pickup}).ok,true);
  s.progress(g.id,{...destination,status:'at-building',entrance:{...destination,id:destination.entranceId,district:destination.district||undefined}});assert.equal(g.money,wallet,'an aboard passenger cannot pay at a remote restaurant');
  const done=s.taxi({action:'finish',driverId,personId:g.id,rideId:'ride-a',position:target});assert.equal(done.ok,true);assert.equal(g.money,wallet-fare);assert.equal(g.currentLocationId,origin.id);assert.equal(g.brain,brain);
  assert.equal(s.taxi({action:'finish',driverId,personId:g.id,rideId:'ride-a',position:target}).replayed,true);assert.equal(g.money,wallet-fare);
  s.progress(g.id,{...destination,status:'at-building',entrance:{...destination,id:destination.entranceId,district:destination.district||undefined}});assert.equal(g.currentLocationId,destination.id);assert.equal(g.visits,1);assert.ok(Math.abs(s.stats.externalInflow-s.stats.guestCash-s.stats.venueReceipts-s.stats.taxiCash)<1e-6);
 }finally{s.close();}
});
