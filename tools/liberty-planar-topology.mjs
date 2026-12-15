import {ShapeUtils,Vector2} from 'three';
/** Retriangulate connected planar interiors, retaining all outer/hole boundaries
 * and original vertex positions. Ambiguous/nonmanifold components stay original. */
export function retriangulateLibertyPlanarFaces(p,indices){
 const count=indices.length/3,parent=Int32Array.from({length:count},(_,i)=>i),edges=new Map(),planes=[];
 const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const point=i=>[p[i*3],p[i*3+1],p[i*3+2]];
 const plane=(a,b,c)=>{a=point(a);b=point(b);c=point(c);const u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);if(l<1e-12)return null;return{n:n.map(x=>x/l),at:a};};
 const coplanar=(a,b)=>a&&b&&a.n.reduce((s,v,k)=>s+v*b.n[k],0)>1-1e-12&&Math.abs(a.n.reduce((s,v,k)=>s+v*(b.at[k]-a.at[k]),0))<1e-8;
 for(let t=0;t<count;t++){
  const ids=[indices[t*3],indices[t*3+1],indices[t*3+2]];planes.push(plane(...ids));
  for(let k=0;k<3;k++){const a=ids[k],b=ids[(k+1)%3],key=a<b?a+','+b:b+','+a,list=edges.get(key)||[];list.push({a,b,t});edges.set(key,list);}
 }
 for(const list of edges.values())if(list.length===2&&list[0].a===list[1].b&&coplanar(planes[list[0].t],planes[list[1].t]))parent[root(list[1].t)]=root(list[0].t);
 const components=new Map();for(let t=0;t<count;t++){const id=root(t),list=components.get(id)||[];list.push(t);components.set(id,list);}
 const output=[],append=values=>{for(const v of values)output.push(v);};
 for(const triangles of components.values()){
  const original=triangles.flatMap(t=>[indices[t*3],indices[t*3+1],indices[t*3+2]]),first=planes[triangles[0]];
  if(triangles.length<3||!first){append(original);continue;}
  const planeDistance=i=>Math.abs(first.n.reduce((s,v,k)=>s+v*(p[i*3+k]-first.at[k]),0));
  if(original.some(i=>planeDistance(i)>1e-8)){append(original);continue;}
  const edgeCounts=new Map();for(const t of triangles)for(let k=0;k<3;k++){const a=indices[t*3+k],b=indices[t*3+(k+1)%3],key=a<b?a+','+b:b+','+a,list=edgeCounts.get(key)||[];list.push({a,b});edgeCounts.set(key,list);}
  let valid=true;const next=new Map(),incoming=new Map();
  for(const list of edgeCounts.values()){
   if(list.length===2&&list[0].a===list[1].b)continue;
   if(list.length!==1||next.has(list[0].a)||incoming.has(list[0].b)){valid=false;break;}
   next.set(list[0].a,list[0].b);incoming.set(list[0].b,list[0].a);
  }
  if(!valid||next.size<3||[...next.keys()].some(i=>!incoming.has(i))){append(original);continue;}
  const loops=[],visited=new Set();for(const start of next.keys()){
   if(visited.has(start))continue;const ids=[];let at=start;
   do{if(visited.has(at)||!next.has(at)){valid=false;break;}visited.add(at);ids.push(at);at=next.get(at);}while(at!==start&&ids.length<=next.size);
   if(!valid||at!==start||ids.length<3){valid=false;break;}loops.push(ids);
  }
  if(!valid){append(original);continue;}
  const axis=first.n.map(Math.abs).indexOf(Math.max(...first.n.map(Math.abs))),axes=[0,1,2].filter(k=>k!==axis),project=i=>new Vector2(p[i*3+axes[0]],p[i*3+axes[1]]),cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  loops.sort((a,b)=>Math.abs(ShapeUtils.area(b.map(project)))-Math.abs(ShapeUtils.area(a.map(project))));
  const all=loops.flat(),faces=ShapeUtils.triangulateShape(loops[0].map(project),loops.slice(1).map(l=>l.map(project))),rebuilt=[];
  const expected=original.reduce((s,i,k)=>k%3?s:s+Math.abs(cross(project(i),project(original[k+1]),project(original[k+2])))/2,0);let area=0;
  for(const face of faces){let [a,b,c]=face.map(i=>all[i]);const q=plane(a,b,c);if(!q){valid=false;break;}if(q.n.reduce((s,v,k)=>s+v*first.n[k],0)<0)[b,c]=[c,b];rebuilt.push(a,b,c);area+=Math.abs(cross(project(a),project(b),project(c)))/2;}
  if(!valid||rebuilt.length>=original.length||Math.abs(area-expected)>Math.max(1e-9,expected*1e-10))append(original);else append(rebuilt);
 }
 return Uint32Array.from(output);
}
