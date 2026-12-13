import type {LibertyBounds} from './liberty-map-manifest.ts';
import * as THREE from 'three';
export type LibertyFacadeKind='brick'|'masonry'|'glass'|'old-window-light';
export type LibertyFacadeRecipe={kind:LibertyFacadeKind;srgb:[number,number,number];sourceImage:string};
type Atlas={name:string;size:number;cellPixels:number;slots:Record<string,LibertyFacadeRecipe>};
export type LibertyFacadeRecipeData={version:1;atlases:Atlas[];windowObjects?:{id:string;bounds:LibertyBounds}[]};
/** A conservative named-source material dictionary. Coordinates and geometry
 * never come from this dictionary; all source openings/ramps remain untouched. */
export class LibertyFacadeRecipes{
 readonly windowBounds:LibertyBounds[]=[];
 private readonly atlases=new Map<string,Atlas>();
 constructor(value:unknown){
  const d=value as LibertyFacadeRecipeData;
  if(d?.version!==1||!Array.isArray(d.atlases)||d.atlases.length>1000)throw Error('Invalid facade recipes');
  if(d.windowObjects!==undefined){
   if(!Array.isArray(d.windowObjects)||d.windowObjects.length>10000)throw Error('Invalid facade window objects');
   for(const o of d.windowObjects){
    const b=o?.bounds;if(typeof o?.id!=='string'||!b||!Array.isArray(b.min)||!Array.isArray(b.max)||b.min.length!==3||b.max.length!==3||!b.min.every((n,i)=>Number.isFinite(n)&&Number.isFinite(b.max[i])&&n<=b.max[i]))throw Error('Invalid facade window bounds');
    this.windowBounds.push(b);
   }
  }
  for(const a of d.atlases){
   if(!a||!/^[A-Za-z0-9_.-]+\.webp$/.test(a.name)||this.atlases.has(a.name)||!Number.isInteger(a.size)||a.size<16||a.size>8192||![16,32,64,128].includes(a.cellPixels)||!a.slots||typeof a.slots!=='object')throw Error('Invalid facade atlas');
   for(const [key,r]of Object.entries(a.slots)){
    if(!/^\d+,\d+$/.test(key)||!['brick','masonry','glass','old-window-light'].includes(r.kind)||!Array.isArray(r.srgb)||r.srgb.length!==3||!r.srgb.every(n=>Number.isInteger(n)&&n>=0&&n<=255)||typeof r.sourceImage!=='string')throw Error('Invalid facade style');
    const [x,y]=key.split(',').map(Number);if((x+1)*a.cellPixels>a.size||(y+1)*a.cellPixels>a.size)throw Error('Facade cell outside atlas');
   }
   this.atlases.set(a.name,a);
  }
 }
 apply(mesh:THREE.Mesh){
  const g=mesh.geometry,p=g.getAttribute('position'),cells=g.getAttribute('color');if(!p||!cells)return;
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if(materials.length!==1||!materials[0].userData.libertyAtlas)return;
  const material=materials[0],map=(material as THREE.MeshStandardMaterial).map;
  const identity=map?.userData.libertyTextureURL;if(typeof identity!=='string')return;
  const pathname=new URL(identity.split('|')[0]).pathname,name=decodeURIComponent(pathname.slice(pathname.lastIndexOf('/')+1)),atlas=this.atlases.get(name);
  // Every atlas mesh gets a buffer, including unmatched cells. This prevents
  // stale vertex attributes when WebGL reuses a program across different tiles.
  const data=new Uint8Array(p.count*4),color=new THREE.Color();
  if(atlas)for(let i=0;i<p.count;i++){
   const x=Math.round((cells.getX(i)*atlas.size-2)/atlas.cellPixels),y=Math.round((cells.getY(i)*atlas.size-2)/atlas.cellPixels),r=atlas.slots[x+','+y];if(!r)continue;
   data[i*4]=r.kind==='brick'?1:r.kind==='masonry'?2:r.kind==='glass'?3:4;
   color.setRGB(r.srgb[0]/255,r.srgb[1]/255,r.srgb[2]/255,THREE.SRGBColorSpace);
   data[i*4+1]=Math.round(color.r*255);data[i*4+2]=Math.round(color.g*255);data[i*4+3]=Math.round(color.b*255);
  }
  g.setAttribute('libertyFacadeCode',new THREE.Uint8BufferAttribute(data,4,false));material.userData.libertyFacadeRecipes=true;
  // GTA stores many yellow strips as a SECOND alpha-cutout facade layer.
  // Delete only source-attributed night-window overlay triangles, leaving the
  // authored wall/window surface beneath them and every road/collision asset.
  const eligibility=g.getAttribute('libertyWindowEligible'),removed:number[]=[],kept:number[]=[];
  const count=g.index?.count??p.count,vertex=(i:number)=>g.index?g.index.getX(i):i;
  for(let i=0;i<count;i+=3){const tri=[vertex(i),vertex(i+1),vertex(i+2)];
   if(eligibility&&tri.every(v=>data[v*4]===4&&eligibility.getX(v)>.99))removed.push(...tri);else kept.push(...tri);
  }
  if(removed.length){
   const compact=new THREE.BufferGeometry(),ids:number[]=[],remap=new Map<number,number>(),indices=kept.map(v=>{let id=remap.get(v);if(id===undefined){id=ids.length;ids.push(v);remap.set(v,id);}return id;});
   for(const[name,attribute]of Object.entries(g.attributes)){
    const interleaved=attribute instanceof THREE.InterleavedBufferAttribute,source=interleaved?attribute.data.array:attribute.array;
    const Type=source.constructor as typeof Float32Array,array=new Type(ids.length*attribute.itemSize);
    for(let i=0;i<ids.length;i++)for(let j=0;j<attribute.itemSize;j++)array[i*attribute.itemSize+j]=source[interleaved?ids[i]*attribute.data.stride+attribute.offset+j:ids[i]*attribute.itemSize+j];
    compact.setAttribute(name,new THREE.BufferAttribute(array,attribute.itemSize,attribute.normalized));
   }
   compact.setIndex(indices);
   if(ids.length){compact.computeBoundingBox();compact.computeBoundingSphere();}else{compact.boundingBox=new THREE.Box3();compact.boundingSphere=new THREE.Sphere(new THREE.Vector3(),0);mesh.visible=false;mesh.userData.libertyNoCollision=true;}
   mesh.geometry=compact;
   mesh.userData.libertyRetiredWindowTriangles=removed.length/3;
  }
 }
}
