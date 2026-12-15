import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerCar,PLAYER_CAR_PARKING} from '../src/player-car.ts';
import {createLibertyCarWorld} from '../src/liberty-car-world.ts';
const bounds={min:[-100,-50,-100] as [number,number,number],max:[100,100,100] as [number,number,number]};
const run=(car:PlayerCar,seconds:number)=>{for(let i=0;i<60*seconds;i++)car.update(1/60,{throttle:1,steer:0});};
test('changing to an imported car world preserves the parked pose and uses only imported elevations and collision',()=>{
 const car=new PlayerCar();const pose={x:car.x,z:car.z,heading:car.heading,ground:car.ground};car.enter();car.setWorld(createLibertyCarWorld({groundHeight:()=>12,segmentBlocked:()=>false},bounds));assert.equal(car.active,false);assert.deepEqual({x:car.x,z:car.z,heading:car.heading,ground:car.ground},pose);
 Object.assign(car,{x:0,z:0,ground:12,heading:0});car.enter();run(car,2);assert.ok(car.z>7);assert.equal(car.ground,12);const exit=car.exitPosition();assert.ok(exit);assert.equal(exit.y,13.7);assert.ok(Math.abs(exit.x-car.x)>.8);
 const fresh=new PlayerCar();assert.equal(fresh.x,PLAYER_CAR_PARKING.x,'legacy default parking is unchanged');
});
test('imported car surfaces stop at unloaded ground and real mesh walls rather than falling through the world',()=>{
 const world=createLibertyCarWorld({groundHeight:(x,z)=>z>5?null:3,segmentBlocked:()=>false},bounds),car=new PlayerCar(world);Object.assign(car,{x:0,z:0,ground:3,heading:0});car.enter();run(car,3);assert.ok(car.z<5);assert.equal(car.ground,3);assert.equal(car.speed,0);
 assert.equal(world.clear(0,0,0,3),true);assert.equal(createLibertyCarWorld({groundHeight:()=>3,segmentBlocked:()=>true},bounds).clear(0,0,0,3),false);
 assert.equal(world.ground(1000,0,3),null);assert.equal(createLibertyCarWorld({groundHeight:()=>-40,segmentBlocked:()=>false},bounds).ground(0,0,3),null);
});

test('procedural water rejects submerged riverbed support and exit while bridge decks remain driveable',()=>{
 const water=createLibertyCarWorld({groundHeight:()=>-3,segmentBlocked:()=>false},bounds,-.35);
 assert.equal(water.ground(0,0,-3),null);assert.equal(water.clear(0,0,0,-3),false);assert.equal(water.exit!({x:0,z:0,ground:-3,heading:0}),null);
 const bridge=createLibertyCarWorld({groundHeight:()=>12,segmentBlocked:()=>false},bounds,-.35);assert.equal(bridge.ground(0,0,12),12);assert.equal(bridge.clear(0,0,0,12),true);
});

test('the actual car crosses a continuous steep road ramp and its crest instead of treating the uphill floor as a wall',async()=>{
 const THREE=await import('three'),{LibertyMapRenderer}=await import('../src/liberty-map-renderer.ts');const p:number[]=[];
 for(const [z0,z1,y0,y1]of [[-30,0,0,0],[0,20,0,8],[20,85,8,8]])p.push(-20,y0,z0,-20,y1,z1,20,y0,z0,20,y0,z0,-20,y1,z1,20,y1,z1);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));const floor=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
 const map=new LibertyMapRenderer(new THREE.Scene());await map.load({version:1,name:'ramp',bounds,spawn:{position:[0,1,-8]},tiles:[{id:'none',url:'none.glb',bytes:1,bounds}]},'https://test/map.json');await map.addStaticAsset(floor);
 const world=createLibertyCarWorld(map,bounds),car=new PlayerCar(world);Object.assign(car,{x:0,z:-8,ground:0,heading:0});car.enter();run(car,7);assert.ok(car.z>25,'car must reach the upper street');assert.ok(Math.abs(car.ground-8)<.001);
 Object.assign(car,{x:0,z:28,ground:8,heading:Math.PI,speed:0});run(car,7);assert.ok(car.z<0,'car must also descend through the ramp entry');assert.ok(Math.abs(car.ground)<.001);map.dispose();
});

