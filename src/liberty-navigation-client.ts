import type {LibertyPoint} from '../worker/liberty-world.mjs';
type Mode='walk'|'car'|'scooter';
type Path=Array<LibertyPoint&{mode?:string;stage?:string}>;
export type LibertyStreetPoint=LibertyPoint&{component?:string};
type Reply={type:string;requestId?:number;path?:Path;point?:LibertyStreetPoint|null;error?:string;stage?:string};
type WorkerPort={postMessage:(message:unknown,transfer?:Transferable[])=>void;terminate:()=>void;onmessage:((event:{data:Reply})=>void)|null;onerror:((event:{message:string})=>void)|null};
/** Geometry routing is deliberately outside the render thread. The renderer
 * keeps the previous physical entrance while a new actual road route is pending. */
export class LibertyNavigationClient {
 private readonly port:WorkerPort;
 private readonly cache=new Map<string,Path>();
 private cachedPoints=0;
 private readonly pending=new Map<string,number>();
 private readonly requests=new Map<number,string>();
 private sequence=0;
 private resolveReady:(value?:void)=>void=()=>{};
 private rejectReady:(reason:unknown)=>void=()=>{};
 private readonly ready:Promise<void>;
 private disposed=false;
 private loading=false;
 private failure:Error|null=null;
 private loadTimer:ReturnType<typeof setTimeout>|null=null;
 private loadStage='worker startup';
 private readonly routeTimers=new Map<number,ReturnType<typeof setTimeout>>();
 private readonly picks=new Map<number,{resolve:(point:LibertyStreetPoint|null)=>void;timer:ReturnType<typeof setTimeout>}>();
 private readonly options:{loadTimeoutMs?:number;routeTimeoutMs?:number;worldScale?:number;maxCachedRoutes?:number;maxCachedPoints?:number};
 constructor(port?:WorkerPort,options:{loadTimeoutMs?:number;routeTimeoutMs?:number;worldScale?:number;maxCachedRoutes?:number;maxCachedPoints?:number}={}){
  if(!Number.isFinite(options.worldScale??1)||(options.worldScale??1)<=0)throw Error('Invalid Liberty world scale');
  for(const[value,maximum]of[[options.maxCachedRoutes??512,8192],[options.maxCachedPoints??200000,500000]])if(!Number.isSafeInteger(value)||value<1||value>maximum)throw Error('Invalid imported route cache budget');
  this.options=options;
  this.port=port??new Worker(new URL('./liberty-navigation-worker.ts',import.meta.url),{type:'module'}) as unknown as WorkerPort;
  this.ready=new Promise<void>((resolve,reject)=>{this.resolveReady=resolve;this.rejectReady=reject;});
  // Failure/disposal can precede load; keep rejection handled until load awaits it.
  void this.ready.catch(()=>{});
  this.port.onmessage=({data})=>{
   if(this.disposed||this.failure)return;
   if(data.type==='progress'&&typeof data.stage==='string')this.loadStage=data.stage.slice(0,100);
   if(data.type==='ready'){if(this.loadTimer!==null)clearTimeout(this.loadTimer);this.loadTimer=null;this.resolveReady();}
   if(data.type==='error')this.fail(Error(data.error||'Imported navigation failed'));
   if(data.type==='nearest'&&data.requestId!==undefined){
    const pick=this.picks.get(data.requestId);if(!pick)return;
    clearTimeout(pick.timer);this.picks.delete(data.requestId);
    const p=data.point,s=this.options.worldScale??1;
    pick.resolve(p&&[p.x,p.y,p.z].every(Number.isFinite)?{x:p.x*s,y:p.y*s,z:p.z*s,...(typeof p.component==='string'?{component:p.component}:{})}:null);
   }
   if(data.type==='route'&&data.requestId!==undefined){
    const key=this.requests.get(data.requestId);if(!key)return;
    clearTimeout(this.routeTimers.get(data.requestId));this.routeTimers.delete(data.requestId);
    this.requests.delete(data.requestId);this.pending.delete(key);
    const scale=this.options.worldScale??1;
    const path=Array.isArray(data.path)&&data.path.every(p=>[p.x,p.y,p.z].every(Number.isFinite))?data.path.map(p=>({...p,x:p.x*scale,y:p.y*scale,z:p.z*scale})):[];
    while(this.cache.size&&((this.cache.size>=(this.options.maxCachedRoutes??512))||this.cachedPoints+path.length>(this.options.maxCachedPoints??200000))){const oldest=this.cache.keys().next().value!;this.cachedPoints-=this.cache.get(oldest)!.length;this.cache.delete(oldest);}
    if(path.length<=(this.options.maxCachedPoints??200000)){this.cache.set(key,path);this.cachedPoints+=path.length;}
   }
  };
  this.port.onerror=event=>this.fail(Error(event.message));
 }
 private clearTimers(){if(this.loadTimer!==null)clearTimeout(this.loadTimer);this.loadTimer=null;for(const timer of this.routeTimers.values())clearTimeout(timer);this.routeTimers.clear();for(const pick of this.picks.values()){clearTimeout(pick.timer);pick.resolve(null);}this.picks.clear();}
 private fail(error:Error){
  if(this.failure||this.disposed)return;
  this.failure=error;this.clearTimers();this.pending.clear();this.requests.clear();this.cache.clear();this.cachedPoints=0;
  this.port.onmessage=null;this.port.onerror=null;this.port.terminate();this.rejectReady(error);
 }
 async load(source:({url:string}|{graph:unknown})&{anchorAccessURL?:string;repairsURL?:string;surfaces?:import('./liberty-route-surfaces.ts').LibertyRoutingSurfaces}){
  if(this.disposed)throw Error('Imported navigation disposed');if(this.failure)throw this.failure;
  if(this.loading){await this.ready;return;}this.loading=true;
  this.loadTimer=setTimeout(()=>this.fail(Error('Imported navigation load timed out during '+this.loadStage)),this.options.loadTimeoutMs??60000);
  try{const b=source.surfaces?.buffers;this.port.postMessage({type:'load',...source},b?[b.roads,b.bvh,b.mask]:[]);}catch(error){this.fail(error instanceof Error?error:Error(String(error)));}
  await this.ready;
 }
 route(from:LibertyPoint,to:LibertyPoint,mode:Mode='walk',priority=false,lanes=false):Path{
  if(this.disposed||this.failure)return[];
  const key=(lanes?'lanes:':'')+mode+':'+[from.x,from.y,from.z,to.x,to.y,to.z].map(n=>Math.round(n*100)).join(',');
  const cached=this.cache.get(key);
  if(cached){this.cache.delete(key);this.cache.set(key,cached);return cached;}
  if(!this.pending.has(key)&&this.pending.size<(priority?16:12)){
   const requestId=++this.sequence;this.pending.set(key,requestId);this.requests.set(requestId,key);
   this.routeTimers.set(requestId,setTimeout(()=>this.fail(Error('Imported navigation route timed out')),this.options.routeTimeoutMs??20000));
   const scale=this.options.worldScale??1,native=(p:LibertyPoint)=>({...p,x:p.x/scale,y:p.y/scale,z:p.z/scale});
   try{this.port.postMessage({type:'route',requestId,from:native(from),to:native(to),mode,lanes});}catch(error){this.fail(error instanceof Error?error:Error(String(error)));}
  }
  return[];
 }
 get stats(){return{pending:this.pending.size,cached:this.cache.size,error:this.failure?.message??null};}
 /** Snap map taps to real graph streets, including districts not streamed yet. */
 nearest(point:{x:number;y?:number;z:number},mode:Mode='car',maxDistance=80):Promise<LibertyStreetPoint|null>{
  if(this.disposed||this.failure||this.picks.size>=4||![point.x,point.z,maxDistance].every(Number.isFinite)||maxDistance<=0)return Promise.resolve(null);
  return new Promise(resolve=>{
   const requestId=++this.sequence,scale=this.options.worldScale??1;
   const timer=setTimeout(()=>{this.picks.delete(requestId);resolve(null);},6000);this.picks.set(requestId,{resolve,timer});
   try{this.port.postMessage({type:'nearest',requestId,point:{x:point.x/scale,z:point.z/scale,...(Number.isFinite(point.y)?{y:point.y!/scale}:{})},mode,maxDistance:Math.min(maxDistance/scale,200)});}catch{clearTimeout(timer);this.picks.delete(requestId);resolve(null);}
  });
 }
 routeStatus(from:LibertyPoint,to:LibertyPoint,mode:Mode='walk',lanes=false){
  const key=(lanes?'lanes:':'')+mode+':'+[from.x,from.y,from.z,to.x,to.y,to.z].map(n=>Math.round(n*100)).join(',');
  return this.failure?'failed':this.cache.has(key)?this.cache.get(key)!.length?'ready':'unreachable':this.pending.has(key)?'pending':'unrequested';
 }
 dispose(){if(this.disposed)return;this.clearTimers();this.rejectReady(Error('Imported navigation disposed'));this.disposed=true;this.port.onmessage=null;this.port.onerror=null;this.port.terminate();this.pending.clear();this.requests.clear();this.cache.clear();}
}
