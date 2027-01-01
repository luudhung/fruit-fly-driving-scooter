import type {LibertyCodeCrossings} from './liberty-code-crossings.ts';
import {LibertyFacadeRecipes} from './liberty-facade-recipes.ts';
import {installLibertyCodeFacade} from './liberty-code-facade.ts';
import {configureLibertyFacadeMaterial} from './liberty-facade-material.ts';
import {LibertyWindowBuildings} from './liberty-window-buildings.ts';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {MeshBVH,disposeBoundsTree,acceleratedRaycast,estimateMemoryInBytes} from 'three-mesh-bvh';
import {LibertyBVHBuilder} from './liberty-bvh-builder.ts';
import {parseLibertyManifest,scaleLibertyManifest,libertyAssetURL,type LibertyBounds,type LibertyAsset,type LibertyTile,type LibertyMapManifest} from './liberty-map-manifest.ts';
import {configureLibertyAtlas} from './liberty-atlas-material.ts';
import {configureLibertyNightWindows} from './liberty-night-windows.ts';
import {readLibertyCompactResponse} from './liberty-compact-assets.ts';
import type {LibertyTrunk} from './liberty-park.ts';
import type {LibertyRoadRepairs} from './liberty-road-repairs.ts';
import type {LibertySourcePavement} from './liberty-source-pavement.ts';
export type {LibertyMapManifest,LibertyTile,LibertyBounds} from './liberty-map-manifest.ts';

type Point={x:number;y:number;z:number};
type AssetResources={geometries:Set<THREE.BufferGeometry>;materials:Set<THREE.Material>;textures:Set<THREE.Texture>;images:Set<object>;bytes:number;triangles:number};
type Loaded={root:THREE.Object3D;resources:AssetResources;collision:THREE.Mesh[];box:THREE.Box3;lastSeen:number;tileId?:string};
type Pending={tile:LibertyTile;controller:AbortController;promise:Promise<void>;resources?:AssetResources};
type AssetCost={bytes:number;triangles:number;sharedTextures:Map<string,number>};
export type LibertyMapStats={loadedTiles:number;loadingTiles:number;queuedTiles:number;residentBytes:number;triangles:number;failedTiles:number;ready:boolean;tileLoads:number;tileEvictions:number;budgetBytes:number};
export type LibertyMapOptions={
 manifestUrl?:string;
 maxConcurrent?:number;maxResidentBytes?:number;maxTriangles?:number;maxLoadedTiles?:number;
 detailDistance?:number;unloadDistance?:number;retainMilliseconds?:number;mobile?:boolean;
 lightweightMaterials?:boolean;
 /** Original textured GTA scenery: no procedural facade/window reconstruction. */
 sourceScenery?:boolean;
 /** Distant visual regions never own collision or pin the physics ground. */
 visualOnly?:boolean;
 worldScale?:number;
 fetcher?:typeof fetch;loadAsset?:(url:string,signal:AbortSignal)=>Promise<THREE.Object3D>;
 /** Compile materials and upload textures before a prepared asset becomes visible. */
 onPrepareAsset?:(root:THREE.Object3D)=>Promise<void>;
 /** Initial skyline only; streamed detail tiles never replace startup status. */
 onOverviewStage?:(stage:'download'|'decode'|'prepare')=>void;
 onProgress?:(stats:LibertyMapStats)=>void;onError?:(error:unknown,tileId:string)=>void;
};
const MIB=1024*1024;
const nightRoadColor=new THREE.Color(0x282e35);
const resourceMemory=new WeakMap<object,number>();
const boxOf=(b:LibertyBounds)=>new THREE.Box3(new THREE.Vector3(...b.min),new THREE.Vector3(...b.max));
const horizontalDistance=(p:THREE.Vector3,b:THREE.Box3)=>Math.hypot(Math.max(b.min.x-p.x,0,p.x-b.max.x),Math.max(b.min.z-p.z,0,p.z-b.max.z));
const materialTextures=(m:THREE.Material)=>Object.values(m).filter((v):v is THREE.Texture=>v instanceof THREE.Texture);
function collect(root:THREE.Object3D):AssetResources{
 const r:AssetResources={geometries:new Set(),materials:new Set(),textures:new Set(),images:new Set(),bytes:0,triangles:0};
 root.traverse(o=>{if(o instanceof THREE.Mesh){r.geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])r.materials.add(m);if(o.visible&&!o.userData.libertyCollision&&!o.name.startsWith('collision:'))r.triangles+=(o.geometry.index?.count||o.geometry.getAttribute('position')?.count||0)/3*(o instanceof THREE.InstancedMesh?o.count:1);}});
 const arrays=new Set<ArrayBufferView>();
 for(const g of r.geometries){let bytes=0;for(const a of Object.values(g.attributes))if(!arrays.has(a.array)){arrays.add(a.array);bytes+=a.array.byteLength;}if(g.index&&!arrays.has(g.index.array)){arrays.add(g.index.array);bytes+=g.index.array.byteLength;}if(g.boundsTree)bytes+=estimateMemoryInBytes(g.boundsTree);resourceMemory.set(g,bytes);r.bytes+=bytes;}
 for(const m of r.materials)for(const t of materialTextures(m))r.textures.add(t);
 for(const t of r.textures){const image=t.source?.data as {width?:number;height?:number}|undefined;if(image&&typeof image==='object'){r.images.add(image);const bytes=Math.max(1,Number(image.width)||1)*Math.max(1,Number(image.height)||1)*4*(t.generateMipmaps?4/3:1);resourceMemory.set(t,bytes);r.bytes+=bytes;}}
 return r;
}
/** Count a prepared atlas once even when several tile roots refer to it. */
function resourceCost(resources:Iterable<AssetResources>){
 const unique=new Set<object>(),sharedTextures=new Map<string,number>();let bytes=0,triangles=0;
 for(const r of resources){
  triangles+=r.triangles;
  for(const set of [r.geometries,r.textures])for(const resource of set)if(!unique.has(resource)){
   unique.add(resource);const cost=resourceMemory.get(resource)||0;bytes+=cost;
   if(resource instanceof THREE.Texture&&typeof resource.userData.libertyTextureURL==='string')sharedTextures.set(resource.userData.libertyTextureURL,cost);
  }
 }
 return{bytes,triangles,sharedTextures};
}

