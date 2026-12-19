import test from'node:test';import assert from'node:assert/strict';import{buildLibertyRoutingTables}from'../worker/liberty-routing-tables.mjs';import{libertyResidentComponents}from'../tools/liberty-resident-components.mjs';
test('certified small residential neighbourhoods qualify without admitting unsupported doors',()=>{
 const nodes=['H','F','S','OTHER'].map((id,i)=>({id,x:i*3,y:0,z:0,modes:['walk']})),tables=buildLibertyRoutingTables({nodes,edges:[{from:'H',to:'F'},{from:'F',to:'S'}]}),catalog={locations:nodes.map((n,i)=>({...n,purpose:['housing','food','shopping','housing'][i]}))},access={version:1,coordinateSpace:'native-y-up',fingerprints:Object.fromEntries(['navigation','roads','bvh','mask'].map(k=>[k,'0'.repeat(64)])),rows:nodes.map(n=>({mode:'walk',from:n,allowed:[n.id]}))};
 const good=libertyResidentComponents(tables,catalog,access);assert.equal(good.size,1);assert.ok(good.has(tables.components.walk[0]));assert.equal(good.has(tables.components.walk[3]),false);
 access.rows[2].allowed=[];assert.equal(libertyResidentComponents(tables,catalog,access).size,0,'a merely nearby shopping door is insufficient');
});
