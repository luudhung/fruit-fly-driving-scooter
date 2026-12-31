/** Validate evidence on named source addresses before admitting resident visits.
 * This does not turn simulation capacities/hours into authored GTA facts. */
export function libertySourceBuildings(catalog,fallback){
 const groups=catalog.sourceBuildings||fallback;
 if(!Array.isArray(groups)||groups.length>20000)throw Error('Invalid source perception buildings');
 const seen=new Set();for(const b of groups){const lo=b.bounds?.min,hi=b.bounds?.max;if(!b.id||seen.has(b.id)||!Array.isArray(lo)||!Array.isArray(hi)||lo.length!==3||hi.length!==3||![...lo,...hi].every(Number.isFinite)||lo.some((v,i)=>v>hi[i]))throw Error('Invalid source perception building');seen.add(b.id);}
 return groups;
}
export function validateLibertyNamedAddress(source,bodies){
 if(!source.namedPlaces)return;
 validateLibertyIndoorAddress(source,bodies);
 if(!Array.isArray(source.namedPlaces)||!source.namedPlaces.length||source.namedPlaces.length>100||source.namedPlaces.some(p=>!p.id||typeof p.name!=='string'||!p.name||typeof p.source!=='string'||!p.source.startsWith('https://gtadb.io/gta-4/landmarks#landmarks-')))throw Error('Invalid named source place reference');
}
export function validateLibertyIndoorAddress(source,bodies){
 const proof=source.sourceBodyEvidence,body=bodies.get(source.physicalBuildingId);
 if(!body||proof?.id!==body.id||proof.geometrySha256!==body.sourceGeometrySha256||!/^([a-f0-9]{64})$/.test(proof.facadeSha256||'')||!['x','y','z'].every(k=>proof.frontagePoint?.[k]===source[k])||!Number.isFinite(proof.wallDistance)||proof.wallDistance<.24||proof.wallDistance>3.001||!Number.isFinite(proof.outside)||proof.outside<.24||proof.outside>proof.wallDistance+.001)throw Error('Invalid source indoor frontage evidence');
}