/** A static exported world with bounded detail streaming. The coarse map stays
 * resident, so distant skylines and streets never depend on a detail request. */
export class LibertyMapRenderer{
 readonly root=new THREE.Group();
 manifest:LibertyMapManifest|null=null;
 private manifestURL='';
 private readonly options:Required<Pick<LibertyMapOptions,'maxConcurrent'|'maxResidentBytes'|'maxTriangles'|'maxLoadedTiles'|'detailDistance'|'unloadDistance'|'retainMilliseconds'>>&LibertyMapOptions;
 private readonly fetcher:typeof fetch;
 private readonly loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 private readonly collisionBuilder=new LibertyBVHBuilder();
 private readonly loaded=new Map<string,Loaded>();
 private readonly pending=new Map<string,Pending>();
 private readonly failures=new Map<string,{count:number;retryAt:number}>();
 private readonly decodedCosts=new Map<string,AssetCost>();
 private readonly boxes=new Map<string,THREE.Box3>();
 private readonly streamingBoxes=new Map<string,THREE.Box3>();
 private readonly refs=new Map<object,number>();
 private readonly sharedTextures=new Map<string,THREE.Texture>();
 private readonly coarseTiles=new Map<string,THREE.Object3D[]>();
 private overview:Loaded|null=null;
 private readonly staticAssets:Loaded[]=[];
 private facadeRecipes:LibertyFacadeRecipes|null=null;
 private windowBuildings=new LibertyWindowBuildings();
 private readonly trunks=new Map<string,LibertyTrunk[]>();
 private queue:LibertyTile[]=[];
 private desired=new Set<string>();
 private pinned=new Set<string>();
 private supportTileId:string|null=null;
 private lastGroundTileId:string|null=null;
 private supportCarry:Loaded|null=null;
 private needsGround=false;
 private groundRequired=true;
 private probePoint=new THREE.Vector3();
 private probeOrigin=new THREE.Vector3(Infinity,Infinity,Infinity);
 private probeMisses=new Set<string>();
 private origin=new THREE.Vector3();
 private frustum=new THREE.Frustum();
 private projection=new THREE.Matrix4();
 private raycaster=new THREE.Raycaster();
 private scratch=new THREE.Vector3();
 private normalMatrix=new THREE.Matrix3();
 private rayOrigin=new THREE.Vector3();
 private rayDirection=new THREE.Vector3();
 private segmentBox=new THREE.Box3();
 private rayEnd=new THREE.Vector3();
 private hits:THREE.Intersection[]=[];
 private collisionRevisionValue=0;
 private tileLoads=0;
 private tileEvictions=0;
 private disposed=false;
 private lastUpdate=-Infinity;
 private tickTime=0;
 private generation=0;
 private detailScale=1;
 private night=0;
 private readonly windowNight={value:0};
 private manifestController:AbortController|null=null;
 private readonly staticControllers=new Set<AbortController>();
 constructor(parent:THREE.Object3D,options:LibertyMapOptions={}){
  const mobile=options.mobile??(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches);
  if(!Number.isFinite(options.worldScale??1)||(options.worldScale??1)<=0)throw Error('Invalid Liberty world scale');
  const detailDistance=(options.detailDistance??(mobile?480:700))*(options.worldScale??1);
  this.options={...options,maxConcurrent:Math.max(1,Math.min(2,options.maxConcurrent??2)),maxResidentBytes:options.maxResidentBytes??(mobile?120:256)*MIB,maxTriangles:options.maxTriangles??(mobile?600000:1000000),maxLoadedTiles:options.maxLoadedTiles??18,detailDistance,unloadDistance:Math.max(detailDistance+80,options.unloadDistance??detailDistance*1.4),retainMilliseconds:options.retainMilliseconds??12000};
  this.fetcher=options.fetcher??globalThis.fetch.bind(globalThis);
  this.root.name='Liberty City imported map';parent.add(this.root);
  this.raycaster.firstHitOnly=true;
  this.loader.register(parser=>({name:'liberty_external_texture_identity',afterRoot:async gltf=>{
   const base=parser.options.path;
   gltf.scene.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])for(const t of materialTextures(m)){
    const index=parser.associations.get(t)?.textures,texture=index===undefined?null:parser.json.textures?.[index];
    const image=texture?parser.json.images?.[texture.extensions?.KHR_texture_basisu?.source??texture.extensions?.EXT_texture_webp?.source??texture.source]:null;
    if(image?.uri&&!image.uri.startsWith('data:'))t.userData.libertyTextureURL=[new URL(image.uri,base).href,t.colorSpace,t.channel,t.wrapS,t.wrapT,t.minFilter,t.magFilter,t.offset.toArray().join(','),t.repeat.toArray().join(','),t.rotation].join('|');
   }});
  }}));
 }
 get ready(){return Boolean(this.manifest&&(this.overview||this.loaded.size));}
 get collisionRevision(){return this.collisionRevisionValue;}
 get codeFacadeTriangles(){let total=0;for(const asset of [...this.loaded.values(),...(this.overview?[this.overview]:[])])asset.root.traverse(o=>{if(o instanceof THREE.Mesh&&(Array.isArray(o.material)?o.material:[o.material]).some(m=>m.userData.libertyCodeFacade))total+=(o.geometry.index?.count||o.geometry.getAttribute('position')?.count||0)/3;});return total;}
 configureEmptyBudget(bytes:number,triangles:number){
  if(this.overview||this.loaded.size||this.staticAssets.length||this.pending.size||!Number.isFinite(bytes)||bytes<=0||!Number.isFinite(triangles)||triangles<=0)throw Error('Only an empty map can change its streaming budget');
  this.options.maxResidentBytes=bytes;this.options.maxTriangles=triangles;
 }
 hasTile(id:string){return this.loaded.has(id);}
 setGroundRequired(required:boolean){if(this.groundRequired!==required){this.groundRequired=required;this.probeMisses.clear();this.lastUpdate=-Infinity;}}
 setTileVisibility(id:string,visible:boolean){const asset=this.loaded.get(id);if(asset)asset.root.visible=visible;this.toggleCoarse(id,visible&&!asset);}
 get stats():LibertyMapStats{
  const cost=resourceCost(this.residentResources());
  return{loadedTiles:this.loaded.size,loadingTiles:this.pending.size,queuedTiles:this.queue.length,residentBytes:cost.bytes,triangles:cost.triangles,failedTiles:this.failures.size,ready:this.ready,tileLoads:this.tileLoads,tileEvictions:this.tileEvictions,budgetBytes:this.options.maxResidentBytes};
 }
 private residentResources(){return[...(this.overview?[this.overview.resources]:[]),...this.staticAssets.map(asset=>asset.resources),...[...this.loaded.values()].map(asset=>asset.resources)];}
 private staticAssetFits(resources:AssetResources){
  const cost=resourceCost([...this.residentResources(),resources]);
  return cost.bytes<=this.options.maxResidentBytes&&cost.triangles<=this.options.maxTriangles;
 }
 private report(){this.options.onProgress?.(this.stats);}
 async loadManifest(url=this.options.manifestUrl??'/maps/liberty-city/manifest.json'):Promise<LibertyMapManifest>{
  if(this.disposed)throw Error('Liberty City renderer is disposed');
  if(this.manifest)throw Error('Liberty City manifest already loaded');
  const base=typeof location==='undefined'?'http://localhost/':location.href;this.manifestURL=libertyAssetURL(url,base);
  const controller=new AbortController();this.manifestController=controller;
  const response=await this.fetcher(this.manifestURL,{signal:controller.signal,cache:'no-cache'});
  if(!response.ok)throw Error(`Liberty City manifest HTTP ${response.status}`);
  const text=await response.text();if(text.length>4*MIB)throw Error('Liberty City manifest exceeds bounds');
  return this.load(parseLibertyManifest(JSON.parse(text)),this.manifestURL);
 }
 /** Accept an already fetched, validated manifest; useful for bundled manifests. */
 async load(value:LibertyMapManifest,url:string):Promise<LibertyMapManifest>{
  if(this.disposed||this.manifest)throw Error('Liberty City manifest cannot be replaced');
  const manifest=scaleLibertyManifest(value,this.options.worldScale??1);this.manifestURL=libertyAssetURL(url,typeof location==='undefined'?'http://localhost/':location.href);this.manifest=manifest;
  if(!this.options.sourceScenery)this.windowBuildings=new LibertyWindowBuildings(manifest.windowBuildings,manifest.windowExclusions);
  if(manifest.transform)this.root.applyMatrix4(new THREE.Matrix4().fromArray(manifest.transform));
  for(const tile of manifest.tiles){this.boxes.set(tile.id,boxOf(tile.bounds));this.streamingBoxes.set(tile.id,boxOf(tile.streamingBounds??tile.bounds));}
  if(manifest.facadeRecipes&&!this.options.sourceScenery){
   const controller=new AbortController();this.manifestController=controller;
   const response=await this.fetcher(libertyAssetURL(manifest.facadeRecipes.url,this.manifestURL),{signal:controller.signal});
   if(!response.ok)throw Error(`Liberty facade recipes HTTP ${response.status}`);
   const bytes=await readLibertyCompactResponse(response,{expectedStoredBytes:manifest.facadeRecipes.bytes,maxStoredBytes:4*MIB,maxDecodedBytes:8*MIB,compact:manifest.facadeRecipes.compact});
   this.facadeRecipes=new LibertyFacadeRecipes(JSON.parse(new TextDecoder().decode(bytes)));
   this.windowBuildings=new LibertyWindowBuildings([...(manifest.windowBuildings??[]),...this.facadeRecipes.windowBounds],manifest.windowExclusions);
  }
  if(manifest.overview){
   const controller=new AbortController();this.manifestController=controller;
   const root=await this.readAsset(manifest.overview,controller.signal,this.options.onOverviewStage);
   this.options.onOverviewStage?.('prepare');
   const tileIds=new Set(manifest.tiles.map(t=>t.id)),obsolete:THREE.Object3D[]=[];
   root.traverse(object=>{const id=object.userData.libertyTileId||(object.name.startsWith('tile:')?object.name.slice(5):null);if(id&&!tileIds.has(id))obsolete.push(object);});
   for(const object of obsolete)object.removeFromParent();
   if(this.disposed){this.discardUnretained(root);throw Error('Liberty City renderer is disposed');}
   const asset=await this.prepare(root,boxOf(manifest.bounds),false);
   if(this.disposed){this.release(asset.resources);throw Error('Liberty City renderer is disposed');}
   if(asset.resources.bytes>this.options.maxResidentBytes||asset.resources.triangles>this.options.maxTriangles){this.release(asset.resources);throw Error('Liberty City overview exceeds the graphics budget');}
   try{await this.options.onPrepareAsset?.(root);}catch(error){this.release(asset.resources);throw error;}
   if(this.disposed){this.release(asset.resources);throw Error('Liberty City renderer is disposed');}
   this.overview=asset;this.root.add(root);this.root.updateWorldMatrix(true,true);this.collisionRevisionValue++;this.indexOverview(root);
  }
  this.manifestController=null;this.report();return manifest;
 }
 setDetailScale(scale:number){if(Number.isFinite(scale)){this.detailScale=Math.max(.35,Math.min(1,scale));this.lastUpdate=-Infinity;}}
 setNight(night:number){
  this.night=Math.max(0,Math.min(1,night));
  this.windowNight.value=this.night;
  for(const asset of this.staticAssets)for(const material of asset.resources.materials){
   if(material instanceof THREE.MeshLambertMaterial&&material.userData.libertyStreet){
    const role=material.userData.libertyStreetRole;
    if(role==='road'){const base=material.userData.libertyStreetBaseColor??(material.userData.libertyStreetBaseColor=material.color.clone());material.color.copy(base).lerp(nightRoadColor,this.night);material.emissive.setRGB(.008,.009,.012);}
    else if(role==='paint')material.emissive.setRGB(.28,.28,.25);
    else material.emissive.setRGB(.032,.034,.038);
    material.emissiveIntensity=this.night;
   }
  }
 }
 addTrunks(rows:readonly LibertyTrunk[]){
  const scale=this.options.worldScale??1;
  for(const row of rows){const t={x:row.x*scale,y:row.y*scale,z:row.z*scale,radius:row.radius*scale,height:row.height*scale},key=`${Math.floor(t.x/24)},${Math.floor(t.z/24)}`,list=this.trunks.get(key)||[];list.push(t);this.trunks.set(key,list);}
 }
 /** Permanent, compact code-generated roads participate in memory accounting
  * and BVH collision; no detail tile owns or unloads the street underneath. */
 async addStaticAsset(root:THREE.Object3D){
  if(!this.manifest||this.disposed)throw Error('Liberty City is not loaded');
  const asset=await this.prepare(root,boxOf(this.manifest.bounds),true);
  if(this.disposed){this.release(asset.resources);throw Error('Liberty City renderer is disposed');}
  if(!this.staticAssetFits(asset.resources)){this.release(asset.resources);throw Error(`Procedural roads exceed map budget: ${root.name}; ${Math.ceil(resourceCost([...this.residentResources(),asset.resources]).bytes/1048576)} MiB / ${Math.ceil(this.options.maxResidentBytes/1048576)} MiB`);}
  try{await this.options.onPrepareAsset?.(root);}catch(error){this.release(asset.resources);throw error;}
  // dispose() or another completed static asset can change admission while GPU
  // preparation is pending. Never attach late work to a disposed renderer.
  if(this.disposed){this.release(asset.resources);throw Error('Liberty City renderer is disposed');}
  if(!this.staticAssetFits(asset.resources)){this.release(asset.resources);throw Error(`Procedural roads exceed map budget: ${root.name}; ${Math.ceil(resourceCost([...this.residentResources(),asset.resources]).bytes/1048576)} MiB / ${Math.ceil(this.options.maxResidentBytes/1048576)} MiB`);}
  this.staticAssets.push(asset);this.setNight(this.night);this.root.add(root);this.root.updateWorldMatrix(true,true);this.collisionRevisionValue++;this.report();
 }
 async loadMarkings(asset:LibertyAsset){
  if(!this.manifest||this.disposed)throw Error('Liberty City is not loaded');
  const controller=new AbortController();this.staticControllers.add(controller);
  try{
   const root=await this.readAsset(asset,controller.signal);
   if(this.disposed){this.discardUnretained(root);throw Error('Liberty City renderer is disposed');}
   root.position.y+=.05*(this.options.worldScale??1);
   root.traverse(object=>{if(object instanceof THREE.Mesh){object.userData.libertyNoCollision=true;for(const material of Array.isArray(object.material)?object.material:[object.material]){material.userData.libertyStreet=true;material.userData.libertyStreetRole='paint';}}});
   await this.addStaticAsset(root);
  }finally{this.staticControllers.delete(controller);}
 }
 /** Preload the actual spawn/ground tile before enabling first-person gravity. */
 async prime(point:Point):Promise<void>{
  if(!this.manifest||this.disposed)return;
  this.origin.set(point.x,point.y,point.z);this.tickTime=performance.now();
  const spawn=this.manifest.spawn,atSpawn=Math.hypot(point.x-spawn.position[0],point.z-spawn.position[2])<1;
  const tiles=this.manifest.tiles.filter(t=>this.options.visualOnly||horizontalDistance(this.origin,this.boxes.get(t.id)!)===0)
   .sort((a,b)=>Number(atSpawn&&b.id===spawn.tileId)-Number(atSpawn&&a.id===spawn.tileId)||horizontalDistance(this.origin,this.boxes.get(a.id)!)-horizontalDistance(this.origin,this.boxes.get(b.id)!)||a.id.localeCompare(b.id));
  this.supportTileId=null;
  for(const tile of tiles){
   if(this.disposed)throw Error('Liberty City renderer is disposed');
   // A broad building/terrain box can contain the spawn without any road below
   // it. Keep trying actual geometry, allowing non-supporting tiles to be evicted.
   this.pinned=new Set([tile.id]);this.desired.add(tile.id);
   this.queue=[...(!this.loaded.has(tile.id)&&!this.pending.has(tile.id)?[tile]:[]),...this.queue.filter(t=>t.id!==tile.id)];this.pump();
   await this.whenIdle();
   if(this.loaded.has(tile.id)&&(this.options.visualOnly||this.groundHeight(point.x,point.z,point.y+.5)!==null)){
    this.supportTileId=this.lastGroundTileId;this.pinned=new Set(this.supportTileId?[this.supportTileId]:[]);return;
   }
   this.desired.delete(tile.id);
  }
  throw Error('Liberty City spawn surface could not be loaded within the graphics budget or no real ground exists below spawn');
 }
 async whenIdle():Promise<void>{while(this.pending.size){await Promise.allSettled([...this.pending.values()].map(p=>p.promise));}}
 update(camera:THREE.Camera,now=performance.now()){
  if(!this.manifest||this.disposed||now-this.lastUpdate<180)return;
  this.lastUpdate=now;this.tickTime=now;camera.updateMatrixWorld();this.origin.setFromMatrixPosition(camera.matrixWorld);
  this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.projection,THREE.WebGLCoordinateSystem,camera.reversedDepth);
  // Bounding boxes can span entire intersections while providing no surface at
  // the observer. Only real supporting triangles protect a resident tile.
  const hasGround=!this.groundRequired||this.options.visualOnly||this.groundHeight(this.origin.x,this.origin.z,this.origin.y)!==null;this.supportTileId=this.options.visualOnly||!this.groundRequired?null:this.lastGroundTileId;
  this.pinned=new Set(this.supportTileId&&this.loaded.has(this.supportTileId)?[this.supportTileId]:[]);
  if(this.pinned.size&&this.supportCarry)this.clearSupportCarry();
  camera.getWorldDirection(this.scratch);this.scratch.y=0;if(this.scratch.lengthSq()>.001)this.scratch.normalize();
  this.probePoint.copy(this.origin).addScaledVector(this.scratch,8);
  if(!hasGround)this.probePoint.copy(this.origin);
  if(this.probePoint.distanceToSquared(this.probeOrigin)>16){this.probeOrigin.copy(this.probePoint);this.probeMisses.clear();}
  this.needsGround=this.groundRequired&&!this.options.visualOnly&&this.groundHeight(this.probePoint.x,this.probePoint.z,this.origin.y)===null;
  const restoreCarry=!this.needsGround&&this.supportCarry?.tileId===this.lastGroundTileId?this.supportCarry?.tileId:null;
  if(this.needsGround)for(const id of this.loaded.keys())if(!this.pinned.has(id))this.probeMisses.add(id);
  const candidates=this.manifest.tiles.map(tile=>({tile,distance:horizontalDistance(this.origin,this.streamingBoxes.get(tile.id)!),visible:this.frustum.intersectsBox(this.boxes.get(tile.id)!)}))
   .filter(c=>c.distance<=this.options.detailDistance*this.detailScale&&(c.visible||c.distance<100)
    &&!(this.needsGround&&this.probeMisses.has(c.tile.id)&&!this.loaded.has(c.tile.id)))
   .sort((a,b)=>Number(b.tile.id===restoreCarry)-Number(a.tile.id===restoreCarry)
    ||(this.needsGround?Number(this.probeMisses.has(a.tile.id))-Number(this.probeMisses.has(b.tile.id)):0)
    ||(horizontalDistance(this.probePoint,this.streamingBoxes.get(a.tile.id)!)-(this.loaded.has(a.tile.id)?25:0))-(horizontalDistance(this.probePoint,this.streamingBoxes.get(b.tile.id)!)-(this.loaded.has(b.tile.id)?25:0))||a.distance-b.distance||a.tile.id.localeCompare(b.tile.id));
  const desired=candidates.filter(c=>!this.pinned.has(c.tile.id)&&(c.tile.id!==this.supportCarry?.tileId||c.tile.id===restoreCarry)).slice(0,this.options.maxLoadedTiles).map(c=>c.tile);this.desired=new Set(desired.map(t=>t.id));
  for(const id of this.pinned)this.desired.add(id);
  const unloadDistance=Math.max(this.options.detailDistance*this.detailScale+80,this.options.unloadDistance*this.detailScale);
  for(const [id,a]of this.loaded){if(this.desired.has(id))a.lastSeen=now;else if(horizontalDistance(this.origin,this.streamingBoxes.get(id)!)>unloadDistance&&now-a.lastSeen>=this.options.retainMilliseconds)this.evict(id);}
  for(const [id,p]of this.pending)if(!this.desired.has(id)&&horizontalDistance(this.origin,this.streamingBoxes.get(id)!)>unloadDistance)p.controller.abort();
  this.queue=desired.filter(t=>!this.loaded.has(t.id)&&!this.pending.has(t.id)&&now>=(this.failures.get(t.id)?.retryAt??0));this.pump();this.report();
 }
 private pump(){
  while(!this.disposed&&this.pending.size<this.options.maxConcurrent&&this.queue.length){
   const tile=this.queue.shift()!;if(this.loaded.has(tile.id)||this.pending.has(tile.id))continue;
   if(!this.makeRoom(tile))continue;
   const controller=new AbortController(),generation=this.generation;
   const promise=this.readAsset(tile,controller.signal).then(async root=>{
    if(this.disposed||generation!==this.generation||controller.signal.aborted){this.discardUnretained(root);return;}
    const asset=await this.prepare(root,this.boxes.get(tile.id)!,true,controller.signal);
    if(this.disposed||controller.signal.aborted){this.release(asset.resources);return;}
     const pending=this.pending.get(tile.id);if(pending)pending.resources=asset.resources;
    if(!this.makeRoom(tile,asset.resources)){this.release(asset.resources);return;}
    try{await this.options.onPrepareAsset?.(root);}catch(error){this.release(asset.resources);throw error;}
    if(this.disposed||controller.signal.aborted||!this.makeRoom(tile,asset.resources)){this.release(asset.resources);return;}
    asset.tileId=tile.id;this.loaded.set(tile.id,asset);this.tileLoads++;this.root.add(root);this.root.updateWorldMatrix(true,true);this.collisionRevisionValue++;this.toggleCoarse(tile.id,false);this.failures.delete(tile.id);
    if(this.needsGround){this.groundHeight(this.probePoint.x,this.probePoint.z,this.origin.y);if(this.lastGroundTileId!==tile.id)this.probeMisses.add(tile.id);}
   }).catch(error=>{
    if(controller.signal.aborted||this.disposed)return;
    const count=(this.failures.get(tile.id)?.count??0)+1;this.failures.set(tile.id,{count,retryAt:this.tickTime+Math.min(60000,2000*2**Math.min(count,5))});this.options.onError?.(error,tile.id);
   }).finally(()=>{this.pending.delete(tile.id);this.pump();this.report();});
   this.pending.set(tile.id,{tile,controller,promise});
  }
 }
 private makeRoom(tile:LibertyTile,actual?:AssetResources){
  if(actual)this.decodedCosts.set(tile.id,resourceCost([actual]));
  const others=[...this.pending.values()].filter(p=>p.tile.id!==tile.id&&!this.loaded.has(p.tile.id));
  const fits=(excluded=new Set<string>())=>{
   const resources=[...(this.overview?[this.overview.resources]:[]),...this.staticAssets.map(asset=>asset.resources),...[...this.loaded].filter(([id])=>!excluded.has(id)).map(([,asset])=>asset.resources),...(actual?[actual]:[]),...others.flatMap(p=>p.resources?[p.resources]:[])];
   const cost=resourceCost(resources);
   // Once decoded, retain only numeric costs and external texture identities,
   // not references that would keep evicted geometry or images in CPU memory.
   for(const entry of [...(actual?[]:[tile]),...others.filter(p=>!p.resources).map(p=>p.tile)]){
    const known=this.decodedCosts.get(entry.id);cost.bytes+=known?.bytes??entry.gpuBytes??entry.bytes*4;cost.triangles+=known?.triangles??entry.triangles??0;
    for(const [identity,bytes]of known?.sharedTextures??[])if(cost.sharedTextures.has(identity))cost.bytes-=bytes;else cost.sharedTextures.set(identity,bytes);
   }
   return cost.bytes<=this.options.maxResidentBytes&&cost.triangles<=this.options.maxTriangles&&this.loaded.size-excluded.size+others.length<this.options.maxLoadedTiles;
  };
  if(fits())return true;
  const tileDistance=horizontalDistance(this.origin,this.streamingBoxes.get(tile.id)!);
  const victims=[...this.loaded.entries()].filter(([id,a])=>(!this.pinned.has(id)||this.needsGround&&id===this.supportTileId)
   &&(this.needsGround||!this.desired.has(id)||horizontalDistance(this.origin,this.streamingBoxes.get(id)!)>tileDistance+50))
   .sort((a,b)=>Number(this.pinned.has(a[0]))-Number(this.pinned.has(b[0]))||horizontalDistance(this.origin,this.streamingBoxes.get(b[0])!)-horizontalDistance(this.origin,this.streamingBoxes.get(a[0])!)||a[1].lastSeen-b[1].lastSeen);
  // Choose a complete feasible eviction set before changing residency. A tile
  // that cannot fit must not empty the cache and trigger endless reloads.
  const excluded=new Set<string>();for(const [id]of victims){excluded.add(id);if(fits(excluded)){for(const [remove,asset]of victims){if(!excluded.has(remove))continue;if(this.pinned.has(remove)){this.keepSupportCarry(asset);this.pinned.delete(remove);}this.evict(remove);}return true;}}return false;
 }
 private async readAsset(asset:LibertyAsset,signal:AbortSignal,onStage?:(stage:'download'|'decode')=>void){
  onStage?.('download');
  const url=libertyAssetURL(asset.url,this.manifestURL);if(this.options.loadAsset)return this.options.loadAsset(url,signal);
  if(asset.bytes>64*MIB)throw Error('Liberty City tile exceeds 64 MiB transfer bound');
  const response=await this.fetcher(url,{signal});if(!response.ok)throw Error(`Liberty City tile HTTP ${response.status}`);
  const bytes=await readLibertyCompactResponse(response,{expectedStoredBytes:asset.bytes,maxStoredBytes:64*MIB,maxDecodedBytes:64*MIB,compact:asset.compact});if(signal.aborted)throw signal.reason;
  onStage?.('decode');
  const gltf=await this.loader.parseAsync(bytes,new URL('.',url).href);return gltf.scene;
 }
 private async prepare(root:THREE.Object3D,box:THREE.Box3,detail:boolean,signal?:AbortSignal):Promise<Loaded>{
  root.scale.multiplyScalar(this.options.worldScale??1);
  if(this.options.lightweightMaterials){
   const converted=new Map<THREE.Material,THREE.Material>();
   const simplify=(source:THREE.Material)=>{
    if(!(source instanceof THREE.MeshStandardMaterial))return source;
    let material=converted.get(source);if(material)return material;
    material=new THREE.MeshLambertMaterial({name:source.name,map:source.map,color:source.color,emissive:source.emissive,emissiveMap:source.emissiveMap,vertexColors:source.vertexColors,side:source.side,alphaTest:source.alphaTest,transparent:source.transparent,opacity:source.opacity,depthWrite:source.depthWrite,fog:source.fog});
    material.userData={...source.userData};converted.set(source,material);source.dispose();return material;
   };
   root.traverse(o=>{if(o instanceof THREE.Mesh)o.material=Array.isArray(o.material)?o.material.map(simplify):simplify(o.material);});
  }
  root.updateMatrixWorld(true);if(this.codeCrossings)root.traverse(o=>{if(o instanceof THREE.Mesh)this.codeCrossings!.retire(o,this.options.worldScale??1);});if(this.sourcePavement)root.traverse(o=>{if(o instanceof THREE.Mesh&&(Array.isArray(o.material)?o.material:[o.material]).some(m=>m.userData.libertyAtlas))this.sourcePavement!.retire(o,this.options.worldScale??1);});if(!this.options.sourceScenery)root.traverse(o=>{if(o instanceof THREE.Mesh&&!installLibertyCodeFacade(o)&&(Array.isArray(o.material)?o.material:[o.material]).some(m=>m.userData.libertyAtlas))this.windowBuildings.apply(o,this.options.worldScale??1);});
  if(this.facadeRecipes)root.traverse(o=>{if(o instanceof THREE.Mesh)this.facadeRecipes!.apply(o);});
  this.deduplicateTextures(root);const retained=collect(root);this.acquire(retained);
  try{
  if(retained.bytes>this.options.maxResidentBytes||retained.triangles>this.options.maxTriangles)throw Error('Liberty City decoded asset exceeds the graphics budget');
  root.updateMatrixWorld(true);const meshes:THREE.Mesh[]=[],collision:THREE.Mesh[]=[];let explicit=false;
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=false;o.receiveShadow=false;o.frustumCulled=true;for(const m of Array.isArray(o.material)?o.material:[o.material]){configureLibertyAtlas(m);if(!this.options.sourceScenery){if(m.userData.libertyFacadeRecipes)configureLibertyFacadeMaterial(m,this.windowNight,this.options.worldScale??1);else configureLibertyNightWindows(m,this.windowNight,this.options.worldScale??1);}}meshes.push(o);if(o.userData.libertyCollision||o.name.startsWith('collision:')){o.visible=false;collision.push(o);explicit=true;}}else if(o instanceof THREE.Light){o.visible=false;}});
  if(this.options.visualOnly)collision.length=0;else if(!explicit)collision.push(...meshes.filter(m=>!m.userData.libertyNoCollision));
  // A single atlas mesh can contain 180,000 triangles. Build it off-thread,
  // serially, while the coarse world remains visible and simulation continues.
  if(detail){for(const mesh of collision){
    await this.collisionBuilder.build(mesh.geometry,signal);
    mesh.raycast=acceleratedRaycast;
   }}
  return{root,resources:collect(root),collision,box,lastSeen:this.tickTime};
  }catch(error){this.release(retained);throw error;}
 }
 private deduplicateTextures(root:THREE.Object3D){
  const discarded=new Set<THREE.Texture>();
  root.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])for(const [key,value]of Object.entries(m))if(value instanceof THREE.Texture){
   const identity=value.userData.libertyTextureURL;if(typeof identity!=='string')continue;
   const shared=this.sharedTextures.get(identity);if(shared&&shared!==value){(m as unknown as Record<string,unknown>)[key]=shared;discarded.add(value);}else this.sharedTextures.set(identity,value);
  }});
  const usedImages=new Set<object>();root.traverse(o=>{if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])for(const t of materialTextures(m)){if(t.source?.data)usedImages.add(t.source.data);}});
  const closed=new Set<object>();for(const texture of discarded){texture.dispose();const image=texture.source?.data as {close?:()=>void}|null;if(image&&!usedImages.has(image)&&!this.refs.has(image)&&!closed.has(image)){closed.add(image);image.close?.();}}
 }
 private acquire(r:AssetResources){for(const set of [r.geometries,r.materials,r.textures,r.images])for(const item of set)this.refs.set(item,(this.refs.get(item)||0)+1);}
 private release(r:AssetResources){
  for(const [kind,set]of [['geometry',r.geometries],['material',r.materials],['texture',r.textures],['image',r.images]] as const)for(const item of set){
   const count=(this.refs.get(item)||1)-1;if(count>0){this.refs.set(item,count);continue;}this.refs.delete(item);
   if(kind==='geometry'){const geometry=item as THREE.BufferGeometry;if(geometry.boundsTree)disposeBoundsTree.call(geometry);geometry.dispose();}
   else if(kind==='image'){const image=item as {close?:()=>void};image.close?.();}
   else{(item as THREE.Material|THREE.Texture).dispose();if(item instanceof THREE.Texture){const key=item.userData.libertyTextureURL;if(this.sharedTextures.get(key)===item)this.sharedTextures.delete(key);}}
  }
 }
 private discardUnretained(root:THREE.Object3D){const resources=collect(root);this.acquire(resources);this.release(resources);}
 private indexOverview(root:THREE.Object3D){root.traverse(o=>{const id=typeof o.userData.libertyTileId==='string'?o.userData.libertyTileId:o.name.startsWith('tile:')?o.name.slice(5):null;if(id){let list=this.coarseTiles.get(id);if(!list){list=[];this.coarseTiles.set(id,list);}list.push(o);}});}
 private toggleCoarse(id:string,visible:boolean){for(const object of this.coarseTiles.get(id)||[])object.visible=visible;}
 private evict(id:string){const asset=this.loaded.get(id);if(!asset)return;this.toggleCoarse(id,true);this.loaded.delete(id);this.tileEvictions++;asset.root.removeFromParent();this.release(asset.resources);this.collisionRevisionValue++;}
 /** Keep one previous tile's real collision on the CPU while its textures and
  * render buffers are released. A one-detail graphics budget can then stream
  * the next floor without dropping the observer through the current floor. */
 private keepSupportCarry(asset:Loaded){
  this.clearSupportCarry();const root=new THREE.Group(),collision:THREE.Mesh[]=[];
  for(const source of asset.collision){
   const geometry=new THREE.BufferGeometry(),position=source.geometry.getAttribute('position');if(!position)continue;
   // Clone just collision inputs, not atlas colors, normals, UVs or textures.
   geometry.setAttribute('position',position.clone());if(source.geometry.index)geometry.setIndex(source.geometry.index.clone());
   for(const group of source.geometry.groups)geometry.addGroup(group.start,group.count,group.materialIndex);geometry.setDrawRange(source.geometry.drawRange.start,source.geometry.drawRange.count);
   if(source.geometry.boundsTree instanceof MeshBVH)geometry.boundsTree=MeshBVH.deserialize(MeshBVH.serialize(source.geometry.boundsTree,{cloneBuffers:false}),geometry,{setIndex:false});
   const sourceMaterials=Array.isArray(source.material)?source.material:[source.material],materials=sourceMaterials.map(material=>new THREE.MeshBasicMaterial({side:material.side}));
   const mesh=new THREE.Mesh(geometry,Array.isArray(source.material)?materials:materials[0]);mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false;mesh.matrix.copy(source.matrixWorld);mesh.matrixWorld.copy(source.matrixWorld);mesh.raycast=acceleratedRaycast;root.add(mesh);collision.push(mesh);
  }
  const resources=collect(root);this.acquire(resources);this.supportCarry={root,resources,collision,box:asset.box,lastSeen:this.tickTime,tileId:asset.tileId};
 }
 private clearSupportCarry(){if(!this.supportCarry)return;this.release(this.supportCarry.resources);this.supportCarry=null;}
 get minimumDryGroundHeight(){const rows=this.staticAssets.filter(a=>Number.isFinite(a.root.userData.libertyMinimumNativeFloor)).map(a=>Number(a.root.userData.libertyMinimumNativeFloor)*(this.options.worldScale??1)).filter(Number.isFinite);return rows.length?Math.min(...rows):Infinity;}
 isDryPavement(x:number,z:number,y:number){const floor=this.groundHeight(x,z,y+.18,true,true,false,true);return floor!==null&&Math.abs(floor-y)<.22;}
 /** Real imported surfaces only. Null means this position has no loaded ground. */
 pavementHeight(x:number,z:number,maxY=10000){return this.groundHeight(x,z,maxY,true,true);}
 roadRepairs:LibertyRoadRepairs|null=null;
 sourcePavement:LibertySourcePavement|null=null;
 codeCrossings:LibertyCodeCrossings|null=null;
 collisionCoverageAt(x:number,z:number){const required=(this.manifest?.tiles||[]).filter(t=>{const b=t.streamingBounds||t.bounds;return x>=b.min[0]&&x<=b.max[0]&&z>=b.min[2]&&z<=b.max[2];}).map(t=>t.id);return{required,loaded:required.filter(id=>this.loaded.has(id)),complete:required.length>0&&required.every(id=>this.loaded.has(id))};}
 roadHeight(x:number,z:number,maxY=10000){const marked=this.groundHeight(x,z,maxY,true,true,true),scale=this.options.worldScale??1,repair=this.roadRepairs?.floor(x/scale,z/scale,maxY/scale,(px,pz,py)=>{const h=this.pavementHeight(px*scale,pz*scale,py*scale);return h===null?null:h/scale;})??null;return repair===null?marked:marked===null?repair*scale:Math.max(marked,repair*scale);}
 groundHeight(x:number,z:number,maxY=10000,permanentOnly=false,pavementOnly=false,roadOnly=false,dryOnly=false):number|null{
  this.lastGroundTileId=null;
  this.raycaster.firstHitOnly=!roadOnly&&!dryOnly;
  if(![x,z,maxY].every(Number.isFinite))return null;
  // Tile transforms are immutable and updated once when installed. Rewalking
  // the imported object hierarchy for every physics ray dominates frame time.
  this.raycaster.set(this.rayOrigin.set(x,maxY+.02,z),this.rayDirection.set(0,-1,0));this.raycaster.near=0;this.raycaster.far=Infinity;
  const scale=this.options.worldScale??1,replacement=this.sourcePavement?.replacementAt(x/scale,z/scale);
  let height=replacement&&!dryOnly&&maxY+.025>=replacement.y*scale?replacement.y*scale:-Infinity;
  for(const asset of permanentOnly?this.staticAssets:this.collisionAssets()){
   if(dryOnly&&!asset.root.userData.libertyTunnelGround&&!asset.collision.some(mesh=>mesh.userData.libertyDryMask))continue;
   if(x<asset.box.min.x||x>asset.box.max.x||z<asset.box.min.z||z>asset.box.max.z)continue;
   this.hits.length=0;this.raycaster.intersectObjects(pavementOnly?asset.collision.filter(mesh=>mesh.userData.libertyPavement):asset.collision,false,this.hits);
   for(const hit of this.hits){
    if(replacement&&hit.point.y>replacement.y*scale+.025&&hit.point.y<=(replacement.y+replacement.above)*scale||replacement&&hit.point.y<replacement.y*scale-.025&&hit.point.y>=(replacement.y-replacement.below)*scale)continue;
    if(dryOnly&&!asset.root.userData.libertyTunnelGround){const flags=hit.object.userData.libertyDryMask as Uint8Array|undefined,index=hit.faceIndex;if(!flags||index==null||!(flags[index>>>3]&(1<<(index&7))))continue;}
    if(hit.point.y>maxY+.025||hit.point.y<=height||!hit.face||roadOnly&&(hit.object.userData.libertyDrivingMask?!((hit.object.userData.libertyDrivingMask as Uint8Array)[(hit.faceIndex??0)>>>3]&(1<<((hit.faceIndex??0)&7))):(hit.faceIndex??Infinity)*3>=Number(hit.object.userData.libertyRoadIndexCount||0)))continue;
    this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);this.scratch.copy(hit.face.normal).applyNormalMatrix(this.normalMatrix);
    if(this.scratch.y>.45){height=hit.point.y;this.lastGroundTileId=asset.tileId??null;}
   }
  }
  return Number.isFinite(height)?height:null;
 }
 /** Horizontal/eye-height rays supplied by the controller; endpoint contact is
  * ignored so a surface underfoot is not interpreted as an invisible wall. */
 segmentBlocked(from:Point,to:Point,ignoreSupport=false):boolean{
  const dx=to.x-from.x,dz=to.z-from.z,length2=dx*dx+dz*dz;
  for(let x=Math.floor((Math.min(from.x,to.x)-1)/24);x<=Math.floor((Math.max(from.x,to.x)+1)/24);x++)for(let z=Math.floor((Math.min(from.z,to.z)-1)/24);z<=Math.floor((Math.max(from.z,to.z)+1)/24);z++)for(const t of this.trunks.get(`${x},${z}`)||[]){
   const f=length2?Math.max(0,Math.min(1,((t.x-from.x)*dx+(t.z-from.z)*dz)/length2)):0,y=from.y+(to.y-from.y)*f;
   if(y>=t.y&&y<=t.y+t.height&&Math.hypot(from.x+dx*f-t.x,from.z+dz*f-t.z)<t.radius)return true;
  }
  this.rayDirection.set(to.x-from.x,to.y-from.y,to.z-from.z);const distance=this.rayDirection.length();if(distance<.01)return false;
  this.raycaster.set(this.rayOrigin.set(from.x,from.y,from.z),this.rayDirection.multiplyScalar(1/distance));this.raycaster.near=.005;this.raycaster.far=distance-.005;
  this.segmentBox.setFromPoints([this.rayOrigin,this.rayEnd.set(to.x,to.y,to.z)]).expandByScalar(.02);
  this.raycaster.firstHitOnly=!ignoreSupport;
  for(const asset of this.collisionAssets())if(asset.box.intersectsBox(this.segmentBox)){
   this.hits.length=0;this.raycaster.intersectObjects(asset.collision,false,this.hits);if(this.hits.some(hit=>{
    if(hit.distance<=.005||hit.distance>=distance-.005)return false;
    if(ignoreSupport&&hit.face){this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);this.scratch.copy(hit.face.normal).applyNormalMatrix(this.normalMatrix).normalize();if(this.scratch.y>.74)return false;}
    return true;
   }))return true;
  }
  return false;
 }
 private collisionAssets(){return[...this.staticAssets,...(this.loaded.size||this.supportCarry?[...this.loaded.values(),...(this.supportCarry?[this.supportCarry]:[])]:this.overview?[this.overview]:[])];}
 dispose(){
  if(this.disposed)return;this.disposed=true;this.generation++;this.manifestController?.abort();for(const controller of this.staticControllers)controller.abort();this.staticControllers.clear();this.queue=[];for(const p of this.pending.values())p.controller.abort();this.collisionBuilder.dispose();for(const id of [...this.loaded.keys()])this.evict(id);
  for(const asset of this.staticAssets){asset.root.removeFromParent();this.release(asset.resources);}this.staticAssets.length=0;
  this.trunks.clear();this.clearSupportCarry();if(this.overview){this.overview.root.removeFromParent();this.release(this.overview.resources);this.overview=null;}this.root.removeFromParent();this.report();
 }
}