test('ignoring ramp support still finds a wall behind it and blocks a low ceiling',async()=>{
 const THREE=await import('three'),{LibertyMapRenderer}=await import('../src/liberty-map-renderer.ts');
 const positions=[-5,0,0,-5,2,5,5,0,0,5,0,0,-5,2,5,5,2,5, -5,0,3,5,0,3,-5,5,3,5,0,3,5,5,3,-5,5,3];
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));const root=new THREE.Group();root.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide})));
 const map=new LibertyMapRenderer(new THREE.Scene());await map.load({version:1,name:'ramp-wall',bounds,spawn:{position:[0,1,0]},tiles:[{id:'none',url:'none.glb',bytes:1,bounds}]},'https://test/map.json');await map.addStaticAsset(root);
 assert.equal(map.segmentBlocked({x:0,y:.5,z:0},{x:0,y:.5,z:4},true),true,'the first ramp hit cannot hide a later wall in the same mesh');
 const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));ceiling.rotation.x=-Math.PI/2;ceiling.position.set(0,1,0);await map.addStaticAsset(ceiling);
 assert.equal(map.segmentBlocked({x:0,y:.25,z:0},{x:0,y:1.5,z:0}),true,'headroom remains solid even with an upward-facing roof mesh');map.dispose();
});

test('verified road and curb surfaces remain driveable despite decorative collision shells and overlapping traffic',()=>{
 const height=(x:number,z:number)=>x>.2?.42:0,world=createLibertyCarWorld({groundHeight:()=>1.25,pavementHeight:(x,z)=>height(x,z),segmentBlocked:()=>true},bounds),car=new PlayerCar(world);
 Object.assign(car,{x:0,z:0,ground:0,heading:0});car.setTraffic([{id:'OVERLAP',alive:true,x:0,y:.9,z:0,traveling:true,transitMode:'car',vehicle:'car',vehicleLength:4,vehicleWidth:2}]);car.enter();run(car,3);assert.ok(car.z>10,'the observer can leave an overlapping decoration/vehicle');
 car.speed=0;const start=car.z;for(let i=0;i<120;i++)car.update(1/60,{throttle:-1,steer:0});assert.ok(car.z<start-3,'reverse remains available at the same curb');
});
test('a missing pavement sample still prevents a car from entering open water',()=>{
 const map={pavementHeight:(x:number,z:number)=>z>3?null:0,groundHeight:(x:number,z:number)=>z>3?-.8:0,segmentBlocked:()=>false};const car=new PlayerCar(createLibertyCarWorld(map,bounds,-.35));Object.assign(car,{x:0,z:0,ground:0,heading:0});car.enter();run(car,3);assert.ok(car.z<3);assert.equal(car.ground,0);
});

test('explicit observer-car noclip crosses every obstacle and missing floor seam in both directions',()=>{
 const world=createLibertyCarWorld({groundHeight:(x,z)=>z>5&&z<12?null:3,segmentBlocked:()=>true},bounds,-.35,{noclip:true}),car=new PlayerCar(world);Object.assign(car,{x:0,z:0,ground:3,heading:0});car.enter();run(car,4);assert.ok(car.z>12);assert.equal(car.ground,3);car.speed=0;const start=car.z;for(let i=0;i<180;i++)car.update(1/60,{throttle:-1,steer:0});assert.ok(car.z<start-8);
});

