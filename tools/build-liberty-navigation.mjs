#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLibertyNavigation} from '../worker/liberty-world.mjs';

const round=v=>Math.round(v*1000)/1000;
const point=p=>Array.isArray(p)?{x:p[0],y:p[1],z:p[2]}:p;
const xyz=p=>({x:round(p.x),y:round(p.y),z:round(p.z)});
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const key=p=>[p.x,p.y,p.z].map(v=>Math.round(v/.01)).join(',');
const edgeKey=(a,b)=>{a=key(a);b=key(b);return a<b?a+'|'+b:b+'|'+a;};
const cross=(a,b,c)=>(b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x);
const center=poly=>xyz(poly.reduce((a,b)=>({x:a.x+b.x/poly.length,y:a.y+b.y/poly.length,z:a.z+b.z/poly.length}),{x:0,y:0,z:0}));
const normal=poly=>{const a=poly[0];let best={x:0,y:0,z:0};for(let i=1;i<poly.length-1;i++){const b=poly[i],c=poly[i+1],n={x:(b.y-a.y)*(c.z-a.z)-(b.z-a.z)*(c.y-a.y),y:(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z),z:(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)};if(Math.abs(n.y)>Math.abs(best.y))best=n;}return best;};
const polyEdges=poly=>poly.map((a,i)=>[a,poly[(i+1)%poly.length]]);

/** Merge only convex, almost coplanar unions across an actual shared 3D edge.
 * A center-to-portal leg remains inside its source surface. Proximity, XZ
 * overlap and bridge crossings never create edges. */
export function compactLibertySurfaces(source,{maxCellRadius=24,planeTolerance=.12,maxVertices=32,stitch=true,minNormalY=1/Math.sqrt(1+.8*.8)}={}){
 if(!Array.isArray(source?.triangles))throw Error('Missing navigation triangles');
 const cells=[],shared=new Map();let rejectedTriangles=0;
 for(const triangle of source.triangles){
  let poly=[triangle.a,triangle.b,triangle.c].map(point);if(!poly.every(finite))throw Error('Invalid navigation triangle');
  if(!['road','walk'].includes(triangle.kind))throw Error('Invalid navigation surface kind');
  const n=normal(poly),area=Math.hypot(n.x,n.y,n.z);
  if(area<1e-6||Math.abs(n.y)/area<minNormalY){rejectedTriangles++;continue;}
  if(cross(...poly)<0)poly=poly.reverse();
  const cell={index:cells.length,parent:cells.length,poly,kind:triangle.kind};cells.push(cell);
  for(const [a,b]of polyEdges(poly)){const k=edgeKey(a,b),rows=shared.get(k)||[];rows.push(cell.index);shared.set(k,rows);}
 }
 const root=i=>{while(cells[i].parent!==i){cells[i].parent=cells[cells[i].parent].parent;i=cells[i].parent;}return cells[i];};
 function merge(a,b){
  if(a.kind!==b.kind||a.poly.length+b.poly.length-2>maxVertices)return false;
  const n=normal(a.poly),nl=Math.hypot(n.x,n.y,n.z),origin=a.poly[0];
  if(b.poly.some(p=>Math.abs((p.x-origin.x)*n.x+(p.y-origin.y)*n.y+(p.z-origin.z)*n.z)/nl>planeTolerance))return false;
  const boundary=new Map();
  for(const [left,right]of [...polyEdges(a.poly),...polyEdges(b.poly)]){const k=edgeKey(left,right);if(boundary.has(k))boundary.delete(k);else boundary.set(k,[left,right]);}
  const byStart=new Map([...boundary.values()].map(edge=>[key(edge[0]),edge]));if(byStart.size!==boundary.size)return false;
  const poly=[],first=boundary.values().next().value?.[0];if(!first)return false;
  let cursor=first;
  while(poly.length<boundary.size){const edge=byStart.get(key(cursor));if(!edge)return false;poly.push(cursor);cursor=edge[1];if(key(cursor)===key(first))break;}
  if(poly.length!==boundary.size||key(cursor)!==key(first))return false;
  for(let i=0;i<poly.length;i++)if(cross(poly[i],poly[(i+1)%poly.length],poly[(i+2)%poly.length])<-.001)return false;
  const midpoint=center(poly);if(poly.some(p=>length(p,midpoint)>maxCellRadius))return false;
  a.poly=poly;b.parent=a.index;return true;
 }
 let merges=0;
 for(let pass=0;pass<6;pass++){
  let changed=0;
  for(const owners of shared.values()){
   const unique=[...new Set(owners.map(i=>root(i).index))];
   if(unique.length===2&&merge(cells[unique[0]],cells[unique[1]])){changed++;merges++;}
  }
  if(!changed)break;
 }
 const survivors=cells.filter(c=>c.parent===c.index),nodes=[],edges=[],seen=new Set();
 for(const cell of survivors){cell.id='n'+nodes.length.toString(36);cell.position=center(cell.poly);nodes.push({id:cell.id,...cell.position,...(cell.kind==='walk'?{modes:['walk']}:{})});}
 // Keep every original shared portal, including parallel portals between the
 // same convex cells. Distinct elevations are separate keys.
 for(const [k,owners]of shared){
  const unique=[...new Set(owners.map(i=>root(i).index))];
  for(let i=0;i<unique.length;i++)for(let j=i+1;j<unique.length;j++){
   const a=cells[unique[i]],b=cells[unique[j]],pair=a.id+'|'+b.id+'|'+k;if(seen.has(pair))continue;seen.add(pair);
   const sourceEdge=polyEdges(a.poly).find(([l,r])=>edgeKey(l,r)===k);if(!sourceEdge)continue;
   const [left,right]=sourceEdge;edges.push({from:a.id,to:b.id,via:xyz({x:(left.x+right.x)/2,y:(left.y+right.y)/2,z:(left.z+right.z)/2})});
  }
 }
 const graph={version:1,coordinateSystem:'y-up',nodes,edges},stitchedPortals=stitch?stitchLibertyBoundaries(survivors,graph):0,overlapPortals=stitch?stitchLibertyOverlaps(survivors,graph):0;
 return {graph,cells:survivors,stats:{sourceTriangles:source.triangles.length,rejectedTriangles,merges,stitchedPortals,overlapPortals,surfaceNodes:nodes.length,surfaceEdges:edges.length}};
}

