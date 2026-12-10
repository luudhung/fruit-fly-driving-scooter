import {createLibertyNavigation,type LibertyPoint,type LibertyGraph,type LibertySurface} from '../worker/liberty-world.mjs';
let navigation:ReturnType<typeof createLibertyNavigation>|null=null;
const port=self as unknown as {onmessage:((event:{data:any})=>void)|null;postMessage:(data:unknown)=>void};
port.onmessage=async({data})=>{
 try{
  if(data.type==='load'){
   let source=data.graph;
   if(data.url){
    const url=new URL(data.url);if(!['https:','http:'].includes(url.protocol))throw Error('Unsupported navigation URL');
    const response=await fetch(url);if(!response.ok)throw Error(`Navigation HTTP ${response.status}`);
    const limit=24*1024*1024;if(Number(response.headers.get('content-length'))>limit)throw Error('Navigation exceeds memory budget');
    const text=await response.text();if(text.length>limit)throw Error('Navigation exceeds memory budget');source=JSON.parse(text);
   }
   navigation=createLibertyNavigation(source as LibertyGraph|LibertySurface,{maxExpansions:250000,maxCachedRoutes:256});
   port.postMessage({type:'ready'});
  }else if(data.type==='nearest'){
   const point=navigation?.nearest(data.point,data.mode,Math.max(1,Math.min(200,Number(data.maxDistance)||30)))||null;
   port.postMessage({type:'nearest',requestId:data.requestId,point});
  }else if(data.type==='route'){
   const path=navigation?.route(data.from as LibertyPoint,data.to as LibertyPoint,data.mode)||[];
   port.postMessage({type:'route',requestId:data.requestId,path});
  }
 }catch(error){port.postMessage(data.type==='nearest'?{type:'nearest',requestId:data.requestId,point:null}:data.type==='route'?{type:'route',requestId:data.requestId,path:[]}:{type:'error',error:error instanceof Error?error.message:String(error)});}
};
