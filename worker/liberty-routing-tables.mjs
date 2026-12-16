/** Indexed representation of the exact source graph. No inferred links,
 * coordinate quantization or rendering data enters these routing tables. */
const names=['walk','car','scooter'],lists=Array.from({length:8},(_,f)=>names.filter((_,i)=>f&(1<<i)));
const permits=(flags,mode)=>mode==='walk'?Boolean(flags&1):mode==='car'?Boolean(flags&2):mode==='scooter'?Boolean(flags&6):false;
const flags=modes=>{if(!Array.isArray(modes)||!modes.length||modes.some(m=>!names.includes(m)))throw Error('Invalid routing modes');return modes.reduce((v,m)=>v|(1<<names.indexOf(m)),0);};
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const point=p=>Array.isArray(p)?{x:p[0],y:p[1],z:p[2]}:p;
const vias=v=>!v?[]:Array.isArray(v)&&typeof v[0]!=='number'?v.map(point):[point(v)];
export function routingTableNode(t,index){return{x:t.positions[index*3],y:t.positions[index*3+1],z:t.positions[index*3+2],id:t.labels[index]??String(index),modes:lists[t.nodeModes[index]]};}
export function routingTableIndex(t,id){
 if(typeof id!=='string')return-1;
 const custom=t.labelIndices.get(id);if(custom!==undefined)return custom;
 const n=Number(id);if(!Number.isSafeInteger(n)||n<0||String(n)!==id)return-1;const mapped=t.numericLabelIndices?.[n];if(mapped!==undefined&&mapped>=0)return mapped;return n<t.nodeModes.length&&!Object.hasOwn(t.labels,n)?n:-1;
}
export function libertyRoutingIdentity(positions,nodeModes,sourceLabels={}){
 const n=nodeModes.length,labels={},labelIndices=new Map(),numericPairs=[];
 if(!(positions instanceof Float64Array)||positions.length!==n*3||!(nodeModes instanceof Uint8Array)||!n||n>2000000)throw Error('Invalid routing node columns');
 for(const [key,id]of Object.entries(sourceLabels)){const i=Number(key);if(!Number.isSafeInteger(i)||i<0||i>=n||String(i)!==key||typeof id!=='string'||!id||labelIndices.has(id))throw Error('Invalid routing identity');if(id!==String(i)){labels[i]=id;const numeric=Number(id);if(Number.isSafeInteger(numeric)&&numeric>=0&&numeric<=2000000&&String(numeric)===id)numericPairs.push([numeric,i]);else labelIndices.set(id,i);}}
 // After removing unsupported vehicle-only nodes, source numeric IDs no longer
 // equal table offsets. A bounded integer lookup avoids a second huge string
 // Map while preserving every retained external ID and implicit-ID collision.
 let maximum=-1;for(const[id]of numericPairs)maximum=Math.max(maximum,id);const dense=numericPairs.length>=Math.max(32,(maximum+1)/16),numericLabelIndices=new Int32Array(dense?maximum+1:0).fill(-1);
 for(const[id,index]of numericPairs){if(dense){if(numericLabelIndices[id]>=0)throw Error('Invalid routing identity');numericLabelIndices[id]=index;}else{const key=String(id);if(labelIndices.has(key))throw Error('Invalid routing identity');labelIndices.set(key,index);}}
 for(const[key,id]of Object.entries(labels)){const index=Number(key),k=Number(id);if(Number.isSafeInteger(k)&&k>=0&&k<n&&String(k)===id&&k!==index&&!Object.hasOwn(labels,k))throw Error('Duplicate routing node identity');}
 return{positions,nodeModes,labels,labelIndices,numericLabelIndices};
}
/** Assemble exact numeric columns, shared by JSON/reference and direct compact
 * readers. The temporary from/to columns are not retained by the router. */
