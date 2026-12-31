/** Read-only source-body/frontage audit. Catalogue output is staged; map and
 * canonical resident contracts remain untouched. Unproved indoor sites cannot
 * receive residents merely because a web pin was near a tree/lighting object. */
import fs from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
import{validateLibertyNamedAddress}from'../worker/liberty-place-evidence.mjs';
export function auditLibertyIndoorAddresses(catalog,links,evidence){
 assert.equal(evidence.sourceModified,false);assert.equal(evidence.sourceVerticesMoved,0);assert.equal(links.sourceFacadeSha256,evidence.facadeSha256);assert.equal(catalog.sourceReferences.sourceFacadeSha256,evidence.facadeSha256);
 const bodies=new Map(evidence.objects.filter(b=>b.sourceBody.kind==='body').map(b=>[b.name,b])),frontages=new Map(links.rows.map(r=>[r.id,r])),result=structuredClone(catalog),rows=[];
 // Some source tenement frontages were omitted by the older broad building
 // classification despite a certified walk. Add housing only where the real
 // body's own source name identifies residential architecture; a garage,
 // police station or tree does not become a house from a generic fallback.
 const addedHomes=[];
 for(const link of links.rows){const body=bodies.get(link.bodyId);if(!body||!link.walkAccessVerified||!link.standingClearOfWall)continue;
  const namedResidential=/(?:tenement|tenn|tment|tudor|apartment|_apt|brstone|brown)/i.test(body.name),height=(body.bounds.max[1]-body.bounds.min[1])*.7,windowMaterials=body.materials.filter(m=>m.facadeFaces&&/(?:wins?|window|above.?shop|tenbrk|tnt_)/i.test(m.name)).map(m=>m.name),mixedUse=link.purposes?.some(p=>['food','shopping'].includes(p))&&height>=9&&windowMaterials.length>0&&!/(?:funeral|hosp|lcpd|pstation|church|cemet|garage|grge|warealtype|pltfrm|plfrm|brij|bridge|_cabl)/i.test(body.name);
  if(!namedResidential&&!mixedUse)continue;
  const id='LC:'+link.id+':housing';if(result.locations.some(s=>s.id===id||s.purpose==='housing'&&s.physicalBuildingId===body.name&&s.residentVisitEligible!==false))continue;
  const [lo,hi]=[body.bounds.min,body.bounds.max],area=(hi[0]-lo[0])*(hi[2]-lo[2])*.7*.7,floors=Math.max(1,Math.floor((hi[1]-lo[1])*.7/3));
  result.locations.push({id,buildingId:link.id,entranceId:link.id,name:'Liberty housing · '+body.name,type:'home',purpose:'housing',district:link.district,...link.entry,capacity:Math.max(4,Math.min(120,Math.floor(area*floors/32))),openHours:[0,24],evidence:namedResidential?'source-residential-name-inference':'source-mixed-use-upper-floors-simulation',...(namedResidential?{}:{residentialDesign:{sourceHeightMetres:height,windowMaterials,existingGroundFloorPurposes:link.purposes,scope:'Simulation upper-floor housing allocation in an existing source building; not published GTA tenants or authored residential function.'}}),simulationDesign:[namedResidential?'residential allocation inferred from source body name':'upper-storey housing allocation inferred from retail frontage, source roof/height and window materials','capacity','openHours','tenancy/household allocation']});addedHomes.push(id);
 }
 for(const site of result.locations){
  if(site.purpose==='park'||site.outdoors===true){rows.push({id:site.id,status:'outdoor-source-place'});continue;}
  const named=Boolean(site.namedPlaces),link=frontages.get(site.entranceId),proof=link?.candidates.find(c=>c.id===link.bodyId),body=bodies.get(link?.bodyId),pointMatches=link&&['x','y','z'].every(k=>link.entry?.[k]===site[k]),verified=Boolean(link?.walkAccessVerified&&link.standingClearOfWall&&body&&proof&&pointMatches);
  if(named){validateLibertyNamedAddress(site,new Map(result.sourceBuildings.map(b=>[b.id,b])));assert.ok(verified&&site.physicalBuildingId===body.name,'Named source evidence no longer matches independent source proof');}
  if(verified){
   const incompatibleUse=!named&&(site.purpose==='housing'&&/(?:funeral|hosp|lcpd|pstation|church|cemet|garage|grge|warealtype)/i.test(body.name)||site.purpose!=='transport'&&/(?:pltfrm|plfrm|brij|bridge|fway_legs|_pylon|_cabl)/i.test(body.name));
   if(incompatibleUse){site.residentVisitEligible=false;site.residentAccessStatus='awaiting-source-function-review';rows.push({id:site.id,status:site.residentAccessStatus,bodyId:body.name});continue;}
   site.physicalBuildingId=body.name;site.sourceBodyEvidence={id:body.name,geometrySha256:body.sourceGeometrySha256,facadeSha256:evidence.facadeSha256,frontagePoint:{x:site.x,y:site.y,z:site.z},wallDistance:proof.distance,outside:proof.outside};
   if(!named){if(site.evidence==='public-poi-spatial-association'){site.unverifiedPublicName=site.name;site.name='Liberty '+site.purpose+' · '+body.name;}site.previousPurposeEvidence??=site.evidence;site.evidence='source-body-and-certified-frontage-with-simulation-use';site.simulationDesign=[...new Set([...(site.simulationDesign||[]),'purpose','capacity','openHours','tenancy/household allocation'])];}
   rows.push({id:site.id,status:site.residentVisitEligible===false?'verified-body-awaiting-connected-journey':'verified-source-body-and-walk',bodyId:body.name});
  }else{
   assert.equal(named,false,'Do not silently disable a certified named address');site.residentVisitEligible=false;site.residentAccessStatus='awaiting-source-body-and-certified-frontage';
   rows.push({id:site.id,status:site.residentAccessStatus,reason:!pointMatches?'frontage-point-mismatch':link?.status||'no-source-frontage'});
  }
 }
 // Several old trim aliases/doors can lead to one residential body. They do
 // not create extra buildings or multiply that body's household capacity.
 const homeBodies=new Map();for(const s of result.locations.filter(s=>s.purpose==='housing'&&s.residentVisitEligible!==false)){const a=homeBodies.get(s.physicalBuildingId)||[];a.push(s);homeBodies.set(s.physicalBuildingId,a);}
 for(const homes of homeBodies.values()){homes.sort((a,b)=>Number(Boolean(b.namedPlaces))-Number(Boolean(a.namedPlaces))||Number(b.entranceId===b.physicalBuildingId)-Number(a.entranceId===a.physicalBuildingId)||a.id.localeCompare(b.id));for(const s of homes.slice(1)){s.residentVisitEligible=false;s.residentAccessStatus='shared-source-residential-body-alternate-frontage';s.primaryResidentialAddress=homes[0].id;rows.find(r=>r.id===s.id).status=s.residentAccessStatus;}}
 const summary={locations:rows.length,addedSourceResidentialAddresses:addedHomes,verifiedIndoor:rows.filter(r=>r.bodyId).length,eligibleIndoor:rows.filter(r=>r.status==='verified-source-body-and-walk').length,outdoor:rows.filter(r=>r.status==='outdoor-source-place').length,awaitingIndoorProof:rows.filter(r=>r.status==='awaiting-source-body-and-certified-frontage').length,indoorByPurpose:Object.fromEntries([...new Set(result.locations.map(s=>s.purpose))].map(p=>[p,result.locations.filter(s=>s.purpose===p&&s.sourceBodyEvidence&&s.residentVisitEligible!==false).length]))};
 result.sourceIndoorAddresses={version:1,sourceFacadeSha256:evidence.facadeSha256,summary,scope:'Every eligible indoor address has independently linked opaque source body and approved walking frontage. Generic use, capacity and hours are simulation design; named uses retain website provenance. Unverified rows retain IDs/provenance for later door review and cannot receive residents.'};
 return{catalog:result,report:{status:'staged-source-indoor-address-audit',sourceSceneModified:false,canonicalWorldTouched:false,summary,rows}};
}
async function main(){const[catalogFile,linksFile,evidenceFile,out]=process.argv.slice(2),raw=await fs.readFile(catalogFile),{catalog,report}=auditLibertyIndoorAddresses(JSON.parse(raw),JSON.parse(await fs.readFile(linksFile)),JSON.parse(await fs.readFile(evidenceFile)));report.inputCatalogueSha256=createHash('sha256').update(raw).digest('hex');await fs.mkdir(out,{recursive:true});await fs.writeFile(out+'/locations.json',JSON.stringify(catalog)+'\n');await fs.writeFile(out+'/indoor-address-audit.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.summary));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