/** Mesh objects may overlap while having no equal edge subdivisions. The
 * intersection itself is the portal, with height checked on both surfaces. */
export function stitchLibertyOverlaps(cells,graph){
 const bins=new Map(),size=24,indices=new Map(cells.map((c,i)=>[c.id,i])),walk=Int32Array.from(cells,(_,i)=>i),car=walk.slice();let added=0;
 const root=(p,i)=>{while(p[i]!==i){p[i]=p[p[i]];i=p[i];}return i;},join=(p,a,b)=>{a=root(p,a);b=root(p,b);if(a!==b)p[b]=a;};
 for(const edge of graph.edges){const a=indices.get(edge.from),b=indices.get(edge.to);join(walk,a,b);if(cells[a].kind==='road'&&cells[b].kind==='road')join(car,a,b);}
 const bounds=cells.map(c=>({minX:Math.min(...c.poly.map(p=>p.x)),maxX:Math.max(...c.poly.map(p=>p.x)),minZ:Math.min(...c.poly.map(p=>p.z)),maxZ:Math.max(...c.poly.map(p=>p.z)),minY:Math.min(...c.poly.map(p=>p.y)),maxY:Math.max(...c.poly.map(p=>p.y))}));
 for(let index=0;index<cells.length;index++){
  const cell=cells[index],b=bounds[index],keys=[],tested=new Set();
  for(let x=Math.floor(b.minX/size);x<=Math.floor(b.maxX/size);x++)for(let z=Math.floor(b.minZ/size);z<=Math.floor(b.maxZ/size);z++)keys.push(x+','+z);
  for(const k of keys)for(const otherIndex of bins.get(k)||[]){
   if(tested.has(otherIndex))continue;tested.add(otherIndex);
   const other=cells[otherIndex],bothRoad=cell.kind==='road'&&other.kind==='road';
   if(root(walk,index)===root(walk,otherIndex)&&(!bothRoad||root(car,index)===root(car,otherIndex)))continue;
   const ob=bounds[otherIndex],heightTolerance=bothRoad?.08:.35;
   if(b.maxX<ob.minX||ob.maxX<b.minX||b.maxZ<ob.minZ||ob.maxZ<b.minZ||b.maxY+heightTolerance<ob.minY||ob.maxY+heightTolerance<b.minY)continue;
   let clipped=cell.poly;
   for(const [a,end]of polyEdges(other.poly)){
    if(!clipped.length)break;const next=[];
    for(let i=0;i<clipped.length;i++){
     const p=clipped[i],q=clipped[(i+1)%clipped.length],cp=cross(a,end,p),cq=cross(a,end,q),pin=cp>=-1e-7,qin=cq>=-1e-7;
     if(pin)next.push(p);
     if(pin!==qin){const t=cp/(cp-cq);next.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t});}
    }
    clipped=next;
   }
   if(clipped.length<2||!clipped.some(p=>Math.hypot(p.x-clipped[0].x,p.z-clipped[0].z)>.1))continue;
   if(clipped.some(p=>Math.abs(surfaceHeight(p,cell.poly)-surfaceHeight(p,other.poly))>heightTolerance))continue;
   const via=center(clipped);via.y=(surfaceHeight(via,cell.poly)+surfaceHeight(via,other.poly))/2;
   graph.edges.push({from:cell.id,to:other.id,via:xyz(via)});join(walk,index,otherIndex);if(bothRoad)join(car,index,otherIndex);added++;
  }
  for(const k of keys){const list=bins.get(k)||[];list.push(index);bins.set(k,list);}
 }
 return added;
}

