import * as THREE from 'three';
import {airlinerGeometry} from './visitor-aviation-renderer.ts';
import {visitorAircraftPose,visitorFlightRunway,type VisitorAircraft,type VisitorAircraftPose} from '../worker/visitor-aviation.mjs';

/** Map the existing flight timetable onto Francis' diagonal runway. This is a
 * presentation transform, retaining flight IDs, phases and passenger records. */
export function libertyAircraftPose(pose:VisitorAircraftPose,runway:{x:number;z:number}){
 const ux=.651,uz=-.759,length=Math.hypot(ux,uz),x=(pose.x-runway.x)*1.65,z=(pose.z-runway.z)*1.8;
 const vx=-uz/length,vz=ux/length,ax=ux/length,az=uz/length;
 // Terminal/apron lie to the west of this runway.
 const bx=-vx,bz=-vz,hx=Math.sin(pose.heading)*ax+Math.cos(pose.heading)*bx,hz=Math.sin(pose.heading)*az+Math.cos(pose.heading)*bz;
 return{x:3880+x*ax+z*bx,y:4.9+Math.max(0,pose.y-3)*1.4+3.7,z:1430+x*az+z*bz,heading:Math.atan2(hx,hz),phase:pose.phase};
}
export class LibertyAviationRenderer{
 readonly root=new THREE.Group();
 private flights:readonly VisitorAircraft[]=[];
 private readonly mesh:THREE.InstancedMesh;
 private readonly dummy=new THREE.Object3D();
 visible=0;
 constructor(scene:THREE.Scene,scale:number){
  this.root.name='Francis Airport scheduled aircraft';this.root.scale.setScalar(scale);scene.add(this.root);
  this.mesh=new THREE.InstancedMesh(airlinerGeometry(),new THREE.MeshLambertMaterial({vertexColors:true}),24);this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.root.add(this.mesh);
 }
 sync(flights:readonly VisitorAircraft[]=[]){this.flights=flights;}
 update(now:number){
  let n=0;const active=this.flights.flatMap(f=>{const p=visitorAircraftPose(now,f);return p?[{f,p}]:[];}).sort((a,b)=>Number(a.p.phase==='parked')-Number(b.p.phase==='parked'));
  for(const {f,p}of active){if(n>=24)break;const pose=libertyAircraftPose(p,visitorFlightRunway(f));this.dummy.position.set(pose.x,pose.y,pose.z);this.dummy.rotation.set(0,pose.heading,0);this.dummy.scale.setScalar(1.6);this.dummy.updateMatrix();this.mesh.setMatrixAt(n++,this.dummy.matrix);}
  this.mesh.count=n;this.visible=n;this.mesh.instanceMatrix.needsUpdate=true;
 }
 dispose(){this.root.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as THREE.Material).dispose();}
}
