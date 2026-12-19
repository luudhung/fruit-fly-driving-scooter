import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';
import{libertySourceBuildings,validateLibertyNamedAddress}from'../worker/liberty-place-evidence.mjs';
const catalog=JSON.parse(fs.readFileSync(new URL('../validation/liberty-integration/source-catalog/locations.json',import.meta.url))),bodies=new Map(libertySourceBuildings(catalog,[]).map(b=>[b.id,b]));
test('all named resident addresses retain an exact source body and exterior frontage',()=>{
 const named=catalog.locations.filter(l=>l.namedPlaces);assert.equal(named.length,24);assert.equal(named.reduce((s,l)=>s+l.namedPlaces.length,0),27);assert.equal(new Set(catalog.locations.map(l=>l.id)).size,catalog.locations.length);
 for(const l of named){assert.doesNotThrow(()=>validateLibertyNamedAddress(l,bodies));assert.ok(catalog.sourceVenues.some(v=>v.entranceId===l.entranceId&&v.purpose===l.purpose));}
 const shop=named.find(l=>l.namedPlaces.some(p=>p.name==="Pedro's Mini Market"));assert.equal(shop.purpose,'shopping');assert.equal(shop.physicalBuildingId,'nj01_cornershopy.model.001');
 const shared=named.find(l=>l.namedPlaces.length>1);assert.ok(shared);assert.equal(catalog.locations.filter(l=>l.entranceId===shared.entranceId&&l.purpose===shared.purpose).length,1,'Several web names cannot multiply capacity');
});
test('a moved, inside-wall or unbacked named address is rejected before resident admission',()=>{
 const original=catalog.locations.find(l=>l.namedPlaces);
 for(const edit of[l=>l.x+=.01,l=>l.sourceBodyEvidence.outside=-.1,l=>l.sourceBodyEvidence.wallDistance=10,l=>l.physicalBuildingId='bridge-cable',l=>l.sourceBodyEvidence.geometrySha256='f'.repeat(64),l=>l.namedPlaces[0].source='javascript:alert(1)']){const l=structuredClone(original);edit(l);assert.throws(()=>validateLibertyNamedAddress(l,bodies));}
});
test('perception uses source wall/roof bodies instead of old lighting/trim aliases',()=>{
 assert.equal(bodies.size,1643);assert.ok(bodies.has('bkn_bush_projab.model.001'));assert.equal(bodies.has('bbrijcablit1_ks_04.model.001'),false);
 assert.throws(()=>libertySourceBuildings({sourceBuildings:[...bodies.values(),[...bodies.values()][0]]},[]));
});
