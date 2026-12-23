type RecoveryStatus={unsaved:boolean;saved:boolean;age:number;savedAge:number};
type SessionMessage={type:string;requestId?:number;result?:any;snapshot?:unknown;message?:string;savedAge?:number;mapVersion?:number;retryAt?:number;stage?:string;bytes?:number;recovery?:RecoveryStatus|null;lease?:{token:string;epoch:number}};
export class LocalCitySession{
 private worker:Worker|null=null;
 private retryAt=0;
 private lease:{token:string;epoch:number}|null=null;
 private starting=false;
 private startupAt=0;
 private observerAt=0;
 startupStage='connecting';
 startupBytes=0;
 get startupSeconds(){return this.starting?Math.max(0,Math.floor((Date.now()-this.startupAt)/1000)):0;}
 /** A slow handoff may keep its private worker alive while the lightweight
  * public view resumes. Never terminate an owner to make a loading label go away. */
 pollObserverDuringStartup(){
  if(!this.starting||this.startupSeconds<20||Date.now()-this.observerAt<30000)return false;
  this.observerAt=Date.now();return true;
 }
 private releasing=false;
 private commandId=0;
 private visualReload:Promise<boolean>|null=null;
 private readonly commands=new Map<number,(result:any)=>void>();
 active=false;
 syncing=true;
 lastSavedAt=0;
 lastError='';
 lastSavedGameAge=0;
 quotaUntil=0;
 localRecovery:RecoveryStatus|null=null;
 deferQuota(retryAt:number){if(Number.isFinite(retryAt)&&retryAt>Date.now()){this.quotaUntil=Math.max(this.quotaUntil,retryAt);this.retryAt=Math.max(this.retryAt,retryAt);this.starting=false;}}
 updateRequired:{mapVersion:number|null;reloadBlocked:boolean;recovery:RecoveryStatus|null}|null=null;
 get preparing(){return this.starting||this.releasing;}
 private readonly onSnapshot:(snapshot:unknown)=>void;
 private readonly api:string;
 private readonly reload:()=>void;
 constructor(api:string,onSnapshot:(snapshot:unknown)=>void,reload=()=>location.reload(),private readonly observerProfile:'default'|'liberty'='default'){this.api=api;this.onSnapshot=onSnapshot;this.reload=reload;}
 private resumeLease(){
  try{const value=JSON.parse(sessionStorage.getItem('fulllife:resume:'+this.api)||'null');return typeof value?.token==='string'&&Number.isSafeInteger(value.epoch)?value:null;}catch{return null;}
 }
 private rememberLease(lease:{token:string;epoch:number}|null){
  try{const key='fulllife:resume:'+this.api;if(lease)sessionStorage.setItem(key,JSON.stringify(lease));else if(this.resumeLease()?.token===this.lease?.token)sessionStorage.removeItem(key);}catch{/* Storage may be disabled; normal lease expiry still works. */}
 }
 start(selectedId:string|null){
  if(this.updateRequired||this.active||this.starting||this.releasing||Date.now()<Math.max(this.retryAt,this.quotaUntil)||document.hidden)return;
  if(!this.worker){
   try{this.worker=new Worker(new URL('../worker/local-city-host.mjs',import.meta.url),{type:'module'});}
   catch(error){this.lastError=String(error);this.retryAt=Date.now()+30000;return;}
   this.worker.onmessage=({data}:{data:SessionMessage})=>{
    if(data.type==='command-result'&&data.requestId!==undefined){this.commands.get(data.requestId)?.(data.result);this.commands.delete(data.requestId);}
    if(data.type==='startup-progress'){if(typeof data.stage==='string')this.startupStage=data.stage;if(Number.isFinite(data.bytes))this.startupBytes=Math.max(this.startupBytes,Number(data.bytes));}
    if(data.type==='lease'){this.lease=data.lease||null;this.rememberLease(this.lease);if(document.hidden)this.release();}
    if(data.type==='started'){this.lease=data.lease||null;this.rememberLease(this.lease);this.active=!this.releasing&&!document.hidden;this.starting=false;this.syncing=false;if(document.hidden)this.release();}
    if(data.type==='snapshot'&&this.active)this.onSnapshot(data.snapshot);
    if(data.type==='quota'){this.deferQuota(Number(data.retryAt));this.syncing=true;}
    if(data.type==='local-draft')this.localRecovery=data.recovery||null;
    if(data.type==='saved'){this.lastError='';if(this.retryAt===this.quotaUntil)this.retryAt=0;this.quotaUntil=0;this.localRecovery=null;this.syncing=false;this.lastSavedAt=Date.now();this.lastSavedGameAge=Number(data.savedAge||0);}
    if(data.type==='sync-pending'){this.syncing=true;this.lastError=data.message||'Checkpoint pending';}
    if(['observer','fenced','unavailable','released'].includes(data.type)){
     if(data.message)this.lastError=data.message;
     if(data.recovery)this.localRecovery=data.recovery;
     if(data.type==='released'||data.type==='fenced')this.rememberLease(null);
     this.active=false;this.starting=false;this.releasing=false;this.lease=null;this.retryAt=Math.max(this.quotaUntil,Date.now()+10000);
    }
    if(data.type==='update-required'){
     this.active=false;this.starting=false;this.releasing=false;
     this.updateRequired={mapVersion:Number.isSafeInteger(data.mapVersion)?data.mapVersion!:null,reloadBlocked:false,recovery:data.recovery||null};
     // A stale bundle cannot become a current simulator by repeatedly claiming
     // the same incompatible map. Refresh once per advertised version, after
     // retaining any unsaved owner document on this device.
     if(data.recovery?.unsaved&&!data.recovery.saved){this.updateRequired.reloadBlocked=true;return;}
     const version=this.updateRequired.mapVersion;
     if(version===null){this.updateRequired.reloadBlocked=true;return;}
     try{
      const key='fulllife:update-reload:'+this.api;
      if(sessionStorage.getItem(key)===String(version)){this.updateRequired.reloadBlocked=true;return;}
      sessionStorage.setItem(key,String(version));
     }catch{this.updateRequired.reloadBlocked=true;return;}
     try{this.reload();}catch{this.updateRequired.reloadBlocked=true;}
    }
    if(data.type==='error'){this.lastError=data.message||'Device simulation error';console.error('[local-city]',data.message);}
   };
   this.worker.onmessageerror=()=>{this.lastError='Cannot read device worker response';};
   this.worker.onerror=event=>{
    this.lastError=event.message||'Device worker failed to load';console.error('[local-city]',event.message);this.active=false;this.starting=false;this.releasing=false;
    this.worker?.terminate();this.worker=null;this.retryAt=Date.now()+30000;
   };
  }
  this.starting=true;this.startupAt=Date.now();this.observerAt=this.startupAt-10000;this.startupStage='connecting';this.startupBytes=0;this.lastError='';
  this.worker.postMessage({type:'start',observerProfile:this.observerProfile,api:this.api,selectedId,resume:this.resumeLease()});
 }
 select(id:string|null){this.worker?.postMessage({type:'select',id});}
 taxi(body:Record<string,unknown>):Promise<any>{
  if(!this.active||!this.worker)return Promise.resolve({ok:false,error:'city_not_active'});
  const requestId=++this.commandId;
  return new Promise(resolve=>{const timeout=setTimeout(()=>{this.commands.delete(requestId);resolve({ok:false,error:'city_busy'});},15000);this.commands.set(requestId,value=>{clearTimeout(timeout);resolve(value);});this.worker!.postMessage({type:'player-taxi',requestId,body});});
 }
 /** A visual update waits for an acknowledged final checkpoint or an IndexedDB
  * recovery document. Unlike pagehide, it must not send an early leave beacon. */
 prepareVisualReload():Promise<boolean>{
  if(this.visualReload)return this.visualReload;
  if(this.starting||this.releasing)return Promise.resolve(false);
  if(!this.worker||!this.active)return Promise.resolve(!this.localRecovery?.unsaved||this.localRecovery.saved);
  this.releasing=true;this.active=false;const requestId=++this.commandId;
  this.visualReload=new Promise<boolean>(resolve=>{
   // A late acknowledgement still updates ownership even after the UI stops
   // waiting. Dropping its callback would leave the session stuck releasing.
   const timeout=setTimeout(()=>{resolve(false);},120000);
   this.commands.set(requestId,result=>{clearTimeout(timeout);this.releasing=false;this.active=Boolean(result?.active);if(result?.ok){this.rememberLease(null);this.lease=null;this.retryAt=Date.now()+10000;}resolve(result?.ok===true);});
   this.worker!.postMessage({type:'prepare-visual-reload',requestId});
  }).finally(()=>{this.visualReload=null;});return this.visualReload;
 }
 release(){
  if(!this.worker||this.releasing)return;
  this.releasing=true;
  if(this.lease&&Date.now()>=this.quotaUntil){
   const body=new Blob([JSON.stringify(this.lease)],{type:'text/plain'});
   try{
    if(!navigator.sendBeacon(this.api+'/api/civilization/local/leave',body))void fetch(this.api+'/api/civilization/local/leave',{method:'POST',body,keepalive:true}).catch(()=>{});
   }catch{/* The durable lease timeout still provides crash recovery. */}
  }
  this.worker.postMessage({type:'release'});this.active=false;this.starting=false;
 }
}