test('noclip keeps gravity: a car drops off a ledge, lands on lower pavement and falls while parked too',()=>{
 const world={noclip:true,gravity:9.81,clear:()=>false,ground:(x:number,z:number,max:number)=>max>=8&&z<1?8:0};const car=new PlayerCar(world);Object.assign(car,{x:0,z:0,ground:8,heading:0});car.enter();car.speed=5;for(let i=0;i<45;i++)car.update(1/60,{throttle:1,steer:0});assert.ok(car.z>1);assert.ok(car.ground<7.5&&car.ground>0,'car falls rather than holding its old bridge height');car.stop();for(let i=0;i<120;i++)car.update(1/60,{throttle:0,steer:0});assert.equal(car.ground,0);assert.equal(car.verticalVelocity,0);
});
test('falling into a void returns the car to its last supported road instead of flying indefinitely',()=>{
 const car=new PlayerCar({noclip:true,gravity:9.81,fallLimit:-3,recoveryGround:()=>true,clear:()=>true,ground:(x,z)=>z<1?0:null});Object.assign(car,{x:0,z:0,ground:0,heading:0});car.enter();car.update(1/60,{throttle:0,steer:0});car.speed=5;for(let i=0;i<90;i++)car.update(1/60,{throttle:0,steer:0});assert.ok(car.z<1);assert.equal(car.ground,0);assert.equal(car.speed,0);
});
test('verified asphalt remains solid next to a kerb or overlapping bridge structure',()=>{
 const world=createLibertyCarWorld({roadHeight:()=>5,pavementHeight:()=>6.4,groundHeight:()=>5,segmentBlocked:()=>false},{min:[-50,-10,-50],max:[50,100,50]},-.35,{noclip:true,gravity:true});assert.equal(world.ground(0,0,8),5);
});
test('visible pavement supports gravity at narrow bridge junctions even when it has no NPC driving-mask label',()=>{
 const pavement=(x:number,z:number,maxY:number)=>Math.abs(x)<=.55&&maxY>=6?6:null;
 const world=createLibertyCarWorld({roadHeight:()=>null,pavementHeight:pavement,groundHeight:pavement,segmentBlocked:()=>false},bounds,-.35,{noclip:true,gravity:true});
 assert.equal(world.ground(0,0,6),6,'an adjacent missing sample cannot delete the actual triangle under the car');
 const car=new PlayerCar(world);Object.assign(car,{x:0,z:0,ground:6,heading:0});car.enter();run(car,4);assert.ok(car.z>10);assert.equal(car.ground,6);assert.equal(car.verticalVelocity,0);
 assert.equal(world.ground(2,0,6),null,'open water still has no invented support');
});
test('real tyre contacts straddle a narrow mesh seam without inventing support over a wide missing bridge',()=>{
 const floor=(x:number,z:number)=>Math.abs(z)<.06?0:8,world=createLibertyCarWorld({groundHeight:floor,pavementHeight:floor,segmentBlocked:()=>false},bounds,-.35,{noclip:true,gravity:true});assert.equal(world.ground(0,0,8,0),8);
 const car=new PlayerCar(world);Object.assign(car,{x:0,z:-3,ground:8,heading:0});car.enter();run(car,3);assert.ok(car.z>3);assert.equal(car.ground,8);assert.equal(car.verticalVelocity,0);
 const missing=(x:number,z:number)=>Math.abs(z)<3?0:8,wide=createLibertyCarWorld({groundHeight:missing,pavementHeight:missing,segmentBlocked:()=>false},bounds,-.35,{noclip:true,gravity:true});assert.equal(wide.ground(0,0,8,0),0);
 const falling=new PlayerCar(wide);Object.assign(falling,{x:0,z:-4,ground:8,heading:0,speed:3});falling.enter();for(let n=0;n<90;n++)falling.update(1/60,{throttle:1,steer:0});assert.ok(falling.ground<7.5,'gravity remains active when the wheels lack a real upper deck');
});
test('two tyres on one edge cannot hold the car over water and headings orient tyre contacts correctly',()=>{
 const edge=(x:number,z:number)=>x<0?8:null,world=createLibertyCarWorld({groundHeight:edge,pavementHeight:edge,segmentBlocked:()=>false},bounds,-.35,{noclip:true,gravity:true});assert.equal(world.ground(.1,0,8,0),null);
 const seam=(x:number,z:number)=>Math.abs(x)<.06?0:8,across=createLibertyCarWorld({groundHeight:seam,pavementHeight:seam,segmentBlocked:()=>false},bounds,-.35,{noclip:true,gravity:true});assert.equal(across.ground(0,0,8,Math.PI/2),8);
});
