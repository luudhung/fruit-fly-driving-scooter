import fs from'node:fs/promises';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import{decodeLibertyCompactAssetNode as decode}from'./liberty-compact-assets.mjs';
import{createLibertyStreetNames,libertyStreetDistrict}from'../worker/liberty-street-names.mjs';
const proof='validation/liberty-integration/nyc-street-signs',root='public/maps/liberty-city/',m=JSON.parse(await fs.readFile(root+'manifest.json'));
const nyc=JSON.parse(await fs.readFile(proof+'/references/nyc-street-names.json')),nj=JSON.parse(await fs.readFile(proof+'/references/nj-street-names.json'));
const verified=new Map(nyc.names.map(r=>[r.Borough+'|'+r.Street_NM.trim(),r.Street_NM.trim()]));for(const name of nj.names)verified.set('New Jersey|'+name,name);
const normalized=new Set([...verified.keys()].map(k=>k.toLowerCase().replace(/[.\s]+/g,''))),hasName=(borough,name)=>normalized.has((borough+'|'+name).toLowerCase().replace(/[.\s]+/g,''));
const profile=(borough,xmin,xmax,zmin,zmax,ns,ew)=>{
 const rows=(names,min,max)=>names.map((name,i)=>{assert.ok(hasName(borough,name)||borough==='Manhattan'&&(hasName(borough,'East '+name)||hasName(borough,'West '+name)),'Missing official name: '+borough+' / '+name);const row={at:+(min+(max-min)*i/Math.max(1,names.length-1)).toFixed(3),name};if(borough==='Manhattan'&&(!hasName(borough,name)||/^\d+ Street$/.test(name))){const east=hasName(borough,'East '+name),west=hasName(borough,'West '+name);if(east||west){row.eastName=(east?'East ':'West ')+name;row.westName=(west?'West ':'East ')+name;}}return row;});
 return{referenceBorough:borough,northSouth:rows(ns,xmin,xmax),eastWest:rows(ew,zmin,zmax)};
};
const profiles={
 algonquin:profile('Manhattan',730,1660,0,2550,
  ['West Street','West End Avenue','Amsterdam Avenue','Broadway','Central Park West','Avenue of the Americas','5 Avenue','Madison Avenue','Park Avenue','Lexington Avenue','3 Avenue','2 Avenue','1 Avenue'],
  ['155 Street','145 Street','135 Street','125 Street','116 Street','110 Street','106 Street','96 Street','86 Street','79 Street','72 Street','66 Street','62 Street','59 Street','57 Street','50 Street','42 Street','34 Street','23 Street','14 Street','Houston Street','Canal Street','Chambers Street','Fulton Street','Wall Street','Battery Place']),
 alderney:profile('New Jersey',-700,520,0,2450,
  ['Schuyler Ave','Palisade Ave','John F Kennedy Blvd','Central Ave','Bergenline Ave','Park Ave','Garden St','Willow Ave','Hudson St','River Rd'],
  ['92nd St','60th St','Paterson Plank Rd','Secaucus Rd','14th St','12th St','Observer Hwy','Newark St','Harrison Ave','Newark Tpke','Duncan Ave','Union Tpke','Fish House Rd','Passaic Ave']),
 bohan:profile('Bronx',1800,2750,-120,620,
  ['Jerome Avenue','Grand Concourse','Morris Avenue','Park Avenue','3 Avenue','Lincoln Avenue','Willis Avenue','Brook Avenue','St Ann\'s Avenue','Southern Boulevard'],
  ['East Tremont Avenue','East 180 Street','East 174 Street','East 167 Street','East 161 Street','East 149 Street','East 138 Street','East 135 Street']),
 dukes:profile('Queens',1770,3900,590,1440,
  ['Vernon Boulevard','21 Street','31 Street','Steinway Street','48 Street','Woodhaven Boulevard','Main Street','Kissena Boulevard','Francis Lewis Boulevard','Lefferts Boulevard','Rockaway Boulevard'],
  ['Ditmars Boulevard','Astoria Boulevard','Northern Boulevard','Broadway','Roosevelt Avenue','Queens Boulevard','Jamaica Avenue','Hillside Avenue','Liberty Avenue']),
 broker:profile('Brooklyn',1770,3450,1480,2670,
  ['Columbia Street','Court Street','Smith Street','4 Avenue','5 Avenue','Flatbush Avenue','Bedford Avenue','Nostrand Avenue','Utica Avenue','Kings Highway','Ocean Parkway'],
  ['Fulton Street','Atlantic Avenue','Eastern Parkway','Union Street','Carroll Street','Prospect Avenue','Church Avenue','Cortelyou Road','Avenue H','Avenue J','Avenue M','Avenue U','Neptune Avenue','Surf Avenue'])
};
// Numeric Manhattan names acquire E/W on display, while retaining one shared
// corridor row. Validate both actual directional spellings against DCP.
for(const r of profiles.algonquin.eastWest)if(/^\d+ Street$/.test(r.name))assert.ok(hasName('Manhattan','East '+r.name)||hasName('Manhattan','West '+r.name));
const roads=JSON.parse(await fs.readFile('work/all-source-streets-v4/source-streets.json')),objects=new Map();
for(const r of roads.records)if(r.role==='road'||r.role==='walk'&&/bkn_mhb.*road/i.test(r.sourceObject)){
 const key=r.sourceObject,previous=objects.get(key)||{id:key,bounds:structuredClone(r.bounds),materials:[]};
 for(let i=0;i<3;i++){previous.bounds.min[i]=Math.min(previous.bounds.min[i],r.bounds.min[i]);previous.bounds.max[i]=Math.max(previous.bounds.max[i],r.bounds.max[i]);}
 previous.materials.push(r.sourceMaterial);objects.set(key,previous);
}
const freeway=p=>{const d=libertyStreetDistrict(p.x,p.z);return d==='alderney'?p.z>1300?'Pulaski Skyway':'New Jersey Turnpike':d==='algonquin'?p.x<1150?'Henry Hudson Parkway':'Franklin D. Roosevelt Drive':d==='bohan'?p.x<2200?'Major Deegan Expressway':'Bruckner Expressway':d==='dukes'?p.x>3100?'Van Wyck Expressway':'Grand Central Parkway':p.z>2350?'Belt Parkway':'Brooklyn Queens Expressway';};
const links=[];
for(const row of objects.values()){
 const p={x:(row.bounds.min[0]+row.bounds.max[0])/2,y:(row.bounds.min[1]+row.bounds.max[1])/2,z:(row.bounds.min[2]+row.bounds.max[2])/2},text=row.id+' '+row.materials.join(' ');
 let kind,name;
 if(/freew.*exit|offramp|onramp|freew.*ramp|hiway.*ramp/i.test(text)){kind='access';name='Access to '+(/bkn_mhb/i.test(row.id)?'Manhattan Bridge':freeway(p));}
 else if(/freew(?:a|y|ye|ay)|hiway|highway/i.test(row.id)&&!/strut|wall|leg|support/i.test(row.id)){kind='expressway';name=freeway(p);}
 else if(/bkn_mhb|mhb_.*road|mhb_.*deck/i.test(row.id)){kind='bridge';name='Manhattan Bridge';}
 else if(/bkn_bb.*road|bb_.*road|brooklyn.*bridge/i.test(row.id)){kind='bridge';name='Brooklyn Bridge';}
 else if(/booth|lincoln|tunnelblock.*mh4/i.test(row.id)){kind='tunnel';name='Lincoln Tunnel';}
 if(kind)links.push({id:row.id,kind,name,district:libertyStreetDistrict(p.x,p.z),bounds:row.bounds,sourceObjects:[row.id],directionVerified:false});
}
// Public GTA landmarks register by the same proven source translation as the
// building directory. These are naming zones, never new bridge geometry.
const bridgeNames=[['Hickey Bridge','George Washington Bridge',604,604,230,40],['Northwood Heights Bridge','Alexander Hamilton Bridge',1414,71,360,180],['Dukes Bay Bridge','Throgs Neck Bridge',2729,445,90,240],['Broker Bridge','Brooklyn Bridge',1966,2182,440,55],['Algonquin Bridge','Manhattan Bridge',1812,1513,440,50],['East Borough Bridge','Robert F. Kennedy Bridge',1862,587,360,330]];
for(const[gta,name,x,z,dx,dz]of bridgeNames)links.push({id:'bridge-name:'+gta,kind:'bridge',name,district:libertyStreetDistrict(x,z),bounds:{min:[x-dx,20,z-dz],max:[x+dx,80,z+dz]},sourceObjects:[],referenceName:gta,directionVerified:false});
const bytes=decode(await fs.readFile(root+m.codeCrossings.url)),count=bytes.readUInt32LE(8),jsonBytes=bytes.readUInt32LE(12),offset=bytes.readUInt32LE(16),groups=JSON.parse(bytes.subarray(20,20+jsonBytes)),p=new Float32Array(bytes.buffer,bytes.byteOffset+offset,count*3),uv=new Float32Array(bytes.buffer,bytes.byteOffset+offset+count*12,count*2),junctions=[];
for(const g of groups){
 let area=0,x=0,y=0,z=0,heading=0;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=g.start;i<g.start+g.count;i+=3){const a=i*3,b=a+3,c=a+6,w=Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]))/2;if(w<1e-8)continue;area+=w;x+=(p[a]+p[b]+p[c])/3*w;y+=(p[a+1]+p[b+1]+p[c+1])/3*w;z+=(p[a+2]+p[b+2]+p[c+2])/3*w;
  const u=uv[(i+1)*2]-uv[i*2],v=uv[(i+1)*2+1]-uv[i*2+1],u2=uv[(i+2)*2]-uv[i*2],v2=uv[(i+2)*2+1]-uv[i*2+1],det=u*v2-u2*v;if(Math.abs(det)>1e-8)heading=Math.atan2(((p[b]-p[a])*v2-(p[c]-p[a])*v)/det,((p[b+2]-p[a+2])*v2-(p[c+2]-p[a+2])*v)/det);
  for(const a0 of[a,b,c])for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[a0+k]);max[k]=Math.max(max[k],p[a0+k]);}
 }
 if(!area)continue;const center={x:x/area,y:y/area,z:z/area};if(junctions.some(j=>Math.hypot(j.x-center.x,j.z-center.z)<18&&Math.abs(j.y-center.y)<2))continue;
 junctions.push({id:g.id,...Object.fromEntries(Object.entries(center).map(([k,v])=>[k,+v.toFixed(3)])),heading:+heading.toFixed(6),bounds:{min,max},directionVerified:false});
}
const data={version:1,coordinateSpace:'native-y-up',provenance:{method:'fictional-network-naming-plan',notice:'Names are adapted by borough and street corridor to the existing fictional Liberty City network. This is not a georeferenced reproduction of NYC, nor verified real NYC exit numbering. Traffic direction is never inferred from a real NYC name.',sources:[nyc.url,nj.url,'https://www.grandtheftwiki.com/Bridges_in_GTA_IV'],sourceRelease:m.release},profiles,links,junctions};
const directory=createLibertyStreetNames(data);for(const j of junctions){j.names=[directory.base(j,j.heading).name,directory.base(j,j.heading+Math.PI/2).name];}
const graph=JSON.parse(decode(await fs.readFile(root+m.navigation.url)));let carNodes=0,named=0;
for(const n of graph.nodes)if((n[3]??3)&2){carNodes++;const found=directory.at({x:n[0],y:n[1],z:n[2]},0);if(found?.name)named++;}assert.equal(named,carNodes);
await fs.writeFile('worker/liberty-street-name-data.mjs','// Generated by tools/build-liberty-street-names.mjs. Display only.\nexport const libertyStreetNameData='+JSON.stringify(data)+';\n');
const report={status:'passed',release:m.release,carNodes,namedCarNodes:named,junctions:junctions.length,sourceAttributedLinks:links.length,sourceAttributedAccesses:links.filter(x=>x.kind==='access').length,oneWayClaims:0,privateWorldTouched:false,namingMethod:data.provenance,sourceRoadFingerprint:m.roads.compact.decodedSha256};await fs.writeFile(proof+'/coverage.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
