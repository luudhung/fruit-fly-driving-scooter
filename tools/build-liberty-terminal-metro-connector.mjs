/** Add a direct exterior terminal entry alongside the audited public street
 * entrance. This builds a small curb apron, lift and overhead connector; it
 * changes no source asset or resident/canonical navigation table. */
import fs from'node:fs/promises';import*as THREE from'three';
import{metroLayout,sourceMetroSignature}from'../worker/liberty-metro-layout-data.mjs';import{metroLayoutSignature}from'../worker/liberty-metro-layout.mjs';
import{createLibertySourceClearance}from'./liberty-source-clearance.mjs';import{createLibertyFloorRouter}from'./liberty-floor-router.mjs';
const out='work/airport-metro-terminal',layout=structuredClone(metroLayout),station=layout.stations.find(p=>p.id==='airport'),top=Math.max(...station.landings.map(p=>p.y+.075))+4.2,oracle=await createLibertySourceClearance('public/maps/liberty-city/manifest.json'),floor=await createLibertyFloorRouter(out);
try{
 const box=new THREE.Box3(new THREE.Vector3(3648.3,5.4,1405),new THREE.Vector3(3736,8.5,1492.5)),facade=await oracle.nearestFacade(box,{x:station.x,y:6.4,z:station.z});if(!facade)throw Error('No original terminal facade');
 const checks=[];let entry=null,apron=null;
 for(let offset=1.2;offset<=10;offset+=.2){const x=facade.point.x+facade.normal.x*offset,z=facade.point.z+facade.normal.z*offset,p=floor.surfaces(x,z).filter(p=>Math.abs(p.y-5.08)<.5).sort((a,b)=>Math.abs(a.y-5.08)-Math.abs(b.y-5.08))[0];if(!p)continue;
  const point={x,y:p.y+.12,z},bodyOptions={radius:.62,heights:[.15,top-point.y+3.2]},a={...point,x:x-.62},b={...point,x:x+.62};if(!floor.streetBodyClear(a,b,bodyOptions))continue;const shaft=await oracle.bodyClear(a,b,bodyOptions);if(!shaft.clear){checks.push({point,shaft});continue;}
  const door={x:facade.point.x+facade.normal.x*.8,y:point.y,z:facade.point.z+facade.normal.z*.8},walkOptions={radius:.55,heights:[.3,1,1.8]},groundClear=await oracle.bodyClear(door,point,walkOptions);if(!groundClear.clear||!floor.streetBodyClear(door,point,walkOptions))continue;
  const upperA={...point,y:top-.16},upperB={...station.streetLift,y:top-.16},bridgeOptions={radius:.85,heights:[.01,1.4,2.8]},bridge=await oracle.bodyClear(upperA,upperB,bridgeOptions);if(!bridge.clear||!floor.streetBodyClear(upperA,upperB,bridgeOptions))continue;
  checks.push({point,shaft,groundClear,bridge});entry=point;apron=[door,point];break;
 }
 if(!entry)throw Error('No clear exterior terminal lift and overhead bridge');station.terminalEntry=entry;station.terminalApronPath=apron;
 const signature=metroLayoutSignature(layout),report={status:'passed-direct-terminal-metro-connector',privateWorldTouched:false,sourceMeshesAndRoadGraphChanged:false,scope:'New exterior entry next to the original terminal facade, with a constructed short apron and clear lift/overhead connector. Existing source walk-graph street entrance stays available; native residents do not acquire an invented source graph edge.',terminalModel:'am_ap_termwing.model.001',facade,entry,apron,concourseTop:top,layoutSignature:signature,checks,oracle:oracle.stats};await fs.writeFile(out+'/direct-terminal-connector.json',JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--write-runtime'))await fs.writeFile('worker/liberty-metro-layout-data.mjs','/** Audited source metro layout and constructed terminal entry; see tools/build-liberty-terminal-metro-connector.mjs. */\nexport const sourceMetroSignature='+JSON.stringify(sourceMetroSignature)+';\nexport const upgradedMetroSignature='+JSON.stringify(signature)+';\nexport const metroLayout='+JSON.stringify(layout)+';\n');console.log(JSON.stringify({status:report.status,entry,facade,apron,signature}));
}finally{oracle.dispose();}
