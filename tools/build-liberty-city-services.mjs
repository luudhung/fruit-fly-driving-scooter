import fs from 'node:fs/promises';
import path from 'node:path';
import {createLibertyNavigation,unpackLibertyGraph} from '../worker/liberty-world.mjs';
import {createLibertyFloorRouter} from './liberty-floor-router.mjs';
import {createMetroCorridorRouter} from './liberty-metro-corridors.mjs';
import {createMetroSupportLayout} from './liberty-metro-support-layout.mjs';
import {createMetroGeometryOracle} from './liberty-metro-geometry.mjs';
import {LOCATIONS} from '../worker/city-map.mjs';
const root=process.argv[2]||'work/liberty-exterior';
const manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json')));
const source=JSON.parse(await fs.readFile(path.join(root,'source-bounds.json')));
const entrances=JSON.parse(await fs.readFile(path.join(root,'entrances.json')));
const graph=unpackLibertyGraph(JSON.parse(await fs.readFile(path.join(root,manifest.navigation.url))));
const nav=createLibertyNavigation(graph,{maxExpansions:300000,anchorDistance:8,levelTolerance:4});
const categories=[
 ['prison',/prison|penitentiary|jail/i,'Nhà tù Alderney'],
 ['stadium',/stadium/i,'Sân vận động Dukes'],
 ['baseball',/baseball/i,'Sân bóng chày'],
 ['tennis',/tennis/i,'Sân tennis'],
 ['basketball',/basketball_crt|basketcol/i,'Sân bóng rổ'],
 ['hospital',/hospital|hospbase|hosp_01|hosp_gd/i,'Bệnh viện'],
 ['police',/policehq|policestation|copshop|lcpdstn|lcpdstation/i,'Đồn cảnh sát'],
 ['fire',/firestation/i,'Trạm cứu hỏa'],
 ['airport',/terminaltop/i,'Nhà ga sân bay Francis'],
 ['cargo',/airport_cargo|cargo_hangar/i,'Ga hàng hóa sân bay'],
 ['harbor',/dockyrd|drydock|oldpier|port_mh|_harbour|_pier_low/i,'Cảng và bến tàu'],
 ['rail',/train_station|railtrack_0|subway06|bs3blk07station/i,'Đường sắt có sẵn'],
];
const parent=Int32Array.from(graph.nodes,(_,i)=>i),ids=new Map(graph.nodes.map((n,i)=>[n.id,i]));
const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
for(const e of graph.edges)if(!e.modes||e.modes.includes('walk')){const a=find(ids.get(e.from)),b=find(ids.get(e.to));if(a!==b)parent[b]=a;}
const sizes=new Map();for(let i=0;i<parent.length;i++){const r=find(i);sizes.set(r,(sizes.get(r)||0)+1);}const main=[...sizes].sort((a,b)=>b[1]-a[1])[0][0];
const nodes=graph.nodes.filter((n,i)=>find(i)===main&&n.modes.includes('walk')&&n.y>=0&&n.y<50);
function nearest(p,mode='walk',limit=180){let best=null,d=limit;for(const n of nodes){if(!n.modes.includes(mode))continue;const v=Math.hypot(n.x-p.x,n.z-p.z);if(v<d){d=v;best=n;}}return best&&{x:best.x,y:best.y,z:best.z};}
const landmarks=[];
let floorRouter=null;
async function route(a,b){const p=nav.route(a,b,'walk');if(p.length>1)return p;floorRouter??=await createLibertyFloorRouter(root);const repaired=floorRouter.route(a,b);console.error(JSON.stringify({floorRoute:[a.id,b.id],points:repaired.length,columns:floorRouter.cachedColumns}));return repaired;}
for(const o of source.objects){
 if(!/\.\d+$/.test(o.name))continue;
 const kind=categories.find(([,re])=>re.test(o.name));if(!kind)continue;
 const a=o.sourceMin,b=o.sourceMax,p={x:(a[0]+b[0])/2-source.sourceCenter[0],y:a[2],z:-(a[1]+b[1])/2+source.sourceCenter[1]};
 if(landmarks.some(l=>l.kind===kind[0]&&Math.hypot(l.x-p.x,l.z-p.z)<150))continue;
 const access=nearest(p);if(!access)continue;
 const exact=entrances.find(e=>e.aliases?.includes(o.name));
 const door=exact||entrances.reduce((best,e)=>Math.hypot(e.x-access.x,e.z-access.z)<Math.hypot(best.x-access.x,best.z-access.z)?e:best,entrances[0]);
 landmarks.push({id:'liberty-'+kind[0]+'-'+landmarks.filter(l=>l.kind===kind[0]).length,kind:kind[0],name:kind[2],sourceObject:o.name,...p,access,entranceId:door.id});
}
const parkAccess=nearest({x:955,z:1100});
if(parkAccess){const e=entrances.reduce((best,e)=>Math.hypot(e.x-parkAccess.x,e.z-parkAccess.z)<Math.hypot(best.x-parkAccess.x,best.z-parkAccess.z)?e:best,entrances[0]);landmarks.push({id:'liberty-middle-park',kind:'park',name:'Middle Park',x:1076,y:15,z:900,access:parkAccess,entranceId:e.id});}
const bindings={};
for(const location of LOCATIONS){
 const id=location.id.toLowerCase(),kind=/prison|jail/.test(id)?'prison':/stadium|football/.test(id)?'stadium':/tennis/.test(id)?'tennis':/hospital/.test(id)?'hospital':/police/.test(id)?'police':/fire/.test(id)?'fire':/airport/.test(id)?'airport':/harbor|freight|depot|industry/.test(id)?'harbor':/park/.test(id)?'park':null;
 const pool=landmarks.filter(l=>l.kind===kind);if(pool.length){let h=0;for(const c of id)h=(Math.imul(h,31)+c.charCodeAt(0))>>>0;bindings[location.id]=pool[h%pool.length].entranceId;}
}
const stations=new Map();
function station(id,name,x,z){let access=nearest({x,z},'walk',180);if(!access){let best=null,d=180;for(const n of graph.nodes)if(n.modes.includes('walk')&&n.y>=0&&n.y<50){const v=Math.hypot(n.x-x,n.z-z);if(v<d){d=v;best=n;}}access=best;}if(!access)throw Error('No road access for station '+id);const s={id,name,x:access.x,y:access.y,z:access.z};stations.set(id,s);return s;}
station('south','South Ferry',1100,2240);station('civic','Civic Center',1020,1850);station('midtown','Midtown',1090,1500);station('star','Star Junction',1100,1220);station('park-s','Middle Park South',950,1120);station('park-n','Middle Park North',950,620);station('north','Northwood',1070,280);
station('alderney','Alderney City',200,850);station('broker','Broker Central',2250,1520);station('dukes','Dukes',2740,1340);station('airport','Francis Airport',3600,1300);station('prison','Alderney Correctional',150,2110);station('alderney-s','Alderney South',150,1630);station('port','Broker Docks',2690,2150);station('stadium','Dukes Stadium',2860,850);station('bohan','Bohan',2180,170);
floorRouter??=await createLibertyFloorRouter(root);
for(const station of stations.values()){
 const supported=floorRouter.surfaces(station.x,station.z).some(p=>Math.abs(p.y-station.y)<1);
 if(!supported){let best=null,score=Infinity;for(let dx=-84;dx<=84;dx+=6)for(let dz=-84;dz<=84;dz+=6)for(const p of floorRouter.surfaces(station.x+dx,station.z+dz)){if(p.y>50)continue;const cost=Math.hypot(dx,dz)+(p.road?0:8);if(cost<score){score=cost;best=p;}}if(best){station.x=best.x;station.y=best.y;station.z=best.z;}}
}
station('alderney-n','Alderney North',100,230);station('westdyke','Westdyke',-160,560);station('alderney-mid','Alderney Centre',-40,1230);station('port-tudor','Port Tudor',-270,1880);
const definitions=[['L1','Trục trung tâm',0xe45342,['south','civic','midtown','star','park-s','park-n','north']],['L2','Liên đảo · Sân bay',0x3f8bd1,['alderney','star','broker','dukes','airport']],['L3','Nhà tù · Cảng biển',0x62a85d,['prison','alderney-s','civic','broker','port']],['L4','Sân vận động · Bohan',0xe8ba48,['bohan','stadium','dukes']],['L5','Nội bộ Jersey · Alderney',0x9b75d0,['alderney-n','westdyke','alderney','alderney-mid','alderney-s','port-tudor','prison']]];
const buildingGroups=JSON.parse(await fs.readFile('work/liberty-overview-building-groups.json'));
manifest.windowBuildings=buildingGroups.filter(g=>!g.aliases.some(n=>/bridge|brdg|brg|road|embank|ground|terrain|rail/i.test(n))&&g.bounds.max[1]-g.bounds.min[1]>7).map(g=>g.bounds);
const obstacles=buildingGroups.filter(g=>!g.aliases.some(n=>/bridge|brdg|brg|road|embank|ground|terrain|rail/i.test(n))).filter(g=>g.bounds.max[1]-g.bounds.min[1]>5).map(g=>({minX:g.bounds.min[0],maxX:g.bounds.max[0],minZ:g.bounds.min[2],maxZ:g.bounds.max[2],minY:g.bounds.min[1],maxY:g.bounds.max[1]}));
console.error('Loading complete visible-city geometry for metro clearance');
const sceneOracle=await createMetroGeometryOracle('work/liberty-scenic-final');
const lines=[],unconnected=[],corridorAudit=[],plans=[];
if(process.argv.includes('--supports-only')){const draft=JSON.parse(await fs.readFile(path.join(root,'metro-route-draft.json')));lines.push(...draft.lines);corridorAudit.push(...draft.corridorAudit);for(const s of draft.stations)stations.set(s.id,s);}else{
for(const [index,[id,name,color,ids]]of definitions.entries()){
 const height=[32,42,52,34,38][index],directions=ids.map((stationId,i)=>index===0?3:index===4?1:index===1&&['alderney','star'].includes(stationId)?1:index===2&&i<2?3:stationId==='civic'||index===2&&i===ids.length-1||index===3&&stationId!=='dukes'?1:0);
 console.error('Planning building-free corridor '+id);
 const router=createMetroCorridorRouter({obstacles,height,geometryClear:sceneOracle.corridorClear});plans.push({id,name,color,ids,height,directions,router});
}
const anchors=new Map();
for(const station of stations.values()){
 const serving=plans.filter(p=>p.ids.includes(station.id));if(!serving.length)continue;let best=null,score=Infinity;
 const sx=Math.round(station.x/12),sz=Math.round(station.z/12);
 for(let x=sx-24;x<=sx+24;x++)for(let z=sz-24;z<=sz+24;z++){
  const px=x*12,pz=z*12,d=Math.hypot(px-station.x,pz-station.z);if(d>=score)continue;
  if(!serving.every(p=>{const axis=p.directions[p.ids.indexOf(station.id)]%2,dx=axis===0?12:0,dz=axis===1?12:0;return p.router.reachable(px,pz)&&[-2,-1,0,1,2].every(n=>p.router.clear(px+dx*n,pz+dz*n,9));}))continue;
  best={x:px,z:pz};score=d;
 }
 if(!best)throw Error('No shared clear station platform for '+station.id);anchors.set(station.id,best);
}
for(const p of plans){
 const {id,name,color,ids,height,directions,router}=p,points=ids.map(id=>({...anchors.get(id),y:height})),segments=[];
 for(let i=1;i<ids.length;i++)segments.push({from:ids[i-1],to:ids[i],points:router.route(points[i-1],points[i],directions[i-1],directions[i])});
 lines.push({id,name,color,segments});corridorAudit.push({id,height,bends:segments.reduce((n,s)=>n+s.points.length-2,0),anchors:points.map((p,i)=>({stationId:ids[i],...p}))});console.error('Finished '+id);
}
await fs.writeFile(path.join(root,'metro-route-draft.json'),JSON.stringify({lines,corridorAudit,stations:[...stations.values()]}));
}
const used=new Set(lines.flatMap(l=>l.segments.flatMap(s=>[s.from,s.to])));
console.error('Placing every metro foot on verified sidewalk');
const supportLayout=createMetroSupportLayout(lines,[...stations.values()].filter(s=>used.has(s.id)),floorRouter,sceneOracle);
const services={version:1,landmarks,bindings,metro:{stations:[...stations.values()].filter(s=>used.has(s.id)),lines,supports:supportLayout.supports},audit:{sourceLandmarks:landmarks.length,geometry:sceneOracle.stats,supports:{count:supportLayout.supports.length,omitted:supportLayout.omitted},unconnected,corridors:corridorAudit,method:'Level elevated twin-track corridors with straight cardinal sections, circular corner fillets, building clearance and dedicated rail bridges; pedestrian access stays on source floors'}};
try{const rail=JSON.parse(await fs.readFile(path.join(root,'authored-railways.verified.json')));services.railways={lines:rail.lines};services.audit.authoredRailways={accepted:rail.lines.length,checked:rail.audit.length,method:'Three full carriage bodies checked at 0.75m intervals against complete visible city geometry'};}catch(error){if(error.code!=='ENOENT')throw error;}
const file=path.join(root,'city-services.json');await fs.writeFile(file,JSON.stringify(services));manifest.services={url:'city-services.json',bytes:(await fs.stat(file)).size};await fs.writeFile(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({landmarks:landmarks.length,bindings:Object.keys(bindings).length,stations:used.size,lines:lines.map(l=>({id:l.id,segments:l.segments.length})),unconnected,bytes:manifest.services.bytes}));
