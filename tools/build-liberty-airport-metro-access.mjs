/** Move only the airport street lift, from a garage roof to a real terminal
 * sidewalk, with an audited short detour around source sidewalk furniture. Keep the fleet, platforms, source meshes and road graph intact. */
import fs from'node:fs/promises';import path from'node:path';
import{decodeLibertyCompactAssetNode as decode}from'./liberty-compact-assets.mjs';
import{createLibertySourceClearance}from'./liberty-source-clearance.mjs';
import{createLibertyFloorRouter}from'./liberty-floor-router.mjs';
import{metroLayout,sourceMetroSignature}from'../worker/liberty-metro-layout-data.mjs';
import{metroLayoutSignature}from'../worker/liberty-metro-layout.mjs';
const root='public/maps/liberty-city',manifestFile=root+'/manifest.json',m=JSON.parse(await fs.readFile(manifestFile)),out='work/airport-metro-terminal';await fs.mkdir(out,{recursive:true});
for(const[key,asset]of[['roads',m.roads],['bvh',m.roads.bvh],['mask',m.roads.drivingMask]])await fs.writeFile(path.join(out,key),decode(await fs.readFile(root+'/'+asset.url)));
await fs.writeFile(out+'/manifest.json',JSON.stringify({roads:{url:'roads',bvh:{url:'bvh'},drivingMask:{url:'mask'}}}));
const floors=await createLibertyFloorRouter(out),source=await createLibertySourceClearance(manifestFile),walks=JSON.parse(await fs.readFile('src/generated/liberty-public-walks.json')),layout=structuredClone(metroLayout),station=layout.stations.find(p=>p.id==='airport'),old={...station},top=Math.max(...station.landings.map(p=>p.y+.075))+4.2,checks=[];
const seeds=walks.points.filter(p=>p.airportTerminal).sort((a,b)=>a.x-b.x||b.z-a.z);
let chosen=null;
try{
 for(const seed of seeds){
  const offsets=[[0,0]];for(let radius=1;radius<=12;radius++)for(let n=0;n<32;n++)offsets.push([Math.cos(n*Math.PI/16)*radius,Math.sin(n*Math.PI/16)*radius]);
  for(const[dx,dz,raise]of offsets.flatMap(([x,z])=>[0,.6,1.1,1.6].map(r=>[x,z,r]))){
   const x=seed.x+dx,z=seed.z+dz,p=floors.surfaces(x,z).filter(p=>!p.driving&&Math.abs(p.y-seed.y)<.4)[0];if(!p)continue;
   const entry={x,y:p.y+raise,z},floorProbes=[];
   for(const sx of[-.55,0,.55])for(const sz of[-.55,0,.55])floorProbes.push(floors.surfaces(x+sx,z+sz).some(q=>!q.driving&&Math.abs(q.y-p.y)<.3));
   if(!floorProbes.every(Boolean)){checks.push({entry,floor:false,floorProbes});continue;}
   if(!floors.streetBodyClear({...entry,x:x-.55},{...entry,x:x+.55},{radius:.55,heights:[.15,top-entry.y+3.2]}))continue;
   const shaft=await source.bodyClear({...entry,x:x-.55},{...entry,x:x+.55},{radius:.55,heights:[.15,top-entry.y+3.2]});
   if(!shaft.clear){checks.push({entry,shaft});continue;}
   const accessPaths=raise?[[seed,{x:seed.x+dx*.5,y:entry.y,z:seed.z+dz*.5},entry]]:[[seed,entry]];
   if(!raise)for(const offset of[-1.2,1.2,-1.8,1.8,-2.4,2.4]){
    accessPaths.push([seed,{...seed,x:seed.x+offset},{...entry,x:seed.x+offset},entry]);
    accessPaths.push([seed,{...seed,z:seed.z+offset},{...entry,z:seed.z+offset},entry]);
   }
   let accessPath=null;
   for(const path of accessPaths){let valid=true;
    for(let i=1;i<path.length&&valid;i++){const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<.002)continue;
     for(let d=0;d<=length+.001&&valid;d+=.25)for(const side of[-.24,0,.24]){const t=Math.min(1,d/length),x=a.x+dx*t-dz/length*side,z=a.z+dz*t+dx/length*side;if(!raise&&!floors.surfaces(x,z).some(q=>!q.driving&&Math.abs(q.y-(a.y+(b.y-a.y)*t))<.3)){valid=false;break;}}
     const bodyOptions={radius:raise?.55:.24,heights:[.35,1.1,1.8]};if(valid&&!floors.streetBodyClear(a,b,bodyOptions))valid=false;if(valid&&!(await source.bodyClear(a,b,bodyOptions)).clear)valid=false;
    }if(valid){accessPath=path.map(({x,y,z})=>({x,y,z}));break;}
   }
   if(!accessPath)continue;
   const bridges=[];for(const landing of station.landings){const a={...entry,y:top-.16},b={...landing,y:top-.16};bridges.push(await source.bodyClear(a,b,{radius:.9,heights:[.01,1.4,2.8]}));}
   checks.push({entry,seedId:seed.nodeId,shaft,accessPath,bridges});if(bridges.every(p=>p.clear)){chosen={entry,seed,accessPath,constructedAccess:raise>0};break;}
  }if(chosen)break;
 }
 if(!chosen)throw Error('No terminal sidewalk has full-height lift and continuous concourse clearance');
 Object.assign(station,{x:chosen.seed.x,y:chosen.seed.y,z:chosen.seed.z,streetLift:chosen.entry,streetLiftWidth:1.1,constructedAccess:chosen.constructedAccess,accessPath:chosen.accessPath});const signature=metroLayoutSignature(layout),report={status:'passed-source-terminal-metro-clearance',sourceRelease:m.release,productionTouched:false,scope:'Constructed terminal access ramp, compact lift, and guarded upper concourse. Source meshes and source navigation graph unchanged; no route through the parking garage. Fleet and platforms unchanged.',originalGarageRoofEntry:{x:3588,y:16.22492371054534,z:1363},previousStreetLift:old,streetLift:station,sourceSidewalk:chosen.seed,concourseTop:top,layoutSignature:signature,checks,oracle:source.stats};
 await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--write-runtime'))await fs.writeFile('worker/liberty-metro-layout-data.mjs','/** Source layout; airport terminal entry reviewed by tools/build-liberty-airport-metro-access.mjs. */\nexport const sourceMetroSignature='+JSON.stringify(sourceMetroSignature)+';\nexport const upgradedMetroSignature='+JSON.stringify(signature)+';\nexport const metroLayout='+JSON.stringify(layout)+';\n');
 console.log(JSON.stringify({status:report.status,oldLift:old,station,seed:chosen.seed.nodeId,checks:checks.length,signature}));
}catch(error){await fs.writeFile(out+'/failed.json',JSON.stringify({error:error.message,checks,oracle:source.stats},null,2)+'\n');throw error;}finally{source.dispose();}