export function assembleLibertyRoutingColumns(c){
 const{positions,nodeModes,from,to,oneWay,viaOffsets,viaPositions}=c,n=nodeModes.length,e=from.length,partial=libertyRoutingIdentity(positions,nodeModes,c.labels),edgeModes=c.edgeModes.slice();
 if(!(from instanceof Uint32Array)||!(to instanceof Uint32Array)||to.length!==e||!(oneWay instanceof Uint8Array)||oneWay.length!==e||!(viaOffsets instanceof Uint32Array)||viaOffsets.length!==e+1||!(viaPositions instanceof Float64Array)||viaPositions.length%3||!(c.edgeModes instanceof Uint8Array)||c.edgeModes.length!==e||e>4000000||viaPositions.length>24000000||viaOffsets[0]!==0||viaOffsets[e]*3!==viaPositions.length)throw Error('Invalid routing edge columns');
 for(const v of positions)if(!Number.isFinite(v))throw Error('Invalid routing position');for(const v of viaPositions)if(!Number.isFinite(v))throw Error('Invalid routing via');for(const v of nodeModes)if(v<1||v>7)throw Error('Invalid routing node mode');
 const costs=new Float64Array(e),degree=new Uint32Array(n),components=Object.fromEntries(names.map(m=>[m,Int32Array.from({length:n},(_,i)=>i)]));
 const root=(a,i)=>{while(a[i]!==i){a[i]=a[a[i]];i=a[i];}return i;};let edges=0,arcs=0;
 for(let i=0;i<e;i++){
  const a=from[i],b=to[i],lo=viaOffsets[i],hi=viaOffsets[i+1];if(a>=n||b>=n||a===b||lo>hi||hi*3>viaPositions.length||oneWay[i]>1)throw Error('Invalid routing edge endpoints');
  const mode=edgeModes[i]||nodeModes[a]&nodeModes[b];if(mode<1||mode>7||lists[mode].some(m=>!permits(nodeModes[a],m)||!permits(nodeModes[b],m)))throw Error('Invalid routing edge modes');
  let x=positions[a*3],y=positions[a*3+1],z=positions[a*3+2],cost=0;
  for(let j=lo;j<hi;j++){const nx=viaPositions[j*3],ny=viaPositions[j*3+1],nz=viaPositions[j*3+2];cost+=Math.hypot(x-nx,y-ny,z-nz);x=nx;y=ny;z=nz;}
  cost+=Math.hypot(x-positions[b*3],y-positions[b*3+1],z-positions[b*3+2]);if(!Number.isFinite(cost))throw Error('Invalid routing cost');costs[i]=cost;
  if(cost<.0001){edgeModes[i]=0;continue;}edgeModes[i]=mode;degree[a]++;arcs++;if(!oneWay[i]){degree[b]++;arcs++;}edges++;
  for(const name of names)if(permits(mode,name)&&permits(nodeModes[a],name)&&permits(nodeModes[b],name)){const parents=components[name],ra=root(parents,a),rb=root(parents,b);if(ra!==rb)parents[rb]=ra;}
 }
 const offsets=new Uint32Array(n+1);for(let i=0;i<n;i++)offsets[i+1]=offsets[i]+degree[i];
 const neighbors=new Uint32Array(arcs),arcEdges=new Int32Array(arcs),next=offsets.slice(0,n);
 for(let i=0;i<e;i++)if(edgeModes[i]){let at=next[from[i]]++;neighbors[at]=to[i];arcEdges[at]=i+1;if(!oneWay[i]){at=next[to[i]]++;neighbors[at]=from[i];arcEdges[at]=-i-1;}}
 const componentCounts={},largestComponentNodes={};for(const mode of names){const parents=components[mode],sizes=new Map();for(let i=0;i<n;i++)if(permits(nodeModes[i],mode)){parents[i]=root(parents,i);sizes.set(parents[i],(sizes.get(parents[i])||0)+1);}componentCounts[mode]=sizes.size;largestComponentNodes[mode]=[...sizes.values()].reduce((a,b)=>Math.max(a,b),0);}
 const bins=new Map();for(let i=0;i<n;i++){const key=Math.floor(positions[i*3]/32)+','+Math.floor(positions[i*3+2]/32),list=bins.get(key)||[];list.push(i);bins.set(key,list);}for(const[key,list]of bins)bins.set(key,Uint32Array.from(list));
 const tables={...partial,viaOffsets,viaPositions,edgeModes,costs,offsets,neighbors,arcEdges,components,bins,edges,componentCounts,largestComponentNodes};
 tables.byteLength=[partial.numericLabelIndices,positions,nodeModes,viaOffsets,viaPositions,edgeModes,costs,offsets,neighbors,arcEdges,...Object.values(components),...bins.values()].reduce((sum,a)=>sum+a.byteLength,0);return tables;
}
export function buildLibertyRoutingTables(source,{extraEdges=[]}={}){
 if(!Array.isArray(source?.nodes)||!source.nodes.length||source.nodes.length>2000000||!Array.isArray(source.edges)||source.edges.length>4000000)throw Error('Invalid source routing graph');
 const packed=source.format==='liberty-navigation-packed-v2';if(source.format&&!packed)throw Error('Unsupported routing table source');
 const n=source.nodes.length,positions=new Float64Array(n*3),nodeModes=new Uint8Array(n),labels={};
 for(let i=0;i<n;i++){const row=source.nodes[i],p=packed?point(row):row,id=packed?(source.labels?.[i]??String(i)):row.id;if(!finite(p)||typeof id!=='string'||!id)throw Error('Invalid routing node');const mode=packed?(row[3]??3):flags(row.modes||['walk','car']);if(!Number.isInteger(mode)||mode<1||mode>7)throw Error('Invalid routing node modes');positions.set([p.x,p.y,p.z],i*3);nodeModes[i]=mode;if(id!==String(i))labels[i]=id;}
 const partial=libertyRoutingIdentity(positions,nodeModes,labels),extra=typeof extraEdges==='function'?extraEdges(id=>{const i=routingTableIndex(partial,id);return i<0?null:routingTableNode(partial,i);}):extraEdges;
 if(!Array.isArray(extra)||extra.length>10000)throw Error('Invalid additional source edges');const e=source.edges.length+extra.length;
 const edgeAt=i=>{const r=i<source.edges.length?source.edges[i]:extra[i-source.edges.length];if(packed&&i<source.edges.length){if(!Array.isArray(r)||r.length<3||r.length>4||!Array.isArray(r[2])||r[2].length%3)throw Error('Invalid packed routing edge');return{a:r[0],b:r[1],flat:r[2],modes:r[3],oneWay:false};}return{a:routingTableIndex(partial,r.from),b:routingTableIndex(partial,r.to),points:vias(r.via),modes:r.modes?flags(r.modes):undefined,oneWay:!!r.oneWay};};
 let viaCount=0;for(let i=0;i<e;i++){const r=edgeAt(i);viaCount+=r.flat?r.flat.length/3:r.points.length;}if(viaCount>8000000)throw Error('Oversized source routing geometry');
 const viaOffsets=new Uint32Array(e+1),viaPositions=new Float64Array(viaCount*3),edgeModes=new Uint8Array(e),from=new Uint32Array(e),to=new Uint32Array(e),oneWay=new Uint8Array(e);let cursor=0;
 for(let i=0;i<e;i++){const r=edgeAt(i);if(!Number.isSafeInteger(r.a)||r.a<0||r.a>=n||!Number.isSafeInteger(r.b)||r.b<0||r.b>=n||r.modes!==undefined&&(!Number.isInteger(r.modes)||r.modes<1||r.modes>7))throw Error('Invalid routing edge');from[i]=r.a;to[i]=r.b;oneWay[i]=r.oneWay?1:0;edgeModes[i]=r.modes??0;viaOffsets[i]=cursor;const count=r.flat?r.flat.length/3:r.points.length;for(let j=0;j<count;j++){const p=r.flat?{x:r.flat[j*3],y:r.flat[j*3+1],z:r.flat[j*3+2]}:r.points[j];if(!finite(p))throw Error('Invalid routing via');viaPositions.set([p.x,p.y,p.z],cursor++*3);}}viaOffsets[e]=cursor;
 return assembleLibertyRoutingColumns({...partial,from,to,oneWay,edgeModes,viaOffsets,viaPositions});
}

