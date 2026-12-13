import test from'node:test';import assert from'node:assert/strict';import * as THREE from'three';
import{createMetroSchedule}from'../worker/liberty-metro.mjs';import{LibertyMetroFleet}from'../src/liberty-metro-fleet.ts';
const line={id:'L',name:'L',color:0xffaa00,segments:[{from:'A',to:'B',points:[{x:0,y:30,z:0},{x:2000,y:30,z:0}]}]};
test('ten complete three-car trains use only three instanced meshes and cull without leaving ghost instances',()=>{
 const s=createMetroSchedule(line),fleet=new LibertyMetroFleet([s]),batch=fleet.batches[0];assert.equal(fleet.trainCount,10);assert.equal(fleet.root.children.length,3);assert.equal(batch.body.count,30);assert.equal(batch.windows.count,300);assert.equal(batch.stripe.count,30);assert.equal(fleet.update({x:1000,z:0},10,1,1),10);
 const matrix=new THREE.Matrix4(),scale=new THREE.Vector3();for(let i=0;i<30;i++){batch.body.getMatrixAt(i,matrix);scale.setFromMatrixScale(matrix);assert.ok(Math.abs(scale.x-1)<1e-6);}
 assert.equal(fleet.update({x:100000,z:100000},11,1,1),0);assert.equal(batch.body.visible,false);for(let i=0;i<30;i++){batch.body.getMatrixAt(i,matrix);assert.ok(matrix.elements[0]===0);}
 assert.equal(fleet.update({x:1000,z:0},12,1,0),10);let disposed=0;for(const mesh of[batch.body,batch.windows,batch.stripe])mesh.geometry.addEventListener('dispose',()=>disposed++);fleet.dispose();assert.equal(disposed,3);assert.equal(fleet.root.children.length,0);
});
test('train bodies stay in place when the cab changes direction at the terminal',()=>{
 const s=createMetroSchedule(line),fleet=new LibertyMetroFleet([s]),boundary=s.legs.find((leg,i)=>i>0&&leg.direction!==s.legs[i-1].direction)!.start;
 const positions=(time:number)=>{fleet.update({x:1000,z:0},time,1,0);const m=new THREE.Matrix4(),p=new THREE.Vector3(),out:number[][]=[];for(let car=0;car<3;car++){fleet.batches[0].body.getMatrixAt(car,m);p.setFromMatrixPosition(m);out.push([p.x,p.y,p.z]);}return out.sort((a,b)=>a[0]-b[0]);};
 const a=positions(boundary-.00001),b=positions(boundary+.00001);for(let i=0;i<3;i++)assert.ok(Math.hypot(...a[i].map((n,j)=>n-b[i][j]))<.01);fleet.dispose();
});
