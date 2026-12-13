import * as THREE from'three';
import{createMetroSchedule,LIBERTY_METRO_CARRIAGES,LIBERTY_METRO_CAR_SPACING}from'../worker/liberty-metro.mjs';
type Schedule=ReturnType<typeof createMetroSchedule>;
/** Ten physical trains use three instanced draws per line. */
export class LibertyMetroFleet{
 readonly root=new THREE.Group();
 readonly batches:Array<{schedule:Schedule;slots:number[];body:THREE.InstancedMesh;windows:THREE.InstancedMesh;stripe:THREE.InstancedMesh}>=[];
 readonly trainCount:number;
 private readonly dummy=new THREE.Object3D();
 constructor(schedules:readonly Schedule[]){
  this.root.name='Scheduled metro fleets';let count=0;
  for(const schedule of schedules){
   const slots=schedule.line.authored?[0]:schedule.slots,countCars=slots.length*LIBERTY_METRO_CARRIAGES;
   const body=new THREE.MeshLambertMaterial({color:0xc6cbce}),glass=new THREE.MeshLambertMaterial({color:0x7aa7b8,emissive:0x6fa6b3,emissiveIntensity:.7}),stripe=new THREE.MeshBasicMaterial({color:schedule.line.color});
   const make=(geometry:THREE.BufferGeometry,material:THREE.Material,instances:number,label:string)=>{const mesh=new THREE.InstancedMesh(geometry,material,instances);mesh.name=`Metro ${schedule.line.id} ${label}`;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.root.add(mesh);return mesh;};
   this.batches.push({schedule,slots,body:make(new THREE.BoxGeometry(3.2,2.5,7.6),body,countCars,'bodies'),stripe:make(new THREE.BoxGeometry(3.24,.22,7.66),stripe,countCars,'stripes'),windows:make(new THREE.BoxGeometry(.055,.8,.75),glass,countCars*10,'windows')});count+=slots.length;
  }this.trainCount=count;
 }
 update(camera:{x:number;z:number},seconds:number,scale:number,night:number){
  let visible=0;const d=this.dummy;
  for(const batch of this.batches){let lineVisible=0;
   for(let index=0;index<batch.slots.length;index++){
    const pose=batch.schedule.state(seconds,batch.slots[index]),show=Math.hypot(camera.x-pose.x*scale,camera.z-pose.z*scale)<1100;lineVisible+=Number(show);
    for(let car=0;car<LIBERTY_METRO_CARRIAGES;car++){
     const instance=index*LIBERTY_METRO_CARRIAGES+car;
     if(!show){d.position.set(0,0,0);d.scale.setScalar(0);d.updateMatrix();batch.body.setMatrixAt(instance,d.matrix);batch.stripe.setMatrixAt(instance,d.matrix);for(let n=0;n<10;n++)batch.windows.setMatrixAt(instance*10+n,d.matrix);continue;}
     const at=pose.distance+(1-car)*LIBERTY_METRO_CAR_SPACING*pose.direction,p=batch.schedule.trackAt(at,pose.direction),heading=p.heading;
     d.rotation.set(0,heading,0);d.scale.setScalar(1);d.position.set(p.x,p.y+1.3,p.z);d.updateMatrix();batch.body.setMatrixAt(instance,d.matrix);d.position.y-=.52;d.updateMatrix();batch.stripe.setMatrixAt(instance,d.matrix);
     let window=instance*10;for(const side of[-1,1])for(let w=-2;w<=2;w++){const x=side*1.63,z=w*1.25;d.position.set(p.x+x*Math.cos(heading)+z*Math.sin(heading),p.y+1.7,p.z-x*Math.sin(heading)+z*Math.cos(heading));d.updateMatrix();batch.windows.setMatrixAt(window++,d.matrix);}
    }
   }
   for(const mesh of[batch.body,batch.stripe,batch.windows]){mesh.visible=lineVisible>0;mesh.instanceMatrix.needsUpdate=true;}
   (batch.windows.material as THREE.MeshLambertMaterial).emissiveIntensity=.18+night*.72;visible+=lineVisible;
  }return visible;
 }
 dispose(){for(const b of this.batches)for(const mesh of[b.body,b.stripe,b.windows]){mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}this.root.removeFromParent();this.root.clear();}
}
