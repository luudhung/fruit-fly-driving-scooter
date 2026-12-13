/** Dedicated LOCAL-ONLY workerd fixture. Never deploy this test entry point. */
import{DurableObject}from'cloudflare:workers';
import{readLibertyRoutingSource}from'../src/liberty-routing-source.ts';
import{LibertyRoadRepairs}from'../src/liberty-road-repairs.ts';
import{createLibertyAnchorAccess}from'../worker/liberty-anchor-access.mjs';
import{createLibertyTableNavigation,routingTableIndex,routingTableNode}from'../worker/liberty-routing-tables.mjs';
import{freshState,getRawState,tick,setCityProfile,setNeuralSyncEnabled}from'../worker/civilization-engine.mjs';
const sha=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),v=>v.toString(16).padStart(2,'0')).join('');
export class SourceRoutingQAWorld extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.env=env;this.ready=ctx.blockConcurrencyWhile(async()=>{
  if(env.QA_LOCAL_ONLY!=='1')throw Error('Only local synthetic QA is allowed');
  const start=performance.now(),read=name=>env.ROUTING_ASSETS.fetch(new Request('https://assets.local/'+name)),metadata=await(await read('metadata.json')).json(),repairs=new LibertyRoadRepairs(await(await read('repairs.json')).json()),accessData=await(await read('access.json')).json();
  setCityProfile('liberty');setNeuralSyncEnabled(false);freshState();const world=getRawState(),identity=await sha(world.flies.map(f=>[f.id,f.brain?.id])),finances=await sha(world.flies.map(f=>[f.id,f.money,f.savings]));
  const loaded=await readLibertyRoutingSource(await read('navigation.lcpc'),{extraEdges:get=>repairs.edgesFor(get)},{compact:metadata.navigation.compact,expectedStoredBytes:metadata.navigation.bytes});if(loaded.format!=='packed-columns'||loaded.fingerprint!==accessData.fingerprints.navigation)throw Error('Source packed-column verification failed');
  const t=loaded.tables,access=createLibertyAnchorAccess(accessData,{nodeById:id=>{const i=routingTableIndex(t,id);return i<0?null:routingTableNode(t,i);}});this.navigation=createLibertyTableNavigation(t,{anchorAllowed:access.allowed,maxExpansions:250000,maxCachedRoutes:8,maxCachedPoints:10000});
  if(identity!==await sha(world.flies.map(f=>[f.id,f.brain?.id]))||finances!==await sha(world.flies.map(f=>[f.id,f.money,f.savings])))throw Error('Loading geography modified resident identity or finances');
  const cases=await(await read('cases.json')).json(),routes=[];for(const c of cases){const route=this.navigation.route(c.from,c.to,c.mode);if(!route.length)throw Error('Reference route is unreachable');routes.push({mode:c.mode,points:route.length,hash:await sha(route)});}
  await tick({gameSeconds:120,syncBrain:false,serialized:true,perceptionBudget:256});if(identity!==await sha(getRawState().flies.map(f=>[f.id,f.brain?.id])))throw Error('Resident identities changed during synthetic tick');
  this.report={status:'passed-local-workerd-core-and-source-routing',scope:'Same 4.4 MB source route asset loaded alongside a fresh synthetic engine and one simulation tick. This does not claim source-native resident journeys.',productionTouched:false,sourceRelease:metadata.release,sourceFormat:loaded.format,residents:getRawState().flies.filter(f=>f.alive).length,engineAge:getRawState().simulationAgeSeconds,milliseconds:performance.now()-start,sourceBytes:metadata.navigation.bytes,stats:this.navigation.stats(),routes};await ctx.storage.put('qa-proof',this.report);
 });}
 async fetch(){await this.ready;return Response.json(this.report);}
}
export default{async fetch(request,env){if(env.QA_LOCAL_ONLY!=='1'||!['127.0.0.1','localhost'].includes(new URL(request.url).hostname))return new Response('Local only',{status:403});return env.SOURCE_QA.getByName('SYNTHETIC-ONLY').fetch(request);}};
