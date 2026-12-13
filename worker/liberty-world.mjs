const MODES=new Set(['walk','car','scooter']);
const finitePoint=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const point=v=>Array.isArray(v)?{x:v[0],y:v[1],z:v[2]}:v;
const permits=(list,mode)=>list.includes(mode)||(mode==='scooter'&&list.includes('car'));
const vertexKey=(p,weld)=>[p.x,p.y,p.z].map(v=>Math.round(v/weld)).join(',');
const edgeKey=(a,b,weld)=>{const x=vertexKey(a,weld),y=vertexKey(b,weld);return x<y?x+'|'+y:y+'|'+x;};

/** Compact JSON keeps large offline meshes below the worker transfer budget. */
export function unpackLibertyGraph(source){
 if(!['liberty-navigation-packed-v1','liberty-navigation-packed-v2'].includes(source?.format))return source;
 const decode=flags=>{if(!Number.isInteger(flags)||flags<1||flags>7)throw Error('Invalid packed Liberty modes');return [...MODES].filter((_,i)=>flags&(1<<i));};
 if(!Array.isArray(source.nodes)||!Array.isArray(source.edges))throw Error('Invalid packed Liberty graph');
 if(source.format==='liberty-navigation-packed-v2'){
  const id=i=>source.labels?.[i]??String(i),nodes=source.nodes.map((row,i)=>{if(!Array.isArray(row)||row.length<3||row.length>4)throw Error('Invalid packed Liberty node');return{id:id(i),x:row[0],y:row[1],z:row[2],modes:decode(row[3]??3)};});
  const edges=source.edges.map(row=>{
   if(!Array.isArray(row)||row.length<3||row.length>4||!row.slice(0,2).every(i=>Number.isSafeInteger(i)&&i>=0&&i<nodes.length)||!Array.isArray(row[2])||row[2].length%3)throw Error('Invalid packed Liberty edge');
   const via=[];for(let i=0;i<row[2].length;i+=3)via.push({x:row[2][i],y:row[2][i+1],z:row[2][i+2]});
   return{from:id(row[0]),to:id(row[1]),via,...(row[3]===undefined?{}:{modes:decode(row[3])})};
  });
  return{version:1,nodes,edges};
 }
 const nodes=source.nodes.map(row=>{if(!Array.isArray(row)||row.length<4||row.length>5)throw Error('Invalid packed Liberty node');return {id:row[0],x:row[1],y:row[2],z:row[3],modes:decode(row[4]??3)};});
 const edges=source.edges.map(row=>{
  if(!Array.isArray(row)||row.length<3||row.length>4||!Array.isArray(row[2])||row[2].length%3)throw Error('Invalid packed Liberty edge');
  const via=[];for(let i=0;i<row[2].length;i+=3)via.push({x:row[2][i],y:row[2][i+1],z:row[2][i+2]});
  return {from:row[0],to:row[1],via,...(row[3]===undefined?{}:{modes:decode(row[3])})};
 });
 return {version:1,nodes,edges};
}

/** Build explicit, grade-separated topology from imported surface triangles.
 * Joining only a shared 3D edge prevents roads above each other becoming turns.
 * Exporters must retain real boundary edges; no invented cross-water links. */
export function libertyGraphFromSurfaces(source,{weld=.05,maxSlope=.8}={}){
 if(!(weld>0&&Number.isFinite(weld)))throw Error('Invalid Liberty surface weld');
 const nodes=[],edges=[],shared=new Map(),triangles=source?.triangles;
 if(!Array.isArray(triangles))throw Error('Missing Liberty navigation surfaces');
 for(const triangle of triangles){
  const [a,b,c]=[triangle.a,triangle.b,triangle.c].map(point);if(![a,b,c].every(finitePoint))throw Error('Invalid Liberty navigation triangle');
  const ab={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},ac={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z};
  const normal={x:ab.y*ac.z-ab.z*ac.y,y:ab.z*ac.x-ab.x*ac.z,z:ab.x*ac.y-ab.y*ac.x},area=Math.hypot(normal.x,normal.y,normal.z);
  if(area<1e-6||Math.abs(normal.y)/area<1/Math.sqrt(1+maxSlope*maxSlope))continue;
  const id='surface-'+nodes.length,modes=triangle.kind==='road'?['walk','car']:['walk'];
  const node={id,x:(a.x+b.x+c.x)/3,y:(a.y+b.y+c.y)/3,z:(a.z+b.z+c.z)/3,modes};nodes.push(node);
  for(const [left,right]of [[a,b],[b,c],[c,a]]){
   const key=edgeKey(left,right,weld),neighbors=shared.get(key)||[];
   for(const other of neighbors){const common=modes.filter(mode=>other.modes.includes(mode));if(common.length)edges.push({from:other.id,to:id,modes:common,via:{x:(left.x+right.x)/2,y:(left.y+right.y)/2,z:(left.z+right.z)/2},width:distance(left,right)});}
   neighbors.push(node);shared.set(key,neighbors);
  }
 }
 return {version:1,coordinateSystem:'y-up',nodes,edges,facilities:source.facilities||[]};
}

