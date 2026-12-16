import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {parseLibertyManifest} from '../src/liberty-map-manifest.ts';
import {decodeLibertyCompactAsset,readLibertyCompactHeader} from '../src/liberty-compact-assets.ts';

/** Publish only browser dependencies, never the downloaded scene, raw navigation,
 * diagnostic assets, or any saved city state. Old city assets are untouched. */
export async function publishLibertyAssets(source,destination){
 source=path.resolve(source);destination=path.resolve(destination);
 const manifest=parseLibertyManifest(JSON.parse(await fs.readFile(path.join(source,'manifest.json'),'utf8')));
 const files=new Set(),assetMetadata=new Map(),validated=new Set(),compactHeaders=new Map();
 const add=(relative,base='')=>{
  if(typeof relative!=='string'||/^[a-z]+:/i.test(relative)||relative.startsWith('/'))throw Error('Expected a local map dependency');
  const resolved=path.resolve(source,base,relative);
  if(!resolved.startsWith(source+path.sep))throw Error('Map dependency escapes export directory');
  const key=path.relative(source,resolved).split(path.sep).join('/');files.add(key);return key;
 };
 const addAsset=asset=>{if(!asset)return;const key=add(asset.url),records=assetMetadata.get(key)||[];records.push(asset);assetMetadata.set(key,records);};
 for(const asset of [manifest.codeCrossings,manifest.pavementPatches,manifest.anchorAccess,manifest.roadRepairs,manifest.buildingUses,manifest.tunnels,manifest.facadeRecipes,manifest.overview,...(manifest.overviewTiles||[]),manifest.roads,manifest.roads?.drivingMask,manifest.roads?.dryMask,manifest.greenery,manifest.roads?.bvh,manifest.greenery?.bvh,manifest.markings,manifest.authoredMarkings,manifest.services,manifest.cartography,...manifest.tiles])addAsset(asset);
 const metadata=typeof manifest.navigation==='string'?manifest.navigation:manifest.navigation?.url;
 if(typeof metadata==='string'){if(typeof manifest.navigation==='object')addAsset(manifest.navigation);else add(metadata);}
 if(typeof manifest.entrances==='string')add(manifest.entrances);
 if(typeof manifest.entrancesURL==='string')add(manifest.entrancesURL);
 // sourceUrl is a provenance key, not a dependency. Only the stored .lcpc file
 // is published; original-byte fingerprints are independently verified here.
 const decode=async(relative,stored)=>{
  const buffer=stored.buffer.slice(stored.byteOffset,stored.byteOffset+stored.byteLength),header=readLibertyCompactHeader(buffer),metadata=assetMetadata.get(relative)||[];
  if(relative.endsWith('.lcpc')!==!!header)throw Error('Liberty compact extension/header mismatch: '+relative);
  for(const asset of metadata){
   if(asset.bytes!==undefined&&asset.bytes!==stored.length)throw Error('Map asset byte count mismatch: '+relative);
   if(header&&!asset.compact)throw Error('Missing Liberty compact metadata: '+relative);
   if(asset.compact&&(!header||asset.compact.decodedBytes!==header.decodedBytes||asset.compact.decodedSha256!==header.decodedSha256))throw Error('Liberty compact metadata mismatch: '+relative);
  }
  const bytes=Buffer.from(await decodeLibertyCompactAsset(buffer,{compact:metadata.find(a=>a.compact)?.compact}));
  validated.add(relative);if(header)compactHeaders.set(relative,header);return bytes;
 };
 for(const relative of [...files])if(/\.glb(?:\.lcpc)?$/.test(relative)){
  const bytes=await decode(relative,await fs.readFile(path.join(source,relative)));
  if(bytes.length<20||bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length||bytes.readUInt32LE(16)!==0x4e4f534a||bytes.readUInt32LE(12)>bytes.length-20)throw Error('Invalid map GLB '+relative);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  for(const dependency of [...(json.images||[]),...(json.buffers||[])])if(dependency.uri)add(dependency.uri,path.dirname(relative));
 }
 const records=[];const hash=crypto.createHash('sha256');
 for(const relative of [...files].sort()){
  const bytes=await fs.readFile(path.join(source,relative)),sha256=crypto.createHash('sha256').update(bytes).digest('hex');
  if(!validated.has(relative))await decode(relative,bytes);
  const compact=compactHeaders.get(relative);
  records.push({path:relative,bytes:bytes.length,sha256,...(compact?{decodedBytes:compact.decodedBytes,decodedSha256:compact.decodedSha256}:{})});hash.update(relative+'\0'+sha256+'\n');
 }
 const release=hash.digest('hex').slice(0,16),root=path.join(destination,release);
 for(const record of records){
  const target=path.join(root,record.path);await fs.mkdir(path.dirname(target),{recursive:true});
  try{
   const existing=await fs.readFile(target);if(crypto.createHash('sha256').update(existing).digest('hex')!==record.sha256)throw Error('Refusing to overwrite a different map release file');
  }catch(error){if(error.code!=='ENOENT')throw error;await fs.copyFile(path.join(source,record.path),target);}
 }
 const url=relative=>release+'/'+relative;
 if(manifest.codeCrossings)manifest.codeCrossings.url=url(manifest.codeCrossings.url);
 if(manifest.pavementPatches)manifest.pavementPatches.url=url(manifest.pavementPatches.url);
 if(manifest.anchorAccess)manifest.anchorAccess.url=url(manifest.anchorAccess.url);
 if(manifest.buildingUses)manifest.buildingUses.url=url(manifest.buildingUses.url);
 if(manifest.roadRepairs)manifest.roadRepairs.url=url(manifest.roadRepairs.url);
 if(manifest.tunnels)manifest.tunnels.url=url(manifest.tunnels.url);
 if(manifest.facadeRecipes)manifest.facadeRecipes.url=url(manifest.facadeRecipes.url);
 if(manifest.overview)manifest.overview.url=url(manifest.overview.url);
 if(manifest.roads)manifest.roads.url=url(manifest.roads.url);
 if(manifest.roads?.dryMask)manifest.roads.dryMask.url=url(manifest.roads.dryMask.url);
 if(manifest.roads?.drivingMask)manifest.roads.drivingMask.url=url(manifest.roads.drivingMask.url);
 if(manifest.greenery)manifest.greenery.url=url(manifest.greenery.url);
 if(manifest.roads?.bvh)manifest.roads.bvh.url=url(manifest.roads.bvh.url);
 if(manifest.greenery?.bvh)manifest.greenery.bvh.url=url(manifest.greenery.bvh.url);
 if(manifest.markings)manifest.markings.url=url(manifest.markings.url);
 if(manifest.authoredMarkings)manifest.authoredMarkings.url=url(manifest.authoredMarkings.url);
 if(manifest.services)manifest.services.url=url(manifest.services.url);
 if(manifest.cartography)manifest.cartography.url=url(manifest.cartography.url);
 for(const tile of [...manifest.tiles,...(manifest.overviewTiles||[])]){tile.url=url(tile.url);for(const texture of tile.textures||[])texture.url=url(texture.url);}
 if(typeof manifest.navigation==='string')manifest.navigation=url(manifest.navigation);
 else if(typeof manifest.navigation?.url==='string')manifest.navigation.url=url(manifest.navigation.url);
 if(typeof manifest.entrances==='string')manifest.entrances=url(manifest.entrances);
 if(typeof manifest.entrancesURL==='string')manifest.entrancesURL=url(manifest.entrancesURL);
 manifest.release=release;
 const report={release,files:records.length,bytes:records.reduce((n,r)=>n+r.bytes,0),records};
 await fs.writeFile(path.join(root,'release-files.json'),JSON.stringify(report));
 await fs.writeFile(path.join(destination,'manifest.json.tmp'),JSON.stringify(manifest));
 await fs.rename(path.join(destination,'manifest.json.tmp'),path.join(destination,'manifest.json'));
 return{release,files:report.files,bytes:report.bytes,destination};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(!process.argv[2]||!process.argv[3])throw Error('Usage: node tools/publish-liberty-assets.mjs <export-directory> <public-map-directory>');
 console.log(JSON.stringify(await publishLibertyAssets(process.argv[2],process.argv[3])));
}
