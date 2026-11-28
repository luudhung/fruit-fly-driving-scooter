import test from 'node:test';import assert from 'node:assert/strict';import{registerHooks}from'node:module';
// Instrument the real private search boundary only in this isolated test import.
// The production module gains no counters, test exports or diagnostics API.
const target=new URL('../worker/city-map.mjs?failed-route-cache-audit',import.meta.url).href;
const hook=registerHooks({load(url,context,next){const result=next(url,context);if(url!==target)return result;
 let source=typeof result.source==='string'?result.source:new TextDecoder().decode(result.source);
 source=source.replace('class Heap {','let testRouteSearches=0;\nclass Heap {').replace('if(!path){\n  const dist=', 'if(!path){testRouteSearches++;\n  const dist=');
 source+='\nexport const testRouteCache=()=>({searches:testRouteSearches,size:routeCache.size,failures:[...routeCache.values()].filter(p=>p===null).length});\n';return{...result,source};}});
const map=await import(target);hook.deregister();

const center={x:-25,z:-180},dest={x:-48,z:-210};
const walls=[{x:-41,z:-180,w:4,d:36},{x:-9,z:-180,w:4,d:36},{x:-25,z:-196,w:36,d:4},{x:-25,z:-164,w:36,d:4}].map((r,i)=>({...r,id:'CIVIC-ROUTE-WALL-'+i,h:8,stage:'operational'}));

test('disconnected walks are searched once, cached for repeated guests, then reopened after obstacle removal',()=>{
 try{
  map.applyUrbanGeometry({buildings:walls});assert.equal(map.blocked(center),false);assert.equal(map.blocked(dest),false);
  const before=map.testRouteCache();assert.deepEqual(map.pedestrianRoute(center,dest),[]);const failed=map.testRouteCache();assert.equal(failed.searches,before.searches+1);assert.equal(failed.failures,1);
  for(let i=0;i<100;i++)assert.deepEqual(map.pedestrianRoute({...center},{...dest}),[]);
  assert.equal(map.testRouteCache().searches,failed.searches,'repeated guests cannot repeat the failed full A* traversal');
  map.applyUrbanGeometry({buildings:walls.slice(1)});assert.equal(map.testRouteCache().size,0,'the existing navigation revision invalidates both successful and failed paths');
  const reopened=map.pedestrianRoute(center,dest);assert.ok(reopened.length>1);assert.equal(map.testRouteCache().searches,failed.searches+1);
  assert.ok(reopened.every((p,i)=>!i||map.clearSegment(reopened[i-1],p)),'a cached failure is never mistaken for a direct walk through a wall');
 }finally{map.applyUrbanGeometry();}
});

test('failed-route entries share the bounded walking cache instead of growing with every historical visitor',()=>{
 try{
  map.applyUrbanGeometry({buildings:walls});
  let attempted=0;
  for(let ix=0;ix<45;ix++)for(let iz=0;iz<35;iz++){
   const point={x:-100+ix*2,z:-220+iz*2};if(map.blocked(point))continue;
   const p=map.pedestrianRoute(center,point);if(!p.length)attempted++;
  }
  assert.ok(attempted>100);assert.ok(map.testRouteCache().size<=1200);
 }finally{map.applyUrbanGeometry();}
});
