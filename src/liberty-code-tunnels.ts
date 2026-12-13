import * as THREE from 'three';
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh';
import {createLibertyRoads,type LibertyGround} from './liberty-procedural-roads.ts';
import type {LibertyBounds} from './liberty-map-manifest.ts';
type Point=[number,number,number];
export type LibertyTunnelRecipe={id:string;name:string;roadWidth:number;sidewalkWidth:number;curbHeight:number;wallHeight:number;archRise:number;archSegments:number;sampleDistance:number;lampSpacing:number;westApproach:Point[];eastApproach:Point[];closedRoute:Point[]};
export type LibertyTunnelData={version:1;coordinateSpace:'liberty-export-native-y-up';worldScaleApplied:1;tunnels:LibertyTunnelRecipe[]};
export type TunnelStation={p:THREE.Vector3;right:THREE.Vector3;s:number;closed:boolean};
export type BuiltLibertyTunnel={id:string;ground:LibertyGround;shell:THREE.Group;stations:TunnelStation[];waterHoles:THREE.Vector2[][];roadWidth:number;sidewalkWidth:number;minimumFloor:number};
function point(p:unknown):p is Point{return Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<20000);}
export function parseLibertyTunnels(value:unknown):LibertyTunnelData{
 const d=value as LibertyTunnelData;if(d?.version!==1||d.coordinateSpace!=='liberty-export-native-y-up'||d.worldScaleApplied!==1||!Array.isArray(d.tunnels)||d.tunnels.length>16)throw Error('Invalid Liberty tunnel recipe');
 const ids=new Set<string>();for(const t of d.tunnels){
  if(!t||typeof t.id!=='string'||!t.id||ids.has(t.id)||typeof t.name!=='string')throw Error('Invalid tunnel identity');ids.add(t.id);
  for(const k of ['roadWidth','sidewalkWidth','curbHeight','wallHeight','archRise','sampleDistance','lampSpacing']as const)if(!Number.isFinite(t[k])||t[k]<=0)throw Error('Invalid tunnel dimensions');
  if(t.roadWidth<6||t.roadWidth>30||t.sidewalkWidth>4||t.curbHeight>.3||t.wallHeight<3||t.wallHeight>10||t.archRise>5||t.sampleDistance<1||t.sampleDistance>5||t.lampSpacing<5||t.lampSpacing>50||!Number.isInteger(t.archSegments)||t.archSegments<4||t.archSegments>16||t.archSegments%2)throw Error('Unsafe tunnel dimensions');
  for(const rows of[t.westApproach,t.eastApproach,t.closedRoute])if(!Array.isArray(rows)||rows.length<2||rows.length>1024||!rows.every(point))throw Error('Invalid tunnel path');
  if(new THREE.Vector3(...t.westApproach.at(-1)!).distanceTo(new THREE.Vector3(...t.closedRoute[0]))>1e-5||new THREE.Vector3(...t.eastApproach[0]).distanceTo(new THREE.Vector3(...t.closedRoute.at(-1)!))>1e-5)throw Error('Tunnel portal seam is disconnected');
 }
 return d;
}
export function tunnelStations(t:LibertyTunnelRecipe):TunnelStation[]{
 const curve=new THREE.CatmullRomCurve3(t.closedRoute.map(p=>new THREE.Vector3(...p)),false,'centripetal'),length=curve.getLength();
 if(length>8000)throw Error('Tunnel path exceeds geometry budget');
 const interior=curve.getSpacedPoints(Math.ceil(length/t.sampleDistance));
 const points=[...t.westApproach.slice(0,-1).map(p=>({p:new THREE.Vector3(...p),closed:false})),...interior.map(p=>({p,closed:true})),...t.eastApproach.slice(1).map(p=>({p:new THREE.Vector3(...p),closed:false}))];
 let s=0;return points.map((v,i)=>{const before=points[Math.max(0,i-1)].p,after=points[Math.min(points.length-1,i+1)].p,tangent=new THREE.Vector3(after.x-before.x,0,after.z-before.z).normalize();if(i){const previous=points[i-1].p,run=Math.hypot(v.p.x-previous.x,v.p.z-previous.z);if(run<1e-6||Math.abs(v.p.y-previous.y)/run>.55)throw Error('Discontinuous tunnel ramp grade');s+=run;}return{...v,right:new THREE.Vector3(tangent.z,0,-tangent.x),s};});
}
function nativePoint(st:TunnelStation,lateral:number,y=0){return st.p.clone().addScaledVector(st.right,lateral).add(new THREE.Vector3(0,y,0));}
function groundBuffer(positions:number[],road:number[],walk:number[]){
 const n=positions.length/3,count=road.length+walk.length,buffer=new ArrayBuffer(20+positions.length*4+count*4),d=new DataView(buffer);[0x4452434c,1,n,count,road.length].forEach((v,i)=>d.setUint32(i*4,v,true));new Float32Array(buffer,20,positions.length).set(positions);new Uint32Array(buffer,20+positions.length*4,count).set([...road,...walk]);return buffer;
}
/** Intersect the actual piecewise-linear arch with the sea plane, on the CPU.
 * No fullscreen masking texture or per-pixel tunnel segment loop is needed. */
