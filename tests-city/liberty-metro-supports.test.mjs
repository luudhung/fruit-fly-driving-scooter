import test from 'node:test';import assert from 'node:assert/strict';
import {createMetroSupportLayout} from '../tools/liberty-metro-support-layout.mjs';
const line={id:'L5',name:'Jersey',color:1,segments:[{from:'A',to:'B',points:[{x:0,y:32,z:0},{x:0,y:32,z:240}]}]};
test('metro supports and street lifts stay on sidewalks outside the carriageway',()=>{
 const floors={surfaces:(x,z)=>[{x,y:0,z,road:Math.abs(x)<6}],intersectsRoad:b=>b.min.x<6&&b.max.x>-6&&b.min.y<.05};
 const stations=[{id:'A',x:0,y:0,z:0},{id:'B',x:0,y:0,z:240}],layout=createMetroSupportLayout([line],stations,floors,{intersects:()=>false});
 assert.ok(layout.supports.length>2);for(const s of layout.supports)for(const p of s.feet)assert.ok(Math.abs(p.x)>=6.45);
 for(const s of stations){assert.ok(Math.abs(s.x)>=6.9);assert.equal(s.landings.length,1);assert.equal(s.landings[0].lineId,'L5');}
});
test('unsafe column slots are omitted instead of placing posts in a road',()=>{
 const floors={surfaces:(x,z)=>[{x,y:0,z,road:true}],intersectsRoad:()=>true};
 // No stations: test unsupported viaduct spans separately from mandatory access.
 const result=createMetroSupportLayout([line],[],floors,{intersects:()=>false});assert.equal(result.supports.length,0);assert.ok(result.omitted>0);
});
