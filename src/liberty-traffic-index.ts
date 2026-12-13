export type LibertyDriverPose={x:number;y:number;z:number;heading:number;at:number};
/** Incremental 3D broad phase for the real projected driver identities.
 * Query only cells touched by the car's swept corridor; preserve the existing
 * following/junction narrow phase and five-second stale-pose rule. */
export class LibertyTrafficIndex{
 private readonly rows=new Map<string,LibertyDriverPose>();
 private readonly cells=new Map<string,Set<string>>();
 private readonly memberships=new Map<string,string>();
 readonly cellSize=24;readonly levelSize=4;
 lastInspectedRows=0;
 private cell(p:LibertyDriverPose){return`${Math.floor(p.x/this.cellSize)},${Math.floor(p.y/this.levelSize)},${Math.floor(p.z/this.cellSize)}`;}
 set(id:string,p:LibertyDriverPose){
  if(!id||![p.x,p.y,p.z,p.heading,p.at].every(Number.isFinite))throw Error('Invalid physical driver pose');
  const next=this.cell(p),previous=this.memberships.get(id);
  if(previous!==next){if(previous){const bucket=this.cells.get(previous)!;bucket.delete(id);if(!bucket.size)this.cells.delete(previous);}const bucket=this.cells.get(next)||new Set<string>();bucket.add(id);this.cells.set(next,bucket);this.memberships.set(id,next);}
  this.rows.set(id,p);
 }
 delete(id:string){const key=this.memberships.get(id);if(key){const bucket=this.cells.get(key)!;bucket.delete(id);if(!bucket.size)this.cells.delete(key);this.memberships.delete(id);}this.rows.delete(id);}
 keys(){return this.rows.keys();}
 get size(){return this.rows.size;}
 *query(from:{x:number;y:number;z:number},to:{x:number;z:number},now:number,maxAge:number):IterableIterator<[string,LibertyDriverPose]>{
  this.lastInspectedRows=0;const pad=4,loX=Math.floor((Math.min(from.x,to.x)-pad)/this.cellSize),hiX=Math.floor((Math.max(from.x,to.x)+pad)/this.cellSize),loZ=Math.floor((Math.min(from.z,to.z)-pad)/this.cellSize),hiZ=Math.floor((Math.max(from.z,to.z)+pad)/this.cellSize),loY=Math.floor((from.y-1.5)/this.levelSize),hiY=Math.floor((from.y+1.5)/this.levelSize);
  for(let x=loX;x<=hiX;x++)for(let y=loY;y<=hiY;y++)for(let z=loZ;z<=hiZ;z++)for(const id of this.cells.get(`${x},${y},${z}`)||[]){const p=this.rows.get(id)!;this.lastInspectedRows++;if(now-p.at<=maxAge&&Math.abs(p.y-from.y)<=1.5)yield[id,p];}
 }
}
