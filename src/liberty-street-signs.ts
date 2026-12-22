import*as THREE from'three';
import{partitionLibertyGeometry}from'./liberty-spatial-geometry.ts';
import{shortStreetName}from'../worker/liberty-street-names.mjs';
import type{LibertyStreetDirectory}from'./liberty-street-directory.ts';
type Point={x:number;y:number;z:number};
type Floor={pavementHeight:(x:number,z:number,maxY:number)=>number|null;roadHeight:(x:number,z:number,maxY:number)=>number|null};
export const NYC_STREET_SIGN_STYLE={green:0x006d48,white:0xf4f3e9,steel:0x92958f,poleHeight:3.65,poleRadius:.045,boardHeight:.29,letterHeight:.24};
type Placement={point:Point;heading:number;names:string[];sourceId:string};
/** Mount only on a real sidewalk beside this junction, on the same level.
 * A missing safe shoulder leaves the sign unplaced, never a pole in a lane. */
export function streetSignPosition(j:{x:number;y:number;z:number;bounds:{min:number[];max:number[]}},floor:Floor,scale:number):Point|null{
 const b=j.bounds,candidates:Point[]=[];
 for(const gap of[1.8,3.5,6]){
  for(const x of[b.min[0]-gap,b.max[0]+gap])for(const z of[b.min[2]-gap,b.max[2]+gap])candidates.push({x,y:j.y,z});
  for(const radius of[12+gap,20+gap,28+gap])for(let i=0;i<12;i++){const a=i*Math.PI/6;candidates.push({x:j.x+Math.cos(a)*radius,y:j.y,z:j.z+Math.sin(a)*radius});}
 }
 for(const p of candidates){
  const x=p.x*scale,z=p.z*scale,y=floor.pavementHeight(x,z,(j.y+1.8)*scale);
  if(y===null||Math.abs(y-j.y*scale)>1.8*scale)continue;
  let safe=true;
  for(const dx of[-.3,.3])for(const dz of[-.3,.3]){const at=floor.pavementHeight(x+dx*scale,z+dz*scale,y+.3*scale),road=floor.roadHeight(x+dx*scale,z+dz*scale,y+.3*scale);if(at===null||Math.abs(at-y)>.25*scale||road!==null&&Math.abs(road-y)<.5*scale)safe=false;}
  if(safe)return{x:p.x,y:y/scale,z:p.z};
 }
 return null;
}
/** One shared alphabet texture rather than one texture per street/board. */
export function createStreetAlphabet(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
 const c=canvas.getContext('2d')!;c.clearRect(0,0,canvas.width,canvas.height);c.fillStyle='#ffffff';c.font='600 42px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';c.textAlign='center';c.textBaseline='alphabetic';
 const widths=new Map<string,number>();
 for(let code=32;code<=126;code++){const text=String.fromCharCode(code),i=code-32,x=(i%16)*64,y=Math.floor(i/16)*64;const width=Math.min(48,c.measureText(text).width*.84);widths.set(text,width+1.4);c.save();c.translate(x+32,y+48);c.scale(.84,1);c.fillText(text,0,0,48/.84);c.restore();}
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.anisotropy=2;
 return{texture,widths,canvas};
}
const ascii=(text:string)=>text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[–—]/g,'-').replace(/[^\x20-\x7e]/g,'');
/** NYC-like green street blades, white condensed type and galvanized poles.
 * The geometry has no physics and uses no lights, sprites or per-sign textures. */
