import {validLibertyCompactMetadata,type LibertyCompactMetadata} from './liberty-compact-assets.ts';
export type LibertyVector=[number,number,number];
export type LibertyBounds={min:LibertyVector;max:LibertyVector};
export type LibertyAsset={url:string;bytes:number;gpuBytes?:number;triangles?:number;compact?:LibertyCompactMetadata};
export type LibertyTile=LibertyAsset&{id:string;bounds:LibertyBounds;streamingBounds?:LibertyBounds};
export type LibertyMapManifest={
 version:1;name:string;release?:string;bounds:LibertyBounds;spawn:{position:LibertyVector;heading?:number;tileId?:string};
 buildingUses?:LibertyAsset;
 roadRepairs?:LibertyAsset;
 pavementPatches?:LibertyAsset;
 codeCrossings?:LibertyAsset;
 anchorAccess?:LibertyAsset;
 tunnels?:LibertyAsset;
 facadeRecipes?:LibertyAsset;
 overview?:LibertyAsset;overviewTiles?:LibertyTile[];tiles:LibertyTile[];
 roads?:LibertyAsset&{bvh?:LibertyAsset;drivingMask?:LibertyAsset;dryMask?:LibertyAsset};
 greenery?:LibertyAsset&{bvh?:LibertyAsset};
 markings?:LibertyAsset;
 authoredMarkings?:LibertyAsset;
 services?:LibertyAsset;
 cartography?:LibertyAsset&{bounds?:LibertyBounds};
 /** Exported asset coordinates, when not already baked into world coordinates. */
 transform?:number[];
 navigation?:string|Record<string,unknown>;
 buildings?:unknown[];
 windowBuildings?:LibertyBounds[];
 windowExclusions?:LibertyBounds[];
};

