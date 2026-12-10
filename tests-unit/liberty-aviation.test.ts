import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {LibertyAviationRenderer,libertyAircraftPose} from '../src/liberty-aviation.ts';
import {visitorStands,visitorAircraftPose,visitorFlightRunway,type VisitorAircraft} from '../worker/visitor-aviation.mjs';
test('Francis planes reuse actual arrival, parked and departure phases without changing the flight or its passengers',()=>{
 const stand=visitorStands()[0],flight:VisitorAircraft={id:'test-flight',standId:stand.id,sector:'west',direction:1,inboundAt:0,parkedAt:1020,outboundAt:2000,exitAt:3080,passengerIds:['resident-A']},before=JSON.stringify(flight),phases=new Set();
 const scene=new THREE.Scene(),view=new LibertyAviationRenderer(scene,.7);assert.equal(view.visible,0);view.sync([flight]);
 for(const at of [100,600,800,1500,2200,2500]){const p=visitorAircraftPose(at,flight);assert.ok(p);const q=libertyAircraftPose(p!,visitorFlightRunway(flight));assert.ok([q.x,q.y,q.z,q.heading].every(Number.isFinite));assert.ok(q.y>=8.6-1e-6);phases.add(q.phase);view.update(at);assert.equal(view.visible,1);}
 assert.ok(phases.has('approach')&&phases.has('landing')&&phases.has('parked')&&phases.has('takeoff'));
 assert.equal(JSON.stringify(flight),before);view.update(4000);assert.equal(view.visible,0);assert.equal(view.root.children.length,1,'all aircraft share one instanced draw');view.dispose();assert.equal(scene.children.length,0);
});
