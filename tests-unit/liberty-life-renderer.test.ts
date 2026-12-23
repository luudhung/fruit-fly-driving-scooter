import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {LibertyLifeProjection} from '../src/liberty-life-projection.ts';import {LibertyLifeRenderer} from '../src/liberty-life-renderer.ts';
const fixture=()=>{const projection=new LibertyLifeProjection({entrances:[{id:'A',x:0,y:2,z:-20},{id:'B',x:10,y:2,z:-20}],navigation:{route:(a,b)=>[a,b]},bindings:{HOME:'A',SHOP:'B'}}),scene=new THREE.Scene(),renderer=new LibertyLifeRenderer(scene,projection,{maxPeople:3,maxCars:2,projectionBudget:8});const camera=new THREE.PerspectiveCamera(75,1,.1,1000);camera.position.set(0,5,20);camera.lookAt(0,2,-20);camera.updateMatrixWorld();return{scene,renderer,camera};};
test('session pedestrians physically advance while the canonical census clock is waiting',()=>{
 const t=fixture(),actor={id:'GUEST',presenceScope:'device-session' as const,alive:true,currentLocationId:'HOME',targetLocationId:'SHOP',traveling:true,transitMode:'walk',sessionGameNow:100,sessionTimeScale:15,sessionWallAt:performance.now(),motion:{speed:1.8}};
 t.renderer.sync([actor],5);t.renderer.update(t.camera,5);const first=t.renderer.position(actor.id)!.clone();actor.sessionGameNow+=15;actor.sessionWallAt=performance.now();t.renderer.update(t.camera,5);assert.ok(t.renderer.position(actor.id)!.x-first.x>1.7);assert.ok(t.renderer.position(actor.id)!.x-first.x<2);t.renderer.dispose();
});

test('imported actor pools preserve identities, pick actual car instances and hide indoor/airborne people',()=>{
 const t=fixture(),actors=[{id:'WALK',alive:true,housingUnitId:'HOME',currentLocationId:'HOME'},{id:'CAR',alive:true,housingUnitId:'HOME',currentLocationId:'HOME',targetLocationId:'SHOP',traveling:true,vehicle:'car',transitMode:'car'},{id:'INSIDE',alive:true,housingUnitId:'HOME',indoors:true},{id:'PLANE',alive:true,housingUnitId:'HOME',onPlane:true}],original=JSON.stringify(actors);
 t.renderer.sync(actors,100);t.renderer.update(t.camera,100);assert.equal(t.renderer.stats.people,1);assert.equal(t.renderer.stats.cars,1);assert.equal(t.renderer.position('WALK')?.x,0);assert.equal(JSON.stringify(actors),original);
 const car=t.renderer.pickables.find(mesh=>mesh instanceof THREE.InstancedMesh&&mesh.geometry instanceof THREE.BoxGeometry)!;assert.equal(t.renderer.personId({object:car,instanceId:0}),'CAR');t.renderer.dispose();assert.equal(t.scene.children.length,0);
});

test('bounded offscreen projection and fixed instance capacities never multiply canonical people',()=>{
 const t=fixture(),actors=Array.from({length:100},(_,i)=>({id:'R'+i,alive:true,housingUnitId:'HOME',currentLocationId:'HOME'}));t.renderer.sync(actors,100);t.renderer.update(t.camera,100);assert.equal(t.renderer.stats.projected,8);assert.equal(t.renderer.stats.people,3);assert.ok(t.renderer.position('R99'),'directory focus can resolve an offscreen person before their next render update');
 for(let frame=0;frame<20;frame++)t.renderer.update(t.camera,100+frame);assert.equal(t.renderer.stats.projected,100);assert.equal(t.renderer.stats.people,3);t.renderer.sync([],200);t.renderer.update(t.camera,200);assert.equal(t.renderer.stats.people,0);assert.equal(t.renderer.position('R0'),null);t.renderer.dispose();
});

test('nearby real residents remain visible among a large visitor population without changing identities',()=>{
 const projection=new LibertyLifeProjection({entrances:[{id:'A',x:0,y:2,z:-20},{id:'B',x:5000,y:2,z:5000}],navigation:{route:(a,b)=>[a,b]},bindings:{HOME:'A',HOTEL:'B'}});
 const scene=new THREE.Scene(),renderer=new LibertyLifeRenderer(scene,projection,{projectionBudget:12,maxPeople:10,personScale:1,prioritizeResidents:true});
 const camera=new THREE.PerspectiveCamera(75,1,.1,1000);camera.position.set(0,5,20);camera.lookAt(0,2,-20);camera.updateMatrixWorld();
 const actors=[...Array.from({length:2000},(_,i)=>({id:'V'+i,kind:'visitor',alive:true,housingUnitId:'HOTEL',currentLocationId:'HOTEL'})),{id:'REAL-RESIDENT',alive:true,housingUnitId:'HOME',currentLocationId:'HOME'},{id:'INDOOR',alive:true,indoors:true,housingUnitId:'HOME',currentLocationId:'HOME'}];
 const before=JSON.stringify(actors);renderer.sync(actors,100);renderer.update(camera,100);
 assert.equal(renderer.nearestResident(camera.position),'REAL-RESIDENT');assert.ok(renderer.nearbyPeople(camera.position).some(p=>p.id==='REAL-RESIDENT'));assert.ok(!renderer.nearbyPeople(camera.position).some(p=>p.id==='INDOOR'));assert.equal(JSON.stringify(actors),before);renderer.dispose();
});
test('the visible fly inside a car picks the same existing resident and adds no census actor',()=>{const t=fixture(),actor={id:'DRIVER',brainId:'BRAIN-DRIVER',alive:true,housingUnitId:'HOME',currentLocationId:'HOME',targetLocationId:'SHOP',traveling:true,vehicle:'compact car',transitMode:'car'};t.renderer.sync([actor],100);t.renderer.update(t.camera,100);assert.equal(t.renderer.stats.actors,1);assert.equal(t.renderer.stats.cars,1);const fly=t.renderer.pickables[2];assert.equal(t.renderer.personId({object:fly,instanceId:0}),'DRIVER');assert.equal(t.renderer.drivingResidents[0].brainId,'BRAIN-DRIVER');assert.equal(t.renderer.drivingResidents[0].target,'SHOP');t.renderer.dispose();});