export class LibertyStreetSigns{
 readonly root=new THREE.Group();
 readonly stats={junctions:0,boards:0,accessBoards:0,unplacedAccess:0,unplaced:0,oneWayBoards:0,atlasBytes:0,triangles:0,ready:false};
 private disposed=false;
 private readonly placements:Placement[]=[];
 private readonly ownedGeometry=new Set<THREE.BufferGeometry>();
 private readonly ownedMaterial=new Set<THREE.Material>();
 private texture:THREE.Texture|null=null;
 private readonly directory:LibertyStreetDirectory;
 private readonly floor:Floor;
 constructor(scene:THREE.Scene,directory:LibertyStreetDirectory,floor:Floor){this.directory=directory;this.floor=floor;this.root.name='NYC street name signs';this.root.scale.setScalar(directory.scale);scene.add(this.root);}
 async load(){
  let lastYield=performance.now();
  for(const j of this.directory.native.junctions){
   if(this.disposed)return;const point=streetSignPosition(j,this.floor,this.directory.scale);
   if(point){this.placements.push({point,heading:j.heading,names:j.names,sourceId:j.id});this.stats.junctions++;}else this.stats.unplaced++;
   if(performance.now()-lastYield>8){await new Promise<void>(r=>setTimeout(r,0));lastYield=performance.now();}
  }
  for(const link of this.directory.native.links.filter(l=>l.kind==='access')){
   if(this.disposed)return;const b=link.bounds,j={x:(b.min[0]+b.max[0])/2,y:b.max[1],z:(b.min[2]+b.max[2])/2,bounds:b},point=streetSignPosition(j,this.floor,this.directory.scale);
   if(point){const heading=b.max[0]-b.min[0]>b.max[2]-b.min[2]?Math.PI/2:0;this.placements.push({point,heading,names:[shortStreetName(link.name.replace(/^Access to /,'TO '))],sourceId:link.id});this.stats.accessBoards++;}else this.stats.unplacedAccess++;
   await new Promise<void>(r=>setTimeout(r,0));
  }
  if(this.disposed)return;this.build();this.stats.ready=true;
 }
 private build(){
  if(!this.placements.length)return;
  const alphabet=createStreetAlphabet();this.texture=alphabet.texture;this.stats.atlasBytes=1024*512*4*4/3;
  const style=NYC_STREET_SIGN_STYLE,boards=this.placements.reduce((n,p)=>n+p.names.length,0),poleGeometry=new THREE.CylinderGeometry(style.poleRadius,style.poleRadius*1.2,1,6),boardGeometry=new THREE.BoxGeometry(1,1,1);
  const steel=new THREE.MeshLambertMaterial({color:style.steel}),green=new THREE.MeshLambertMaterial({color:style.green}),white=new THREE.MeshLambertMaterial({color:style.white});
  for(const g of[poleGeometry,boardGeometry])this.ownedGeometry.add(g);for(const m of[steel,green,white])this.ownedMaterial.add(m);
  const poles=new THREE.InstancedMesh(poleGeometry,steel,this.placements.length),plates=new THREE.InstancedMesh(boardGeometry,white,boards),insets=new THREE.InstancedMesh(boardGeometry,green,boards);
  const positions:number[]=[],uv:number[]=[],dummy=new THREE.Object3D(),vector=new THREE.Vector3();let at=0;
  const textFace=(text:string,center:Point,yaw:number,width:number)=>{
   text=ascii(text);const factor=style.letterHeight/64,total=[...text].reduce((n,c)=>n+(alphabet.widths.get(c)||32)*factor,0),matrix=new THREE.Matrix4().makeRotationY(yaw).setPosition(center.x,center.y,center.z);let cursor=-total/2;
   for(const char of text){const code=char.charCodeAt(0)-32,advance=(alphabet.widths.get(char)||32)*factor,left=cursor-(64*factor-advance)/2,right=left+64*factor,top=style.letterHeight/2,bottom=-top,u=(code%16)*64/1024,v=1-Math.floor(code/16)*64/512,du=64/1024,dv=64/512;
    for(const[x,y,s,t]of[[left,bottom,u,v-dv],[right,bottom,u+du,v-dv],[right,top,u+du,v],[left,bottom,u,v-dv],[right,top,u+du,v],[left,top,u,v]]){vector.set(x,y,.021).applyMatrix4(matrix);positions.push(vector.x,vector.y,vector.z);uv.push(s,t);}cursor+=advance;
   }
  };
  for(let i=0;i<this.placements.length;i++){
   const p=this.placements[i],o=p.point;dummy.position.set(o.x,o.y+style.poleHeight/2,o.z);dummy.rotation.set(0,0,0);dummy.scale.set(1,style.poleHeight,1);dummy.updateMatrix();poles.setMatrixAt(i,dummy.matrix);
   for(let k=0;k<p.names.length;k++){
    const text=ascii(shortStreetName(p.names[k])),width=Math.max(.65,[...text].reduce((n,c)=>n+(alphabet.widths.get(c)||32)*style.letterHeight/64,0)+.14),yaw=p.heading-Math.PI/2+k*Math.PI/2,y=o.y+3.42-k*.36;
    const center={x:o.x+Math.cos(yaw)*(width/2-.035),y:y+.006,z:o.z-Math.sin(yaw)*(width/2-.035)};
    dummy.position.set(center.x,y,center.z);dummy.rotation.set(0,yaw,0);dummy.scale.set(width,style.boardHeight,.027);dummy.updateMatrix();plates.setMatrixAt(at,dummy.matrix);
    dummy.scale.set(width-.018,style.boardHeight-.018,.036);dummy.updateMatrix();insets.setMatrixAt(at++,dummy.matrix);
    textFace(text,center,yaw,width);textFace(text,center,yaw+Math.PI,width);
   }
  }
  for(const mesh of[poles,plates,insets]){mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=false;this.root.add(mesh);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.computeVertexNormals();
  const letters=new THREE.MeshBasicMaterial({map:alphabet.texture,color:style.white,alphaTest:.4,depthWrite:true,toneMapped:false});this.ownedMaterial.add(letters);
  for(const part of partitionLibertyGeometry(geometry,220)){const mesh=new THREE.Mesh(part.geometry,letters);mesh.name='NYC street lettering '+part.id;this.root.add(mesh);this.ownedGeometry.add(part.geometry);}geometry.dispose();
  this.stats.boards=boards;this.stats.triangles=boards*24+this.placements.length*24+positions.length/9;
 }
 dispose(){this.disposed=true;this.root.removeFromParent();for(const g of this.ownedGeometry)g.dispose();for(const m of this.ownedMaterial)m.dispose();this.texture?.dispose();}
}
