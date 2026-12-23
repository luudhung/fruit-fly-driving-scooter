import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {LibertyMapRenderer,type LibertyMapManifest} from '../src/liberty-map-renderer.ts';
import {parseLibertyManifest,libertyAssetURL,scaleLibertyManifest} from '../src/liberty-map-manifest.ts';

const bounds=(x:number)=>({min:[x-30,-2,-30] as [number,number,number],max:[x+30,40,30] as [number,number,number]});
const manifest=(count=3,overview=true):LibertyMapManifest=>({version:1,name:'Imported test city',bounds:{min:[-100,-2,-100],max:[3000,40,100]},spawn:{position:[0,2,0]},...(overview?{overview:{url:'overview.glb',bytes:100}}:{}),tiles:Array.from({length:count},(_,i)=>({id:String(i),url:`tiles/${i}.glb`,bytes:100,gpuBytes:10000,triangles:20,bounds:bounds(i*1000)}))});
function tile(x:number,texture?:THREE.Texture){
 const group=new THREE.Group();group.name='detail-'+x;
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(60,60),new THREE.MeshStandardMaterial({map:texture??null,side:THREE.DoubleSide}));floor.rotation.x=-Math.PI/2;floor.position.x=x;group.add(floor);
 const wall=new THREE.Mesh(new THREE.BoxGeometry(1,8,20),new THREE.MeshStandardMaterial());wall.position.set(x+12,4,0);group.add(wall);return group;
}
const cameraAt=(x:number)=>{const c=new THREE.PerspectiveCamera(65,1,.1,5000);c.position.set(x,10,20);c.lookAt(x,0,0);c.updateProjectionMatrix();return c;};
const overview=(count:number)=>{const g=new THREE.Group();for(let i=0;i<count;i++){const m=new THREE.Mesh(new THREE.BoxGeometry(20,.1,20),new THREE.MeshBasicMaterial());m.name='tile:'+i;m.position.x=i*1000;g.add(m);}return g;};
test('flying above water keeps the nearest neighborhood instead of cycling through distant floors to find support',async()=>{
 const m=manifest(3,false);for(const t of m.tiles)t.gpuBytes=5000;
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxResidentBytes:16000,maxLoadedTiles:3,detailDistance:3000,loadAsset:async url=>tile(Number(url.match(/(\d+)\.glb/)![1])*1000,new THREE.Texture({width:32,height:32}))});
 await renderer.load(m,'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});const camera=cameraAt(0);camera.position.set(0,50,50);camera.lookAt(1000,0,0);renderer.setGroundRequired(false);
 for(let n=1;n<=5;n++){renderer.update(camera,n*1000);await renderer.whenIdle();}
 assert.equal(renderer.hasTile('0'),true);assert.equal(renderer.stats.tileLoads,1);assert.equal(renderer.stats.tileEvictions,0);
 renderer.setGroundRequired(true);renderer.update(cameraAt(1000),10000);await renderer.whenIdle();assert.equal(renderer.hasTile('1'),true);assert.equal(renderer.groundHeight(1000,0,2),0);renderer.dispose();
});
test('regional skyline validates independent source IDs and scales every region without mutating source coordinates',()=>{
 const m=manifest(2,false);m.overviewTiles=m.tiles.map(t=>({...t,url:'far/'+t.id+'.glb'}));const scaled=scaleLibertyManifest(m,.7);assert.equal(scaled.overviewTiles![1].bounds.min[0],679);assert.equal(m.overviewTiles[1].bounds.min[0],970);
 for(const mutate of [(r:LibertyMapManifest)=>{r.overviewTiles![1].id=r.overviewTiles![0].id;},(r:LibertyMapManifest)=>{r.overviewTiles![0].id='unknown';},(r:LibertyMapManifest)=>{r.overviewTiles![0].bounds.min[0]=NaN;}]){const corrupt=structuredClone(m);mutate(corrupt);assert.throws(()=>parseLibertyManifest(corrupt));}
});
test('visual skyline streams the nearest real region without constructing or inventing a physics floor',async()=>{
 const requests:string[]=[],renderer=new LibertyMapRenderer(new THREE.Scene(),{visualOnly:true,maxResidentBytes:2000000,maxTriangles:10000,maxConcurrent:1,loadAsset:async url=>{requests.push(url);return tile(Number(url.match(/(\d+)\.glb/)![1])*1000);}}),m=manifest(3,false);
 renderer.configureEmptyBudget(1800000,9000);await renderer.load(m,'https://test/manifest.json');await renderer.prime({x:1000,y:10,z:0});assert.ok(requests[0].endsWith('/1.glb'));assert.equal(renderer.hasTile('1'),true);assert.equal(renderer.groundHeight(1000,0,20),null);assert.equal(renderer.stats.ready,true);assert.throws(()=>renderer.configureEmptyBudget(10,10));renderer.setTileVisibility('1',false);assert.equal(renderer.root.getObjectByName('detail-1000')!.visible,false);renderer.setTileVisibility('1',true);assert.equal(renderer.root.getObjectByName('detail-1000')!.visible,true);renderer.update(cameraAt(1000),1000);await renderer.whenIdle();assert.equal(renderer.groundHeight(1000,0,20),null);renderer.dispose();
});

