import{loadLibertyRouteSurfaces}from'./liberty-route-surfaces.ts';
import{readLibertyCompactResponse}from'./liberty-compact-assets.ts';
import{createLibertyDrivingPath}from'./liberty-driving-path.ts';
import{LibertyRoadRepairs}from'./liberty-road-repairs.ts';
import{createLibertyAnchorAccess,type LibertyAnchorAccessData}from'../worker/liberty-anchor-access.mjs';
import{buildLibertyRoutingTables,createLibertyTableNavigation,routingTableIndex,routingTableNode}from'../worker/liberty-routing-tables.mjs';
import{readLibertyRoutingSource}from'./liberty-routing-source.ts';
import{mergeLibertyMetroAccess}from'../worker/liberty-metro-access.mjs';
let roadFloor:Awaited<ReturnType<typeof loadLibertyRouteSurfaces>>|null=null,worldScale=1;
import {unpackLibertyGraph,libertyGraphFromSurfaces,type LibertyPoint} from '../worker/liberty-world.mjs';
let navigation:ReturnType<typeof createLibertyTableNavigation>|null=null;
let sourceFormat='none';
const port=self as unknown as {onmessage:((event:{data:any})=>void)|null;postMessage:(data:unknown)=>void};
port.onmessage=async({data})=>{
 try{
  if(data.type==='load'){
   const progress=(stage:string)=>port.postMessage({type:'progress',stage});progress('road repair metadata');
   let source=data.graph,navigationHash:string|null=null;const repairs=data.repairsURL?new LibertyRoadRepairs(JSON.parse(new TextDecoder().decode(await readLibertyCompactResponse(await fetch(data.repairsURL),{maxStoredBytes:2*1024*1024,maxDecodedBytes:2*1024*1024})))):null;
   const accessReady=data.anchorAccessURL?readLibertyCompactResponse(await fetch(data.anchorAccessURL),{maxStoredBytes:4*1024*1024,maxDecodedBytes:4*1024*1024}).then(b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b)) as LibertyAnchorAccessData):null;void accessReady?.catch(()=>{});
   const floorReady=data.surfaces?loadLibertyRouteSurfaces({...data.surfaces,...(repairs?{repairs:repairs.data}:{})}):null;worldScale=data.surfaces?.worldScale||1;
   void floorReady?.catch(()=>{});
   progress('source anchor metadata');let tables:ReturnType<typeof buildLibertyRoutingTables>;const originalAccess=await accessReady,accessData=originalAccess?mergeLibertyMetroAccess(originalAccess):null;
   if(data.url){
    const url=new URL(data.url);if(!['https:','http:'].includes(url.protocol))throw Error('Unsupported navigation URL');
    progress('navigation transfer');const loaded=await readLibertyRoutingSource(await fetch(url),{extraEdges:get=>repairs?.edgesFor(get)||[]},{expectedFingerprint:accessData?.fingerprints.navigation,onStage:progress});
    tables=loaded.tables;navigationHash=loaded.fingerprint;sourceFormat=loaded.format;
   }else{
    if(source?.triangles)source=libertyGraphFromSurfaces(source);
    else if(source?.format==='liberty-navigation-packed-v1')source=unpackLibertyGraph(source);
    tables=buildLibertyRoutingTables(source,{extraEdges:get=>repairs?.edgesFor(get)||[]});sourceFormat='provided-graph';
   }
   source=null;data.graph=null;
   progress('collision floor verification');if(floorReady)roadFloor=await floorReady;
   if(accessData&&(!navigationHash||!roadFloor||accessData.fingerprints.navigation!==navigationHash||(['roads','bvh','mask'] as const).some(k=>accessData.fingerprints[k]!==roadFloor!.fingerprints[k])))throw Error('Source anchor access fingerprints do not match navigation/floors');
   const access=accessData?createLibertyAnchorAccess(accessData,{nodeById:id=>{const index=routingTableIndex(tables,id);return index<0?null:routingTableNode(tables,index);}}):null;
   progress('routing spatial index');navigation=createLibertyTableNavigation(tables,{maxExpansions:250000,maxCachedRoutes:256,...(access?{anchorAllowed:access.allowed}:{})});
   port.postMessage({type:'ready',stats:{...navigation.stats(),sourceFormat}});
  }else if(data.type==='stats'){
   port.postMessage({type:'stats',requestId:data.requestId,stats:navigation?{...navigation.stats(),sourceFormat}:null});
  }else if(data.type==='nearest'){
   const point=navigation?.nearest(data.point,data.mode,Math.max(1,Math.min(200,Number(data.maxDistance)||30)))||null;
   port.postMessage({type:'nearest',requestId:data.requestId,point});
  }else if(data.type==='route'){
   let path=navigation?.route(data.from as LibertyPoint,data.to as LibertyPoint,data.mode)||[];
   if(data.lanes&&data.mode!=='walk'&&roadFloor&&path.length>1){const scaled=path.map(p=>({x:p.x*worldScale,y:p.y*worldScale,z:p.z*worldScale}));path=createLibertyDrivingPath(scaled,roadFloor).map(p=>({x:p.x/worldScale,y:p.y/worldScale,z:p.z/worldScale,mode:data.mode,stage:'road'}));}
   port.postMessage({type:'route',requestId:data.requestId,path});
  }
 }catch(error){port.postMessage(data.type==='nearest'?{type:'nearest',requestId:data.requestId,point:null}:data.type==='route'?{type:'route',requestId:data.requestId,path:[]}:{type:'error',error:error instanceof Error?error.message:String(error)});}
};
