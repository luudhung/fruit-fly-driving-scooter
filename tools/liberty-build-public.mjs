import fs from'node:fs/promises';import path from'node:path';import{createHash}from'node:crypto';
/** Produce a deployment-only public tree. Source/old releases remain intact;
 * neural/body assets retain their existing lifecycle and are not stripped. */
export async function prepareLibertyBuildPublic(project){
 const source=path.join(project,'public'),work=path.join(project,'work');await fs.mkdir(work,{recursive:true});const destination=await fs.mkdtemp(path.join(work,'gta-public-'));
 try{
  const mapRoot=path.join(source,'maps/liberty-city'),manifestBytes=await fs.readFile(path.join(mapRoot,'manifest.json')),manifest=JSON.parse(manifestBytes),release=manifest.release;
  if(!/^[a-f0-9]{16}$/.test(release))throw Error('Production map must use an immutable published release');
  const releaseRoot=path.join(mapRoot,release),report=JSON.parse(await fs.readFile(path.join(releaseRoot,'release-files.json')));
  if(report.release!==release||!Array.isArray(report.records)||report.records.length!==report.files)throw Error('Invalid current map release inventory');
  const records=new Set();let bytes=0;
  for(const record of report.records){
   if(typeof record.path!=='string'||record.path.includes('\\')||record.path.split('/').some(p=>!p||p==='.'||p==='..')||path.isAbsolute(record.path)||records.has(record.path)||!/^[a-f0-9]{64}$/.test(record.sha256))throw Error('Invalid map release dependency');records.add(record.path);
   const input=path.join(releaseRoot,record.path),buffer=await fs.readFile(input);if(buffer.length!==record.bytes||createHash('sha256').update(buffer).digest('hex')!==record.sha256)throw Error('Current map release fingerprint mismatch: '+record.path);
   const target=path.join(destination,'maps/liberty-city',release,record.path);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,buffer);bytes+=buffer.length;
  }
  // Reject any externally referenced, old-release or missing typed manifest
  // dependency. sourceUrl fields are provenance, not network dependencies.
  const validate=url=>{if(typeof url!=='string'||!url.startsWith(release+'/')||!records.has(url.slice(release.length+1)))throw Error('Manifest references an unpublished/old map dependency');};
  // Exporter per-tile navigation/collision diagnostics are not runtime assets.
  // Follow exactly the typed fields consumed by the renderer and publisher.
  for(const asset of[manifest.codeCrossings,manifest.pavementPatches,manifest.anchorAccess,manifest.roadRepairs,manifest.buildingUses,manifest.tunnels,manifest.facadeRecipes,manifest.overview,...(manifest.overviewTiles||[]),manifest.roads,manifest.roads?.bvh,manifest.roads?.drivingMask,manifest.roads?.dryMask,manifest.greenery,manifest.greenery?.bvh,manifest.markings,manifest.authoredMarkings,manifest.services,manifest.cartography,...(manifest.tiles||[])])if(asset)validate(asset.url);
  for(const tile of [...(manifest.tiles||[]),...(manifest.overviewTiles||[])])for(const texture of tile.textures||[])validate(texture.url);
  if(manifest.navigation)validate(typeof manifest.navigation==='string'?manifest.navigation:manifest.navigation.url);
  for(const key of['entrances','entrancesURL'])if(typeof manifest[key]==='string')validate(manifest[key]);
  await fs.writeFile(path.join(destination,'maps/liberty-city/manifest.json'),manifestBytes);await fs.copyFile(path.join(releaseRoot,'release-files.json'),path.join(destination,'maps/liberty-city',release,'release-files.json'));
  for(const entry of await fs.readdir(source,{withFileTypes:true}))if(entry.name!=='maps')await fs.cp(path.join(source,entry.name),path.join(destination,entry.name),{recursive:true});
  await fs.writeFile(path.join(destination,'liberty-build.json'),JSON.stringify({version:1,release,mapDependencies:records.size,mapBytes:bytes,legacyMapReleasesIncluded:0,sourceAssetsMutated:false})+'\n');
  return destination;
 }catch(error){await fs.rm(destination,{recursive:true,force:true});throw error;}
}

/** Final output audit, after Vite/plugins have written the deployment tree. */
export async function verifyLibertyBuildPublic(output){
 const mapRoot=path.join(output,'maps/liberty-city'),manifest=JSON.parse(await fs.readFile(path.join(mapRoot,'manifest.json'))),build=JSON.parse(await fs.readFile(path.join(output,'liberty-build.json'))),release=manifest.release;
 if(!/^[a-f0-9]{16}$/.test(release)||build.release!==release||build.legacyMapReleasesIncluded!==0)throw Error('Deployment current map identity mismatch');
 if(JSON.stringify((await fs.readdir(path.join(output,'maps'))).sort())!==JSON.stringify(['liberty-city'])||JSON.stringify((await fs.readdir(mapRoot)).sort())!==JSON.stringify([release,'manifest.json'].sort()))throw Error('Deployment contains an old or unexpected map');
 const folder=path.join(mapRoot,release),inventory=JSON.parse(await fs.readFile(path.join(folder,'release-files.json')));
 if(inventory.release!==release||inventory.records?.length!==inventory.files||inventory.files!==build.mapDependencies)throw Error('Deployment map inventory mismatch');
 const actual=[];async function walk(root,prefix=''){for(const entry of await fs.readdir(root,{withFileTypes:true})){const key=prefix+entry.name;if(entry.isDirectory())await walk(path.join(root,entry.name),key+'/');else if(entry.isFile())actual.push(key);else throw Error('Deployment map contains a non-file dependency');}}await walk(folder);
 const expected=['release-files.json',...inventory.records.map(r=>r.path)].sort();if(JSON.stringify(actual.sort())!==JSON.stringify(expected))throw Error('Deployment map has missing or unlisted dependencies');
 let bytes=0;for(const record of inventory.records){if(typeof record.path!=='string'||record.path.includes('\\')||record.path.split('/').some(p=>!p||p==='.'||p==='..')||path.isAbsolute(record.path))throw Error('Unsafe deployment map path');const buffer=await fs.readFile(path.join(folder,record.path));bytes+=buffer.length;if(buffer.length!==record.bytes||createHash('sha256').update(buffer).digest('hex')!==record.sha256)throw Error('Deployment map dependency fingerprint mismatch');}
 if(bytes!==build.mapBytes)throw Error('Deployment map byte count mismatch');
 for(const oldPage of['play.html','bench.html','upstream.html']){try{await fs.access(path.join(output,oldPage));}catch(error){if(error.code==='ENOENT')continue;throw error;}throw Error('Deployment contains a reference city entry point: '+oldPage);}
}
