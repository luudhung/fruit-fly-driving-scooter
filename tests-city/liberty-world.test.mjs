import test from 'node:test';import assert from 'node:assert/strict';
import {createLibertyNavigation,libertyGraphFromSurfaces,planLibertyResidentPlacement} from '../worker/liberty-world.mjs';
const node=(id,x,y,z,modes=['walk','car'])=>({id,x,y,z,modes});
const square=(x,y,z,kind='road')=>[{a:[x,y,z],b:[x+10,y,z],c:[x,y,z+10],kind},{a:[x+10,y,z],b:[x+10,y,z+10],c:[x,y,z+10],kind}];

test('imported diagonal streets route using actual connected geometry and retain bridge elevations',()=>{
 const graph={nodes:[node('A',0,0,0),node('B',10,0,10),node('C',20,5,10),node('D',30,5,20)],edges:[{from:'A',to:'B'},{from:'B',to:'C'},{from:'C',to:'D'}]},nav=createLibertyNavigation(graph,{anchorDistance:2,clearSegment:()=>true});
 const route=nav.route({x:0,y:0,z:0},{x:30,y:5,z:20},'car');assert.equal(route.length,4);assert.deepEqual(route.map(p=>[p.x,p.y,p.z]),[[0,0,0],[10,0,10],[20,5,10],[30,5,20]]);
 route[1].x=999;assert.equal(nav.route({x:0,y:0,z:0},{x:30,y:5,z:20},'car')[1].x,10,'route caches never share mutable resident waypoints');
});

test('crossing roads above each other are disconnected until an actual ramp edge joins them',()=>{
 const source={triangles:[...square(0,0,0),...square(0,12,0)]},graph=libertyGraphFromSurfaces(source),nav=createLibertyNavigation(graph,{anchorDistance:5,levelTolerance:2});
 assert.equal(graph.edges.length,2);assert.equal(nav.route({x:3,y:0,z:3},{x:7,y:12,z:7},'car').length,0);
 graph.edges.push({from:graph.nodes[1].id,to:graph.nodes[2].id});const connected=createLibertyNavigation(graph,{anchorDistance:5,levelTolerance:2});assert.ok(connected.route({x:3,y:0,z:3},{x:7,y:12,z:7},'car').length);
});

test('shared surface-edge routes pass through the real portal and pedestrian-only links reject cars',()=>{
 const graph=libertyGraphFromSurfaces({triangles:square(0,0,0,'walk')}),nav=createLibertyNavigation(graph,{anchorDistance:4});
 const p=nav.route({x:3,y:0,z:3},{x:7,y:0,z:7});assert.ok(p.some(q=>q.x===5&&q.z===5));assert.equal(nav.route({x:3,y:0,z:3},{x:7,y:0,z:7},'car').length,0);
 const directed=createLibertyNavigation({nodes:[node('A',0,0,0),node('B',10,0,0)],edges:[{from:'A',to:'B',oneWay:true}]},{anchorDistance:1});assert.ok(directed.route({x:0,y:0,z:0},{x:10,y:0,z:0},'car').length);assert.equal(directed.route({x:10,y:0,z:0},{x:0,y:0,z:0},'car').length,0);
});

test('unreachable shorelines and malformed navigation fail closed without inventing a route',()=>{
 const nav=createLibertyNavigation({nodes:[node('island',0,0,0),node('mainland',100,0,100)],edges:[]},{anchorDistance:3});assert.equal(nav.route({x:0,z:0},{x:100,z:100}).length,0);assert.equal(nav.nearest({x:50,z:50}),null);
 assert.throws(()=>createLibertyNavigation({nodes:[node('A',0,0,0),node('A',1,0,0)],edges:[]}),/node/);assert.throws(()=>createLibertyNavigation({nodes:[node('A',0,0,0)],edges:[{from:'A',to:'missing'}]}),/edge/);
});

test('resident placement requires explicit facility anchors and preserves private state byte-for-byte',()=>{
 const state={flies:[{id:'A',alive:true,housingUnitId:'APT-A',currentLocationId:'CAFE',money:523,brain:{id:'BRAIN-A',memory:{episodes:['life']}}},{id:'B',alive:true,homeId:'UNKNOWN',money:72,brain:{id:'BRAIN-B'}},{id:'DEAD',alive:false}]},original=JSON.stringify(state);
 const plan=planLibertyResidentPlacement(state,[{id:'APT-A',x:200,y:2,z:300},{id:'CAFE',x:220,y:2,z:340}]);assert.equal(plan.ready,false);assert.deepEqual(plan.unmapped,['B']);assert.deepEqual(plan.placements[0],{id:'A',brainId:'BRAIN-A',position:{x:220,y:2.9,z:340},home:{id:'APT-A',x:200,y:2,z:300}});assert.equal(JSON.stringify(state),original);
});


