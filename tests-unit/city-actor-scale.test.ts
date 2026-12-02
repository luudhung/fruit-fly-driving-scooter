import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CITY_ACTOR_SCALE} from '../src/city-actor-scale.ts';
import {PersonalCars} from '../src/personal-cars.ts';
import {PlayerCar,PlayerCarVisual,CAR_HALF_WIDTH,CAR_HALF_LENGTH} from '../src/player-car.ts';

const bounds=(mesh:THREE.InstancedMesh,index=0)=>{
 const matrix=new THREE.Matrix4();mesh.getMatrixAt(index,matrix);mesh.geometry.computeBoundingBox();return mesh.geometry.boundingBox!.clone().applyMatrix4(matrix);
};
test('smaller road vehicles keep wheels on their original deck without changing saved parking coordinates',()=>{
 for(const y of [1.1,6.27]){
  const scene=new THREE.Scene(),renderer=new PersonalCars(scene),driver={id:'SCALED',alive:true,vehicle:'compact car',x:10,y,z:-10,vx:0,vz:0,traveling:false,parkedCar:{x:10,y,z:-10,heading:0}},original=JSON.stringify(driver);
  renderer.sync([driver]);renderer.update(1/60,0);
  const [body,,wheels]=scene.children.filter((m):m is THREE.InstancedMesh=>m instanceof THREE.InstancedMesh),size=new THREE.Vector3();bounds(body).getSize(size);
  assert.ok(Math.abs(size.x-1.8*.65)<1e-6);assert.ok(Math.abs(size.z-3.4*.65)<1e-6);
  assert.ok(Math.abs(bounds(wheels).min.y-(y-.9))<.01,'wheels retain street and upper-terminal deck contact');
  assert.equal(JSON.stringify(driver),original,'rendering cannot rescale the authoritative route or parked pose');
 }
});
test('the convertible seat, body and collision rectangle shrink together while preserving parking and re-entry',()=>{
 const scene=new THREE.Scene(),car=new PlayerCar(),view=new PlayerCarVisual(scene);view.sync(car);scene.updateMatrixWorld(true);
 assert.equal(CITY_ACTOR_SCALE,.65);assert.equal(view.root.scale.x,.65);
 const eye=car.driverPosition();assert.ok(eye.y>car.ground+.9&&eye.y<car.ground+1);assert.ok(Math.abs(eye.x-car.x)<CAR_HALF_LENGTH&&Math.abs(eye.z-car.z)<CAR_HALF_WIDTH);
 const localEye=view.root.worldToLocal(new THREE.Vector3(eye.x,eye.y,eye.z));assert.ok(Math.abs(localEye.y-1.45)<1e-6,'eye remains at the same useful cockpit position relative to the smaller steering wheel');
 const pose={x:car.x,z:car.z,heading:car.heading,ground:car.ground};car.enter();car.stop();car.enter();assert.deepEqual({x:car.x,z:car.z,heading:car.heading,ground:car.ground},pose);
});
