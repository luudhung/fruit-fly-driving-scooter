import * as THREE from 'three';
import {MeshBVH} from 'three-mesh-bvh';
export type LibertyTrunk={x:number;y:number;z:number;radius:number;height:number};
type Options={clearStreet?:(x:number,y:number,z:number,radius:number,height:number)=>boolean;cityLimit?:number;bounds?:{minX:number;maxX:number;minZ:number;maxZ:number}};
/** Two shared instance batches. Every tree is supported by real lawn with a
 * clear margin, so streets, paths, lakes and entrances remain unplanted. */
export function createLibertyPark(ground:THREE.BufferGeometry,limit=300,options:Options={}){
 const root=new THREE.Group();root.name='Liberty lightweight code trees';const trunks:LibertyTrunk[]=[];
 const tree=ground.boundsTree;if(!(tree instanceof MeshBVH))return{root,trunks};
 const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
 const height=(x:number,z:number)=>{ray.origin.set(x,400,z);return tree.raycastFirst(ray,THREE.DoubleSide)?.point.y??null;};
 let seed=0x4d484350;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const bins=new Map<string,LibertyTrunk[]>(),key=(x:number,z:number)=>`${Math.floor(x/14)},${Math.floor(z/14)}`;
 const shapes:Array<{height:number;radius:number;rotation:number}>=[];
 const plant=(x:number,z:number,gap:number,small=false)=>{
  const y=height(x,z);if(y===null||y<-.4||y>100)return false;
  if([[2.3,0],[-2.3,0],[0,2.3],[0,-2.3]].some(([dx,dz])=>{const h=height(x+dx,z+dz);return h===null||Math.abs(h-y)>.65;}))return false;
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const t of bins.get(key(x+dx*14,z+dz*14))||[])if(Math.hypot(t.x-x,t.z-z)<gap)return false;
  const h=(small?7:10)+random()*(small?5:7),r=(small?2.3:2.8)+random()*1.8,trunk={x,y:y+.025,z,radius:small?.21:.28,height:h*.72};if(options.clearStreet&&!options.clearStreet(x,y,z,r+.8,h*1.1))return false;trunks.push(trunk);shapes.push({height:h,radius:r,rotation:random()*Math.PI});const k=key(x,z),list=bins.get(k)||[];list.push(trunk);bins.set(k,list);return true;
 };
 for(let attempt=0;attempt<12000&&trunks.length<limit;attempt++)plant(960+random()*290,620+random()*540,10.5);
 const cityLimit=Math.max(0,Math.min(1500,options.cityLimit||0)),position=ground.getAttribute('position'),index=ground.index;
 if(cityLimit&&position){
  const cells:Array<{a:number;b:number;c:number;area:number}>=[];let total=0;
  for(let i=0;i<(index?.count||position.count);i+=3){
   const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2,x=(position.getX(a)+position.getX(b)+position.getX(c))/3,z=(position.getZ(a)+position.getZ(b)+position.getZ(c))/3;
   const bounds=options.bounds;if(bounds&&(x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ))continue;
   if(x>=950&&x<=1260&&z>=610&&z<=1170)continue;
   const area=Math.abs((position.getX(b)-position.getX(a))*(position.getZ(c)-position.getZ(a))-(position.getZ(b)-position.getZ(a))*(position.getX(c)-position.getX(a)))/2;if(area<.1)continue;
   total+=area;cells.push({a,b,c,area:total});
  }
  const target=trunks.length+cityLimit;
  for(let attempt=0;cells.length&&attempt<cityLimit*25&&trunks.length<target;attempt++){
   const choose=random()*total;let lo=0,hi=cells.length-1;while(lo<hi){const mid=(lo+hi)>>>1;if(cells[mid].area<choose)lo=mid+1;else hi=mid;}
   const {a,b,c}=cells[lo],u=Math.sqrt(random()),v=random(),wa=1-u,wb=u*(1-v),wc=u*v;
   plant(position.getX(a)*wa+position.getX(b)*wb+position.getX(c)*wc,position.getZ(a)*wa+position.getZ(b)*wb+position.getZ(c)*wc,13,true);
  }
 }
 if(!trunks.length)return{root,trunks};
 const stems=new THREE.InstancedMesh(new THREE.CylinderGeometry(.7,1,1,5),new THREE.MeshLambertMaterial({color:0x655342}),trunks.length);
 const crowns=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshLambertMaterial({color:0x405e35}),trunks.length);
 const dummy=new THREE.Object3D(),color=new THREE.Color();
 for(let i=0;i<trunks.length;i++){
  const t=trunks[i],s=shapes[i];dummy.position.set(t.x,t.y+t.height/2,t.z);dummy.scale.set(t.radius,t.height,t.radius);dummy.rotation.set(0,s.rotation,0);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix);
  dummy.position.y=t.y+s.height*.73;dummy.scale.set(s.radius,s.height*.35,s.radius*.9);dummy.rotation.z=(random()-.5)*.2;dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix);color.setHSL(.27+random()*.045,.25+random()*.12,.18+random()*.07);crowns.setColorAt(i,color);
 }
 for(const mesh of [stems,crowns]){mesh.userData.libertyNoCollision=true;mesh.castShadow=false;mesh.receiveShadow=false;mesh.computeBoundingSphere();root.add(mesh);}return{root,trunks};
}
