import test from'node:test';import assert from'node:assert/strict';import*as THREE from'three';import{MeshBVH}from'three-mesh-bvh';import{readLibertyGroundGeometry}from'../src/liberty-ground-geometry.ts';import{createLibertyRoads}from'../src/liberty-procedural-roads.ts';
function fixture(){const b=new ArrayBuffer(20+12*12+12*4),h=new DataView(b);[0x4452434c,1,12,12,6].forEach((v,i)=>h.setUint32(i*4,v,true));new Float32Array(b,20,36).set([0,12,0,0,12,10,10,12,0,10,12,0,0,12,10,10,12,10,0,2,0,0,2,10,10,2,0,10,2,0,0,2,10,10,2,10]);new Uint32Array(b,164,12).set(Array.from({length:12},(_,i)=>i));return b;}
test('bare routing geometry uses original immutable buffers and returns the same separated street floors as rendering',()=>{
 const b=fixture(),bare=readLibertyGroundGeometry(b),render=createLibertyRoads(b);assert.deepEqual(Object.keys(bare.geometry.attributes),['position']);assert.equal(bare.geometry.getAttribute('position').array.buffer,b);assert.equal(bare.geometry.index!.array.buffer,b);assert.equal(bare.roadCount,6);
 const a=new MeshBVH(bare.geometry),c=new MeshBVH(render.groundGeometry);for(const maxY of[3,13,1])for(const x of[1,5,9,15]){const ray=new THREE.Ray(new THREE.Vector3(x,maxY,5),new THREE.Vector3(0,-1,0)),hits=(tree:MeshBVH)=>tree.raycast(ray,THREE.DoubleSide).map(h=>[h.point.x,h.point.y,h.point.z]);assert.deepEqual(hits(a),hits(c));}
});
test('corrupt lengths, indices and non-finite coordinates reject before BVH allocation',()=>{
 for(const b of[new ArrayBuffer(0),fixture().slice(0,-4)])assert.throws(()=>readLibertyGroundGeometry(b));let b=fixture();new Uint32Array(b,164,12)[0]=12;assert.throws(()=>readLibertyGroundGeometry(b));b=fixture();new Float32Array(b,20,36)[0]=NaN;assert.throws(()=>readLibertyGroundGeometry(b));
});

test('spatial drawing preserves every oriented source face and material role while sharing typed buffers',()=>{
 const n=12000,raw=new ArrayBuffer(20+n*3*12+n*3*4),h=new DataView(raw);
 [0x4452434c,1,n*3,n*3,n*3/2].forEach((v,i)=>h.setUint32(i*4,v,true));
 const p=new Float32Array(raw,20,n*9),ix=new Uint32Array(raw,20+n*36,n*3);
 for(let i=0;i<n;i++){const x=(i%37-18)*193,z=(Math.floor(i/37)%31-15)*211,y=i%5*12;p.set([x,y,z,x,y,z+8,x+7,y,z],i*9);ix.set([i*3,i*3+1,i*3+2],i*3);}
 const original=raw.slice(0),root=createLibertyRoads(raw),seen=new Uint8Array(n),drawBuffers=new Set<ArrayBufferLike>();
 for(const child of root.children){if(!(child instanceof THREE.Mesh)||child.userData.libertyCollision)continue;
  const g=child.geometry,index=g.index!;drawBuffers.add(index.array.buffer);
  assert.equal(g.getAttribute('position'),root.groundGeometry.getAttribute('position'));assert.equal(g.getAttribute('normal'),root.groundGeometry.getAttribute('normal'));
  for(const group of g.groups)for(let at=group.start;at<group.start+group.count;at+=3){const a=index.getX(at),id=a/3;assert.ok(Number.isInteger(id));assert.equal(index.getX(at+1),a+1);assert.equal(index.getX(at+2),a+2);assert.equal(group.materialIndex,id<n/2?0:1);seen[id]++;}
 }
 assert.equal(drawBuffers.size,1);assert.ok(seen.every(v=>v===1));assert.deepEqual(raw,original);
 assert.equal(root.groundGeometry.index!.array.buffer,raw);
});