test('manifest validation rejects duplicate tiles, broken coordinates and executable asset URLs',()=>{
 assert.equal(parseLibertyManifest(manifest()).tiles.length,3);
 const duplicate=manifest();duplicate.tiles[1].id='0';assert.throws(()=>parseLibertyManifest(duplicate));
 const bad=manifest();bad.tiles[0].bounds.min[0]=Infinity;assert.throws(()=>parseLibertyManifest(bad));
 const spawn=manifest();spawn.spawn.tileId='missing';assert.throws(()=>parseLibertyManifest(spawn),/spawn tile/);spawn.spawn.tileId='1';assert.equal(parseLibertyManifest(spawn).spawn.tileId,'1');
 assert.throws(()=>libertyAssetURL('javascript:alert(1)','https://example.com/map/manifest.json'));
 assert.equal(libertyAssetURL('tiles/a.glb','https://example.com/map/manifest.json'),'https://example.com/map/tiles/a.glb');
});

test('real detail geometry replaces its matching coarse tile and LRU unload restores it before disposing GPU resources',async()=>{
 const roots=new Map<string,THREE.Object3D>(),scene=new THREE.Scene();let disposed=0;
 const renderer=new LibertyMapRenderer(scene,{maxLoadedTiles:1,detailDistance:200,unloadDistance:300,retainMilliseconds:0,loadAsset:async url=>{
  const root=url.endsWith('overview.glb')?overview(3):tile(Number(url.match(/(\d+)\.glb/)![1])*1000);roots.set(url,root);root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.addEventListener('dispose',()=>disposed++);});return root;
 }});
 await renderer.load(manifest(),'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});
 const coarse=roots.get('https://example.com/map/overview.glb')!;assert.equal(coarse.getObjectByName('tile:0')!.visible,false);assert.equal(coarse.getObjectByName('tile:1')!.visible,true);
 renderer.update(cameraAt(1000),100000);await renderer.whenIdle();
 assert.equal(renderer.stats.loadedTiles,1);assert.equal(coarse.getObjectByName('tile:0')!.visible,true);assert.equal(coarse.getObjectByName('tile:1')!.visible,false);assert.equal(disposed,2,'old detail geometry is released, not just hidden');
 renderer.dispose();assert.equal(scene.children.length,0);assert.equal(disposed,7);
});

test('only two tile downloads run concurrently and disposing cancels late completions without attaching leaked geometry',async()=>{
 let inflight=0,peak=0,disposed=0;const resolve:Array<()=>void>=[];
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxConcurrent:2,detailDistance:4000,maxLoadedTiles:5,loadAsset:async url=>{
  inflight++;peak=Math.max(peak,inflight);await new Promise<void>(r=>resolve.push(r));inflight--;
  const root=tile(Number(url.match(/(\d+)\.glb/)![1])*1000);root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.addEventListener('dispose',()=>disposed++);});return root;
 }});
 await renderer.load(manifest(4,false),'https://example.com/map/manifest.json');const camera=cameraAt(1000);camera.position.set(1000,1000,2000);camera.lookAt(1000,0,0);renderer.update(camera,1000);
 assert.equal(inflight,2);renderer.dispose();for(const r of resolve)r();await renderer.whenIdle();
 assert.equal(peak,2);assert.equal(renderer.stats.loadedTiles,0);assert.equal(renderer.root.children.length,0);assert.equal(disposed,4);
});

