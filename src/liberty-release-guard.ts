/** Detect immutable map replacement while a player still has the previous
 * release open. Never reload on a failed fetch or merely on a tile error. */
export class LibertyReleaseGuard{
 private pending:Promise<void>|null=null;
 private notified='';
 private readonly release:string;
 private readonly onChange:(release:string)=>Promise<void>;
 private readonly fetcher:typeof fetch;
 private readonly url:string;
 constructor(release:string,onChange:(release:string)=>Promise<void>,fetcher:typeof fetch=fetch,url='/liberty-build.json'){this.release=release;this.onChange=onChange;this.fetcher=fetcher.bind(globalThis);this.url=url;}
 check(){
  if(this.pending)return this.pending;
  this.pending=(async()=>{
   try{
    const response=await this.fetcher(this.url,{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)return;
    const data=await response.json(),next=data?.release;
    if(typeof next!=='string'||!/^[a-f0-9]{16}$/.test(next)||next===this.release||next===this.notified)return;
    this.notified=next;await this.onChange(next);
   }catch{/* A transient network error must not restart or interrupt a city. */}
  })().finally(()=>{this.pending=null;});return this.pending;
 }
}
