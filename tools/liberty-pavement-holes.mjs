import {ShapeUtils,Vector2} from 'three';

/** Seal only small, closed inner boundaries in a single paved surface.
 * Open shorelines, large courtyards and separate bridge levels stay open. */
export function sealPavementHoles(positions,indices,{maxArea=25,maxSpan=9,maxPerimeter=28}={}){
 const weld=new Map(),canonical=new Map();let next=0;
 for(const i of indices)if(!canonical.has(i)){const key=positions.slice(i*3,i*3+3).map(v=>Math.round(v*100)).join(',');if(!weld.has(key))weld.set(key,next++);canonical.set(i,weld.get(key));}
 const edges=new Map(),stride=next;
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
  const a=indices[i+j],b=indices[i+(j+1)%3],wa=canonical.get(a),wb=canonical.get(b);if(wa===wb)continue;
  const key=Math.min(wa,wb)*stride+Math.max(wa,wb),edge=edges.get(key);
  if(edge){edge.count++;}else edges.set(key,{a,b,wa,wb,count:1});
 }
 const outgoing=new Map(),incoming=new Map();
 for(const edge of edges.values())if(edge.count===1){const {wa,wb}=edge;const list=outgoing.get(wa)||[];list.push(edge);outgoing.set(wa,list);incoming.set(wb,(incoming.get(wb)||0)+1);}
 const visited=new Set(),added=[],holes=[];
 for(const [start,list]of outgoing){
  if(visited.has(start)||list.length!==1||incoming.get(start)!==1)continue;
  const loop=[];let at=start,closed=false;
  for(let n=0;n<128;n++){
   if(visited.has(at))break;visited.add(at);const list=outgoing.get(at);if(list?.length!==1||incoming.get(at)!==1)break;
   const e=list[0];loop.push(e.a);at=e.wb;if(at===start){closed=true;break;}
  }
  if(!closed||loop.length<3)continue;
  const p=loop.map(i=>positions.slice(i*3,i*3+3));let area=0,perimeter=0;
  for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];area+=a[0]*b[2]-b[0]*a[2];perimeter+=Math.hypot(...a.map((v,j)=>v-b[j]));}
  area/=2;if(area<=.00001||area>maxArea||perimeter>maxPerimeter)continue;
  if([0,2].some(axis=>Math.max(...p.map(v=>v[axis]))-Math.min(...p.map(v=>v[axis]))>maxSpan))continue;
  const a=p[0];let normal=null;
  for(let i=1;i<p.length-1&&!normal;i++){const b=p[i].map((v,j)=>v-a[j]),c=p[i+1].map((v,j)=>v-a[j]),n=[b[1]*c[2]-b[2]*c[1],b[2]*c[0]-b[0]*c[2],b[0]*c[1]-b[1]*c[0]],length=Math.hypot(...n);if(length>.0001)normal=n.map(v=>v/length);}
  if(!normal||Math.abs(normal[1])<.74||p.some(b=>Math.abs(b.reduce((s,v,j)=>s+(v-a[j])*normal[j],0))>.06))continue;
  const faces=ShapeUtils.triangulateShape(p.map(v=>new Vector2(v[0],v[2])),[]);if(faces.length!==p.length-2)continue;
  for(const face of faces){const [a,b,c]=face.map(i=>p[i]),cross=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);added.push(loop[face[0]],loop[face[cross<0?1:2]],loop[face[cross<0?2:1]]);}
  holes.push({area,perimeter,center:p.reduce((s,v)=>s.map((x,j)=>x+v[j]/p.length),[0,0,0])});
 }
 return{indices:[...indices,...added],holes};
}