test('imported collision heights follow actual triangles and horizontal walls, with no imaginary ground outside loaded tiles',async()=>{
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{loadAsset:async()=>tile(0)});
 await renderer.load(manifest(1,false),'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});
 assert.ok(Math.abs(renderer.groundHeight(0,0,2)!)<1e-6);assert.equal(renderer.groundHeight(100,0,2),null);
 assert.equal(renderer.segmentBlocked({x:0,y:1,z:0},{x:20,y:1,z:0}),true);
 assert.equal(renderer.segmentBlocked({x:0,y:1,z:0},{x:0,y:1,z:20}),false);
 assert.ok(Math.abs(renderer.groundHeight(12,0,20)!-8)<1e-6,'the roof is a real support surface at its own elevation');renderer.dispose();
});

test('shared external textures remain alive while another loaded tile still owns them and are disposed exactly once',async()=>{
 let textureDisposals=0,imageCloses=0,duplicateCloses=0;const image={width:32,height:32,close(){imageCloses++;}},shared=new THREE.Texture(image);shared.userData.libertyTextureURL='https://example.com/maps/common.webp';shared.addEventListener('dispose',()=>textureDisposals++);
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxLoadedTiles:2,loadAsset:async url=>{
  const n=Number(url.match(/(\d+)\.glb/)![1]);if(n===0)return tile(0,shared);
  const duplicate=new THREE.Texture({width:32,height:32,close(){duplicateCloses++;}});duplicate.userData.libertyTextureURL=shared.userData.libertyTextureURL;return tile(1000,duplicate);
 }});
 await renderer.load(manifest(2,false),'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});await renderer.prime({x:1000,y:2,z:0});
 assert.equal(renderer.stats.loadedTiles,2);assert.equal(textureDisposals,0);assert.equal(duplicateCloses,1);
 renderer.dispose();assert.equal(textureDisposals,1);assert.equal(imageCloses,1);
});

test('a failed tile leaves its coarse geometry visible and retries with backoff instead of a fetch loop',async()=>{
 let detailLoads=0;const coarse=overview(1),renderer=new LibertyMapRenderer(new THREE.Scene(),{loadAsset:async url=>{if(url.endsWith('overview.glb'))return coarse;detailLoads++;throw Error('network unavailable');}});
 await renderer.load(manifest(1),'https://example.com/map/manifest.json');const camera=cameraAt(0);
 renderer.update(camera,1000);await renderer.whenIdle();assert.equal(detailLoads,1);assert.equal(coarse.getObjectByName('tile:0')!.visible,true);
 renderer.update(camera,2000);await renderer.whenIdle();assert.equal(detailLoads,1);
 renderer.update(camera,7000);await renderer.whenIdle();assert.equal(detailLoads,2);renderer.dispose();
});

test('a tile exceeding its decoded GPU budget is released and cannot replace the coarse world',async()=>{
 const coarse=overview(1);let disposed=0;
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxResidentBytes:20000,loadAsset:async url=>{if(url.endsWith('overview.glb'))return coarse;const root=tile(0);const huge=new THREE.Texture({width:1024,height:1024});huge.addEventListener('dispose',()=>disposed++);(root.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>).material.map=huge;return root;}});
 await renderer.load(manifest(1),'https://example.com/map/manifest.json');await assert.rejects(renderer.prime({x:0,y:2,z:0}),/graphics budget/);
 assert.equal(renderer.stats.loadedTiles,0);assert.equal(coarse.getObjectByName('tile:0')!.visible,true);assert.equal(disposed,1);renderer.dispose();
});

