import test from'node:test';import assert from'node:assert/strict';import*as THREE from'three';
import{streetSignPosition,LibertyStreetSigns,NYC_STREET_SIGN_STYLE}from'../src/liberty-street-signs.ts';
import type{LibertyStreetDirectory}from'../src/liberty-street-directory.ts';
const junction={id:'actual-source-junction',x:0,y:4,z:0,heading:0,names:['Broadway','West 62 Street'],bounds:{min:[-4,4,-4],max:[4,4,4]},directionVerified:false};
const floor={pavementHeight:(x:number,z:number,maxY:number)=>Math.abs(x)<40&&Math.abs(z)<40&&maxY>=4?4:null,roadHeight:(x:number,z:number,maxY:number)=>Math.abs(x)<=7&&Math.abs(z)<=7&&maxY>=4?4:null};
test('sign posts require a supported sidewalk footprint on the source junction level, outside asphalt',()=>{
 const p=streetSignPosition(junction,floor,1);assert.ok(p);assert.equal(p.y,4);assert.equal(floor.roadHeight(p.x,p.z,p.y+.1),null);
 assert.equal(streetSignPosition(junction,{pavementHeight:()=>null,roadHeight:()=>null},1),null);
 assert.equal(streetSignPosition(junction,{pavementHeight:()=>-20,roadHeight:()=>null},1),null,'an underpass is not support for this bridge sign');
 assert.equal(streetSignPosition(junction,{pavementHeight:()=>4,roadHeight:()=>4},1),null,'a road-only region must not receive a pole');
});
test('NYC style uses green crossed blades and white lettering with one bounded alphabet atlas and no real lights',async()=>{
 const previous=globalThis.document;let canvases=0;
 const c={clearRect(){},fillStyle:'',font:'',textAlign:'',textBaseline:'',save(){},restore(){},translate(){},scale(){},measureText(){return{width:25};},fillText(){}};
 Object.assign(globalThis,{document:{createElement(){canvases++;return{width:0,height:0,getContext(){return c;}};}}});
 const scene=new THREE.Scene(),directory={scale:1,native:{junctions:[junction],links:[]}} as unknown as LibertyStreetDirectory,signs=new LibertyStreetSigns(scene,directory,floor);
 try{await signs.load();assert.equal(canvases,1);assert.equal(signs.stats.ready,true);assert.equal(signs.stats.boards,2);assert.equal(signs.stats.oneWayBoards,0);assert.ok(signs.stats.atlasBytes<3*1048576);assert.equal(NYC_STREET_SIGN_STYLE.green,0x006d48);
  let lights=0,sprites=0;const textures=new Set<THREE.Texture>();signs.root.traverse(o=>{if(o instanceof THREE.Light)lights++;if(o instanceof THREE.Sprite)sprites++;if(o instanceof THREE.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])for(const v of Object.values(m))if(v instanceof THREE.Texture)textures.add(v);});assert.equal(lights,0);assert.equal(sprites,0);assert.equal(textures.size,1);
 }finally{signs.dispose();assert.equal(scene.children.length,0);if(previous===undefined)delete(globalThis as any).document;else globalThis.document=previous;}
});