/** Nonconforming mesh seams have different edge subdivisions. Join only an
 * actual collinear overlap with matching elevation; never nearest neighbors. */
export function stitchLibertyBoundaries(cells,graph,{xzTolerance=.05,heightTolerance=.08,walkStepHeight=.35}={}){
 const owners=new Map(),bins=new Map(),size=32,existing=new Set(graph.edges.map(e=>[e.from,e.to].sort().join('|')));let added=0,index=0;
 for(const cell of cells)for(const [a,b]of polyEdges(cell.poly)){const k=edgeKey(a,b),list=owners.get(k)||[];list.push({cell,a,b,index:index++});owners.set(k,list);}
 const boundaries=[...owners.values()].filter(rows=>rows.length===1).flat();
 for(const row of boundaries){
  const {a,b,cell}=row,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.1)continue;
  const keys=[];for(let x=Math.floor((Math.min(a.x,b.x)-xzTolerance)/size);x<=Math.floor((Math.max(a.x,b.x)+xzTolerance)/size);x++)for(let z=Math.floor((Math.min(a.z,b.z)-xzTolerance)/size);z<=Math.floor((Math.max(a.z,b.z)+xzTolerance)/size);z++)keys.push(x+','+z);
  const tested=new Set();
  for(const k of keys)for(const other of bins.get(k)||[]){
   if(tested.has(other.index)||other.cell===cell)continue;tested.add(other.index);
   const pair=[cell.id,other.cell.id].sort().join('|');if(existing.has(pair))continue;
   const [c,d]=[other.a,other.b],ox=d.x-c.x,oz=d.z-c.z,olen=Math.hypot(ox,oz);
   if(olen<.1||Math.abs(dx*oz-dz*ox)/(len*olen)>.001)continue;
   if(Math.abs(dx*(c.z-a.z)-dz*(c.x-a.x))/len>xzTolerance||Math.abs(dx*(d.z-a.z)-dz*(d.x-a.x))/len>xzTolerance)continue;
   const project=p=>((p.x-a.x)*dx+(p.z-a.z)*dz)/(len*len),lo=Math.max(0,Math.min(project(c),project(d))),hi=Math.min(1,Math.max(project(c),project(d)));
   if((hi-lo)*len<.1)continue;
   const interpolate=t=>({x:a.x+dx*t,y:a.y+(b.y-a.y)*t,z:a.z+dz*t});
   const ends=[interpolate(lo),interpolate(hi)],allowedHeight=cell.kind==='road'&&other.cell.kind==='road'?heightTolerance:walkStepHeight;if(ends.some(p=>Math.abs(p.y-closestXZ(p,c,d).y)>allowedHeight))continue;
   const via=interpolate((lo+hi)/2);via.y=(via.y+closestXZ(via,c,d).y)/2;graph.edges.push({from:cell.id,to:other.cell.id,via:xyz(via)});existing.add(pair);added++;
  }
  for(const k of keys){const list=bins.get(k)||[];list.push(row);bins.set(k,list);}
 }
 return added;
}

