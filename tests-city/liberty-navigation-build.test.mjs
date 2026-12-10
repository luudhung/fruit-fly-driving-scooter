import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {compactLibertySurfaces,attachLibertyEntrances,buildLibertyNavigation,contractLibertyCorridors,packLibertyGraph,groupLibertyBuildings} from '../tools/build-liberty-navigation.mjs';
import {createLibertyNavigation} from '../worker/liberty-world.mjs';
const square=(x,y,z,size=10,kind='road')=>[{a:[x,y,z],b:[x+size,y,z],c:[x,y,z+size],kind},{a:[x+size,y,z],b:[x+size,y,z+size],c:[x,y,z+size],kind}];
const facility=(id,min,max)=>({id,kind:'building',bounds:{min,max}});

test('offline cells preserve grade separation and join a real subdivided boundary',()=>{
 const source={triangles:[...square(0,0,0),...square(10,0,0,5),...square(10,0,5,5),...square(0,12,0)]};
 const compact=compactLibertySurfaces(source),nav=createLibertyNavigation(compact.graph,{anchorDistance:3,levelTolerance:1});
 assert.ok(compact.stats.merges>0);assert.ok(compact.stats.stitchedPortals>0);
 assert.equal(nav.stats().components.walk,2);assert.ok(nav.route({x:5,y:0,z:5},{x:12.5,y:0,z:2.5}).length);
 assert.equal(nav.route({x:5,y:0,z:5},{x:5,y:12,z:5}).length,0);
 assert.equal(nav.stats().componentRejections,1);assert.ok(nav.stats().searchExpansions>0);
});

test('overlapping surface polygons connect only at matching elevation and never across a gap',()=>{
 const compact=compactLibertySurfaces({triangles:[...square(0,0,0),...square(8,0,8),...square(8,15,8),...square(30,0,0)]});
 assert.equal(compact.stats.overlapPortals,1);const nav=createLibertyNavigation(compact.graph,{anchorDistance:2,levelTolerance:1});
 assert.equal(nav.stats().components.walk,3);assert.ok(nav.route({x:5,y:0,z:5},{x:13,y:0,z:13}).length);
 const before=nav.stats().searchExpansions;assert.equal(nav.route({x:5,y:0,z:5},{x:35,y:0,z:5}).length,0);assert.equal(nav.stats().searchExpansions,before);
});

test('an actual raised curb boundary permits a pedestrian step while cars stay on the road',()=>{
 const compact=compactLibertySurfaces({triangles:[...square(0,0,0),...square(10,.2,0,10,'walk'),...square(20,5,0,10,'walk')]});
 const nav=createLibertyNavigation(compact.graph,{anchorDistance:1,levelTolerance:.5});assert.ok(nav.route({x:5,y:0,z:5},{x:15,y:.2,z:5},'walk').length);assert.equal(nav.route({x:5,y:0,z:5},{x:15,y:.2,z:5},'car').length,0);assert.equal(nav.stats().components.walk,2);
});

test('convex cell merging retains the outside corner of an L-shaped walkable region',()=>{
 const compact=compactLibertySurfaces({triangles:[...square(0,0,0,10,'walk'),...square(10,0,0,10,'walk'),...square(0,0,10,10,'walk')]});
 assert.ok(compact.cells.length>=2,'concave union must not collapse to one cell');
 const nav=createLibertyNavigation(compact.graph,{anchorDistance:6});const route=nav.route({x:15,y:0,z:5},{x:5,y:0,z:15});
 assert.ok(route.length);for(const p of route)assert.ok(!(p.x>10.001&&p.z>10.001),'no waypoint cuts through the missing quadrant');
});

test('building access anchors lie on an adjacent surface outside the footprint; unreachable buildings and props are reported',()=>{
 const source={triangles:square(0,0,0,20,'walk'),facilities:[facility('townhouse_A',[20,0,5],[30,15,15]),facility('hospital_B',[100,0,100],[130,20,140]),facility('tree_prop',[0,0,25],[10,15,35]),facility('shop_bad',[4,0,4],[3,8,8])]};
 const compact=compactLibertySurfaces(source),attached=attachLibertyEntrances(source,compact);
 assert.equal(attached.entrances.length,1);const entrance=attached.entrances[0];assert.equal(entrance.id,'townhouse_A');assert.ok(entrance.x<20||entrance.z<5||entrance.z>15);assert.ok(entrance.x>=0&&entrance.z>=0&&entrance.z<=20);assert.equal(entrance.facade.x,20);assert.notEqual(entrance.x,25);assert.ok(entrance.accessDistance<=12);
 assert.equal(attached.unreachable[0].id,'hospital_B');assert.deepEqual(attached.excludedFacilities.map(f=>f.reason),['non-building-name','invalid-bounds']);
 const nav=createLibertyNavigation(compact.graph,{anchorDistance:1});assert.equal(nav.nearest(entrance).id,entrance.nodeId);assert.ok(nav.route(entrance,{x:10,y:0,z:10}).length);
});

