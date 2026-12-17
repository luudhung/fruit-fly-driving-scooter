import fs from'node:fs/promises';import path from'node:path';import{chooseLibertyCompactAsset}from'./liberty-compact-assets.mjs';
const root=path.resolve(process.argv[2]),file=root+'/manifest.json',m=JSON.parse(await fs.readFile(file)),records=[];
for(const asset of[m.roads,m.roads.bvh,m.roads.drivingMask,m.roads.dryMask,m.navigation,m.anchorAccess,m.overview]){
 if(!asset||asset.compact)continue;const original=asset.url,raw=await fs.readFile(root+'/'+original),packed=chooseLibertyCompactAsset(raw,{sourceUrl:original}),url=original+(packed.compact?'.lcpc':'');await fs.writeFile(root+'/'+url,packed.bytes);asset.url=url;asset.bytes=packed.bytes.length;if(packed.compact)asset.compact=packed.compact;records.push({source:original,url,decodedBytes:raw.length,storedBytes:asset.bytes});console.log(JSON.stringify(records.at(-1)));
}
await fs.writeFile(file,JSON.stringify(m));await fs.writeFile(root+'/compact-street-assets-report.json',JSON.stringify(records,null,2));
