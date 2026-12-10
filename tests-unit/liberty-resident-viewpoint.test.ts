import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {libertyResidentViewpoint} from '../src/liberty-resident-viewpoint.ts';
test('resident focus chooses an unobstructed view rather than putting the camera in a facade',()=>{
 const target=new THREE.Vector3(10,3,10),map={segmentBlocked:(a:THREE.Vector3,b:THREE.Vector3)=>a.z>12||b.z>12};
 const position=libertyResidentViewpoint(target,map.segmentBlocked);
 assert.ok(position.z<=12);assert.equal(map.segmentBlocked(target,position),false);assert.ok(position.distanceTo(target)>3);assert.deepEqual(target.toArray(),[10,3,10]);
});
