class Heap{
 values=[];
 push(v){let i=this.values.length;this.values.push(v);while(i){const p=(i-1)>>1;if(this.values[p][0]<=v[0])break;this.values[i]=this.values[p];i=p;}this.values[i]=v;}
 pop(){const v=this.values[0],last=this.values.pop();if(this.values.length){let i=0;while(i*2+1<this.values.length){let c=i*2+1;if(c+1<this.values.length&&this.values[c+1][0]<this.values[c][0])c++;if(this.values[c][0]>=last[0])break;this.values[i]=this.values[c];i=c;}this.values[i]=last;}return v;}
}
/** A new elevated railway uses straight, level corridors, independent of road
 * slopes. Four-neighbour routing prevents diagonal wiggles; bends cost 240m. */
export function createMetroCorridorRouter({obstacles=[],height,step=12,bendCost=240,bounds={minX:-600,maxX:4200,minZ:-500,maxZ:2800},padding=6.3,geometryClear=()=>true}){
 const cells=new Map(),cache=new Map(),clearCache=new Map(),bucket=96,dirs=[[1,0],[0,1],[-1,0],[0,-1]];
 for(const box of obstacles){if(box.minY>height+3.5||box.maxY<height-1)continue;for(let x=Math.floor((box.minX-9)/bucket);x<=Math.floor((box.maxX+9)/bucket);x++)for(let z=Math.floor((box.minZ-9)/bucket);z<=Math.floor((box.maxZ+9)/bucket);z++){const key=x+','+z,list=cells.get(key)||[];list.push(box);cells.set(key,list);}}
 const clear=(x,z,margin=padding)=>{const key=x+','+z+','+margin;if(clearCache.has(key))return clearCache.get(key);const result=(x>=bounds.minX&&x<=bounds.maxX&&z>=bounds.minZ&&z<=bounds.maxZ&&!(cells.get(Math.floor(x/bucket)+','+Math.floor(z/bucket))||[]).some(b=>x>b.minX-margin&&x<b.maxX+margin&&z>b.minZ-margin&&z<b.maxZ+margin))&&geometryClear(x,z,height,margin);clearCache.set(key,result);return result;};
 function link(x,z,nx,nz){const key=[x,z,nx,nz].join(',');if(cache.has(key))return cache.get(key);const ok=clear(x*step,z*step)&&clear(nx*step,nz*step);cache.set(key,ok);return ok;}
 // Reject enclosed roof courtyards: every platform must join the open corridor network.
 const connected=new Set(),queue=[[Math.ceil(bounds.minX/step),Math.ceil(bounds.minZ/step)]];connected.add(queue[0].join(','));
 for(let i=0;i<queue.length;i++){const [x,z]=queue[i];for(const [dx,dz]of dirs){const nx=x+dx,nz=z+dz,key=nx+','+nz;if(!connected.has(key)&&link(x,z,nx,nz)){connected.add(key);queue.push([nx,nz]);}}}
 function anchor(station,axis){const sx=Math.round(station.x/step),sz=Math.round(station.z/step);let best=null,cost=Infinity;const [dx,dz]=dirs[axis];for(let x=sx-20;x<=sx+20;x++)for(let z=sz-20;z<=sz+20;z++){
  const d=Math.hypot(x*step-station.x,z*step-station.z);if(d>=cost||!connected.has(x+','+z)||!clear(x*step,z*step))continue;
  if([-1,1].every(sign=>link(x,z,x+dx*sign,z+dz*sign)&&link(x+dx*sign,z+dz*sign,x+dx*sign*2,z+dz*sign*2))){best={x:x*step,y:height,z:z*step};cost=d;}
 }if(!best)throw Error('No straight platform corridor near '+station.id);return best;}
 function route(a,b,startDirection,endDirection=startDirection){const start=[Math.round(a.x/step),Math.round(a.z/step)],end=[Math.round(b.x/step),Math.round(b.z/step)],heap=new Heap(),cost=new Map(),parent=new Map(),states=new Map();
  const key=(x,z,d)=>x+','+z+','+d,heuristic=(x,z)=>(Math.abs(x-end[0])+Math.abs(z-end[1]))*step;
  for(const d of [startDirection]){const k=key(...start,d);cost.set(k,0);states.set(k,[...start,d]);heap.push([heuristic(...start),k]);}
  const done=new Set();let goal=null;
  while(heap.values.length&&done.size<750000){const [,ak]=heap.pop();if(done.has(ak))continue;done.add(ak);const [x,z,d]=states.get(ak);
   if(x===end[0]&&z===end[1]&&d===endDirection){goal=ak;break;}
   for(let nd=0;nd<4;nd++){if(nd===(d+2)%4||nd!==d&&!clear(x*step,z*step,9))continue;
    // Keep two straight grid cells at each platform, so the whole train can dwell.
    if((Math.abs(x-start[0])+Math.abs(z-start[1])<2||Math.abs(x-end[0])+Math.abs(z-end[1])<2)&&nd!==d)continue;
    const [dx,dz]=dirs[nd],nx=x+dx,nz=z+dz;if(!link(x,z,nx,nz))continue;const bk=key(nx,nz,nd),c=cost.get(ak)+step+(nd===d?0:bendCost);if(c>=(cost.get(bk)??Infinity))continue;
    cost.set(bk,c);states.set(bk,[nx,nz,nd]);parent.set(bk,ak);heap.push([c+heuristic(nx,nz),bk]);
   }
  }
  if(!goal)throw Error('No elevated corridor between '+JSON.stringify([a,b]));let at=goal,result=[];
  while(at){const [x,z]=states.get(at);result.push({x:x*step,y:height,z:z*step});at=parent.get(at);}result.reverse();
  return result.filter((p,i)=>!i||i===result.length-1||(p.x-result[i-1].x)*(result[i+1].z-p.z)!==(p.z-result[i-1].z)*(result[i+1].x-p.x));
 }
 return{anchor,route,clear,reachable:(x,z)=>connected.has(Math.round(x/step)+','+Math.round(z/step))};
}
