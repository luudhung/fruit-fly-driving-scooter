import{test}from'node:test';import assert from'node:assert/strict';import fs from'node:fs';import*as THREE from'three';
import{parseLibertyTunnels,createLibertyCodeTunnel,createLibertySeaGeometry,tunnelStations}from'../src/liberty-code-tunnels.ts';
import{LibertyMapRenderer}from'../src/liberty-map-renderer.ts';import{createLibertyCarWorld}from'../src/liberty-car-world.ts';import{createLibertyPlayerWorld}from'../src/liberty-player-world.ts';import{PlayerCar}from'../src/player-car.ts';
const manifestURL=new URL("../public/maps/liberty-city/manifest.json",import.meta.url),published=JSON.parse(fs.readFileSync(manifestURL,"utf8"));
const data=()=>parseLibertyTunnels(JSON.parse(fs.readFileSync(new URL(published.tunnels.url,manifestURL),'utf8'))),bounds={min:[300,-60,850]as[number,number,number],max:[1000,100,1500]as[number,number,number]};
const inside=(ring:THREE.Vector2[],x:number,z:number)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++)if((ring[i].y>z)!==(ring[j].y>z)&&x<(ring[j].x-ring[i].x)*(z-ring[i].y)/(ring[j].y-ring[i].y)+ring[i].x)c=!c;return c;};
async function world(){const built=createLibertyCodeTunnel(data().tunnels[0]),map=new LibertyMapRenderer(new THREE.Scene(),{worldScale:.7,maxResidentBytes:128*1048576,maxTriangles:100000});await map.load({version:1,name:'code tunnel test',bounds,spawn:{position:data().tunnels[0].westApproach[0]},tiles:[{id:'unloaded',url:'unloaded.glb',bytes:1,bounds}]},'http://local.test/manifest.json');await map.addStaticAsset(built.ground);await map.addStaticAsset(built.shell);return{built,map};}
test('new tube meets both authored road profiles without rescaling coordinates or discontinuous ramps',()=>{
 const t=data().tunnels[0],s=tunnelStations(t);assert.deepEqual(s[0].p.toArray(),t.westApproach[0]);assert.deepEqual(s.at(-1)!.p.toArray(),t.eastApproach.at(-1));assert.ok(Math.min(...s.map(p=>p.p.y))<-30);
 for(let i=1;i<s.length;i++)assert.ok(Math.abs(s[i].p.y-s[i-1].p.y)/s[i].p.distanceTo(s[i-1].p)<.5);
 assert.throws(()=>parseLibertyTunnels({...data(),worldScaleApplied:.7}));const broken=structuredClone(data());broken.tunnels[0].closedRoute[0][0]+=3;assert.throws(()=>parseLibertyTunnels(broken),/seam/);
});
test('only portal intersections remove water; the deep tube keeps the river above it',()=>{
 const b=createLibertyCodeTunnel(data().tunnels[0]);assert.equal(b.waterHoles.length,2);
 const wetOpen=b.stations.find(s=>!s.closed&&s.p.y<-1)!;assert.equal(b.waterHoles.some(h=>inside(h,wetOpen.p.x,wetOpen.p.z)),true);
 const deepest=b.stations.reduce((a,b)=>a.p.y<b.p.y?a:b);assert.equal(b.waterHoles.some(h=>inside(h,deepest.p.x,deepest.p.z)),false);assert.equal(b.waterHoles.some(h=>inside(h,wetOpen.p.x,wetOpen.p.z+30)),false);
 const g=createLibertySeaGeometry(bounds,-.35,b.waterHoles,.7),p=g.getAttribute('position'),ix=g.index!;
 for(let i=0;i<ix.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(p,ix.getX(i)),c=new THREE.Vector3().fromBufferAttribute(p,ix.getX(i+1)),d=new THREE.Vector3().fromBufferAttribute(p,ix.getX(i+2));assert.ok(c.sub(a).cross(d.sub(a)).y>=-1e-6);}
 assert.ok(Array.from(p.array).every(Number.isFinite));
});
test('every station has a permanent dry road floor below sea, while adjacent river has no dry support',async()=>{
 const{built,map}=await world();try{
  for(const st of built.stations){const[x,y,z]=st.p.toArray().map(n=>n*.7);const floor=map.roadHeight(x,z,y+.15);assert.ok(floor!==null&&Math.abs(floor-y)<.002,JSON.stringify({point:[x,y,z],floor}));assert.equal(map.isDryPavement(x,z,y),true);}
  const low=built.stations.reduce((a,b)=>a.p.y<b.p.y?a:b).p.clone().multiplyScalar(.7);assert.equal(map.isDryPavement(low.x+30,low.z,low.y),false);
  const car=createLibertyCarWorld(map,map.manifest!.bounds,-.35,{noclip:true,gravity:true}),walker=createLibertyPlayerWorld(map,map.manifest!.bounds,-.35);assert.ok(car.fallLimit!<low.y-5);assert.ok(Math.abs(car.ground(low.x,low.z,low.y)!-low.y)<.002);assert.ok(Math.abs(walker.ground(low.x,low.z,low.y+.3)!-low.y)<.002);
 }finally{map.dispose();}
});
test('the real car drives both ways through the submerged bend with gravity and no recovery teleport',async()=>{
 const{built,map}=await world();try{
  for(const direction of[1,-1]){
   const path=(direction===1?built.stations:[...built.stations].reverse()).map(s=>s.p.clone().multiplyScalar(.7).addScaledVector(s.right,2.7*.7*direction)),start=path[2],next=path[3],car=new PlayerCar(createLibertyCarWorld(map,map.manifest!.bounds,-.35,{noclip:true,gravity:true}));Object.assign(car,{x:start.x,z:start.z,ground:start.y,heading:Math.atan2(next.x-start.x,next.z-start.z)});car.enter();let target=3,reachedDepth=false,arrived=false,last=new THREE.Vector2(car.x,car.z);
   for(let frame=0;frame<16000;frame++){
    const look=6+Math.max(0,car.speed)*.5;while(target<path.length-2&&Math.hypot(path[target].x-car.x,path[target].z-car.z)<look)target++;
    const p=path[target],desired=Math.atan2(p.x-car.x,p.z-car.z),delta=Math.atan2(Math.sin(desired-car.heading),Math.cos(desired-car.heading));
    car.update(1/60,{throttle:car.speed<8?.6:0,steer:Math.max(-1,Math.min(1,-delta*2.6)),brake:car.speed>9});
    assert.ok(Math.hypot(car.x-last.x,car.z-last.y)<1,'car may not recover/teleport');last.set(car.x,car.z);if(car.ground<-20)reachedDepth=true;
    const floor=map.roadHeight(car.x,car.z,car.ground+.2);assert.ok(floor!==null&&car.ground-floor<.75,'car must stay over the road under gravity');
    if(target>=path.length-3&&Math.hypot(car.x-path.at(-2)!.x,car.z-path.at(-2)!.z)<4){arrived=true;break;}
   }
   assert.equal(reachedDepth,true);assert.equal(arrived,true,'car must reach the opposite portal');
  }
 }finally{map.dispose();}
});
