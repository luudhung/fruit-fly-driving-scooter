import{metroAccess}from'./liberty-metro-access-data.mjs';
import{upgradedMetroSignature}from'./liberty-metro-layout-data.mjs';
/** Only the source/layout pair audited offline may gain station access. Known
 * blocked stations keep an explicit empty row; no graph edge is inserted. */
export function mergeLibertyMetroAccess(base){
 if(base?.version!==1||metroAccess.layoutSignature!==upgradedMetroSignature||['navigation','roads','bvh','mask'].some(k=>base.fingerprints?.[k]!==metroAccess.fingerprints[k]))throw Error('Metro access does not match reviewed source/layout');
 return{...base,rows:[...base.rows,...metroAccess.rows.map(({mode,from,allowed})=>({mode,from,allowed}))]};
}
export function libertyMetroStationApproved(stationId){return metroAccess.rows.some(r=>r.stationId===stationId&&r.allowed.length>0);}
export function libertyMetroStationPoint(stationId){return metroAccess.rows.find(r=>r.stationId===stationId)?.from||null;}