test('access legs and cached routes are rejected when imported collision geometry blocks them',()=>{
 let blocked=false;const nav=createLibertyNavigation({nodes:[node('A',0,0,0),node('B',10,0,0)],edges:[{from:'A',to:'B'}]},{anchorDistance:3,clearSegment:()=>!blocked});
 assert.ok(nav.route({x:-1,y:0,z:0},{x:11,y:0,z:0},'car').length);blocked=true;assert.equal(nav.route({x:-1,y:0,z:0},{x:11,y:0,z:0},'car').length,0,'cached topology cannot ignore an unloaded tile, wall or road closure');
});

test('walkers choose the sidewalk over a shorter carriageway and cannot enter a motorway',()=>{
 const graph={nodes:[node('A',0,0,0,['walk']),node('B',30,0,0,['walk']),node('S1',0,0,5,['walk']),node('S2',30,0,5,['walk']),node('R1',1,0,0),node('R2',29,0,0),node('H1',0,0,-1,['car']),node('H2',30,0,-1,['car'])],edges:[{from:'A',to:'S1'},{from:'S1',to:'S2'},{from:'S2',to:'B'},{from:'A',to:'R1'},{from:'R1',to:'R2'},{from:'R2',to:'B'},{from:'H1',to:'H2'}]};
 const nav=createLibertyNavigation(graph,{anchorDistance:1});const p=nav.route(graph.nodes[0],graph.nodes[1]);assert.ok(p.some(n=>n.z===5));assert.ok(!p.some(n=>n.z===-1));assert.equal(nav.nearest({x:15,y:0,z:-1},'walk'),null);assert.ok(nav.route(graph.nodes[6],graph.nodes[7],'car').length);
});

test('a map tap can snap to a nearby road without widening normal trip anchors or changing bridge grade',()=>{
 const nav=createLibertyNavigation({nodes:[node('road',0,0,0,['car']),node('bridge',0,20,0,['car']),node('walk',0,0,4,['walk'])],edges:[]},{anchorDistance:5});assert.equal(nav.nearest({x:40,z:0},'car'),null);assert.equal(nav.nearest({x:40,z:0},'car',60)?.id,'bridge');assert.equal(nav.nearest({x:40,y:0,z:0},'car',60)?.id,'road');assert.equal(nav.nearest({x:40,z:0},'walk',60)?.id,'walk');assert.equal(nav.route({x:40,y:0,z:0},{x:0,y:0,z:0},'car').length,0);
});

test('an isolated nearest source sliver cannot hide a reachable second anchor on either end',()=>{
 const graph={nodes:[node('sliver-a',0,0,0),node('road-a',1,0,0),node('road-b',99,0,0),node('sliver-b',100,0,0)],edges:[{from:'road-a',to:'road-b'}]},nav=createLibertyNavigation(graph,{anchorDistance:2,clearSegment:()=>true});
 const route=nav.route({x:0,y:0,z:0},{x:100,y:0,z:0},'car');assert.deepEqual(route.map(p=>p.x),[0,1,99,100]);assert.equal(nav.stats().edges,1);assert.equal(nav.stats().components.car,3);
});
test('alternative anchors never bypass a wall, water, another grade or one-way restriction',()=>{
 const graph={nodes:[node('sliver',0,0,0),node('road',1,0,0),node('end',100,0,0),node('upper',1,12,0)],edges:[{from:'road',to:'end',oneWay:true}]};
 const wall=createLibertyNavigation(graph,{anchorDistance:2,clearSegment:(a,b)=>!(a.x===0&&b.x===1)});assert.equal(wall.route({x:0,y:0,z:0},{x:100,y:0,z:0},'car').length,0);
 const nav=createLibertyNavigation(graph,{anchorDistance:2,levelTolerance:2});assert.equal(nav.route({x:1,y:12,z:0},{x:100,y:0,z:0},'car').length,0);assert.equal(nav.route({x:100,y:0,z:0},{x:0,y:0,z:0},'car').length,0);
});
test('cached anchor topology still respects a newly blocked access leg and may use a verified alternative',()=>{
 let blocked=false;const graph={nodes:[node('a',0,0,0),node('alt',1,0,1),node('b',100,0,0)],edges:[{from:'a',to:'b'},{from:'alt',to:'b'}]},nav=createLibertyNavigation(graph,{anchorDistance:3,clearSegment:(a,b)=>!(blocked&&a.x===-1&&b.x===0)}),from={x:-1,y:0,z:0},to={x:100,y:0,z:0};
 assert.ok(nav.route(from,to,'car').some(p=>p.x===0));blocked=true;const route=nav.route(from,to,'car');assert.ok(route.some(p=>p.x===1&&p.z===1));assert.ok(!route.some(p=>p.x===0));
});
