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
