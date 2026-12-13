/** Offline source-geometry build. Run the fleet/timetable overlap audit after this.
 * Does not publish assets, read world state or deploy. */
import fs from'node:fs/promises';import path from'node:path';import{createHash}from'node:crypto';import * as THREE from'three';
import{decodeLibertyCompactAssetNode}from'./liberty-compact-assets.mjs';import{createMetroSupportLayout}from'./liberty-metro-support-layout.mjs';import{createMetroGeometryOracle}from'./liberty-metro-geometry.mjs';import{createLibertyFloorRouter}from'./liberty-floor-router.mjs';import{createMetroSchedule}from'../worker/liberty-metro.mjs';import{createMetroCorridorRouter}from'./liberty-metro-corridors.mjs';
const sceneDirectory=process.argv[2];if(!sceneDirectory)throw Error('Usage: node tools/build-liberty-metro-layout.mjs <complete-source-scene-directory> [--write-runtime]');
const root='public/maps/liberty-city',manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'))),serviceBytes=await decodeLibertyCompactAssetNode(await fs.readFile(path.join(root,manifest.services.url))),services=JSON.parse(serviceBytes);

const folder='work/metro-frequency/floors';await fs.mkdir(folder,{recursive:true});for(const [key,asset]of[['roads',manifest.roads],['bvh',manifest.roads.bvh],['mask',manifest.roads.drivingMask]])await fs.writeFile(path.join(folder,key),await decodeLibertyCompactAssetNode(await fs.readFile(path.join(root,asset.url))));await fs.writeFile(path.join(folder,'manifest.json'),JSON.stringify({roads:{url:'roads',bvh:{url:'bvh'},drivingMask:{url:'mask'}}}));
console.log('Loading geometry');const city=await createMetroGeometryOracle(sceneDirectory),floors=await createLibertyFloorRouter(folder);console.log('Planning level Jersey corridors');
const groups=JSON.parse(await fs.readFile('validation/liberty-integration/source-catalog/building-groups.json')),obstacles=groups.filter(g=>!g.aliases.some(n=>/bridge|brdg|brg|road|embank|ground|terrain|rail/i.test(n))).filter(g=>g.bounds.max[1]-g.bounds.min[1]>5).map(g=>({minX:g.bounds.min[0],maxX:g.bounds.max[0],minZ:g.bounds.min[2],maxZ:g.bounds.max[2],minY:g.bounds.min[1],maxY:g.bounds.max[1]}));
const router=createMetroCorridorRouter({obstacles,height:64,bounds:{minX:-600,maxX:600,minZ:0,maxZ:2400},geometryClear:city.corridorClear});
services.metro.lines=services.metro.lines.map(l=>l.id==='L5'?{...l,segments:l.segments.map(s=>({...s,points:router.route({...s.points[0],y:64},{...s.points.at(-1),y:64},1,1)}))}:l);
console.log('Placing source-safe supports and lifts');
const layout=createMetroSupportLayout(services.metro.lines,services.metro.stations,floors,city);services.metro.supports=layout.supports;await fs.writeFile('work/metro-frequency/proposed-services.json',JSON.stringify(services));
const problems=[];let bodyChecks=0,feet=0;
for(const l of services.metro.lines){const s=createMetroSchedule(l);for(let at=12;at<s.path.length-12;at+=.75)for(const direction of[-1,1]){const p=s.trackAt(at,direction);bodyChecks++;if(city.intersectsTrain(p))problems.push({kind:'train-source',line:l.id,at,p});}}
for(const s of layout.supports)for(const p of s.feet){feet++;const box=new THREE.Box3(new THREE.Vector3(p.x-.25,p.y+.15,p.z-.25),new THREE.Vector3(p.x+.25,s.center.y-.5,p.z+.25));if(floors.intersectsRoad(box))problems.push({kind:'pillar-road',p});if(city.intersects(box.clone().expandByScalar(-.01)))problems.push({kind:'pillar-building',p});}
for(const st of services.metro.stations){const top=Math.max(...st.landings.map(p=>p.y+.075))+4.2;for(const p of[st,...st.landings]){const box=new THREE.Box3(new THREE.Vector3(p.x-.88,p.y+.15,p.z-.88),new THREE.Vector3(p.x+.88,top+3.1,p.z+.88));if(city.intersects(box))problems.push({kind:'lift-building',stationId:st.id,p});}}
const report={status:problems.length?'failed-source-clearance':'passed-source-clearance',sourceRelease:manifest.release,sourceServicesSha256:createHash('sha256').update(serviceBytes).digest('hex'),bodyChecks,feet,stations:services.metro.stations.length,supports:layout.supports.length,omitted:layout.omitted,problemCount:problems.length,problems:problems.slice(0,30),geometry:city.stats};await fs.writeFile('work/metro-frequency/source-layout-clearance.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));

if(report.problemCount)throw Error('Source geometry rejected metro layout');
if(process.argv.includes('--write-runtime')){
 const signature=value=>{let a=2166136261,b=0x9e3779b9;for(const c of JSON.stringify(value)){const n=c.charCodeAt(0);a=Math.imul(a^n,16777619);b=Math.imul(b^n,2246822519);}return(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');};
 const original=JSON.parse(serviceBytes);
 await fs.writeFile('worker/liberty-metro-layout-data.mjs','/** Generated from source geometry by tools/build-liberty-metro-layout.mjs. */\nexport const sourceMetroSignature='+JSON.stringify(signature(original.metro))+';\nexport const upgradedMetroSignature='+JSON.stringify(signature(services.metro))+';\nexport const metroLayout='+JSON.stringify(services.metro)+';\n');
}
