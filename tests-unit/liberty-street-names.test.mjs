import test from'node:test';import assert from'node:assert/strict';
import{createLibertyStreetNames,shortStreetName}from'../worker/liberty-street-names.mjs';
import{libertyStreetNameData as data}from'../worker/liberty-street-name-data.mjs';
test('the naming plan is deterministic across all five source districts and preserves its read-only reference data',()=>{
 const before=JSON.stringify(data),names=createLibertyStreetNames(data);
 for(const p of[{x:0,y:15,z:900},{x:1100,y:15,z:900},{x:2100,y:15,z:200},{x:2600,y:15,z:1000},{x:2400,y:15,z:2000}]){
  for(const heading of[0,Math.PI/2,Math.PI,3*Math.PI/2]){const a=names.at(p,heading),b=names.at(p,heading);assert.ok(a?.name);assert.deepEqual(a,b);assert.equal(names.base(p,heading).name,names.base(p,heading+Math.PI).name);}
 }
 assert.equal(JSON.stringify(data),before);assert.match(data.provenance.method,/naming-plan/);assert.ok(data.junctions.length>400);assert.ok(data.links.filter(l=>l.kind==='access').length>20);
 assert.ok(data.links.every(l=>l.directionVerified===false));assert.ok(data.junctions.every(l=>l.directionVerified===false));
});
test('bridge/highway names are tied to elevation rather than leaking onto an unrelated road below',()=>{
 const custom={...data,links:[{id:'upper',name:'Manhattan Bridge',district:'algonquin',kind:'bridge',sourceObjects:['source-deck'],directionVerified:false,bounds:{min:[1000,35,1000],max:[1100,42,1100]}}]};
 const n=createLibertyStreetNames(custom);assert.equal(n.at({x:1050,y:38,z:1050}).name,'Manhattan Bridge');assert.equal(n.at({x:1050,y:12,z:1050}).kind,'street');assert.equal(n.at({x:1050,y:100,z:1050}).kind,'street');
 assert.equal(n.at({x:NaN,y:0,z:0}),null);
});
test('street blades use NYC-style compact spelling without inventing one-way or exit directions',()=>{
 assert.equal(shortStreetName('West 62 Street'),'W 62 St');assert.equal(shortStreetName('Broadway'),'Broadway');assert.equal(shortStreetName('West Street'),'West St');assert.equal(shortStreetName('West End Avenue'),'West End Ave');assert.equal(shortStreetName('Franklin D. Roosevelt Drive'),'FDR Dr');assert.equal(shortStreetName('Van Wyck Expressway'),'Van Wyck Expy');
});

test('every displayed base street spelling has a matching borough-specific public reference, including directional Manhattan names',async()=>{
 const fs=await import('node:fs/promises'),nyc=JSON.parse(await fs.readFile(new URL('../validation/liberty-integration/nyc-street-signs/references/nyc-street-names.json',import.meta.url))),nj=JSON.parse(await fs.readFile(new URL('../validation/liberty-integration/nyc-street-signs/references/nj-street-names.json',import.meta.url)));
 const key=s=>s.toLowerCase().replace(/[.\s]+/g,''),known=new Set(nyc.names.map(r=>key(r.Borough+'|'+r.Street_NM.trim())));for(const name of nj.names)known.add(key('New Jersey|'+name));
 for(const profile of Object.values(data.profiles))for(const row of[...profile.northSouth,...profile.eastWest])for(const name of row.eastName?[row.eastName,row.westName]:[row.name])assert.ok(known.has(key(profile.referenceBorough+'|'+name)),profile.referenceBorough+' / '+name);
});
