import * as THREE from 'three';

/** Partition an immutable triangle surface for frustum culling. Vertices,
 * normals and other attributes are shared unchanged; only indices are grouped.
 * Bounds include every referenced vertex, including long triangles extending
 * outside their centroid's cell. Call before GPU upload, for opaque surfaces. */
export function partitionLibertyGeometry(source:THREE.BufferGeometry,cellSize=180){
 const position=source.getAttribute('position'),index=source.index,count=index?.count??position?.count??0;
 if(!Number.isFinite(cellSize)||cellSize<=0||!position||position.itemSize!==3||count%3||source.drawRange.start!==0||source.drawRange.count<count||Object.keys(source.morphAttributes).length)throw Error('Expected a complete immutable triangle surface');
 const groups=source.groups.length?source.groups:[{start:0,count,materialIndex:0}];let covered=0;
 for(const group of groups){if(group.start!==covered||group.count%3||group.count<0)throw Error('Expected disjoint complete triangle groups');covered+=group.count;}
 if(covered!==count)throw Error('Triangle groups do not cover the source');
 type Cell={indices:Map<number,number[]>;offsets:number[];box:THREE.Box3};
 const cells=new Map<string,Cell>(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
 const vertex=(offset:number,target:THREE.Vector3)=>{const id=index?index.getX(offset):offset;if(!Number.isSafeInteger(id)||id<0||id>=position.count)throw Error('Invalid surface index');target.fromBufferAttribute(position,id);if(![target.x,target.y,target.z].every(Number.isFinite))throw Error('Invalid surface coordinate');return id;};
 for(const group of groups)for(let at=group.start;at<group.start+group.count;at+=3){
  const ai=vertex(at,a),bi=vertex(at+1,b),ci=vertex(at+2,c),key=`${Math.floor((a.x+b.x+c.x)/(3*cellSize))},${Math.floor((a.z+b.z+c.z)/(3*cellSize))}`;
  let cell=cells.get(key);if(!cell){cell={indices:new Map(),offsets:[],box:new THREE.Box3()};cells.set(key,cell);}cell.offsets.push(at);
  const material=group.materialIndex??0;let list=cell.indices.get(material);if(!list){list=[];cell.indices.set(material,list);}list.push(ai,bi,ci);cell.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
 }
 return[...cells].map(([id,cell])=>{
  const geometry=new THREE.BufferGeometry();geometry.name=source.name;for(const[name,attribute]of Object.entries(source.attributes))geometry.setAttribute(name,attribute);
  const indices:number[]=[];for(const[material,list]of cell.indices){geometry.addGroup(indices.length,list.length,material);for(const i of list)indices.push(i);}geometry.setIndex(indices);
  geometry.boundingBox=cell.box;geometry.boundingSphere=cell.box.getBoundingSphere(new THREE.Sphere());return{id,geometry,triangleOffsets:cell.offsets};
 });
}

/** One opaque draw call with a camera-filtered index prefix. Updating before
 * renderer.render (not in onBeforeRender) makes the upload apply this frame.
 * Stable cameras reuse the buffer; changed cells upload only the used prefix.
 * The complete source collision geometry is owned separately by the map. */
export class LibertyCulledSurface{
 readonly mesh:THREE.Mesh;readonly totalTriangles:number;
 indexUpdates=0;visibleTriangles=0;
 private readonly cells:Array<{count:number;box:THREE.Box3}>;
 private readonly original:THREE.TypedArray;private readonly runs:Array<{cell:number;start:number;count:number}>=[];
 private readonly index:THREE.BufferAttribute;private readonly active:Uint8Array;
 private readonly clip=new THREE.Matrix4();private readonly previous=new THREE.Matrix4().set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);private readonly frustum=new THREE.Frustum();
 constructor(source:THREE.BufferGeometry,material:THREE.Material,cellSize=180){
  if(material.transparent||source.groups.some(g=>(g.materialIndex??0)!==0))throw Error('Culled surfaces require one opaque material');
  const parts=partitionLibertyGeometry(source,cellSize),geometry=new THREE.BufferGeometry();
  for(const[name,attribute]of Object.entries(source.attributes))geometry.setAttribute(name,attribute);
  this.cells=parts.map(p=>({count:p.geometry.index!.count,box:p.geometry.boundingBox!}));this.active=new Uint8Array(parts.length);
  this.totalTriangles=this.cells.reduce((sum,p)=>sum+p.count/3,0);this.original=source.index?.array??Uint32Array.from({length:this.totalTriangles*3},(_,i)=>i);
  const triangleCells=new Uint32Array(this.totalTriangles);for(let cell=0;cell<parts.length;cell++)for(const at of parts[cell].triangleOffsets)triangleCells[at/3]=cell;
  for(let at=0;at<triangleCells.length;at++){const cell=triangleCells[at],prior=this.runs.at(-1);if(prior?.cell===cell)prior.count+=3;else this.runs.push({cell,start:at*3,count:3});}
  const Index=source.getAttribute('position').count>65535?Uint32Array:Uint16Array;
  this.index=new THREE.BufferAttribute(new Index(this.totalTriangles*3),1).setUsage(THREE.DynamicDrawUsage);geometry.setIndex(this.index);geometry.setDrawRange(0,0);
  geometry.boundingBox=new THREE.Box3();for(const p of parts){geometry.boundingBox.union(p.geometry.boundingBox!);p.geometry.dispose();}geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  this.mesh=new THREE.Mesh(geometry,material);
 }
 update(camera:THREE.Camera){
  camera.updateWorldMatrix(true,false);this.mesh.updateWorldMatrix(true,false);this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.mesh.matrixWorld);
  if(this.clip.equals(this.previous))return;this.previous.copy(this.clip);this.frustum.setFromProjectionMatrix(this.clip);
  let changed=this.indexUpdates===0,count=0;for(let i=0;i<this.cells.length;i++){const visible=this.frustum.intersectsBox(this.cells[i].box)?1:0;if(visible!==this.active[i])changed=true;this.active[i]=visible;if(visible)count+=this.cells[i].count;}
  // Copy original contiguous runs in original order. Equal-depth surfaces at
  // an interchange keep the same tie order; culling cannot introduce flicker.
  if(!changed)return;let offset=0;for(const run of this.runs)if(this.active[run.cell]){this.index.array.set(this.original.subarray(run.start,run.start+run.count),offset);offset+=run.count;}
  this.mesh.visible=count>0;this.mesh.geometry.setDrawRange(0,count);this.visibleTriangles=count/3;this.indexUpdates++;
  if(count){this.index.clearUpdateRanges();this.index.addUpdateRange(0,count);this.index.needsUpdate=true;}
 }
}
