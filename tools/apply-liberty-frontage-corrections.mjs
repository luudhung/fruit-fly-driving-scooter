/** Correct only reviewed inferred access points; source buildings/graph and
 * household identities remain immutable. Independent access audit is mandatory. */
import fs from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
export function correctLibertyFrontages(entries,review){
 const result=structuredClone(entries),changes=[],seen=new Set();
 for(const proposal of review.results){
  const c=proposal.candidate;if(!c)continue;assert.ok(!seen.has(proposal.id));seen.add(proposal.id);
  const e=result.find(e=>e.id===proposal.id);assert.ok(e&&e.inferred===true,'Only a known inferred frontage may change');
  assert.deepEqual({x:e.x,y:e.y,z:e.z},proposal.oldPoint,'Review no longer matches source endpoint');
  assert.ok(c.sourceFloorBodyClear&&c.sourceBody?.clear&&c.sourceBody.bodyVolumeChecked&&c.sourceBody.rays>=9&&c.floorFullWidthMetres>=.48,'Full-width/source-body proof required');
  assert.ok([c.point.x,c.point.y,c.point.z].every(Number.isFinite));const delta=Math.hypot(c.point.x-e.x,c.point.y-e.y,c.point.z-e.z);
  assert.ok(delta<=3&&Math.abs(delta-c.delta)<1e-7,'Unreviewed building relocation is forbidden');
  const oldPoint={x:e.x,y:e.y,z:e.z};Object.assign(e,c.point,{nodeId:c.nodeId,surfaceKind:'walk',accessDistance:Math.hypot(c.point.x-e.facade.x,c.point.y-e.facade.y,c.point.z-e.facade.z),accessEvidence:{kind:'verified-inferred-frontage',previousPoint:oldPoint,sourceBuildingUnchanged:true,authoredDoorConfirmed:false}});
  changes.push({id:e.id,oldPoint,newPoint:c.point,nodeId:c.nodeId,delta});
 }
 assert.ok(changes.length,'No reviewed frontage corrections');return{entries:result,changes};
}
async function main(){const root=path.resolve(process.argv[2]),reviewFile=path.resolve(process.argv[3]),m=JSON.parse(await fs.readFile(root+'/manifest.json')),reviewRaw=await fs.readFile(reviewFile),file=root+'/'+m.entrances,original=await fs.readFile(file),result=correctLibertyFrontages(JSON.parse(original),JSON.parse(reviewRaw));await fs.writeFile(file,JSON.stringify(result.entries));await fs.writeFile(root+'/frontage-corrections.json',JSON.stringify({status:'prepared-awaiting-independent-access-audit',reviewSha256:createHash('sha256').update(reviewRaw).digest('hex'),previousEntrancesSha256:createHash('sha256').update(original).digest('hex'),buildingIdsPreserved:true,sourceBuildingsMoved:0,graphChanged:false,canonicalWorldTouched:false,changes:result.changes},null,2));console.log(JSON.stringify(result.changes));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
