import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';import {MeshBVH} from 'three-mesh-bvh';
import {createLibertyPark} from '../src/liberty-park.ts';import {LibertyMapRenderer} from '../src/liberty-map-renderer.ts';
test('procedural park trees stay on real lawn and leave the central paved corridor clear',()=>{
 const p:number[]=[];for(const [x0,x1] of [[970,990],[1010,1030]])p.push(x0,5,630,x0,5,750,x1,5,630,x1,5,630,x0,5,750,x1,5,750);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.boundsTree=new MeshBVH(g);
 const {root,trunks}=createLibertyPark(g,30);assert.ok(trunks.length>5);assert.ok(trunks.length<=30);assert.equal(root.children.length,2);
 for(const t of trunks){assert.ok(t.x<988||t.x>1012,'the paved corridor and its grass margin stay clear');assert.ok(t.z>=632.3&&t.z<=747.7);assert.equal(t.y,5.025);}
 root.traverse(o=>{if(o instanceof THREE.Mesh){assert.equal(o.userData.libertyNoCollision,true);o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});g.dispose();
});
test('shared tree trunks block walking and vehicle rays at scaled height without inventing a floor',async()=>{
 const map=new LibertyMapRenderer(new THREE.Scene(),{worldScale:.7});await map.load({version:1,name:'park',bounds:{min:[-10,-1,-10],max:[10,10,10]},spawn:{position:[0,1,0]},tiles:[{id:'a',url:'unused.glb',bytes:1,bounds:{min:[-10,-1,-10],max:[10,10,10]}}]},'http://example.com/map.json');
 map.addTrunks([{x:0,y:0,z:0,radius:1,height:4}]);assert.equal(map.segmentBlocked({x:-2,y:1,z:0},{x:2,y:1,z:0}),true);assert.equal(map.segmentBlocked({x:-2,y:3,z:0},{x:2,y:3,z:0}),false);assert.equal(map.segmentBlocked({x:-2,y:1,z:.8},{x:2,y:1,z:.8}),false);assert.equal(map.groundHeight(0,0,1),null);map.dispose();
});

test('city trees extend onto other real lawns while retaining just two instance batches',()=>{
 const p:number[]=[];for(const [x0,z0]of [[980,650],[0,0],[2300,1500]])p.push(x0,5,z0,x0,5,z0+90,x0+90,5,z0,x0+90,5,z0,x0,5,z0+90,x0+90,5,z0+90);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.boundsTree=new MeshBVH(g);const {root,trunks}=createLibertyPark(g,15,{cityLimit:45});assert.ok(trunks.some(t=>t.x<90));assert.ok(trunks.some(t=>t.x>2300));assert.ok(trunks.length<=60);assert.equal(root.children.length,2);assert.ok(trunks.every(t=>t.y===5.025));
 root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});g.dispose();
});

test('street clearance rejects trees whose crowns would extend into pavement',()=>{
 const g=new THREE.PlaneGeometry(100,100);g.rotateX(-Math.PI/2);g.translate(1000,5,700);g.boundsTree=new MeshBVH(g);let checked=0;
 const park=createLibertyPark(g,30,{clearStreet:(x,y,z,r,h)=>{checked++;assert.ok(r>0&&h>0);return false;}});assert.ok(checked>0);assert.equal(park.trunks.length,0);g.dispose();
});