test('the normal fetch and GLTFLoader path reads a real binary glTF and builds collision indexes from its exported coordinates',async()=>{
 const positions=new Float32Array([-10,0,-10,0,0,10,10,0,-10]),indices=new Uint16Array([0,1,2]),bin=new Uint8Array(44);bin.set(new Uint8Array(positions.buffer));bin.set(new Uint8Array(indices.buffer),36);
 const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'tile:0',mesh:0,extras:{libertyTileId:'0'}}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],buffers:[{byteLength:42}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36,target:34962},{buffer:0,byteOffset:36,byteLength:6,target:34963}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-10,0,-10],max:[10,0,10]},{bufferView:1,componentType:5123,count:3,type:'SCALAR'}]};
 const text=JSON.stringify(json),jsonLength=Math.ceil(text.length/4)*4,glb=new ArrayBuffer(12+8+jsonLength+8+44),view=new DataView(glb),bytes=new Uint8Array(glb);view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,glb.byteLength,true);view.setUint32(12,jsonLength,true);view.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+jsonLength);bytes.set(new TextEncoder().encode(text),20);view.setUint32(20+jsonLength,44,true);view.setUint32(24+jsonLength,0x004e4942,true);bytes.set(bin,28+jsonLength);
 const m=manifest(1,false);m.tiles[0].bytes=glb.byteLength;
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{fetcher:async()=>new Response(glb)});
 await renderer.load(m,'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});
 assert.equal(renderer.ready,true);assert.ok(Math.abs(renderer.groundHeight(0,0,2)!)<1e-6);assert.equal(renderer.stats.triangles,1);renderer.dispose();
});

test('spawn priming prefers its exported road tile and searches beyond four overlapping boxes when the hint is absent',async()=>{
 for(const withHint of [true,false]){
  const m=manifest(6,false),requests:string[]=[];m.spawn.position=[-20,2,0];for(const t of m.tiles)t.bounds=bounds(0);if(withHint)m.spawn.tileId='5';
  const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxLoadedTiles:1,loadAsset:async url=>{const id=url.match(/(\d+)\.glb/)![1];requests.push(id);return tile(id==='5'?0:20);}});
  // The first five boxes overlap spawn, but their geometry does not.
  await renderer.load(m,'https://example.com/map/manifest.json');await renderer.prime({x:-20,y:2,z:0});
  assert.ok(Math.abs(renderer.groundHeight(-20,0,2.5)!)<1e-6);assert.equal(renderer.stats.loadedTiles,1);
  assert.deepEqual(requests,withHint?['5']:['0','1','2','3','4','5']);renderer.dispose();
 }
});

test('spawn activation rejects decoded geometry above the permitted support height',async()=>{
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{loadAsset:async()=>{const root=tile(0);root.position.y=3;return root;}});
 await renderer.load(manifest(1,false),'https://example.com/map/manifest.json');await assert.rejects(renderer.prime({x:0,y:2,z:0}),/no real ground/);renderer.dispose();
});

test('GPU preparation sees configured atlas materials and completes before overview or detail attachment',async()=>{
 const roots:THREE.Object3D[]=[],gates:Array<()=>void>=[];let entered=()=>{};
 const next=()=>new Promise<void>(resolve=>{entered=resolve;});
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{loadAsset:async()=>{const root=tile(0);root.traverse(o=>{if(o instanceof THREE.Mesh)(o.material as THREE.Material).userData.libertyAtlas=true;});return root;},onPrepareAsset:async root=>{
  roots.push(root);assert.equal(root.parent,null);root.traverse(o=>{if(o instanceof THREE.Mesh)assert.equal((o.material as THREE.Material).userData.libertyAtlasConfigured,true);});entered();await new Promise<void>(resolve=>gates.push(resolve));
 }});
 let started=next();const loading=renderer.load(manifest(1),'https://example.com/map/manifest.json');await started;assert.equal(renderer.root.children.length,0);gates.shift()!();await loading;assert.equal(renderer.root.children.length,1);
 started=next();const priming=renderer.prime({x:0,y:2,z:0});await started;assert.equal(renderer.stats.loadedTiles,0);gates.shift()!();await priming;assert.equal(renderer.stats.loadedTiles,1);assert.equal(roots.length,2);renderer.dispose();
});

test('failed GPU preparation releases resources and leaves the coarse world visible',async()=>{
 let calls=0,disposed=0;const coarse=overview(1);
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{loadAsset:async url=>{if(url.endsWith('overview.glb'))return coarse;const root=tile(0);root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.addEventListener('dispose',()=>disposed++);});return root;},onPrepareAsset:async()=>{if(++calls===2)throw Error('shader preparation failed');}});
 await renderer.load(manifest(1),'https://example.com/map/manifest.json');await assert.rejects(renderer.prime({x:0,y:2,z:0}),/spawn surface/);
 assert.equal(renderer.stats.loadedTiles,0);assert.equal(renderer.stats.failedTiles,1);assert.equal(disposed,2);assert.equal(coarse.getObjectByName('tile:0')!.visible,true);renderer.dispose();
});

