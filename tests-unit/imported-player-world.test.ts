import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerController,PLAYER_EYE,type PlayerWorld} from '../src/player-controller.ts';
const idle={forward:0,strafe:0,yaw:0,sprint:1,ascend:false,descend:false};
function run(p:PlayerController,seconds:number,input:Partial<typeof idle>={}){for(let n=0;n<Math.round(seconds*120);n++)p.update(1/120,{...idle,...input});}
const imported=(extra:Partial<PlayerWorld>={}):PlayerWorld=>({bounds:{minX:-5000,maxX:5000,minZ:-5000,maxZ:5000,maxY:1200},ground:()=>12,blocked:()=>false,...extra});

test('an imported city uses its actual street height and bounds beyond the former city',()=>{
 const p=new PlayerController(imported());p.teleport(2200,40,2000);run(p,3);assert.equal(p.feet,12);assert.equal(p.swimming,false);
 run(p,1,{forward:1});assert.ok(p.z>2004,'walking is not clamped back to the old 1150m map');assert.ok(p.x>2000);
 p.teleport(20,700,20,true);run(p,1,{ascend:true});assert.ok(p.y>700,'flying uses the imported world ceiling, not the old 520m cap');
});

test('imported walls sweep player height while obsolete legacy buildings do not block movement',()=>{
 let samples=0;const p=new PlayerController(imported({ground:()=>2,blocked:(from,to,radius,height)=>{samples++;assert.ok(radius>.3&&height>1.7);return from.z<6&&to.z+radius>=6;}}));
 p.teleport(0,PLAYER_EYE+2,0);run(p,3,{forward:1});assert.ok(p.z<6&&p.z>5.6);assert.ok(samples>0);
 p.setWorld(imported({ground:()=>2}));run(p,1,{forward:1});assert.ok(p.z>9,'changing imported world drops stale collision state');
});

test('an unloaded imported tile retains ground support and does not fall into old-city water',()=>{
 const p=new PlayerController(imported({ground:()=>null,blocked:()=>true}));p.teleport(50,PLAYER_EYE+20,900);run(p,2,{forward:1});assert.ok(Math.abs(p.feet-20)<1e-6);assert.equal(p.z,900);assert.equal(p.swimming,false);
 p.setWorld(imported({ground:()=>20}));run(p,1,{forward:1});assert.ok(p.z>904);assert.equal(p.feet,20);
});

test('imported metro lifts require an explicit command and carry the player both ways',()=>{
 const levels=[2,19,29],lift={x:2200,z:2000,levels,radius:.5};
 const p=new PlayerController(imported({ground:(x,z,max)=>levels.filter(y=>y<=max+.001).at(-1)??2,lifts:[lift]}));
 p.teleport(lift.x,PLAYER_EYE+2,lift.z);run(p,1);assert.equal(p.feet,2,'walking into a lift does not start it');
 run(p,1/120,{ascend:true});run(p,6);assert.ok(Math.abs(p.feet-19)<1e-6,'first ascent stops at the next line');
 run(p,2);run(p,1/120,{ascend:true});run(p,4);assert.ok(Math.abs(p.feet-29)<1e-6);
 run(p,2);run(p,1/120,{descend:true});run(p,4);assert.ok(Math.abs(p.feet-19)<1e-6);
 run(p,2);run(p,1/120,{descend:true});run(p,6);assert.ok(Math.abs(p.feet-2)<1e-6);
});

test('a player outside an imported lift or in flight cannot activate it',()=>{
 const p=new PlayerController(imported({ground:()=>2,lifts:[{x:0,z:0,levels:[2,20],radius:.5}]}));
 p.teleport(1,PLAYER_EYE+2,0);run(p,2,{ascend:true});assert.equal(p.feet,2);
 p.teleport(0,PLAYER_EYE+2,0,true);run(p,1);assert.equal(p.feet,2);
});
