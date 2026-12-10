import fs from 'node:fs/promises';import * as THREE from 'three';
import {createMetroGeometryOracle} from '../tools/liberty-metro-geometry.mjs';
import {createLibertyFloorRouter} from '../tools/liberty-floor-router.mjs';
import {createMetroSchedule,sampleMetroPolyline} from '../worker/liberty-metro.mjs';
const services=JSON.parse(await fs.readFile('work/liberty-exterior/city-services.json'));const city=await createMetroGeometryOracle('work/liberty-scenic-final'),floor=await createLibertyFloorRouter('work/liberty-exterior');
const problems=[];let bodyChecks=0,feet=0;
for(const l of services.metro.lines){const schedule=createMetroSchedule(l);for(let at=0;at<schedule.path.length;at+=1.5){const p=sampleMetroPolyline(schedule.path,at);bodyChecks++;if(!city.corridorClear(p.x,p.z,p.y,4.4))problems.push({kind:'train',line:l.id,at,p});}}
for(const s of services.metro.supports)for(const p of s.feet){feet++;const box=new THREE.Box3(new THREE.Vector3(p.x-.25,p.y+.15,p.z-.25),new THREE.Vector3(p.x+.25,s.center.y-.5,p.z+.25));if(floor.intersectsRoad(box))problems.push({kind:'pillar-road',p});if(city.intersects(box.clone().expandByScalar(-.01)))problems.push({kind:'pillar-building',p});}
for(const station of services.metro.stations){const top=Math.max(...station.landings.map(p=>p.y+.075))+4.2;for(const p of [station,...station.landings]){const box=new THREE.Box3(new THREE.Vector3(p.x-.88,p.y+.15,p.z-.88),new THREE.Vector3(p.x+.88,top+3.1,p.z+.88));if(city.intersects(box))problems.push({kind:'lift-building',stationId:station.id,p});}}
const report={lines:services.metro.lines.length,stations:services.metro.stations.length,bodyChecks,feet,platformLifts:services.metro.stations.reduce((n,s)=>n+s.landings.length,0),problems:problems.slice(0,100),problemCount:problems.length};await fs.writeFile('work/liberty-metro-clearance-audit.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(problems.length)process.exitCode=1;
