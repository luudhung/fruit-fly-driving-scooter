import test from'node:test';import assert from'node:assert/strict';
import{readNuxtReferenceData}from'../tools/liberty-reference-data.mjs';
import{libertyPublicPlacePurpose,matchLibertyPlaceBody}from'../tools/liberty-place-purpose.mjs';
import{classifyLibertySourceBody}from'../tools/liberty-building-source-policy.mjs';
test('public payload reader decodes literals but never executes website code',()=>{
 const d=readNuxtReferenceData('<script>window.__NUXT__=(function(a){return {data:[{name:a,x:-3,missing:void 0}]}}("shop"))</script>');assert.equal(d.data[0].name,'shop');assert.equal(d.data[0].x,-3);
 for(const expression of['fetch("https://example.com")','(function(){return process.exit()})()','({__proto__:{injected:true}})','new Date()'])assert.throws(()=>readNuxtReferenceData('<script>window.__NUXT__='+expression+'</script>'));
});
test('retail, mixed uses and closed/historical labels retain the websites meaning',()=>{
 assert.deepEqual(libertyPublicPlacePurpose({tags:['retail']}).purposes,['shopping']);assert.deepEqual(libertyPublicPlacePurpose({tags:['restaurant','retail']}).purposes,['food','shopping']);
 assert.equal(libertyPublicPlacePurpose({tags:['closed','retail']}).active,false);assert.equal(libertyPublicPlacePurpose({tags:['renovated','residential']}).active,false);assert.deepEqual(libertyPublicPlacePurpose({tags:[]}).purposes,[]);
});
test('source building match keeps overlapping alternatives unresolved',()=>{
 const b={name:'one',bounds:{min:[0,0,0],max:[10,20,10]}},p={x:5,y:-5},r={offsetX:0,offsetZ:0};assert.equal(matchLibertyPlaceBody(p,[b],r).bodyId,'one');assert.equal(matchLibertyPlaceBody(p,[b,{...b,name:'two'}],r).bodyId,null);assert.equal(matchLibertyPlaceBody({x:99,y:99},[b],r).bodyId,null);
});
test('Bushwick housing is a body while bridge lighting and gutter-only groups stay excluded',()=>{
 const base={bounds:{min:[0,0,0],max:[10,20,10]},materials:[{name:'brick_wall',verticalArea:200,area:200,upperUpArea:0},{name:'roof',verticalArea:0,area:90,upperUpArea:90}]};
 assert.equal(classifyLibertySourceBody({...base,name:'bkn_bush_projab.model.001'}).kind,'body');assert.equal(classifyLibertySourceBody({...base,name:'bbrijcablit1_ks_04.model.001'}).kind,'infrastructure');assert.equal(classifyLibertySourceBody({...base,name:'guttering',materials:[{name:'night_emissive',verticalArea:200,area:200,upperUpArea:0}]}).kind,'fragment-or-review');
});
test('opaque facade slices retain exact outward normals and reject remote walls',async()=>{
 const{libertySourceFacade}=await import('../tools/liberty-source-facade.mjs'),body={facades:[Float32Array.from([0,0,0,0,3,0,0,0,2])]};
 const hit=libertySourceFacade({x:1,y:0,z:.5},body);assert.equal(hit.distance,1);assert.equal(hit.outside,1);assert.deepEqual(hit.normal,{x:1,z:0});assert.equal(libertySourceFacade({x:-1,y:0,z:.5},body).outside,-1);assert.equal(libertySourceFacade({x:4,y:0,z:.5},body),null);
});
