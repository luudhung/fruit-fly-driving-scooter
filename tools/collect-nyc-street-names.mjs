/** Public street-name facts only. No live game API or private city save. */
import fs from'node:fs/promises';import path from'node:path';
const out=path.resolve(process.argv[2]||'validation/liberty-integration/nyc-street-signs/references');await fs.mkdir(out,{recursive:true});
async function distinct(url,fields,where){
 const result=[];for(let offset=0;offset<20000;offset+=2000){
  const query=new URLSearchParams({f:'json',where,outFields:fields.join(','),returnDistinctValues:'true',returnGeometry:'false',orderByFields:fields.join(','),resultOffset:String(offset),resultRecordCount:'2000'});
  const response=await fetch(url+'?'+query,{signal:AbortSignal.timeout(30000)}),data=await response.json();if(!response.ok||data.error||!Array.isArray(data.features))throw Error('Public street-name reference unavailable');
  for(const row of data.features){if(!fields.every(key=>typeof row.attributes?.[key]==='string'))throw Error('Unexpected street-name schema');result.push(row.attributes);}
  if(!data.exceededTransferLimit)return result;
 }
 throw Error('Street-name reference exceeds collection bound; review before importing');
}
const nyc='https://services5.arcgis.com/GfwWNkhOj9bNBqoJ/arcgis/rest/services/DCM_Street_Center_Line/FeatureServer/0/query',where="Borough <> 'Staten Island' AND Build_Status IN ('Improved','Part_improved')";
const rows=await distinct(nyc,['Borough','Street_NM'],where),names=[...new Map(rows.map(r=>[r.Borough+'|'+r.Street_NM,r])).values()];
await fs.writeFile(path.join(out,'nyc-street-names.json'),JSON.stringify({source:'NYC Department of City Planning, DCM Street Center Line',url:nyc,fetchedAt:new Date().toISOString(),query:where,names},null,2)+'\n');
const nj='https://services3.arcgis.com/Stu7jwuXrnM0myT0/ArcGIS/rest/services/HudsonCountyRoads2024/FeatureServer/8/query',jersey=await distinct(nj,['PRIME_NAME'],'PRIME_NAME IS NOT NULL');
await fs.writeFile(path.join(out,'nj-street-names.json'),JSON.stringify({source:'NJOGIS / NJDOT, Hudson County Roads 2024',url:nj,fetchedAt:new Date().toISOString(),names:[...new Set(jersey.map(r=>r.PRIME_NAME))]},null,2)+'\n');
console.log(JSON.stringify({nycNames:names.length,njNames:jersey.length,privateWorldTouched:false}));
