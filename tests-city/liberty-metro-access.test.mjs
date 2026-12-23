import test from'node:test';import assert from'node:assert/strict';
import{metroAccess}from'../worker/liberty-metro-access-data.mjs';import{mergeLibertyMetroAccess,libertyMetroStationApproved}from'../worker/liberty-metro-access.mjs';import{metroLayout,upgradedMetroSignature}from'../worker/liberty-metro-layout-data.mjs';
test('station street access is pinned to all four source inputs and the exact built lift layout',()=>{
 const base={version:1,coordinateSpace:'native-y-up',fingerprints:{...metroAccess.fingerprints},rows:[]},before=JSON.stringify(base),merged=mergeLibertyMetroAccess(base);assert.equal(JSON.stringify(base),before);assert.equal(metroAccess.layoutSignature,upgradedMetroSignature);assert.equal(merged.rows.length,20);assert.equal(merged.rows.filter(r=>r.allowed.length).length,20);assert.equal(libertyMetroStationApproved('airport'),true);assert.equal(libertyMetroStationApproved('not-a-station'),false);
 for(const row of metroAccess.rows){const station=metroLayout.stations.find(s=>s.id===row.stationId);assert.deepEqual(row.from,{x:station.x,y:station.y,z:station.z});assert.equal(station.landings.length,metroLayout.lines.filter(l=>l.segments.some(s=>[s.from,s.to].includes(station.id))).length*2,'both sides need their physical landing/lift');}
 for(const key of['navigation','roads','bvh','mask']){const bad=structuredClone(base);bad.fingerprints[key]='0'.repeat(64);assert.throws(()=>mergeLibertyMetroAccess(bad),/reviewed source/);}
});


test('airport entry is a terminal sidewalk with an explicit ramp and no garage-roof street access',()=>{
 const station=metroLayout.stations.find(s=>s.id==='airport'),row=metroAccess.rows.find(r=>r.stationId==='airport');assert.ok(row.allowed.includes('88326'));assert.ok(station.y<5.5);assert.ok(Math.hypot(station.x-3629.851,station.z-1430.131)<.01);assert.equal(station.constructedAccess,true);assert.equal(station.accessPath.length,3);assert.deepEqual(station.accessPath[0],row.from);assert.deepEqual(station.accessPath.at(-1),station.streetLift);assert.ok(station.streetLift.y>station.y);assert.ok(station.landings.every(p=>p.lineId==='L2'));
});