const finite=(v:unknown)=>typeof v==='number'&&Number.isFinite(v);
const vector=(v:unknown):v is LibertyVector=>Array.isArray(v)&&v.length===3&&v.every(finite);
function bounds(v:unknown):v is LibertyBounds{
 if(!v||typeof v!=='object')return false;const b=v as LibertyBounds;
 return vector(b.min)&&vector(b.max)&&b.min.every((n,i)=>n<=b.max[i]);
}
function asset(v:unknown):v is LibertyAsset{
 if(!v||typeof v!=='object')return false;const a=v as LibertyAsset;
 return typeof a.url==='string'&&a.url.length>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0
  &&(a.gpuBytes===undefined||finite(a.gpuBytes)&&a.gpuBytes>0)
  &&(a.triangles===undefined||Number.isSafeInteger(a.triangles)&&a.triangles>=0)
  &&(a.compact===undefined||validLibertyCompactMetadata(a.compact));
}
/** Reject corrupt manifests before any large GPU or network allocations. */
export function parseLibertyManifest(value:unknown):LibertyMapManifest{
 if(!value||typeof value!=='object')throw Error('Invalid Liberty City manifest');
 const m=value as LibertyMapManifest;
 if(m.version!==1||typeof m.name!=='string'||!bounds(m.bounds)||!vector(m.spawn?.position)
  ||m.release!==undefined&&(typeof m.release!=='string'||!/^[a-f0-9]{16}$/.test(m.release))
  ||m.spawn.heading!==undefined&&!finite(m.spawn.heading)||!Array.isArray(m.tiles)||m.tiles.length===0||m.tiles.length>10000
  ||m.codeCrossings!==undefined&&!asset(m.codeCrossings)||m.pavementPatches!==undefined&&!asset(m.pavementPatches)||m.anchorAccess!==undefined&&!asset(m.anchorAccess)||m.roadRepairs!==undefined&&!asset(m.roadRepairs)||m.buildingUses!==undefined&&!asset(m.buildingUses)||m.tunnels!==undefined&&!asset(m.tunnels)||m.facadeRecipes!==undefined&&!asset(m.facadeRecipes)||m.overview!==undefined&&!asset(m.overview)||m.roads!==undefined&&!asset(m.roads)||m.greenery!==undefined&&!asset(m.greenery)||m.markings!==undefined&&!asset(m.markings)
  ||m.roads?.dryMask!==undefined&&!asset(m.roads.dryMask)||m.roads?.drivingMask!==undefined&&!asset(m.roads.drivingMask)
  ||m.roads?.bvh!==undefined&&!asset(m.roads.bvh)||m.greenery?.bvh!==undefined&&!asset(m.greenery.bvh)||m.authoredMarkings!==undefined&&!asset(m.authoredMarkings)
  ||m.services!==undefined&&!asset(m.services)
  ||m.navigation!==undefined&&typeof m.navigation==='object'&&m.navigation?.compact!==undefined&&!asset(m.navigation)
  ||m.windowBuildings!==undefined&&(!Array.isArray(m.windowBuildings)||m.windowBuildings.length>10000||!m.windowBuildings.every(bounds))
  ||m.windowExclusions!==undefined&&(!Array.isArray(m.windowExclusions)||m.windowExclusions.length>20000||!m.windowExclusions.every(bounds))
  ||m.cartography!==undefined&&(!asset(m.cartography)||m.cartography.bounds!==undefined&&!bounds(m.cartography.bounds))
  ||m.transform!==undefined&&(!Array.isArray(m.transform)||m.transform.length!==16||!m.transform.every(finite)))throw Error('Invalid Liberty City manifest');
 if(m.overviewTiles!==undefined&&(!Array.isArray(m.overviewTiles)||!m.overviewTiles.length||m.overviewTiles.length>10000))throw Error('Invalid Liberty City regional overview');
 for(const rows of [m.tiles,...(m.overviewTiles?[m.overviewTiles]:[])]){const ids=new Set<string>();for(const tile of rows){
  if(!asset(tile)||typeof tile.id!=='string'||!tile.id||ids.has(tile.id)||!bounds(tile.bounds)||tile.streamingBounds!==undefined&&!bounds(tile.streamingBounds))throw Error('Invalid Liberty City tile');ids.add(tile.id);
 }}
 if(m.overviewTiles?.some(t=>!m.tiles.some(p=>p.id===t.id)))throw Error('Regional overview has an unknown source region');
 if(m.spawn.tileId!==undefined&&(typeof m.spawn.tileId!=='string'||!m.tiles.some(t=>t.id===m.spawn.tileId)))throw Error('Invalid Liberty City spawn tile');
 return m;
}
export function libertyAssetURL(url:string,manifestURL:string){
 const resolved=new URL(url,manifestURL);
 if(!['https:','http:'].includes(resolved.protocol))throw Error('Unsupported Liberty City asset URL');
 return resolved.href;
}
/** Runtime scale keeps immutable assets unchanged; actors retain their size. */
export function scaleLibertyManifest(value:LibertyMapManifest,scale:number):LibertyMapManifest{
 if(!Number.isFinite(scale)||scale<=0)throw Error('Invalid Liberty world scale');
 const source=parseLibertyManifest(value),vector=(p:LibertyVector)=>p.map(n=>n*scale) as LibertyVector;
 const box=(b:LibertyBounds)=>({min:vector(b.min),max:vector(b.max)});
 const tile=(t:LibertyTile)=>({...t,bounds:box(t.bounds),...(t.streamingBounds?{streamingBounds:box(t.streamingBounds)}:{})});
 return{...source,...(source.cartography?{cartography:{...source.cartography,...(source.cartography.bounds?{bounds:box(source.cartography.bounds)}:{})}}:{}),bounds:box(source.bounds),spawn:{...source.spawn,position:vector(source.spawn.position)},tiles:source.tiles.map(tile),...(source.overviewTiles?{overviewTiles:source.overviewTiles.map(tile)}:{}),...(source.transform?{transform:source.transform.map((n,i)=>i>=12&&i<=14?n*scale:n)}:{})};
}
