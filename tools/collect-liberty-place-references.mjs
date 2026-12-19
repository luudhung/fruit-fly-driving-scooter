/** Public factual names, tags and game coordinates only. No site code is run,
 * no prose/images/real-world addresses are included in the resulting snapshot. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readNuxtReferenceData} from './liberty-reference-data.mjs';
const run=promisify(execFile),root=path.resolve(process.argv[2]||'work/venue-reference'),out=path.resolve(process.argv[3]||'work/venue-reference/facts.json'),fetchPages=process.argv.includes('--fetch'),sha=b=>createHash('sha256').update(b).digest('hex');
await fs.mkdir(root,{recursive:true});
async function get(url,file){if(fetchPages)await run('curl',['-sSL','--fail','--retry','2','--max-time','45',url,'-o',file],{maxBuffer:1024*1024});return fs.readFile(file);}
const pages=Array.from({length:28},(_,i)=>i+1),results=[];let next=0;
await Promise.all(Array.from({length:3},async()=>{while(next<pages.length){const page=pages[next++],url='https://gtadb.io/gta-4/landmarks'+(page===1?'':'?page='+page),raw=await get(url,path.join(root,'gtadb-page-'+page+'.html')),payload=readNuxtReferenceData(raw.toString()),groups=Object.entries(payload.data).find(([key])=>key.startsWith('sec:gta-4:landmarks:'))?.[1],group=groups?.find(g=>g.slug==='landmarks');if(!group||!Array.isArray(group.markers)||group.markerCount!==1659)throw Error('Public reference pagination changed; review before importing');const markers=group.markers.map(m=>{if(typeof m.slug!=='string'||typeof m.name!=='string'||![m.x,m.y].every(Number.isFinite))throw Error('Invalid public map fact');return{slug:m.slug,name:m.name,area:m.area||null,x:m.x,y:m.y,tags:m.data?.tags||[],source:'https://gtadb.io/gta-4/landmarks#landmarks-'+m.slug};});results.push({page,url,sha256:sha(raw),markers});}}));
results.sort((a,b)=>a.page-b.page);const markers=results.flatMap(r=>r.markers);if(markers.length!==1659||new Set(markers.map(m=>m.slug)).size!==1659)throw Error('Missing or duplicate public landmarks');
const todayUrl='https://gtatoday.com/uploads/blips/gta-4.json',todayRaw=await get(todayUrl,path.join(root,'gtatoday-blips.json')),today=JSON.parse(todayRaw),todayMarkers=today.markers.map(m=>({id:m.id,name:m.n,category:m.c}));
const result={version:1,scope:'Public factual map references. Names/categories/game coordinates only; no articles, images, addresses or application code.',sources:['https://gtadb.io/gta-4/landmarks','https://gtatoday.com/maps/gta-4'],retrievedAt:new Date().toISOString(),gtadb:{pages:results.map(({markers,...r})=>({...r,count:markers.length})),markers},gtatoday:{url:todayUrl,sha256:sha(todayRaw),coordinateUse:'Name/category corroboration only. Image UV pins are not game coordinates.',categories:today.categories.map(c=>({id:c.id,name:c.name})),markers:todayMarkers}};
await fs.mkdir(path.dirname(out),{recursive:true});await fs.writeFile(out,JSON.stringify(result)+'\n');console.log(JSON.stringify({gtadbLandmarks:markers.length,gtatodayMarkers:todayMarkers.length,tagCounts:Object.fromEntries([...new Set(markers.flatMap(m=>m.tags))].sort().map(t=>[t,markers.filter(m=>m.tags.includes(t)).length])),output:out}));