test('overlapping broad boxes do not pin stale geometry when a one-tile budget moves onto another real floor',async()=>{
 const m=manifest(2,false),requests:string[]=[];for(const entry of m.tiles)entry.bounds={min:[-200,-2,-100],max:[200,40,100]};
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{mobile:true,maxLoadedTiles:1,loadAsset:async url=>{const id=url.match(/(\d+)\.glb/)![1];requests.push(id);return tile(Number(id)*60);}});
 await renderer.load(m,'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});
 const camera=cameraAt(60);camera.position.set(60,2,0);camera.lookAt(80,2,0);renderer.update(camera,1000);await renderer.whenIdle();
 assert.equal(renderer.stats.loadedTiles,1);assert.deepEqual(requests,['0','1']);assert.ok(Math.abs(renderer.groundHeight(60,0,2)!)<1e-6);assert.equal(renderer.groundHeight(0,0,2),null);renderer.dispose();
});

test('a one-tile border handoff releases old graphics resources while retaining real CPU collision until the observer reaches the next floor',async()=>{
 const m=manifest(2,false);for(const entry of m.tiles)entry.bounds={min:[-200,-2,-100],max:[200,40,100]};
 let finish=()=>{},disposed=0,loads=0;const texture=new THREE.Texture({width:32,height:32});texture.addEventListener('dispose',()=>disposed++);
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{mobile:true,maxLoadedTiles:1,loadAsset:async url=>{loads++;if(url.endsWith('/0.glb'))return tile(0,texture);await new Promise<void>(resolve=>{finish=resolve;});return tile(60);}});
 await renderer.load(m,'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});
 const camera=cameraAt(29);camera.position.set(29,2,0);camera.lookAt(60,2,0);renderer.update(camera,1000);
 assert.equal(loads,2,'the next tile starts before the player hits missing ground');assert.equal(disposed,1,'old atlas is released to make graphics room');assert.equal(renderer.stats.loadedTiles,0);
 assert.ok(Math.abs(renderer.groundHeight(29,0,2)!)<1e-6,'actual old triangles still support the observer while loading');assert.equal(renderer.groundHeight(31,0,2),null,'carry never invents future ground');
 finish();await renderer.whenIdle();assert.equal(renderer.stats.loadedTiles,1);assert.ok(Math.abs(renderer.groundHeight(29,0,2)!)<1e-6);assert.ok(Math.abs(renderer.groundHeight(31,0,2)!)<1e-6);
 renderer.update(camera,2000);await renderer.whenIdle();assert.equal(loads,2,'the same overlapping tiles do not thrash while standing at the border');
 camera.position.x=31;camera.lookAt(60,2,0);renderer.update(camera,3000);assert.ok(Math.abs(renderer.groundHeight(31,0,2)!)<1e-6);assert.equal(renderer.groundHeight(0,0,2),null,'old collision is released once new detail supports the observer');renderer.dispose();
});

test('overlapping boxes with no real floor ahead are probed once per location, and returning to carried ground restores its detail',async()=>{
 const m=manifest(3,false),requests:string[]=[];for(const entry of m.tiles)entry.bounds={min:[-200,-2,-100],max:[1000,40,100]};
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxLoadedTiles:1,loadAsset:async url=>{const id=url.match(/(\d+)\.glb/)![1];requests.push(id);return tile(Number(id)*200);}});
 await renderer.load(m,'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});
 const camera=cameraAt(29);camera.position.set(29,2,0);camera.lookAt(60,2,0);
 for(const now of [1000,2000,3000,4000]){renderer.update(camera,now);await renderer.whenIdle();}
 assert.deepEqual(requests,['0','1','2']);assert.ok(Math.abs(renderer.groundHeight(29,0,2)!)<1e-6);assert.equal(renderer.groundHeight(37,0,2),null);
 camera.position.x=0;camera.lookAt(30,2,0);renderer.update(camera,5000);await renderer.whenIdle();assert.deepEqual(requests,['0','1','2','0']);assert.equal(renderer.stats.loadedTiles,1);renderer.dispose();
});

