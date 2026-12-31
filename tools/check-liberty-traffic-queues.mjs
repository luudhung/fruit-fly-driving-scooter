/** Synthetic drivers on unchanged source asphalt; no civilization API or saves. */
import fs from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{decodeLibertyCompactAssetNode}from'./liberty-compact-assets.mjs';
import{readLibertyRoutingSource}from'../src/liberty-routing-source.ts';
import{LibertyRoadRepairs}from'../src/liberty-road-repairs.ts';
import{createLibertyAnchorAccess}from'../worker/liberty-anchor-access.mjs';
import{createLibertyTableNavigation,routingTableIndex,routingTableNode}from'../worker/liberty-routing-tables.mjs';
import{mergeLibertyMetroAccess}from'../worker/liberty-metro-access.mjs';
import{loadLibertyRouteSurfaces}from'../src/liberty-route-surfaces.ts';
import{createLibertyDrivingPath}from'../src/liberty-driving-path.ts';
import{LibertyLifeProjection}from'../src/liberty-life-projection.ts';
import{libertyCarsOverlap}from'../src/liberty-traffic-clearance.ts';
const root='public/maps/liberty-city',out=process.argv[2]||'work/traffic-queues',m=JSON.parse(await fs.readFile(path.join(root,'manifest.json'))),scale=.7;
const read=async asset=>decodeLibertyCompactAssetNode(await fs.readFile(path.join(root,typeof asset==='string'?asset:asset.url))),json=async asset=>JSON.parse(await read(asset)),buffer=async asset=>{const b=await read(asset);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
globalThis.fetch=async()=>{throw Error('Network forbidden in synthetic traffic QA');};
const repairs=new LibertyRoadRepairs(await json(m.roadRepairs)),accessData=mergeLibertyMetroAccess(await json(m.anchorAccess));
const loaded=await readLibertyRoutingSource(new Response(await fs.readFile(path.join(root,m.navigation.url))),{extraEdges:get=>repairs.edgesFor(get)},{expectedFingerprint:accessData.fingerprints.navigation});
const tables=loaded.tables,access=createLibertyAnchorAccess(accessData,{nodeById:id=>{const i=routingTableIndex(tables,id);return i<0?null:routingTableNode(tables,i);}}),nav=createLibertyTableNavigation(tables,{anchorAllowed:access.allowed,maxExpansions:250000,maxCachedRoutes:256});
const floor=await loadLibertyRouteSurfaces({worldScale:scale,roadsURL:'',bvhURL:'',maskURL:'',repairs:repairs.data,buffers:{roads:await buffer(m.roads),bvh:await buffer(m.roads.bvh),mask:await buffer(m.roads.drivingMask)}});
const all=await json(m.entrances),curbs=all.filter(e=>e.carAccess),near=(x,z)=>curbs.slice().sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
const airport=near(3753,1319).filter(e=>Math.hypot(e.x-3753,e.z-1319)<700).slice(0,8),downtown=near(1100,1500).filter((e,i)=>i%12===0).slice(0,8);
const point=p=>({x:p.x*scale,y:p.y*scale,z:p.z*scale}),entrances=[...new Map([...airport,...downtown].map(e=>[e.id,{...e,...point(e),carAccess:point(e.carAccess)}])).values()],routes=new Map(),actors=[],unreachable=[];
for(let i=0;i<8;i++)for(const [a,b]of[[airport[i],downtown[i]],[downtown[i],airport[i]]]){
 if(!a||!b)continue;const raw=nav.route(a.carAccess,b.carAccess,'car'),lane=createLibertyDrivingPath(raw.map(point),floor);if(lane.length<2){unreachable.push([a.id,b.id]);continue;}
 const from=point(a.carAccess),to=point(b.carAccess),key=p=>[p.x,p.y,p.z].join(',');routes.set(key(from)+'>'+key(to),lane);
 for(let n=0;n<12;n++)actors.push({id:`QA:${i}:${a.id}:${n}`,currentLocationId:a.id,targetLocationId:b.id,traveling:true,transitMode:'car',vehicle:'car',motion:{speed:10},alive:true});
}
const key=p=>[p.x,p.y,p.z].join(','),p=new LibertyLifeProjection({timeScale:1,entrances,navigation:{route:(a,b)=>routes.get(key(a)+'>'+key(b))||[]}}),last=new Map(),stops=new Map();let poses=[],overlaps=0;
for(let tick=0;tick<=18000;tick++){
 const t=tick*.1;poses=actors.map(a=>p.project(a,t));
 for(const pose of poses){const trip=p.trips.get(pose.id),progress=trip?.driven??Infinity;if(last.get(pose.id)!==progress){last.set(pose.id,progress);stops.set(pose.id,t);}}
 if(tick%100===0){for(let a=0;a<poses.length;a++)for(let b=a+1;b<poses.length;b++)if(poses[a].mode!=='walk'&&poses[b].mode!=='walk'&&poses[a].status==='travelling'&&poses[b].status==='travelling'&&libertyCarsOverlap(poses[a],poses[b]))overlaps++;}
 if(poses.length&&poses.every(p=>p.status==='at-building'))break;
}
const stuck=poses.filter(pose=>pose.status!=='at-building').map(pose=>{const trip=p.trips.get(pose.id);return{id:pose.id,x:pose.x,z:pose.z,status:pose.status,waited:1800-(stops.get(pose.id)||0),progress:trip?.driven,length:trip?.length,heading:pose.heading,near:[...p.drivingPoses.query(pose,pose,1800,5)].filter(([id])=>id!==pose.id).map(([id,v])=>({id,x:v.x,z:v.z,heading:v.heading}))};});
const report={status:stuck.length||overlaps||actors.length<12?'failed':'passed',scope:'Synthetic queued drivers on every available lane path in 16 sampled airport/Manhattan pairs; unavailable paths reported separately; no world/API access',release:m.release,actors:actors.length,routes:routes.size,unreachable,arrived:poses.filter(p=>p.status==='at-building').length,overlaps,stuck};
await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,stuck:stuck.slice(0,3)}));assert.ok(actors.length>=12);assert.equal(overlaps,0);assert.equal(stuck.length,0);
