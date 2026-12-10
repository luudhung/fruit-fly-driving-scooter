import fs from 'node:fs/promises';import path from 'node:path';
import {createMetroGeometryOracle} from './liberty-metro-geometry.mjs';
import {createMetroSchedule,sampleMetroPolyline} from '../worker/liberty-metro.mjs';
const root=process.argv[2]||'work/liberty-exterior',source=JSON.parse(await fs.readFile(path.join(root,'authored-railways.json'))),city=await createMetroGeometryOracle('work/liberty-scenic-final'),lines=[],audit=[];
for(const line of source.lines){
 const schedule=createMetroSchedule(line),p=schedule.path;let hits=0,checks=0;
 for(let at=12;at<=p.length-12;at+=.75){checks++;if([-8.05,0,8.05].some(offset=>city.intersectsTrain(sampleMetroPolyline(p,at+offset))))hits++;}
 audit.push({id:line.id,checks,hits,sources:line.sources});if(!hits&&checks)lines.push(line);
}
await fs.writeFile(path.join(root,'authored-railways.verified.json'),JSON.stringify({lines,audit}));console.log(JSON.stringify({accepted:lines.map(l=>l.id),rejected:audit.filter(a=>a.hits).map(a=>a.id),checks:audit.reduce((n,a)=>n+a.checks,0)}));