test('uniform imported world scaling keeps streaming bounds and collision aligned without shrinking player units',async()=>{
 const source=manifest(1,false);source.spawn.position=[0,2,0];source.tiles[0].bounds=bounds(0);const before=JSON.stringify(source);
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{worldScale:.7,lightweightMaterials:true,loadAsset:async()=>tile(0)});
 const scaled=await renderer.load(source,'https://example.com/map/manifest.json');await renderer.prime({x:0,y:1.4,z:0});
 assert.equal(scaled.spawn.position[1],1.4);assert.equal(scaled.tiles[0].bounds.max[0],21);assert.equal(JSON.stringify(source),before);
 assert.ok(Math.abs(renderer.groundHeight(20,0,2)!)<1e-6);assert.equal(renderer.groundHeight(25,0,2),null,'collision ends at the scaled geometry rather than its original extent');
 let lambert=false;renderer.root.traverse(o=>{if(o instanceof THREE.Mesh&&o.material instanceof THREE.MeshLambertMaterial)lambert=true;});assert.equal(lambert,true);renderer.dispose();
});

test('permanent procedural streets retain real ground when all visual tile details are evicted',async()=>{
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{worldScale:.7,loadAsset:async()=>tile(0)});await renderer.load(manifest(1,false),'https://example.com/map/manifest.json');
 const roads=new THREE.Group();const floor=new THREE.Mesh(new THREE.PlaneGeometry(1000,1000).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial());roads.add(floor);
 await renderer.addStaticAsset(roads);assert.ok(Math.abs(renderer.groundHeight(200,0,2)!)<1e-6);assert.equal(renderer.stats.loadedTiles,0);assert.ok(renderer.stats.residentBytes>0);
 let disposed=false;floor.geometry.addEventListener('dispose',()=>disposed=true);renderer.dispose();assert.equal(disposed,true);
});

test('permanent roads do not let broad source boxes pin a stale neighborhood instead of the camera cell',async()=>{
 const m=manifest(2,false),requests:string[]=[];for(const t of m.tiles){t.streamingBounds={...t.bounds};t.bounds={min:[-100,-2,-100],max:[1200,40,100]};}
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxLoadedTiles:1,loadAsset:async url=>{const id=url.match(/(\d+)\.glb/)![1];requests.push(id);return tile(Number(id)*1000);}});
 await renderer.load(m,'https://example.com/map/manifest.json');const road=new THREE.Group();road.add(new THREE.Mesh(new THREE.PlaneGeometry(4000,200).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial()));await renderer.addStaticAsset(road);await renderer.prime({x:0,y:2,z:0});
 renderer.update(cameraAt(1000),1000);await renderer.whenIdle();assert.deepEqual(requests,['0','1']);assert.equal(renderer.stats.loadedTiles,1);assert.equal(renderer.groundHeight(1000,0,2),0);renderer.dispose();
});

test('an underestimated decoded tile is not downloaded and indexed repeatedly when permanent roads leave insufficient memory',async()=>{
 const m=manifest(1,false);m.tiles[0].gpuBytes=1;let requests=0;
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxResidentBytes:70000,loadAsset:async()=>{
  requests++;const root=tile(0),texture=new THREE.Texture({width:128,height:128});texture.generateMipmaps=false;
  (root.children[0] as THREE.Mesh).material=new THREE.MeshBasicMaterial({map:texture});return root;
 }});
 await renderer.load(m,'https://example.com/map/manifest.json');
 const roads=new THREE.Group();roads.add(new THREE.Mesh(new THREE.PlaneGeometry(1000,1000,10,10).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial()));await renderer.addStaticAsset(roads);
 const camera=cameraAt(0);renderer.update(camera,1000);await renderer.whenIdle();assert.equal(requests,1);assert.equal(renderer.stats.loadedTiles,0);
 for(const now of [2000,3000,4000]){renderer.update(camera,now);await renderer.whenIdle();}
 assert.equal(requests,1,'remember actual decoded cost rather than retrying the optimistic manifest estimate every frame');assert.equal(renderer.groundHeight(0,0,2),0);renderer.dispose();
});