const excluded=/(?:bboard|logo|sigs?\d|graf{1,2}it{1,2}i|graff|parkgates|seawall|retaining|frewyleg|plankramp|graves?|gravestone|tomb|headstone|_grnd|(?:^|_)entra(?:_|\d|\.)|tree|bush|hedge|vegetation|weeds|plnts|grass|rock|rail|brg|bridge|fence|pavement|sidewalk|asphalt|freeway|highway|ground|terrain|seafloor|seabed|coast|jetty|pier|dock|pontoon|gantry|pillar|strut|girder|fscape|fireescape|pipe|cable|wire|tank|silo|scaffold|crash|barrier|statue|sculpt|sphere|angel|tube|console|sign|bil{1,2}board|lamp|prop|decal|vent|aircon|antenna|chimney|stair|step|rubble|debris|dumpster|canop|awning|_awn|drain|(?:^|_)land|(?:^|_)road|road(?:_|\d)|_rd_|(?:^|_)tun(?:nel|_|\d))/i;
const detail=/(?:_glu(?:_|\d|\.)|_nl(?:_|\d|\.)|_nightl|_nitel|det\d|baywindows|glue|gloo|alpha|alph|_alf|emis|emmis|emss|mixedwin|_win|win\d|facade|_wall|roof|lod\d|detail|_det\d)/i;
const building=/(?:build|bild|bldg|bblock\d|blok|block|blk\d|house|hous|apart|aprt|resid|tenement|brownstone|mansion|pr[oj]*ects|tainotwrs|stmarys|highrise|lowrise|condo|estate|flats|tower|skyscrap|shop|store|market|mall|offi|retail|accom|municipal|showroom|gasstn|hotel|motel|hosp|clinic|school|university|college|church|cathedral|temple|mosque|synagogue|warehouse|factory|industrial|garage|hangar|station|terminal|bank|deli|diner|cafe|restaurant|barber|salon|cinema|theat|museum|library|stadium|arena|club|casino|police|firedept|firehouse|prison|jail|courthouse|townhall|cityhall|townh|twnhouse)/i;
export function libertyBuildingReason(facility){
 const b=facility?.bounds;if(!b||![b.min,b.max].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||b.min.some((v,i)=>v>b.max[i]))return 'invalid-bounds';
 const dimensions=b.max.map((v,i)=>v-b.min[i]);
 if(/(?:^|_)int(?:heart|d(?:tl\d*)?)(?:_|\.|$)/i.test(facility.id))return 'interior-detail';
 if(excluded.test(facility.id))return 'non-building-name';
 if(detail.test(facility.id)&&dimensions[1]>=3&&Math.max(dimensions[0],dimensions[2])>=5)return 'building-detail';
 if(building.test(facility.id)&&dimensions[1]>=3&&Math.min(dimensions[0],dimensions[2])>=3&&dimensions[0]*dimensions[2]>=30)return null;
 if(dimensions[1]>=6&&Math.min(dimensions[0],dimensions[2])>=4)return null;
 return 'small-or-linear-prop';
}
const footprint=b=>(b.max[0]-b.min[0])*(b.max[2]-b.min[2]);
const unionBounds=(a,b)=>({min:a.min.map((v,i)=>Math.min(v,b.min[i])),max:a.max.map((v,i)=>Math.max(v,b.max[i]))});
const verticalGap=(a,b)=>Math.max(a.min[1]-b.max[1],b.min[1]-a.max[1],0);
function footprintOverlap(a,b){return Math.max(0,Math.min(a.max[0],b.max[0])-Math.max(a.min[0],b.min[0]))*Math.max(0,Math.min(a.max[2],b.max[2])-Math.max(a.min[2],b.min[2]));}

/** Source building bodies, night windows and upper facade objects are aliases
 * of one physical footprint. Geometry identifies coded building names; known
 * infrastructure and small props never become standalone houses. */
