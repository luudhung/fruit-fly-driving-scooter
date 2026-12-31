import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';
import{validateLibertyIndoorAddress,libertySourceBuildings}from'../worker/liberty-place-evidence.mjs';
import{createLibertyResidentGeography}from'../worker/liberty-resident-geography.mjs';
import{libertyPublicPlacePurpose}from'../tools/liberty-place-purpose.mjs';
const catalog=JSON.parse(fs.readFileSync(new URL('../validation/liberty-integration/source-catalog/locations.json',import.meta.url))),bodies=new Map(libertySourceBuildings(catalog,[]).map(b=>[b.id,b]));
test('every admitted indoor address has its own physical source building and approved exterior point',()=>{
 const admitted=catalog.locations.filter(l=>l.purpose!=='park'&&!l.outdoors&&l.residentVisitEligible!==false);assert.ok(admitted.length>=230);assert.equal(catalog.sourceIndoorAddresses.version,1);
 for(const site of admitted){assert.doesNotThrow(()=>validateLibertyIndoorAddress(site,bodies));assert.equal(site.sourceBodyEvidence.facadeSha256,catalog.sourceIndoorAddresses.sourceFacadeSha256);}
 for(const purpose of['housing','food','shopping','work','education','health'])assert.ok(admitted.some(s=>s.purpose===purpose));
});
test('the former park-leaf home and commerce cannot accept residents; its actual outdoor park is retained',()=>{
 for(const purpose of['housing','food','shopping']){const row=catalog.locations.find(l=>l.id==='LC:og_bs3park_leaves.model.001:'+purpose);assert.equal(row.residentVisitEligible,false);assert.equal(row.residentAccessStatus,'awaiting-source-body-and-certified-frontage');}
 const park=catalog.locations.find(l=>l.id==='LC:og_bs3park_leaves.model.001:park');assert.notEqual(park.residentVisitEligible,false);
 assert.equal(bodies.has('og_bs3park_leaves.model.001'),false);
});
test('native registration rejects unproved generic indoor sites before checking route availability',()=>{
 const original=catalog.locations.find(s=>s.purpose==='housing'&&s.residentVisitEligible!==false&&!s.namedPlaces),nav={anchors:()=>[],route:()=>[]};
 for(const edit of[l=>delete l.sourceBodyEvidence,l=>l.physicalBuildingId='tree-leaf',l=>l.z+=.01,l=>l.sourceBodyEvidence.outside=-1,l=>l.sourceBodyEvidence.facadeSha256='f'.repeat(64)]){const copy=structuredClone(catalog),s=structuredClone(original);edit(s);copy.locations=[s];assert.throws(()=>createLibertyResidentGeography({catalog:copy,navigation:nav,revision:'1234567890abcdef'}),/indoor|frontage/);}
});
test('medical names supply an explicit function missing from the websites broad public tags, and historical names stay unassigned',()=>{
 for(const name of['Schottler Medical Center','Drugs/Medical and Dental Center']){assert.ok(libertyPublicPlacePurpose({name,tags:[]}).purposes.includes('health'));const site=catalog.locations.find(l=>l.purpose==='health'&&l.namedPlaces?.some(n=>n.name===name));assert.ok(site&&site.residentVisitEligible!==false);assert.doesNotThrow(()=>validateLibertyIndoorAddress(site,bodies));}
 assert.equal(libertyPublicPlacePurpose({name:'Old Hospital',tags:[]}).purposes.includes('health'),false);
});
test('additional residential addresses use certified tenements and brownstones, never a garage or police station',()=>{
 const ids=catalog.sourceIndoorAddresses.summary.addedSourceResidentialAddresses;assert.ok(ids.length>=3);for(const id of ids){const s=catalog.locations.find(l=>l.id===id);assert.equal(s.purpose,'housing');if(s.residentialDesign){assert.ok(s.residentialDesign.sourceHeightMetres>=9);assert.ok(s.residentialDesign.windowMaterials.length);assert.ok(s.residentialDesign.existingGroundFloorPurposes.some(p=>['food','shopping'].includes(p)));assert.match(s.residentialDesign.scope,/not published GTA/);}else assert.match(s.physicalBuildingId,/(?:tenement|tenn|tment|tudor|apartment|_apt|brstone|brown)/i);assert.doesNotThrow(()=>validateLibertyIndoorAddress(s,bodies));}
});
test('an exact name corroborated by GTA Today supplies food/shop function while closed historical venues stay inactive',()=>{
 assert.ok(libertyPublicPlacePurpose({name:"Cluckin' Bell",tags:[]},{corroboratingCategories:['food']}).purposes.includes('food'));
 assert.equal(libertyPublicPlacePurpose({name:'Closed Diner',tags:['closed']},{corroboratingCategories:['food']}).active,false);
 for(const name of['60 Diner',"Cluckin' Bell",'Laundromat']){const site=catalog.locations.find(s=>s.namedPlaces?.some(n=>n.name===name));assert.ok(site);assert.ok(site.namedPlaces.find(n=>n.name===name).corroboration.length);validateLibertyIndoorAddress(site,bodies);}
 for(const site of catalog.locations.filter(s=>s.residentVisitEligible!==false&&!s.namedPlaces&&s.previousPurposeEvidence==='public-poi-spatial-association')){assert.ok(site.unverifiedPublicName);assert.ok(site.name.startsWith('Liberty '));}
});

test('residential body aliases do not multiply capacity and obvious nonresidential bodies cannot become generic homes',()=>{
 const homes=catalog.locations.filter(s=>s.purpose==='housing'&&s.residentVisitEligible!==false);assert.equal(new Set(homes.map(s=>s.physicalBuildingId)).size,homes.length);
 for(const s of homes)if(!s.namedPlaces)assert.doesNotMatch(s.physicalBuildingId,/(?:funeral|hosp|lcpd|pstation|church|cemet|garage|grge|warealtype)/i);
 assert.equal(catalog.locations.find(s=>s.id==='LC:bs_orangrd_bkn.model.001:housing').residentVisitEligible,false);
});