test('cartography uses its own validated bounds scaled exactly once',()=>{
 const m=manifest();m.cartography={url:'minimap.webp',bytes:20,bounds:{min:[0,-1,100],max:[2000,40,4000]}};
 const scaled=scaleLibertyManifest(m,.7);assert.deepEqual(scaled.cartography?.bounds,{min:[0,-.7,70],max:[1400,28,2800]});assert.equal(m.cartography.bounds?.max[2],4000);
 m.cartography.bounds!.max[0]=NaN;assert.throws(()=>parseLibertyManifest(m));
});

test('an impossible new tile never evicts a usable cached neighborhood before failing its budget',async()=>{
 const m=manifest(2,false);m.tiles[0].gpuBytes=4000;m.tiles[1].gpuBytes=100000;const renderer=new LibertyMapRenderer(new THREE.Scene(),{maxResidentBytes:80000,maxLoadedTiles:2,detailDistance:200,unloadDistance:1400,retainMilliseconds:100000,loadAsset:async url=>tile(url.endsWith('0.glb')?0:1000)});
 await renderer.load(m,'https://example.com/map/manifest.json');await renderer.prime({x:0,y:2,z:0});renderer.update(cameraAt(1000),1000);await renderer.whenIdle();
 assert.equal(renderer.stats.loadedTiles,1);assert.equal(renderer.groundHeight(0,0,2),0,'unaffordable candidate leaves the previous real floor and facade resident');renderer.dispose();
});

test('complete scenic fallback stays visible before detail, survives failed tiles, and yields only to actual region geometry',async()=>{
 const coarse=overview(3),r=new LibertyMapRenderer(new THREE.Scene(),{visualOnly:true,loadAsset:async url=>{if(url.endsWith('overview.glb'))return coarse;throw Error('offline detail');}});
 await r.load(manifest(),'https://test/manifest.json');assert.equal(r.ready,true);assert.equal(r.stats.loadedTiles,0);for(let i=0;i<3;i++)assert.equal(coarse.getObjectByName('tile:'+i)!.visible,true);
 r.setTileVisibility('1',false);assert.equal(coarse.getObjectByName('tile:1')!.visible,false);r.setTileVisibility('1',true);assert.equal(coarse.getObjectByName('tile:1')!.visible,true);
 r.update(cameraAt(1000),1000);await r.whenIdle();assert.equal(r.hasTile('1'),false);assert.equal(coarse.getObjectByName('tile:1')!.visible,true);assert.equal(r.groundHeight(1000,0,30),null);r.dispose();
});

test('original 3D scenery keeps source textures and topology without fetching or constructing code facades/windows',async()=>{
 const art=tile(0,new THREE.Texture({width:32,height:32})),mesh=art.children[0] as THREE.Mesh;
 const original=mesh.geometry,positions=original.getAttribute('position').array.slice(),texture=(mesh.material as THREE.MeshStandardMaterial).map;
 (mesh.material as THREE.Material).userData.libertyAtlas=true;
 const m=manifest(1,false);m.facadeRecipes={url:'unused-facades.json',bytes:100};m.windowBuildings=[bounds(0)];
 const renderer=new LibertyMapRenderer(new THREE.Scene(),{sourceScenery:true,lightweightMaterials:true,maxResidentBytes:1000000,fetcher:async()=>{throw Error('Original scenery must not fetch facade recipes');},loadAsset:async()=>art});
 await renderer.load(m,'https://test/manifest.json');await renderer.prime({x:0,y:2,z:0});renderer.setNight(1);
 assert.equal(mesh.geometry,original);assert.deepEqual(mesh.geometry.getAttribute('position').array,positions);assert.equal((mesh.material as THREE.MeshLambertMaterial).map,texture);
 assert.equal(mesh.geometry.hasAttribute('libertyWindowEligible'),false);assert.equal(mesh.geometry.hasAttribute('libertyFacadeCode'),false);assert.equal((mesh.material as THREE.Material).userData.libertyWindowsConfigured,undefined);assert.equal(renderer.codeFacadeTriangles,0);assert.equal(renderer.groundHeight(0,0,2),0);renderer.dispose();
});