export function groupLibertyBuildings(facilities){
 const cores=[],details=[],excludedFacilities=[],ids=new Set(),bins=new Map(),size=64;
 for(const f of facilities||[]){
  if(typeof f.id!=='string'||ids.has(f.id))throw Error('Duplicate or invalid facility ID');ids.add(f.id);
  const reason=libertyBuildingReason(f);if(!reason)cores.push(f);else if(reason==='building-detail')details.push(f);else excludedFacilities.push({id:f.id,reason});
 }
 const parents=Int32Array.from(cores,(_,i)=>i),root=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
 const keys=b=>{const result=[];for(let x=Math.floor(b.min[0]/size);x<=Math.floor(b.max[0]/size);x++)for(let z=Math.floor(b.min[2]/size);z<=Math.floor(b.max[2]/size);z++)result.push(x+','+z);return result;};
 for(let i=0;i<cores.length;i++){
  const b=cores[i].bounds,tested=new Set();
  for(const k of keys(b))for(const j of bins.get(k)||[]){if(tested.has(j))continue;tested.add(j);const other=cores[j].bounds,overlap=footprintOverlap(b,other),small=Math.min(footprint(b),footprint(other)),large=Math.max(footprint(b),footprint(other));if(verticalGap(b,other)<=5&&overlap>=small*.65&&overlap>=large*.2){const a=root(i),r=root(j);if(a!==r)parents[r]=a;}}
  for(const k of keys(b)){const list=bins.get(k)||[];list.push(i);bins.set(k,list);}
 }
 const groupsMap=new Map();
 for(let i=0;i<cores.length;i++){const r=root(i),members=groupsMap.get(r)||[];members.push(cores[i]);groupsMap.set(r,members);}
 const groups=[...groupsMap.values()].map(members=>{
  members.sort((a,b)=>Number(building.test(b.id))-Number(building.test(a.id))||footprint(b.bounds)*(b.bounds.max[1]-b.bounds.min[1])-footprint(a.bounds)*(a.bounds.max[1]-a.bounds.min[1])||a.id.localeCompare(b.id));
  return{id:members[0].id,kind:'building',bounds:members.reduce((b,f)=>unionBounds(b,f.bounds),members[0].bounds),aliases:members.map(f=>f.id),classification:members.some(f=>building.test(f.id))?'semantic-and-geometry':'geometry'};
 });
 const groupBins=new Map();for(const group of groups)for(const k of keys(group.bounds)){const list=groupBins.get(k)||[];list.push(group);groupBins.set(k,list);}
 for(const f of details){
  const b=f.bounds,near=new Set();for(const k of keys({min:[b.min[0]-3,b.min[1],b.min[2]-3],max:[b.max[0]+3,b.max[1],b.max[2]+3]}))for(const group of groupBins.get(k)||[])near.add(group);
  let best=null;
  for(const group of near){const core=group.bounds;if(verticalGap(b,core)>Math.max(5,Math.min(30,core.max[1]-core.min[1])))continue;const area=footprint(b),coreArea=footprint(core),overlap=footprintOverlap(b,core),width=b.max[0]-b.min[0],depth=b.max[2]-b.min[2];let score=0;
   if(area>=coreArea*.1&&area<=coreArea*2.5&&overlap>=Math.min(area,coreArea)*.6)score=overlap/Math.max(area,coreArea);
   if(Math.min(width,depth)<3){const long=width>depth?0:2,short=long===0?2:0,span=b.max[long]-b.min[long],common=Math.max(0,Math.min(b.max[long],core.max[long])-Math.max(b.min[long],core.min[long])),mid=(b.min[short]+b.max[short])/2;if(common>=span*.6&&span<=(core.max[long]-core.min[long])*1.5&&Math.min(Math.abs(mid-core.min[short]),Math.abs(mid-core.max[short]))<=3)score=Math.max(score,common/span);}
   if(score&&(!best||score>best.score))best={group,score};
  }
  if(best)best.group.aliases.push(f.id);else excludedFacilities.push({id:f.id,reason:'unattached-building-detail'});
 }
 for(const group of groups)group.aliases.sort();groups.sort((a,b)=>a.id.localeCompare(b.id));
 return{groups,excludedFacilities};
}

const inside=(p,poly)=>poly.every((a,i)=>cross(a,poly[(i+1)%poly.length],p)>=-.0001);
const closestXZ=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return{x:a.x+dx*t,y:a.y+(b.y-a.y)*t,z:a.z+dz*t};};
function surfaceHeight(p,poly){const n=normal(poly),a=poly[0];return a.y-((p.x-a.x)*n.x+(p.z-a.z)*n.z)/n.y;}
const outside=(p,b,margin=.02)=>p.x<b.min[0]-margin||p.x>b.max[0]+margin||p.z<b.min[2]-margin||p.z>b.max[2]+margin;
const crossesFootprint=(a,b,bounds)=>{let lo=0,hi=1;for(const [axis,index]of [['x',0],['z',2]]){const min=bounds.min[index]+.02,max=bounds.max[index]-.02,d=b[axis]-a[axis];if(Math.abs(d)<1e-9){if(a[axis]<min||a[axis]>max)return false;continue;}const t1=(min-a[axis])/d,t2=(max-a[axis])/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>hi)return false;}return hi>0&&lo<1;};
const classify=id=>/house|hous|apart|resid|tenement|townh|brownstone|mansion|projects|highrise|lowrise|condo|estate|flats/i.test(id)?'residential':/shop|store|market|mall|cafe|restaurant|deli|diner|bank|salon|barber/i.test(id)?'commercial':/factory|industrial|warehouse|garage|hangar/i.test(id)?'industrial':'civic';

