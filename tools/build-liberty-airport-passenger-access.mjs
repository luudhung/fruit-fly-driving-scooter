/** Offline-only airport foot corridors, checked against unchanged source floors
 * and full source body volumes. No navigation edge or mesh is replaced. */
import fs from'node:fs/promises';import path from'node:path';import{createHash}from'node:crypto';
import{decodeLibertyCompactAssetNode as decode}from'./liberty-compact-assets.mjs';
import{createLibertyFloorRouter}from'./liberty-floor-router.mjs';
import{createLibertySourceClearance}from'./liberty-source-clearance.mjs';
import{metroLayout,upgradedMetroSignature}from'../worker/liberty-metro-layout-data.mjs';
const output=path.resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)||'work/airport-passenger-access'),root='public/maps/liberty-city',m=JSON.parse(await fs.readFile(root+'/manifest.json')),hash=b=>createHash('sha256').update(b).digest('hex');await fs.mkdir(output,{recursive:true});
const serviceBytes=decode(await fs.readFile(root+'/'+m.services.url)),services=JSON.parse(serviceBytes),airport=services.airport,station=metroLayout.stations.find(s=>s.id==='airport');
if(!station?.terminalApronPath?.length||airport?.version!==1)throw Error('Missing audited terminal or airport');
for(const[name,asset]of[['roads',m.roads],['bvh',m.roads.bvh],['mask',m.roads.drivingMask]])await fs.writeFile(output+'/'+name,decode(await fs.readFile(root+'/'+asset.url)));
await fs.writeFile(output+'/manifest.json',JSON.stringify({roads:{url:'roads',bvh:{url:'bvh'},drivingMask:{url:'mask'}}}));
const floor=await createLibertyFloorRouter(output,{step:4}),source=await createLibertySourceClearance(root+'/manifest.json',{maximumCachedTiles:8}),cache=new Map(),edgeCache=new Map(),step=4,street={x:station.x,y:station.y,z:station.z},stats={columns:0,edges:0,expanded:0,sourceRejected:0},paths=[];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),point=p=>({x:p.x,y:p.y,z:p.z});
const sourceFloors=new Map();async function surfaces(x,z){const key=x+','+z;if(!sourceFloors.has(key))sourceFloors.set(key,await source.floorSurfaces(x,z,{nearY:4.9,range:.7}));return sourceFloors.get(key);}
const runwayDistance=(p,r)=>{const dx=r.to.x-r.from.x,dz=r.to.z-r.from.z,t=Math.max(0,Math.min(1,((p.x-r.from.x)*dx+(p.z-r.from.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-r.from.x-t*dx,p.z-r.from.z-t*dz);};
async function column(x,z){const key=x+','+z;if(cache.has(key))return cache.get(key);stats.columns++;let p=null;if(x>=3630&&x<=3990&&z>=1200&&z<=1660&&airport.runways.every(r=>runwayDistance({x,z},r)>23))p=(await surfaces(x,z))[0]||null;cache.set(key,p);return p;}
async function clear(a,b){const key=[a.x,a.y,a.z,b.x,b.y,b.z].join(',');if(edgeCache.has(key))return edgeCache.get(key);stats.edges++;let valid=Math.abs(a.y-b.y)<=Math.hypot(a.x-b.x,a.z-b.z)*.35+.2;
 if(valid){const n=Math.max(1,Math.ceil(dist(a,b)/.5));for(let i=0;i<=n&&valid;i++)for(const side of[-.3,0,.3]){const t=i/n,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,x=a.x+dx*t-dz/len*side,z=a.z+dz*t+dx/len*side,y=a.y+(b.y-a.y)*t;if(!(await surfaces(x,z)).some(p=>Math.abs(p.y-y)<.35)){valid=false;break;}if(airport.runways.some(r=>runwayDistance({x,z},r)<=23)){valid=false;break;}}}
 if(valid)valid=floor.streetBodyClear(a,b,{radius:.3,heights:[.25,1.1,1.85]});
 if(valid){valid=(await source.bodyClear(a,b,{radius:.3,heights:[.25,1.1,1.85]})).clear;if(!valid)stats.sourceRejected++;}
 edgeCache.set(key,valid);edgeCache.set([b.x,b.y,b.z,a.x,a.y,a.z].join(','),valid);return valid;
}
async function nearest(p){const values=[];for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){const q=await column((Math.round(p.x/step)+dx)*step,(Math.round(p.z/step)+dz)*step);if(q)values.push(q);}values.sort((a,b)=>dist(a,p)-dist(b,p));for(const q of values)if(await clear(p,q))return q;return null;}
async function route(from,to){const a=await nearest(from),b=await nearest(to);if(!a||!b)return[];const key=p=>p.x+','+p.z,open=[{p:a,cost:0,score:dist(a,b)}],costs=new Map([[key(a),0]]),parent=new Map(),points=new Map([[key(a),a]]),done=new Set();let goal=null;
 while(open.length&&done.size<14000){open.sort((a,b)=>b.score-a.score);const {p,cost}=open.pop(),k=key(p);if(done.has(k))continue;done.add(k);stats.expanded++;if(k===key(b)){goal=k;break;}
  for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const q=await column(p.x+dx*step,p.z+dz*step);if(!q)continue;const qk=key(q),next=cost+dist(p,q);if(done.has(qk)||next>=(costs.get(qk)??Infinity)||!await clear(p,q))continue;costs.set(qk,next);parent.set(qk,k);points.set(qk,q);open.push({p:q,cost:next,score:next+dist(q,b)});}}
 if(!goal)return[];const result=[];for(let k=goal;k;k=parent.get(k))result.push(point(points.get(k)));result.reverse();const full=[from,...result,to],simple=[full[0]];let at=0;while(at<full.length-1){let next=Math.min(full.length-1,at+24);while(next>at+1&&!await clear(full[at],full[next]))next--;if(!await clear(full[at],full[next]))return[];simple.push(full[next]);at=next;}return simple;
}
try{
 const top=Math.max(...station.landings.map(p=>p.y+.075))+4.2,terminalUpper={...point(station.terminalEntry),y:top},streetUpper={...point(station.streetLift),y:top};
 let start=null;const liftChecks=[];
 const candidates=[];for(const dx of[0,8,-8,16,-16,24,-24])for(const dz of[0,8,-8,16,-16,24,-24])candidates.push({x:3800+dx,z:1440+dz});
 for(const p of candidates){const ground=(await surfaces(p.x,p.z))[0];if(!ground)continue;const a={...point(ground),x:p.x-.65},b={...point(ground),x:p.x+.65},shaft=await source.bodyClear(a,b,{radius:.65,heights:[.25,top-ground.y+2.6]}),upper={...point(ground),y:top},bridge=await source.bodyClear(terminalUpper,upper,{radius:.8,heights:[.2,1.2,2.3]});liftChecks.push({point:ground,shaft,bridge});if(shaft.clear&&bridge.clear){start=point(ground);break;}}
 if(!start)throw Error('No airside lift has continuous full-height clearance');
 const access=[...station.accessPath.map(point),{...point(station.streetLift),y:top},terminalUpper,{...start,y:top},start],existingUpper=await source.bodyClear(streetUpper,terminalUpper,{radius:.8,heights:[.2,1.2,2.3]});
 if(!existingUpper.clear)throw Error('Existing upper terminal connector has a source obstruction');
 const commonChecks=[];for(let i=1;i<access.length;i++){const from=access[i-1],to=access[i],vertical=Math.hypot(to.x-from.x,to.z-from.z)<.002,check=vertical?await source.bodyClear({...from,x:from.x-.55,y:Math.min(from.y,to.y)},{...to,x:to.x+.55,y:Math.min(from.y,to.y)},{radius:.55,heights:[.2,Math.abs(to.y-from.y)+2.3]}):await source.bodyClear(from,to,{radius:i<=2?.3:.8,heights:[.2,1.2,2.3]});commonChecks.push({from:i-1,to:i,vertical,check});if(!check.clear)throw Error('Common airport access intersects original source geometry');}
 for(const stand of airport.stands){const x=-10,z=7,c=Math.cos(stand.heading),s=Math.sin(stand.heading),ground={x:stand.x+c*x+s*z,y:stand.y,z:stand.z-s*x+c*z},door={x:stand.x+c*(-2.3)+s*z,y:stand.y+4.17,z:stand.z-s*(-2.3)+c*z},walk=await route(start,ground);console.log(JSON.stringify({stand:stand.id,points:walk.length,stats,source:source.stats}));if(!walk.length)continue;
  const proof=[];for(let i=1;i<walk.length;i++){if(!await clear(walk[i-1],walk[i]))throw Error('Corridor lost source clearance');proof.push({from:i-1,to:i,bodyVolume:true,supportedFloor:true,runwayExcluded:true});}
  const stair=await source.bodyClear(ground,door,{radius:.35,heights:[.25,1.1,1.85]});if(!stair.clear)continue;paths.push({standId:stand.id,runwayId:stand.runwayId,walk,stairs:[ground,door],length:walk.slice(1).reduce((sum,p,i)=>sum+dist(walk[i],p),0),proof});
 }
 if(paths.length<2||new Set(paths.map(p=>p.runwayId)).size<2)throw Error('Passenger corridors must reach stands served by both runways');
 const core={version:1,sourceRelease:m.release,metroSignature:upgradedMetroSignature,airportSha256:hash(Buffer.from(JSON.stringify(airport))),sourceServiceSha256:hash(serviceBytes),roadSha256:m.roads.compact?.decodedSha256||hash(await fs.readFile(output+'/roads')),terminal:street,terminalFacade:point(station.terminalEntry),airsideLift:start,concourseTop:top,access,paths:paths.map(({proof,...p})=>p)},data={...core,signature:hash(Buffer.from(JSON.stringify(core)))},report={status:'passed-source-airport-passenger-corridors',privateWorldTouched:false,sourceMeshesAndNavigationChanged:false,data,checks:paths.map(({standId,proof})=>({standId,proof})),commonChecks,liftChecks,existingUpper,stats,oracle:source.stats};
 await fs.writeFile(output+'/report.json',JSON.stringify(report,null,2)+'\n');if(process.argv.includes('--write-runtime'))await fs.writeFile('worker/liberty-airport-access-data.mjs','/** Audited unchanged source floors/body volumes; regenerate with tools/build-liberty-airport-passenger-access.mjs. */\nexport const libertyAirportAccess='+JSON.stringify(data)+';\n');
 console.log(JSON.stringify({status:report.status,stands:paths.length,signature:data.signature}));
}catch(error){await fs.writeFile(output+'/failed.json',JSON.stringify({error:String(error.stack||error),paths,stats,oracle:source.stats},null,2)+'\n');throw error;}
finally{source.dispose();}