class Heap{
 values=[];
 push(row){let at=this.values.length;this.values.push(row);while(at){const parent=(at-1)>>1;if(this.values[parent][0]<=row[0])break;this.values[at]=this.values[parent];at=parent;}this.values[at]=row;}
 pop(){const result=this.values[0],last=this.values.pop();if(this.values.length){let at=0;while(at*2+1<this.values.length){let child=at*2+1;if(child+1<this.values.length&&this.values[child+1][0]<this.values[child][0])child++;if(this.values[child][0]>=last[0])break;this.values[at]=this.values[child];at=child;}this.values[at]=last;}return result;}
}

/** Arbitrary-angle imported routes. This module never changes resident state. */
export function createLibertyNavigation(source,{anchorDistance=30,levelTolerance=4,maxExpansions=60000,maxCachedRoutes=256,anchorAllowed=null,clearSegment=null}={}){
 const verify=clearSegment||(()=>true);
 const graph=source?.triangles?libertyGraphFromSurfaces(source):unpackLibertyGraph(source);
 if(!Array.isArray(graph?.nodes)||!Array.isArray(graph?.edges))throw Error('Invalid Liberty navigation graph');
 const nodes=[],ids=new Map(),bins=new Map(),cellSize=32,cache=new Map();
 const bin=(x,z)=>Math.floor(x/cellSize)+','+Math.floor(z/cellSize);
 for(const node of graph.nodes){
  if(typeof node.id!=='string'||ids.has(node.id)||!finitePoint(node))throw Error('Invalid Liberty navigation node');
  const modes=Array.isArray(node.modes)?node.modes:['walk','car'];if(!modes.length||modes.some(m=>!MODES.has(m)))throw Error('Invalid Liberty navigation modes');
  const row={...node,index:nodes.length,modes,edges:[]};ids.set(row.id,nodes.length);nodes.push(row);
  const key=bin(row.x,row.z),list=bins.get(key)||[];list.push(row);bins.set(key,list);
 }
 // Per-mode weak components are a safe necessary condition even for one-way
 // roads. They reject separate islands before allocating or expanding A*.
 const components=Object.fromEntries([...MODES].map(mode=>[mode,Int32Array.from(nodes,(_,i)=>i)]));
 const root=(parents,i)=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
 const join=(parents,a,b)=>{a=root(parents,a);b=root(parents,b);if(a!==b)parents[b]=a;};
 let edgeCount=0,componentRejections=0,searchExpansions=0;
 for(const edge of graph.edges){
  const a=nodes[ids.get(edge.from)],b=nodes[ids.get(edge.to)];if(!a||!b||a===b)throw Error('Invalid Liberty navigation edge');
  const modes=edge.modes||a.modes.filter(m=>b.modes.includes(m));if(!modes.length||modes.some(m=>!MODES.has(m)||!permits(a.modes,m)||!permits(b.modes,m)))throw Error('Invalid Liberty edge modes');
  const via=edge.via?(Array.isArray(edge.via)&&typeof edge.via[0]!=='number'?edge.via.map(point):[point(edge.via)]):[];if(via.some(p=>!finitePoint(p)))throw Error('Invalid Liberty edge crossing');
  const points=[a,...via,b],cost=points.slice(1).reduce((sum,p,i)=>sum+distance(points[i],p),0);if(cost<.0001)continue;
  a.edges.push({to:b,modes,cost,via});if(!edge.oneWay)b.edges.push({to:a,modes,cost,via:[...via].reverse()});edgeCount++;
  for(const mode of MODES)if(permits(modes,mode)&&permits(a.modes,mode)&&permits(b.modes,mode))join(components[mode],a.index,b.index);
 }
 const componentCounts={},largestComponentNodes={};for(const mode of MODES){const labels=components[mode],sizes=new Map();for(const node of nodes)if(permits(node.modes,mode)){labels[node.index]=root(labels,node.index);sizes.set(labels[node.index],(sizes.get(labels[node.index])||0)+1);}componentCounts[mode]=sizes.size;largestComponentNodes[mode]=[...sizes.values()].reduce((largest,size)=>Math.max(largest,size),0);}
 function candidates(p,mode,distanceLimit=anchorDistance){
  if(!p||![p.x,p.z].every(Number.isFinite)||!MODES.has(mode))return [];
  const result=[],radius=Math.ceil(distanceLimit/cellSize),cx=Math.floor(p.x/cellSize),cz=Math.floor(p.z/cellSize);
  for(let x=cx-radius;x<=cx+radius;x++)for(let z=cz-radius;z<=cz+radius;z++)for(const node of bins.get(x+','+z)||[]){
   if(!permits(node.modes,mode)||Number.isFinite(p.y)&&Math.abs(p.y-node.y)>levelTolerance)continue;
   const d=Math.hypot(p.x-node.x,p.z-node.z);if(d<=distanceLimit)result.push({node,distance:d});
  }
  result.sort((a,b)=>(a.distance+(mode==='walk'&&a.node.modes.includes('car')?6:0))-(b.distance+(mode==='walk'&&b.node.modes.includes('car')?6:0))||a.node.id.localeCompare(b.node.id));return result.slice(0,4);
 }
 function nearest(p,mode='walk',maxDistance=anchorDistance){const found=candidates(p,mode,Math.max(0,Math.min(200,maxDistance)))[0];return found?{id:found.node.id,x:found.node.x,y:found.node.y,z:found.node.z,distance:found.distance,component:String(components[mode][found.node.index])}:null;}
 function route(from,to,mode='walk'){
  const access=p=>{const near=candidates(p,mode);if(!anchorAllowed)return clearSegment?near:near.slice(0,1);const decisions=near.map(c=>anchorAllowed(p,c.node,mode));return decisions.some(d=>d!==undefined)?near.filter((c,i)=>decisions[i]===true):near.slice(0,1);};
  const starts=access(from),ends=access(to);if(!starts.length||!ends.length)return [];
  const a={x:from.x,y:Number.isFinite(from.y)?from.y:starts[0].node.y,z:from.z},b={x:to.x,y:Number.isFinite(to.y)?to.y:ends[0].node.y,z:to.z};
  // An exporter seam may leave the closest anchor on an isolated sliver. Try
  // only the existing bounded candidate set, with verified endpoint access.
  // This adds no graph edge and never widens distance or grade tolerances.
  const pairs=[];for(const start of starts)for(const end of ends){
   if(components[mode][start.node.index]!==components[mode][end.node.index])continue;
   const endpointPenalty=n=>mode==='walk'&&n.modes.includes('car')?6:0;
   pairs.push({start:start.node,end:end.node,cost:start.distance+end.distance+endpointPenalty(start.node)+endpointPenalty(end.node)});
  }
  if(!pairs.length){componentRejections++;return [];}
  pairs.sort((x,y)=>x.cost-y.cost||x.start.id.localeCompare(y.start.id)||x.end.id.localeCompare(y.end.id));
  let budget=maxExpansions;
  for(const{start:origin,end:target}of pairs){
   if(!verify(a,origin,mode)||!verify(target,b,mode))continue;
   const key=mode+':'+origin.id+':'+target.id;let path=cache.get(key);
   if(!path){
    const heap=new Heap(),costs=new Map([[origin.id,0]]),parents=new Map(),done=new Set();heap.push([distance(origin,target),origin]);let found=false;
    while(heap.values.length&&budget>0){
     const [,node]=heap.pop();if(done.has(node.id))continue;done.add(node.id);budget--;searchExpansions++;if(node===target){found=true;break;}
     for(const edge of node.edges){if(!permits(edge.modes,mode)||done.has(edge.to.id))continue;const penalty=mode==='walk'&&node.modes.includes('car')&&edge.to.modes.includes('car')?8:1,cost=costs.get(node.id)+edge.cost*penalty;if(cost>=(costs.get(edge.to.id)??Infinity))continue;costs.set(edge.to.id,cost);parents.set(edge.to.id,{node,edge});heap.push([cost+distance(edge.to,target),edge.to]);}
    }
    if(!found)continue;
    path=[{x:target.x,y:target.y,z:target.z}];let cursor=target;
    while(cursor!==origin){const parent=parents.get(cursor.id);if(!parent){path=null;break;}for(const via of [...parent.edge.via].reverse())path.push({...via});cursor=parent.node;path.push({x:cursor.x,y:cursor.y,z:cursor.z});}
    if(!path)continue;path.reverse();if(cache.size>=maxCachedRoutes)cache.delete(cache.keys().next().value);cache.set(key,path);
   }
   const result=[a,...path,b].filter((p,i,all)=>!i||distance(p,all[i-1])>.001);
   // Recheck even cached topology against source floor/collision. A blocked
   // route may use another valid anchor; it cannot become a direct shortcut.
   if(result.some((p,i)=>i&&!verify(result[i-1],p,mode)))continue;
   return result.map(p=>({...p,mode,stage:mode==='walk'?'sidewalk':'road'}));
  }
  return [];
 }

 return {route,nearest,stats:()=>({nodes:nodes.length,edges:edgeCount,cachedRoutes:cache.size,components:componentCounts,largestComponentNodes,componentRejections,searchExpansions})};
}

/** A reviewable placement plan, never an implicit destructive world migration.
 * Every active facility ID needs an explicit imported-world anchor first. */
export function planLibertyResidentPlacement(state,facilities,{groundOffset=.9}={}){
 const anchors=new Map();for(const facility of facilities||[]){if(typeof facility.id!=='string'||anchors.has(facility.id)||!finitePoint(facility))throw Error('Invalid Liberty facility anchor');anchors.set(facility.id,facility);}
 const placements=[],unmapped=[];
 for(const resident of state?.flies||[]){
  if(!resident.alive)continue;
  const home=anchors.get(resident.housingUnitId)||anchors.get(resident.homeId),current=anchors.get(resident.currentLocationId)||home;
  if(!current){unmapped.push(resident.id);continue;}
  placements.push({id:resident.id,brainId:resident.brain?.id,position:{x:current.x,y:current.y+groundOffset,z:current.z},home:home?{x:home.x,y:home.y,z:home.z,id:home.id}:null});
 }
 return {placements,unmapped,ready:unmapped.length===0};
}