export function libertyWalkComponents(graph){
 const indices=new Map(graph.nodes.map((n,i)=>[n.id,i])),parents=Int32Array.from(graph.nodes,(_,i)=>i),sizes=new Map();
 const root=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
 for(const e of graph.edges){if(e.modes&&!e.modes.includes('walk'))continue;const a=root(indices.get(e.from)),b=root(indices.get(e.to));if(a!==b)parents[b]=a;}
 for(let i=0;i<parents.length;i++){parents[i]=root(i);sizes.set(parents[i],(sizes.get(parents[i])||0)+1);}
 return {component:id=>parents[indices.get(id)],size:id=>sizes.get(parents[indices.get(id)])||0,sizes};
}

/** Contract only mode-identical degree-two corridors, retaining every actual
 * portal and bend as a polyline. Entrance nodes always remain addressable. */
export function contractLibertyCorridors(graph,{maxSpan=40,protectedNodes=new Set()}={}){
 const nodes=new Map(graph.nodes.map(n=>[n.id,{node:n,edges:new Set()}])),edges=new Set();let removed=0;
 const modeList=edge=>edge.modes||(nodes.get(edge.from).node.modes||['walk','car']).filter(m=>(nodes.get(edge.to).node.modes||['walk','car']).includes(m));
 const modes=edge=>modeList(edge).slice().sort().join(',');
 for(const original of graph.edges){const edge={...original};edges.add(edge);nodes.get(edge.from).edges.add(edge);nodes.get(edge.to).edges.add(edge);}
 const points=(edge,from)=>{const via=edge.via?(Array.isArray(edge.via)?edge.via:[edge.via]):[];return edge.from===from?[...via]:[...via].reverse();};
 const queue=[...nodes.keys()];
 for(let at=0;at<queue.length;at++){
  const id=queue[at],row=nodes.get(id);if(!row||protectedNodes.has(id)||row.edges.size!==2)continue;
  const [one,two]=[...row.edges];if(one.oneWay||two.oneWay||modes(one)!==modes(two))continue;
  const aId=one.from===id?one.to:one.from,bId=two.from===id?two.to:two.from;if(aId===bId)continue;
  const a=nodes.get(aId),b=nodes.get(bId);if(!a||!b||length(a.node,b.node)>maxSpan)continue;
  const via=[...points(one,aId),xyz(row.node),...points(two,id)];
  if(via.some(p=>Math.min(length(p,a.node),length(p,b.node))>maxSpan*.75))continue;
  // Reject triangles/parallel-edge cycles; retaining those nodes preserves
  // distinct choices and avoids contracting a whole circular road to nothing.
  if([...a.edges].some(e=>e!==one&&(e.from===bId||e.to===bId)))continue;
  const allowed=modeList(one),edge={from:aId,to:bId,via,...(allowed.length===2&&allowed.includes('car')?{}:{modes:allowed})};
  for(const old of [one,two]){edges.delete(old);nodes.get(old.from).edges.delete(old);nodes.get(old.to).edges.delete(old);}
  nodes.delete(id);a.edges.add(edge);b.edges.add(edge);edges.add(edge);removed++;queue.push(aId,bId);
 }
 graph.nodes=[...nodes.values()].map(row=>row.node);graph.edges=[...edges];return removed;
}

export function packLibertyGraph(graph,{preserveNodeIds=new Set(graph.nodes.map(n=>n.id))}={}){
 const flags=modes=>modes.reduce((bits,m)=>bits|({walk:1,car:2,scooter:4}[m]||0),0);
 const indices=new Map(graph.nodes.map((n,i)=>[n.id,i])),labels={};for(const n of graph.nodes)if(preserveNodeIds.has(n.id))labels[indices.get(n.id)]=n.id;
 return {version:1,format:'liberty-navigation-packed-v2',coordinateSystem:'y-up',labels:Object.keys(labels).length===graph.nodes.length?graph.nodes.map(n=>n.id):labels,nodes:graph.nodes.map(n=>{const row=[n.x,n.y,n.z],bits=flags(n.modes||['walk','car']);if(bits!==3)row.push(bits);return row;}),edges:graph.edges.map(e=>{if(e.oneWay)throw Error('Offline packed graph requires bidirectional imported surfaces');const via=e.via?(Array.isArray(e.via)?e.via:[e.via]):[],row=[indices.get(e.from),indices.get(e.to),via.flatMap(p=>[p.x,p.y,p.z])];if(e.modes)row.push(flags(e.modes));return row;})};
}

