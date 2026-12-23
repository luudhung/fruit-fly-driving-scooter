import test from'node:test';import assert from'node:assert/strict';import*as THREE from'three';
import{LibertyMetroRenderer}from'../src/liberty-metro-renderer.ts';import{metroLayout}from'../worker/liberty-metro-layout-data.mjs';
import type{LibertyCityServices}from'../src/liberty-city-services.ts';import type{LibertyMapRenderer}from'../src/liberty-map-renderer.ts';
test('the built terminal ramp supplies continuous pavement collision up to the actual street lift',async()=>{
 const assets:THREE.Object3D[]=[],scene=new THREE.Scene(),services={version:1,metro:structuredClone(metroLayout),landmarks:[],bindings:{},audit:{unconnected:[]}} as LibertyCityServices;
 const map={addStaticAsset:async(root:THREE.Object3D)=>{assets.push(root);root.updateWorldMatrix(true,true);}} as unknown as LibertyMapRenderer;
 const renderer=await LibertyMetroRenderer.create(scene,map,services,1);
 try{
  const station=services.metro.stations.find(s=>s.id==='airport')!,lift=renderer.lifts.find(l=>l.stationId==='airport')!;assert.equal(lift.x,station.streetLift!.x);assert.equal(lift.z,station.streetLift!.z);assert.equal(lift.levels[0],station.streetLift!.y);assert.notEqual(lift.x,3588);const direct=renderer.lifts.find(l=>l.stationId==='airport-terminal')!;assert.equal(direct.x,station.terminalEntry!.x);assert.equal(direct.levels[0],station.terminalEntry!.y);
  const collider=assets[0].getObjectByName('collision:liberty-metro') as THREE.Mesh;assert.equal(collider.userData.libertyPavement,true);collider.visible=true;const ray=new THREE.Raycaster();
  const path=station.accessPath!;for(let i=1;i<path.length;i++)for(let step=0;step<=20;step++){
   const t=step/20,a=path[i-1],b=path[i],p=new THREE.Vector3(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);ray.set(p.clone().add(new THREE.Vector3(0,.3,0)),new THREE.Vector3(0,-1,0));
   const hit=ray.intersectObject(collider,false)[0];assert.ok(hit,'the airport ramp must never have a missing floor '+JSON.stringify({i,step,p:p.toArray()}));assert.ok(Math.abs(hit.point.y-p.y)<.06,JSON.stringify({p:p.toArray(),hit:hit.point.toArray()}));
  }
  for(const p of station.terminalApronPath!){ray.set(new THREE.Vector3(p.x,p.y+.3,p.z),new THREE.Vector3(0,-1,0));const hit=ray.intersectObject(collider,false)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-p.y)<.03);}
 }finally{renderer.dispose();}
});
