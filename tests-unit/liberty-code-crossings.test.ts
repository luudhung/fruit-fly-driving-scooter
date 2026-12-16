import test from'node:test';import assert from'node:assert/strict';import*as THREE from'three';import{LibertyCodeCrossings}from'../src/liberty-code-crossings.ts';import{LibertyMapRenderer}from'../src/liberty-map-renderer.ts';
const points=[0,10,0,0,12,20,20,10,0,20,10,0,0,12,20,20,12,20],uvs=[0,0,0,1,1,0,1,0,0,1,1,1],style=[12,12,.125,.125];
function fixture(){const meta=new TextEncoder().encode(JSON.stringify([{id:'source',sourceTile:'0_0',sourceMaterial:'road-crossing',style,start:0,count:6}])),offset=20+Math.ceil(meta.length/4)*4,b=new ArrayBuffer(offset+120),h=new DataView(b);[0x434a434c,1,6,meta.length,offset].forEach((v,i)=>h.setUint32(i*4,v,true));new Uint8Array(b,20,meta.length).set(meta);new Float32Array(b,offset,18).set(points);new Float32Array(b,offset+72,12).set(uvs);return b;}
test('perimeter bars and walking bands leave the middle open, including negative/repeated source UVs',()=>{
 for(const shift of[-2,0,3]){assert.equal(LibertyCodeCrossings.inCrossing(.5+shift,.5,style),false);assert.equal(LibertyCodeCrossings.painted(.5+shift,.5,style),false);assert.equal(LibertyCodeCrossings.inCrossing(.025+shift,.3,style),true);assert.equal(LibertyCodeCrossings.painted(.18+shift,.01,style),true);assert.equal(LibertyCodeCrossings.painted(.31+shift,.01,style),false);assert.equal(LibertyCodeCrossings.painted(.01+shift,.01,style),false);}
});
test('the graded source slab is permanent physical ground; paint does not hold cars over empty space',async()=>{
 const c=new LibertyCodeCrossings(fixture()),root=c.create(),map=new LibertyMapRenderer(new THREE.Scene(),{worldScale:.7});await map.load({version:1,name:'junction fixture',bounds:{min:[-30,-20,-30],max:[30,30,30]},spawn:{position:[0,12,0]},tiles:[{id:'none',url:'never.glb',bytes:1,bounds:{min:[-30,-20,-30],max:[30,30,30]}}]},'https://test/manifest.json');map.codeCrossings=c;await map.addStaticAsset(root);
 assert.ok(Math.abs(map.pavementHeight(7,7,15)!-7.7)<1e-5);assert.equal(map.pavementHeight(7,7,5),null);assert.equal(map.pavementHeight(16,7,15),null);
 const paint=root.children.filter(o=>o.userData.libertyCodeCrossing&&o.userData.libertyNoCollision) as THREE.Mesh[];assert.equal(paint.length,1);assert.equal(paint[0].geometry.getAttribute('crossingUv').count,6);assert.equal(root.groundGeometry.index!.count,6);assert.equal(root.groundGeometry.getAttribute('position').getY(0),10);map.dispose();
});
test('old junction paint and photo artwork retire, while another street level and outside lane markings survive',()=>{
 const c=new LibertyCodeCrossings(fixture()),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...points.slice(0,9).map((n,i)=>i%3===1?n+.085:n),0,0,0,0,0,20,20,0,0,30,10,0,30,12,20,40,10,0],3));const mesh=new THREE.Mesh(g,new THREE.MeshLambertMaterial());mesh.material.userData.libertyStreetRole='paint';mesh.updateMatrixWorld();c.retire(mesh,1);assert.equal(mesh.geometry.index!.count,6);assert.equal(mesh.userData.libertyRetiredPavementTriangles,1);
 const own=new THREE.Mesh(g,mesh.material);own.userData.libertyCodeCrossing=true;own.updateMatrixWorld();c.retire(own,1);assert.equal(own.geometry,g);
});
test('malformed, over-budget, downward or non-finite source recipes cannot become roads',()=>{
 assert.throws(()=>new LibertyCodeCrossings(new ArrayBuffer(4)),/header/);let b=fixture();new DataView(b).setUint32(8,150003,true);assert.throws(()=>new LibertyCodeCrossings(b),/layout/);
 b=fixture();const offset=new DataView(b).getUint32(16,true);new Float32Array(b,offset,18)[0]=NaN;assert.throws(()=>new LibertyCodeCrossings(b),/coordinates/);
 b=fixture();const p=new Float32Array(b,new DataView(b).getUint32(16,true),18);for(let k=0;k<3;k++)[p[3+k],p[6+k]]=[p[6+k],p[3+k]];assert.throws(()=>new LibertyCodeCrossings(b),/upward/);
});
