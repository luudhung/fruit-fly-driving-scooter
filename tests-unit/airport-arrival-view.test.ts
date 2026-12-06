import test from 'node:test';import assert from 'node:assert/strict';
import * as THREE from 'three';
import {selectResidentView} from '../src/airport-arrival-view.ts';
import {SceneViewBudget} from '../src/view-budget.ts';
test('nearby arrivals remain visible in a crowded airport without raising the resident mesh budget',()=>{
 const residents=Array.from({length:200},(_,i)=>({id:'resident-'+i,x:0,z:0,kind:'resident'}));
 const arrivals=Array.from({length:10},(_,i)=>({id:'arrival-'+i,x:30,z:0,kind:'visitor',visitorPhase:'airport-arrival'}));
 const hidden={id:'in-plane',x:30,z:0,kind:'visitor',visitorPhase:'inbound',onPlane:true};
 const selected=selectResidentView([...residents,...arrivals,hidden],new SceneViewBudget(),f=>'onPlane' in f&&f.onPlane?null:f,new Set(residents.map(f=>f.id)),180);
 assert.equal(selected.length,180);assert.ok(arrivals.every(a=>selected.some(f=>f.id===a.id)));assert.ok(!selected.some(f=>f.id===hidden.id));
});

test('an airport overview keeps passengers at every terminal visible beyond the ordinary street range within the same instance budget',()=>{
 const camera=new THREE.PerspectiveCamera(85,2,.1,3000);camera.position.set(0,450,100);camera.lookAt(0,0,-500);camera.updateMatrixWorld();
 const near=new SceneViewBudget({enterDistance:360,leaveDistance:410}),airport=new SceneViewBudget({enterDistance:1300,leaveDistance:1380});near.setCamera(camera);airport.setCamera(camera);
 const passengers=Array.from({length:16},(_,stand)=>Array.from({length:10},(_,i)=>({id:`P-${stand}-${i}`,kind:'visitor',visitorPhase:'airport-arrival',arrivalFlightId:`F-${stand}`,x:-450+stand*60,y:1.1,z:-500-i*.2}))).flat();
 assert.ok(passengers.every(p=>!near.visible(p)));
 const residents=Array.from({length:100},(_,i)=>({id:'R-'+i,x:0,y:1.1,z:0,kind:'resident'}));
 const original=JSON.stringify(passengers),selected=selectResidentView([...residents,...passengers],near,p=>p,new Set(),180,airport);
 assert.equal(selected.length,160);assert.equal(new Set(selected.filter(p=>'arrivalFlightId'in p).map(p=>p.arrivalFlightId)).size,16);assert.equal(JSON.stringify(passengers),original);
 const reversed=selectResidentView([...passengers].reverse(),near,p=>p,new Set(),32,airport);
 assert.equal(reversed.length,32);assert.equal(new Set(reversed.map(p=>p.arrivalFlightId)).size,16,'one near plane cannot consume all passenger slots');
});

test('airport walking residents get the wider interest while unrelated distant citizens and on-plane passengers remain culled',()=>{
 const camera=new THREE.PerspectiveCamera(75,1,.1,2500);camera.position.set(0,2,0);camera.lookAt(0,2,-100);camera.updateMatrixWorld();
 const near=new SceneViewBudget({enterDistance:360}),airport=new SceneViewBudget({enterDistance:1300});near.setCamera(camera);airport.setCamera(camera);
 const people=[{id:'regional',kind:'resident',x:0,z:-650,indoors:true,motion:{mode:'walk',timed:true}}, {id:'ordinary',kind:'resident',x:0,z:-650}, {id:'flying',kind:'visitor',visitorPhase:'airport-arrival',onPlane:true,x:0,z:-650}, {id:'behind',kind:'visitor',visitorPhase:'airport-arrival',x:0,z:650}];
 assert.deepEqual(selectResidentView(people,near,p=>p,new Set(),180,airport).map(p=>p.id),['regional']);
});