class Heap{
 constructor(){this.scores=new Float64Array(1024);this.nodes=new Uint32Array(1024);this.length=0;}
 push(score,node){if(this.length===this.scores.length){const scores=new Float64Array(this.length*2),nodes=new Uint32Array(this.length*2);scores.set(this.scores);nodes.set(this.nodes);this.scores=scores;this.nodes=nodes;}let at=this.length++;while(at){const p=(at-1)>>1;if(this.scores[p]<=score)break;this.scores[at]=this.scores[p];this.nodes[at]=this.nodes[p];at=p;}this.scores[at]=score;this.nodes[at]=node;}
 pop(){const node=this.nodes[0],last=--this.length,score=this.scores[last],value=this.nodes[last];if(last){let at=0;while(at*2+1<last){let child=at*2+1;if(child+1<last&&this.scores[child+1]<this.scores[child])child++;if(this.scores[child]>=score)break;this.scores[at]=this.scores[child];this.nodes[at]=this.nodes[child];at=child;}this.scores[at]=score;this.nodes[at]=value;}return node;}
}
export function createLibertyTableNavigation(t,{anchorDistance=30,levelTolerance=4,maxExpansions=60000,maxCachedRoutes=256,maxCachedPoints=200000,anchorAllowed=null,clearSegment=null,referenceRevision=null}={}){
 if(referenceRevision!==null&&(typeof referenceRevision!=='string'||!/^[-a-zA-Z0-9:_.]{16,160}$/.test(referenceRevision)))throw Error('Invalid source route reference revision');
 const n=t.nodeModes.length,costs=new Float64Array(n),parents=new Int32Array(n),parentArcs=new Uint32Array(n),seen=new Uint32Array(n),closed=new Uint32Array(n),cache=new Map();let generation=0,cachedPoints=0,componentRejections=0,searchExpansions=0;
 const node=i=>routingTableNode(t,i),verify=clearSegment||(()=>true);
 const referencePoint=ref=>typeof ref==='number'?ref>=0?{x:t.positions[ref*3],y:t.positions[ref*3+1],z:t.positions[ref*3+2]}:{x:t.viaPositions[(-ref-1)*3],y:t.viaPositions[(-ref-1)*3+1],z:t.viaPositions[(-ref-1)*3+2]}:{x:ref.x,y:ref.y,z:ref.z};
 function validateReferences(record){
  if(!referenceRevision||record?.version!==1||record.revision!==referenceRevision||!names.includes(record.mode)||!Array.isArray(record.points)||!record.points.length||record.points.length>50000)throw Error('Invalid saved source route references');
  for(let i=0;i<record.points.length;i++){const ref=record.points[i];if(typeof ref==='number'){if(!Number.isSafeInteger(ref)||ref>=n||ref<0&&-ref>t.viaPositions.length/3||ref>=0&&!permits(t.nodeModes[ref],record.mode))throw Error('Invalid source waypoint reference');}else if((i!==0&&i!==record.points.length-1)||!finite(ref)||Object.keys(ref).length!==3)throw Error('Invalid literal source route endpoint');}
  return true;
 }
 const routePoint=(record,index)=>{if(!Number.isInteger(index)||index<0||index>=record.points.length)throw Error('Invalid source route point index');return referencePoint(record.points[index]);};
 function expandReferences(record){validateReferences(record);return record.points.map(ref=>({...referencePoint(ref),mode:record.mode,stage:record.mode==='walk'?'sidewalk':'road'}));}
 function candidates(p,mode,limit=anchorDistance){if(!p||![p.x,p.z].every(Number.isFinite)||!names.includes(mode))return[];const found=[],radius=Math.ceil(limit/32),cx=Math.floor(p.x/32),cz=Math.floor(p.z/32);for(let x=cx-radius;x<=cx+radius;x++)for(let z=cz-radius;z<=cz+radius;z++)for(const i of t.bins.get(x+','+z)||[]){if(!permits(t.nodeModes[i],mode)||Number.isFinite(p.y)&&Math.abs(p.y-t.positions[i*3+1])>levelTolerance)continue;const distance=Math.hypot(p.x-t.positions[i*3],p.z-t.positions[i*3+2]);if(distance<=limit)found.push({index:i,node:node(i),distance});}found.sort((a,b)=>(a.distance+(mode==='walk'&&a.node.modes.includes('car')?6:0))-(b.distance+(mode==='walk'&&b.node.modes.includes('car')?6:0))||a.node.id.localeCompare(b.node.id));return found.slice(0,4);}
 function nearest(p,mode='walk',limit=anchorDistance){const c=candidates(p,mode,Math.max(0,Math.min(200,limit)))[0];return c?{id:c.node.id,x:c.node.x,y:c.node.y,z:c.node.z,distance:c.distance,component:String(t.components[mode][c.index])}:null;}
 function access(p,mode,verifiedOnly=false){const near=candidates(p,mode);if(!anchorAllowed)return verifiedOnly?[]:clearSegment?near:near.slice(0,1);const decisions=near.map(c=>anchorAllowed(p,c.node,mode));return verifiedOnly||decisions.some(d=>d!==undefined)?near.filter((_,i)=>decisions[i]===true):near.slice(0,1);}
 // Facility eligibility must use the same approved endpoint choices as route(),
 // rather than nearest(), which intentionally also supports dynamic positions.
 function anchors(p,mode='walk',{verifiedOnly=false}={}){return access(p,mode,verifiedOnly).filter(c=>verify(p,c.node,mode)).map(c=>({...c.node,distance:c.distance,component:String(t.components[mode][c.index])}));}
 // Diagnosis only: these are not approved access legs. The offline compiler
 // checks their full floor/body corridor before adding an explicit policy row.
 function candidateAnchors(p,mode='walk'){return candidates(p,mode).map(c=>({...c.node,distance:c.distance,component:String(t.components[mode][c.index])}));}
 function route(from,to,mode='walk',references=false){
  if(references&&!referenceRevision)return null;
  const starts=access(from,mode),ends=access(to,mode);if(!starts.length||!ends.length)return[];const a={x:from.x,y:Number.isFinite(from.y)?from.y:starts[0].node.y,z:from.z},b={x:to.x,y:Number.isFinite(to.y)?to.y:ends[0].node.y,z:to.z},pairs=[];
  for(const s of starts)for(const e of ends)if(t.components[mode][s.index]===t.components[mode][e.index])pairs.push({s,e,cost:s.distance+e.distance+(mode==='walk'&&s.node.modes.includes('car')?6:0)+(mode==='walk'&&e.node.modes.includes('car')?6:0)});
  if(!pairs.length){componentRejections++;return[];}pairs.sort((x,y)=>x.cost-y.cost||x.s.node.id.localeCompare(y.s.node.id)||x.e.node.id.localeCompare(y.e.node.id));let budget=maxExpansions;
  for(const{s,e}of pairs){if(!verify(a,s.node,mode)||!verify(e.node,b,mode))continue;const origin=s.index,target=e.index,key=mode+':'+s.node.id+':'+e.node.id;let path=cache.get(key);
   if(!path){
    generation=(generation+1)>>>0;if(!generation){seen.fill(0);closed.fill(0);generation=1;}const stamp=generation,heap=new Heap();seen[origin]=stamp;costs[origin]=0;heap.push(dist(s.node,e.node),origin);let found=false;
    while(heap.length&&budget>0){const i=heap.pop();if(closed[i]===stamp)continue;closed[i]=stamp;budget--;searchExpansions++;if(i===target){found=true;break;}
     for(let arc=t.offsets[i];arc<t.offsets[i+1];arc++){const j=t.neighbors[arc],edge=Math.abs(t.arcEdges[arc])-1;if(!permits(t.edgeModes[edge],mode)||closed[j]===stamp)continue;const penalty=mode==='walk'&&(t.nodeModes[i]&2)&&(t.nodeModes[j]&2)?8:1,cost=costs[i]+t.costs[edge]*penalty;if(seen[j]===stamp&&cost>=costs[j])continue;seen[j]=stamp;costs[j]=cost;parents[j]=i;parentArcs[j]=arc;heap.push(cost+Math.hypot(t.positions[j*3]-e.node.x,t.positions[j*3+1]-e.node.y,t.positions[j*3+2]-e.node.z),j);}
    }
    if(!found)continue;path=[target];let cursor=target;
    while(cursor!==origin){const arc=parentArcs[cursor],ref=t.arcEdges[arc],edge=Math.abs(ref)-1,lo=t.viaOffsets[edge],hi=t.viaOffsets[edge+1];for(let k=0;k<hi-lo;k++){const i=ref>0?hi-1-k:lo+k;path.push(-i-1);}cursor=parents[cursor];path.push(cursor);}path.reverse();
    if(maxCachedRoutes>0&&path.length<=maxCachedPoints){while(cache.size&&(cache.size>=maxCachedRoutes||cachedPoints+path.length>maxCachedPoints)){const first=cache.keys().next().value;cachedPoints-=cache.get(first).length;cache.delete(first);}cache.set(key,path);cachedPoints+=path.length;}
   }
   const all=[a,...path,b],points=all.map(referencePoint),selected=all.filter((_p,i)=>!i||dist(points[i],points[i-1])>.001),result=selected.map(referencePoint);if(result.some((p,i)=>i&&!verify(result[i-1],p,mode)))continue;
   if(references){const record={version:1,revision:referenceRevision,mode,points:selected};validateReferences(record);return record;}
   return result.map(p=>({...p,mode,stage:mode==='walk'?'sidewalk':'road'}));
  }return references?null:[];
 }
 return{referenceRevision,route:(from,to,mode='walk')=>route(from,to,mode),routeReferences:(from,to,mode='walk')=>{const record=route(from,to,mode,true);return record?.points?record:null;},validateReferences,routePoint,expandReferences,nearest,anchors,candidateAnchors,nodeById(id){const index=routingTableIndex(t,id);return index<0?null:node(index);},stats:()=>({nodes:n,edges:t.edges,cachedRoutes:cache.size,cachedPoints,components:t.componentCounts,largestComponentNodes:t.largestComponentNodes,componentRejections,searchExpansions,tableBytes:t.byteLength,searchBytes:costs.byteLength+parents.byteLength+parentArcs.byteLength+seen.byteLength+closed.byteLength})};
}
