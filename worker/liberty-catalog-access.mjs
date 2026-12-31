import{validateLibertyIndoorAddress}from'./liberty-place-evidence.mjs';
/** Additional exterior door-to-sidewalk legs do not add a graph edge or alter
 * an existing entrance. Require the exact original floor/navigation policy and
 * catalogue body/frontage evidence before exposing an approved endpoint. */
export function mergeLibertyCatalogAccess(base,catalog){
 const supplement=catalog?.sourceFrontageAccess;if(!supplement)return base;
 if(supplement.version!==1||supplement.coordinateSpace!=='native-y-up'||!Array.isArray(supplement.rows)||supplement.rows.length>200||['navigation','roads','bvh','mask'].some(k=>supplement.fingerprints?.[k]!==base.fingerprints?.[k]))throw Error('Source catalogue access revision mismatch');
 const bodies=new Map(catalog.sourceBuildings.map(b=>[b.id,b])),seen=new Set(),rows=supplement.rows.map(row=>{
  const site=catalog.locations.find(s=>s.id===row.locationId);if(!site||seen.has(row.locationId)||row.mode!=='walk'||!Array.isArray(row.allowed)||row.allowed.length!==1||!row.allowed[0]||!['x','y','z'].every(k=>row.from?.[k]===site[k])||row.bodyId!==site.physicalBuildingId||row.sourceGeometrySha256!==site.sourceBodyEvidence?.geometrySha256||row.sourceFacadeSha256!==site.sourceBodyEvidence?.facadeSha256||row.fullActorWidth!==.48||row.floorInterval>.25||row.floorInterval<=0||row.sourceFloorAndBodyChecked!==true||row.repeatedBodyVolumeChecked!==true)throw Error('Invalid source catalogue door proof');
  validateLibertyIndoorAddress(site,bodies);seen.add(row.locationId);return{entranceId:site.entranceId,mode:'walk',from:row.from,allowed:row.allowed.slice()};
 });
 return{...base,rows:[...base.rows,...rows]};
}
