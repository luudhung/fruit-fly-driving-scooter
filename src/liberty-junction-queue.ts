type Request={at:number;seen:number};
type Junction={x:number;y:number;z:number;owner:string|null;exit:number;seen:number;waiting:Map<string,Request>};
/** A short, FIFO intersection reservation prevents four individually safe
 * yields from locking a box. Only the front of an approach may request it.
 * Reservations govern passage, never teleport cars or disable body clearance. */
export class LibertyJunctionQueue{
 private readonly junctions=new Set<Junction>();
 private readonly cells=new Map<string,Set<Junction>>();
 private readonly held=new Map<string,Junction>();
 private readonly queued=new Map<string,Junction>();
 private cell(x:number,z:number){return`${Math.floor(x/16)},${Math.floor(z/16)}`;}
 release(id:string){const j=this.held.get(id)||this.queued.get(id);if(j){if(j.owner===id)j.owner=null;j.waiting.delete(id);this.held.delete(id);this.queued.delete(id);}}
 advance(id:string,progress:number,now:number){const j=this.held.get(id);if(j){const r=j.waiting.get(id);if(r)r.seen=now;if(progress>=j.exit)this.release(id);}}
 request(id:string,p:{x:number;y:number;z:number},exit:number,now:number,maxAge:number){
  let junction=this.held.get(id),best=12*12;
  if(!junction)for(let x=Math.floor((p.x-12)/16);x<=Math.floor((p.x+12)/16);x++)for(let z=Math.floor((p.z-12)/16);z<=Math.floor((p.z+12)/16);z++)for(const j of this.cells.get(`${x},${z}`)||[]){const d=(j.x-p.x)**2+(j.z-p.z)**2;if(Math.abs(j.y-p.y)<=1.5&&d<best){best=d;junction=j;}}
  if(!junction){junction={...p,owner:null,exit:0,seen:now,waiting:new Map()};this.junctions.add(junction);const key=this.cell(p.x,p.z),bucket=this.cells.get(key)||new Set();bucket.add(junction);this.cells.set(key,bucket);}
  const j=junction;j.seen=now;
  if(j.owner&&now-(j.waiting.get(j.owner)?.seen??-Infinity)>maxAge)this.release(j.owner);
  for(const [key,r]of j.waiting)if(now-r.seen>maxAge){j.waiting.delete(key);this.queued.delete(key);}
  const previous=this.queued.get(id);if(previous&&previous!==j)previous.waiting.delete(id);this.queued.set(id,j);
  const r=j.waiting.get(id);if(r)r.seen=now;else j.waiting.set(id,{at:now,seen:now});
  if(!j.owner){const first=[...j.waiting].sort((a,b)=>a[1].at-b[1].at||a[0].localeCompare(b[0]))[0]?.[0];if(first===id){j.owner=id;j.exit=exit;this.held.set(id,j);}}
  if(j.owner===id){j.exit=Math.max(j.exit,exit);return true;}return false;
 }
 retain(ids:ReadonlySet<string>,now:number,maxAge:number){
  for(const id of this.queued.keys())if(!ids.has(id))this.release(id);
  for(const j of this.junctions)if(now-j.seen>maxAge){for(const id of [...j.waiting.keys()])this.release(id);this.junctions.delete(j);const key=this.cell(j.x,j.z),bucket=this.cells.get(key);bucket?.delete(j);if(!bucket?.size)this.cells.delete(key);}
 }
}
