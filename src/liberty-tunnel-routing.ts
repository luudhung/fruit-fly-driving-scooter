import{tunnelStations,type LibertyTunnelRecipe}from'./liberty-code-tunnels.ts';
type Point={x:number;y:number;z:number;stage?:string;mode?:string};type Mode='walk'|'car'|'scooter';type Route=(a:Point,b:Point,mode:Mode)=>Point[];
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const length=(p:Point[])=>p.slice(1).reduce((v,n,i)=>v+distance(n,p[i]),0);
/** Add only the actual built tunnel to client routing. Both outside legs must
 * already be real successful graph routes, with dry above-sea portal seams.
 * Existing graph/node/entrance identities and fingerprints remain unchanged. */
export class LibertyTunnelRouting{
 private readonly routes:Array<{recipe:LibertyTunnelRecipe;forward:Point[];reverse:Point[];walkForward:Point[];walkReverse:Point[]}>;
 private readonly scale:number;
 private readonly distances=new WeakMap<Point[],number[]>();
 private readonly cache=new Map<string,Point[]>();
 private readonly statuses=new Map<string,string>();
 private key(from:Point,to:Point,mode:Mode){return mode+':'+[from.x,from.y,from.z,to.x,to.y,to.z].map(n=>Math.round(n*100)).join(',');}
 status(from:Point,to:Point,mode:Mode){return this.cache.has(this.key(from,to,mode))?'ready':this.statuses.get(this.key(from,to,mode))||'unrequested';}
 constructor(recipes:LibertyTunnelRecipe[],scale:number){
  if(!Number.isFinite(scale)||scale<=0)throw Error('Invalid tunnel routing scale');this.scale=scale;
  this.routes=recipes.map(recipe=>{const stations=tunnelStations(recipe),lane=(reverse:boolean,walk:boolean)=>{const points=stations.map(st=>{const offset=(walk?recipe.roadWidth/2+recipe.sidewalkWidth/2:recipe.roadWidth/8)*(reverse?1:-1),p=st.p.clone().addScaledVector(st.right,offset);return{x:p.x*scale,y:(p.y+(walk?recipe.curbHeight:0))*scale,z:p.z*scale,stage:'code-tunnel'};});return reverse?points.reverse():points;};const result={recipe,forward:lane(false,false),reverse:lane(true,false),walkForward:lane(false,true),walkReverse:lane(true,true)};for(const path of[result.forward,result.reverse,result.walkForward,result.walkReverse]){const distances=[0];for(let i=1;i<path.length;i++)distances.push(distances[i-1]+distance(path[i-1],path[i]));this.distances.set(path,distances);}return result;});
 }
 private index(point:Point,path:Point[],width:number){
  let best=-1,d=Infinity;for(let i=0;i<path.length;i++){const p=path[i],delta=Math.hypot(point.x-p.x,point.z-p.z);if(delta<width&&Math.abs(point.y-p.y)<1.4*this.scale&&delta<d){d=delta;best=i;}}return best;
 }
 route(from:Point,to:Point,mode:Mode,base:Route,direct=base(from,to,mode),baseStatus?:(a:Point,b:Point,mode:Mode)=>string):Point[]{
  const key=this.key(from,to,mode),cached=this.cache.get(key);if(cached)return cached;
  if(this.statuses.size>=4096)this.statuses.delete(this.statuses.keys().next().value!);
  if(direct.length<2&&baseStatus&&baseStatus(from,to,mode)!=='unreachable'){this.statuses.set(key,baseStatus(from,to,mode));return[];}
  let pending=false;
  const belowTube=[from,to].some(p=>p.y<-.5*this.scale&&this.routes.some(t=>this.index(p,mode==='walk'?t.walkForward:t.forward,t.recipe.roadWidth/2*this.scale)>=0));
  let best=belowTube?[]:direct,bestLength=best.length>1?length(best):Infinity;
  for(const tunnel of this.routes)for(const path of(mode==='walk'?[tunnel.walkForward,tunnel.walkReverse]:[tunnel.forward,tunnel.reverse])){
   const width=(mode==='walk'?tunnel.recipe.sidewalkWidth:tunnel.recipe.roadWidth/2)*this.scale;
   const a=this.index(from,path,width),b=this.index(to,path,width);
   if(a>=0&&b>=0&&b<a)continue;
   const start=a>=0?a:0,end=b>=0?b:path.length-1;if(end<=start)continue;
   const distances=this.distances.get(path)!,lowerBound=(a>=0?distance(from,path[a]):distance(from,path[0]))+distances[end]-distances[start]+(b>=0?distance(path[b],to):distance(path.at(-1)!,to));if(lowerBound>=bestLength)continue;
   // Do not create water/roof shortcuts: the graph must reach each road seam.
   const before=a>=0?[from,path[a]]:base(from,path[0],mode),after=b>=0?[path[b],to]:base(path.at(-1)!,to,mode);
   if(baseStatus){if(a<0&&before.length<2&&['pending','unrequested'].includes(baseStatus(from,path[0],mode)))pending=true;if(b<0&&after.length<2&&['pending','unrequested'].includes(baseStatus(path.at(-1)!,to,mode)))pending=true;}
   if(before.length<2||after.length<2||distance(before.at(-1)!,path[start])>4*this.scale||distance(after[0],path[end])>4*this.scale)continue;
   const candidate=[...before,...path.slice(start+1,end),...after],cost=length(candidate);
   if(cost<bestLength){best=candidate;bestLength=cost;}
  }
  if(best.some(p=>p.stage==='code-tunnel')){if(this.cache.size>=256)this.cache.delete(this.cache.keys().next().value!);this.cache.set(key,best);}
  this.statuses.set(key,best.length>1?'ready':pending?'pending':'unreachable');
  return best;
 }
}