test('polyline edge portals reverse correctly without sharing mutable path arrays',()=>{
 const graph={nodes:[{id:'a',x:0,y:0,z:0},{id:'b',x:10,y:0,z:10}],edges:[{from:'a',to:'b',via:[{x:0,y:0,z:10},{x:5,y:0,z:10}]}]};const nav=createLibertyNavigation(graph,{anchorDistance:1});
 assert.deepEqual(nav.route(graph.nodes[1],graph.nodes[0]).map(p=>[p.x,p.z]),[[10,10],[5,10],[0,10],[0,0]]);
});

test('coded building bodies and upper night facades become aliases; adjacent houses and small props remain distinct',()=>{
 const list=[facility('A17_body',[20,-12,5],[40,30,25]),facility('A17_upper',[20,30,5],[40,55,25]),facility('A17_emissive',[20,8,5],[40,55,25]),facility('A17_window_facade',[20,8,5],[40,55,5.2]),facility('townhouse_B',[41,0,5],[60,20,25]),facility('tree_large',[20,0,30],[40,40,50]),facility('pipewrks_big',[0,0,0],[30,12,30]),facility('small_mystery',[0,0,30],[4,5,34])];
 const grouped=groupLibertyBuildings(list);assert.equal(grouped.groups.length,2);const group=grouped.groups.find(g=>g.aliases.includes('A17_body'));assert.deepEqual(group.aliases,['A17_body','A17_emissive','A17_upper','A17_window_facade']);assert.equal(group.bounds.min[1],-12);assert.equal(group.bounds.max[1],55);assert.equal(grouped.excludedFacilities.length,3);
 const source={triangles:square(0,0,0,20,'walk'),facilities:list},compact=compactLibertySurfaces(source),attached=attachLibertyEntrances(source,compact);assert.ok(attached.entrances.some(e=>e.aliases.includes('A17_body')&&e.y===0),'street elevation is inferred from a facade surface even when bounds extend into a basement');
});

test('corridor contraction preserves bends and does not promote a pedestrian shortcut to a car road',()=>{
 const graph={nodes:[{id:'a',x:0,y:0,z:0},{id:'b',x:10,y:0,z:10,modes:['walk']},{id:'c',x:20,y:0,z:0}],edges:[{from:'a',to:'b'},{from:'b',to:'c'}]};
 assert.equal(contractLibertyCorridors(graph),1);const nav=createLibertyNavigation(graph,{anchorDistance:1});assert.equal(nav.route({x:0,y:0,z:0},{x:20,y:0,z:0},'car').length,0);
 const route=nav.route({x:0,y:0,z:0},{x:20,y:0,z:0},'walk');assert.ok(route.some(p=>p.x===10&&p.z===10));
});

test('packed offline JSON retains polyline routes, modes and disconnected components',()=>{
 const graph={nodes:[{id:'a',x:0,y:0,z:0},{id:'b',x:10,y:0,z:10,modes:['walk']},{id:'island',x:100,y:0,z:100}],edges:[{from:'a',to:'b',via:[{x:0,y:0,z:10},{x:5,y:0,z:10}],modes:['walk']}]},packed=packLibertyGraph(graph),nav=createLibertyNavigation(JSON.parse(JSON.stringify(packed)),{anchorDistance:1});
 assert.deepEqual(nav.route(graph.nodes[0],graph.nodes[1]),createLibertyNavigation(graph,{anchorDistance:1}).route(graph.nodes[0],graph.nodes[1]));assert.equal(nav.route(graph.nodes[0],graph.nodes[1],'car').length,0);assert.equal(nav.stats().components.walk,2);
 packed.edges[0][2].push(1);assert.throws(()=>createLibertyNavigation(packed),/packed Liberty edge/);
 const illegal={...graph,edges:[{from:'a',to:'b',modes:['car']}]};assert.throws(()=>createLibertyNavigation(illegal),/edge modes/,'a car edge cannot silently promote a sidewalk node');
});

test('oversized offline graph leaves the manifest unchanged and writes no navigation asset',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-nav-'));
 try{const original=JSON.stringify({version:1,tiles:[]});await fs.writeFile(path.join(dir,'manifest.json'),original);await fs.writeFile(path.join(dir,'navigation-surfaces.json'),JSON.stringify({triangles:square(0,0,0)}));
  await assert.rejects(buildLibertyNavigation(dir,{maxBytes:10}),/exceeds/);assert.equal(await fs.readFile(path.join(dir,'manifest.json'),'utf8'),original);await assert.rejects(fs.stat(path.join(dir,'navigation.json')),/ENOENT/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});


test('large signs, graveyard ground, retaining walls and ramps are not houses; night facade aliases attach to building bodies',()=>{
 const source=[facility('block_body',[0,0,0],[20,25,20]),facility('block_nl_mh1',[0,5,0],[20,25,20]),...['am_ap_bboard06','bkn_bs7_sigs2','bx_logo','qw_qs1graves4','wii_seawall','stmrys_grnd3','14_plankramp1_mh5','wardfrewyleg_xr'].map((id,i)=>facility(id,[50+i*30,0,0],[70+i*30,25,20]))];
 const result=groupLibertyBuildings(source);assert.equal(result.groups.length,1);assert.deepEqual(result.groups[0].aliases,['block_body','block_nl_mh1']);assert.equal(result.excludedFacilities.length,8);
});