/** Entrances are inferred facade access points ON actual walkable polygons,
 * never box centers or invented straight links over gaps. Unattached and
 * unclassified structures stay in the report rather than being fabricated. */
export function attachLibertyEntrances(source,compact,{maxAccessDistance=12,levelTolerance=4}={}){
 const {graph,cells}=compact,entrances=[],unreachable=[],grouped=groupLibertyBuildings(source.facilities),{excludedFacilities}=grouped,binSize=64,bins=new Map(),components=libertyWalkComponents(graph);
 for(const cell of cells){
  const xs=cell.poly.map(p=>p.x),zs=cell.poly.map(p=>p.z);
  for(let x=Math.floor(Math.min(...xs)/binSize);x<=Math.floor(Math.max(...xs)/binSize);x++)for(let z=Math.floor(Math.min(...zs)/binSize);z<=Math.floor(Math.max(...zs)/binSize);z++){const k=x+','+z,list=bins.get(k)||[];list.push(cell);bins.set(k,list);}
 }
 for(const facility of grouped.groups){
  const bounds=facility.bounds,[lo,hi]=[bounds.min,bounds.max],near=new Set();
  for(let x=Math.floor((lo[0]-maxAccessDistance)/binSize);x<=Math.floor((hi[0]+maxAccessDistance)/binSize);x++)for(let z=Math.floor((lo[2]-maxAccessDistance)/binSize);z<=Math.floor((hi[2]+maxAccessDistance)/binSize);z++)for(const cell of bins.get(x+','+z)||[])near.add(cell);
  const samples=[];
  for(let i=0;i<=8;i++){const u=i/8;samples.push({x:lo[0]-.1,y:lo[1],z:lo[2]+u*(hi[2]-lo[2])},{x:hi[0]+.1,y:lo[1],z:lo[2]+u*(hi[2]-lo[2])},{x:lo[0]+u*(hi[0]-lo[0]),y:lo[1],z:lo[2]-.1},{x:lo[0]+u*(hi[0]-lo[0]),y:lo[1],z:hi[2]+.1});}
  let best=null;
  for(const cell of near)for(const sample of samples){
   const options=inside(sample,cell.poly)?[{...sample,y:surfaceHeight(sample,cell.poly)}]:polyEdges(cell.poly).map(([a,b])=>closestXZ(sample,a,b));
   for(const p of options){
    const height=hi[1]-lo[1],basementAllowance=Math.max(levelTolerance,Math.min(20,height*.15));
    if(!finite(p)||!outside(p,bounds)||p.y<lo[1]-basementAllowance||p.y>hi[1]-Math.min(2,height*.15)||crossesFootprint(p,cell.position,bounds))continue;
    const facade={x:Math.max(lo[0],Math.min(hi[0],p.x)),y:p.y,z:Math.max(lo[2],Math.min(hi[2],p.z))},accessDistance=Math.hypot(p.x-facade.x,p.z-facade.z);
    if(accessDistance>maxAccessDistance)continue;
    const score=accessDistance+Math.abs(p.y-lo[1])*.03+(cell.kind==='walk'?0:1)-Math.min(6,Math.log2(components.size(cell.id)+1));
    if(!best||score<best.score)best={point:p,cell,facade,accessDistance,score};
   }
  }
  if(!best){unreachable.push({id:facility.id,aliases:facility.aliases,reason:'no-adjacent-walkable-facade',bounds});continue;}
  const position=xyz(best.point),nodeId=length(position,best.cell.position)<.001?best.cell.id:'e'+entrances.length.toString(36);
  if(nodeId!==best.cell.id){const modes=best.cell.kind==='walk'?{modes:['walk']}:{};graph.nodes.push({id:nodeId,...position,...modes});graph.edges.push({from:nodeId,to:best.cell.id,...modes});}
  entrances.push({id:facility.id,buildingId:facility.id,aliases:facility.aliases,classification:facility.classification,name:facility.id,kind:classify(facility.id),...position,nodeId,surfaceKind:best.cell.kind,facade:xyz(best.facade),accessDistance:round(best.accessDistance),inferred:true});
 }
 return {entrances,unreachable,excludedFacilities,buildingGroups:grouped.groups};
}