function dryHalfWidth(t:LibertyTunnelRecipe,floor:number,closed:boolean,sea:number){
 const half=t.roadWidth/2+t.sidewalkWidth;if(floor>sea+1e-7)return null;if(!closed)return half;
 const h=sea-floor;if(h<=t.wallHeight)return half;if(h>=t.wallHeight+t.archRise)return 0;
 for(let i=1;i<=t.archSegments/2;i++){const a=(i-1)*Math.PI/t.archSegments,b=i*Math.PI/t.archSegments,lo=t.wallHeight+t.archRise*Math.sin(a),hi=t.wallHeight+t.archRise*Math.sin(b);if(h<=hi){const u=(h-lo)/(hi-lo);return half*((1-u)*Math.cos(a)+u*Math.cos(b));}}
 return 0;
}
export function tunnelWaterHoles(t:LibertyTunnelRecipe,stations:TunnelStation[],sea=-.5){
 const holes:THREE.Vector2[][]=[];let left:THREE.Vector2[]=[],right:THREE.Vector2[]=[];
 const flush=()=>{const loop=[...left,...right.reverse()].filter((p,i,a)=>!i||p.distanceTo(a[i-1])>1e-7);if(loop.length>2&&loop[0].distanceTo(loop.at(-1)!)<1e-7)loop.pop();if(loop.length>=3&&Math.abs(THREE.ShapeUtils.area(loop))>1e-5)holes.push(loop);left=[];right=[];};
 for(let i=0;i<stations.length-1;i++){
  const a=stations[i],b=stations[i+1],closed=a.closed&&b.closed,dy=b.p.y-a.p.y,cuts=[0,1];
  if(Math.abs(dy)>1e-9)for(const y of[sea,sea-t.wallHeight-t.archRise]){const u=(y-a.p.y)/dy;if(u>1e-8&&u<1-1e-8)cuts.push(u);}cuts.sort((x,y)=>x-y);
  for(let j=0;j<cuts.length-1;j++){
   const u=cuts[j],v=cuts[j+1],middle=dryHalfWidth(t,a.p.y+dy*(u+v)/2,closed,sea);
   if(middle===null||middle<1e-7){flush();continue;}
   for(const f of[u,v]){const p=a.p.clone().lerp(b.p,f),normal=a.right.clone().lerp(b.right,f).normalize(),half=dryHalfWidth(t,p.y,closed,sea)??(t.roadWidth/2+t.sidewalkWidth),l=p.clone().addScaledVector(normal,-half),r=p.clone().addScaledVector(normal,half);const lp=new THREE.Vector2(l.x,l.z),rp=new THREE.Vector2(r.x,r.z);if(!left.length||left.at(-1)!.distanceTo(lp)>1e-7){left.push(lp);right.push(rp);}}
  }
 }
 flush();return holes;
}
export function createLibertyCodeTunnel(t:LibertyTunnelRecipe):BuiltLibertyTunnel{
 const stations=tunnelStations(t),half=t.roadWidth/2,outer=half+t.sidewalkWidth,positions:number[]=[],road:number[]=[],walk:number[]=[],shellPositions:number[]=[],shellIndices:number[]=[];
 for(const st of stations)for(const[lat,y]of[[-outer,t.curbHeight],[-half,t.curbHeight],[-half,0],[half,0],[half,t.curbHeight],[outer,t.curbHeight]])positions.push(...nativePoint(st,lat,y).toArray());
 const quad=(out:number[],a:number,b:number,c:number,d:number)=>out.push(a,b,c,c,b,d);
 for(let i=0;i<stations.length-1;i++){const a=i*6,b=(i+1)*6;quad(road,a+2,b+2,a+3,b+3);quad(walk,a,b,a+1,b+1);quad(walk,a+4,b+4,a+5,b+5);quad(walk,a+1,b+1,a+2,b+2);quad(walk,a+3,b+3,a+4,b+4);}
 const ground=createLibertyRoads(groundBuffer(positions,road,walk));ground.name='Code tunnel floor '+t.id;ground.userData.libertyTunnelGround=true;ground.userData.libertyMinimumNativeFloor=Math.min(...stations.map(s=>s.p.y));ground.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material]){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;}});
 // Reuse exact indexed source-style ground queries. BVH groups keep road/walk
 // indices separate; the visible chunks already own their drawing indices.
 ground.groundGeometry.boundsTree=new MeshBVH(ground.groundGeometry,{indirect:true,targetLeafSize:8});ground.traverse(o=>{if(o instanceof THREE.Mesh&&o.userData.libertyCollision)o.raycast=acceleratedRaycast;});
 const pushQuad=(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3)=>{const n=shellPositions.length/3;shellPositions.push(...a.toArray(),...b.toArray(),...c.toArray(),...d.toArray());shellIndices.push(n,n+1,n+2,n+2,n+1,n+3);};
 for(let i=0;i<stations.length-1;i++){
  const a=stations[i],b=stations[i+1],closed=a.closed&&b.closed;
  for(const side of[-1,1]){const top=(s:TunnelStation)=>closed?t.wallHeight:(s.p.y<.5?Math.max(t.wallHeight,-.5-s.p.y+.8):.9);pushQuad(nativePoint(a,side*outer,t.curbHeight),nativePoint(b,side*outer,t.curbHeight),nativePoint(a,side*outer,top(a)),nativePoint(b,side*outer,top(b)));}
  if(closed)for(let j=0;j<t.archSegments;j++){const x=j*Math.PI/t.archSegments,y=(j+1)*Math.PI/t.archSegments;pushQuad(nativePoint(a,-outer*Math.cos(x),t.wallHeight+t.archRise*Math.sin(x)),nativePoint(b,-outer*Math.cos(x),t.wallHeight+t.archRise*Math.sin(x)),nativePoint(a,-outer*Math.cos(y),t.wallHeight+t.archRise*Math.sin(y)),nativePoint(b,-outer*Math.cos(y),t.wallHeight+t.archRise*Math.sin(y)));}
 }
 const shell=new THREE.Group();shell.name='Code tunnel shell '+t.id;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(shellPositions,3));geometry.setIndex(shellIndices);geometry.computeVertexNormals();
 const material=new THREE.MeshLambertMaterial({color:0x9fa7a9,emissive:0x1a2025,emissiveIntensity:.65,side:THREE.DoubleSide}),wall=new THREE.Mesh(geometry,material);wall.userData.libertyNoCollision=true;shell.add(wall);
 const collider=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));collider.name='collision:tunnel-walls';collider.visible=false;collider.userData.libertyCollision=true;geometry.boundsTree=new MeshBVH(geometry,{indirect:true,targetLeafSize:8});collider.raycast=acceleratedRaycast;shell.add(collider);
 const paint=(lateral:number,width:number,dashed:boolean,color:number)=>{const p:number[]=[],ix:number[]=[];for(let i=0;i<stations.length-1;i++){const a=stations[i],b=stations[i+1];if(dashed&&Math.floor((a.s+b.s)/2/5)%2)continue;const n=p.length/3;p.push(...nativePoint(a,lateral-width/2,.025).toArray(),...nativePoint(b,lateral-width/2,.025).toArray(),...nativePoint(a,lateral+width/2,.025).toArray(),...nativePoint(b,lateral+width/2,.025).toArray());quad(ix,n,n+1,n+2,n+3);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();const m=new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});const mesh=new THREE.Mesh(g,m);mesh.userData.libertyNoCollision=true;shell.add(mesh);};
 paint(-.12,.09,false,0xe6c96b);paint(.12,.09,false,0xe6c96b);paint(-half+.2,.10,false,0xe9eceb);paint(half-.2,.10,false,0xe9eceb);paint(-half/2,.09,true,0xe9eceb);paint(half/2,.09,true,0xe9eceb);
 const lamps=stations.filter((s,i)=>i&&s.closed&&stations[i-1].closed&&Math.floor(s.s/t.lampSpacing)!==Math.floor(stations[i-1].s/t.lampSpacing)),light=new THREE.InstancedMesh(new THREE.BoxGeometry(4.8,.08,.35),new THREE.MeshBasicMaterial({color:0xf2f1dd}),lamps.length),matrix=new THREE.Matrix4();
 lamps.forEach((st,i)=>{const yaw=Math.atan2(-st.right.z,st.right.x),q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);matrix.compose(st.p.clone().add(new THREE.Vector3(0,t.wallHeight+t.archRise-.25,0)),q,new THREE.Vector3(1,1,1));light.setMatrixAt(i,matrix);});light.instanceMatrix.needsUpdate=true;light.userData.libertyNoCollision=true;shell.add(light);
 return{id:t.id,ground,shell,stations,waterHoles:tunnelWaterHoles(t,stations),roadWidth:t.roadWidth,sidewalkWidth:t.sidewalkWidth,minimumFloor:Math.min(...stations.map(s=>s.p.y))};
}
/** One flat sea with only the true portal/tube intersections cut out. */
export function createLibertySeaGeometry(bounds:LibertyBounds,sea:number,holes:THREE.Vector2[][],worldScale:number){
 const minX=bounds.min[0]-2000,maxX=bounds.max[0]+2000,minZ=bounds.min[2]-2000,maxZ=bounds.max[2]+2000,outer=[new THREE.Vector2(minX,minZ),new THREE.Vector2(maxX,minZ),new THREE.Vector2(maxX,maxZ),new THREE.Vector2(minX,maxZ)],rings=holes.map(h=>h.map(p=>p.clone().multiplyScalar(worldScale))),points=[...outer,...rings.flat()],triangles=THREE.ShapeUtils.triangulateShape(outer,rings),indices:number[]=[];
 for(const[a,b,c]of triangles){const p=points[a],q=points[b],r=points[c],up=(q.y-p.y)*(r.x-p.x)-(q.x-p.x)*(r.y-p.y);indices.push(...(up>=0?[a,b,c]:[a,c,b]));}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(p=>[p.x,sea,p.y]),3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(points.flatMap(p=>[(p.x-minX)/(maxX-minX),1-(p.y-minZ)/(maxZ-minZ)]),2));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