export async function buildLibertyNavigation(directory,{maxBytes=24*1024*1024,updateManifest=true}={}){
 const source=JSON.parse(await fs.readFile(path.join(directory,'navigation-surfaces.json'),'utf8'));
 const originalTriangles=source.triangles.length;source.triangles=source.triangles.filter(t=>Math.max(...[t.a,t.b,t.c].map(p=>Array.isArray(p)?p[1]:p.y))>=-.5);
 const compact=compactLibertySurfaces(source),attached=attachLibertyEntrances(source,compact),{graph}=compact,contractedNodes=contractLibertyCorridors(graph,{protectedNodes:new Set(attached.entrances.map(e=>e.nodeId))});
 const navigation=createLibertyNavigation(graph),navText=JSON.stringify(packLibertyGraph(graph,{preserveNodeIds:new Set(attached.entrances.map(e=>e.nodeId))})),entranceText=JSON.stringify(attached.entrances);
 if(Buffer.byteLength(navText)>maxBytes)throw Error(`Navigation ${Buffer.byteLength(navText)} bytes exceeds ${maxBytes}; refusing manifest update`);
 const connectivity=libertyWalkComponents(graph),entranceComponents=new Map();
 for(const entrance of attached.entrances){const component=connectivity.component(entrance.nodeId),list=entranceComponents.get(component)||[];list.push(entrance.id);entranceComponents.set(component,list);}
 const buildingComponents=[...entranceComponents].map(([component,ids])=>({component,nodes:connectivity.sizes.get(component),buildings:ids.length,ids})).sort((a,b)=>b.buildings-a.buildings),main=buildingComponents[0];
 const report={...compact.stats,submergedTrianglesExcluded:originalTriangles-source.triangles.length,contractedNodes,...navigation.stats(),preferredNodeBudget:50000,exceedsPreferredNodeBudget:graph.nodes.length>50000,navigationBytes:Buffer.byteLength(navText),entranceBytes:Buffer.byteLength(entranceText),sourceFacilities:source.facilities?.length||0,buildingGroups:attached.buildingGroups.length,attachedBuildings:attached.entrances.length,attachedFacilityGroups:attached.entrances.reduce((sum,e)=>sum+e.aliases.length,0),unmappedFacilityGroups:(source.facilities?.length||0)-attached.entrances.reduce((sum,e)=>sum+e.aliases.length,0),entranceComponentCount:buildingComponents.length,largestConnectedBuildingGroup:main?.buildings||0,buildingsOutsideLargestConnectedGroup:buildingComponents.slice(1).flatMap(c=>c.ids),buildingComponents,unreachableBuildings:attached.unreachable,excludedFacilities:attached.excludedFacilities,entranceMethod:'inferred facade access on original walkable polygons; no authored door claim',topology:'shared 3D edges, collinear overlapping boundaries, or actual same-grade polygon intersections only; convex coplanar unions; corridor contraction preserves all portals and bends; no proximity bridges'};
 const manifestPath=path.join(directory,'manifest.json'),manifest=updateManifest?JSON.parse(await fs.readFile(manifestPath,'utf8')):null;
 if(manifest){manifest.navigation={url:'navigation.json',bytes:report.navigationBytes,nodes:graph.nodes.length,edges:graph.edges.length};manifest.entrances='entrances.json';manifest.entrancesURL='entrances.json';}
 await fs.writeFile(path.join(directory,'navigation.json'),navText);await fs.writeFile(path.join(directory,'entrances.json'),entranceText);await fs.writeFile(path.join(directory,'navigation-report.json'),JSON.stringify(report,null,2));if(manifest)await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2));
 return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const directory=process.argv[2];if(!directory)throw Error('Usage: node tools/build-liberty-navigation.mjs <export-directory>');
 const report=await buildLibertyNavigation(path.resolve(directory),{updateManifest:!process.argv.includes('--no-manifest')});console.log(JSON.stringify({...report,buildingComponents:report.buildingComponents.map(({component,nodes,buildings})=>({component,nodes,buildings})),buildingsOutsideLargestConnectedGroup:report.buildingsOutsideLargestConnectedGroup.length,unreachableBuildings:report.unreachableBuildings.length,excludedFacilities:report.excludedFacilities.length},null,2));
}
