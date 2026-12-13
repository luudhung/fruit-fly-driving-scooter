const pointKey=p=>[p.x,p.y,p.z].map(n=>Math.round(n*1000)).join(',');
/** Offline verified door/curb access, in native coordinates. Unknown dynamic
 * points retain the normal nearest-anchor behavior; known blocked doors do
 * not silently fall back to an unverified sliver. This adds no graph edge. */
export function createLibertyAnchorAccess(data,graph){
 if(data?.version!==1||data.coordinateSpace!=='native-y-up'||!Array.isArray(data.rows)||data.rows.length>30000||!data.fingerprints||!['navigation','roads','bvh','mask'].every(k=>/^[a-f0-9]{64}$/.test(data.fingerprints[k])))throw Error('Invalid source anchor access');
 const nodes=typeof graph.nodeById==='function'?{get:id=>graph.nodeById(id)}:new Map(graph.nodes.map(n=>[n.id,n])),rows=new Map();
 for(const row of data.rows){
  if(!['walk','car'].includes(row.mode)||!row.from||![row.from.x,row.from.y,row.from.z].every(Number.isFinite)||!Array.isArray(row.allowed)||row.allowed.length>4||new Set(row.allowed).size!==row.allowed.length)throw Error('Invalid source access row');
  const key=row.mode+':'+pointKey(row.from);let allowed=rows.get(key);if(!allowed){allowed=new Set();rows.set(key,allowed);}
  for(const id of row.allowed){const n=nodes.get(id);if(!n||!n.modes.includes(row.mode)||Math.abs(n.y-row.from.y)>4||Math.hypot(n.x-row.from.x,n.z-row.from.z)>30.001)throw Error('Source access anchor is outside verified mode/grade/distance');allowed.add(id);}
 }
 return{allowed(point,node,mode){const set=rows.get((mode==='scooter'?'car':mode)+':'+pointKey(point));return set?set.has(node.id):undefined;},stats:()=>({verifiedEndpointModes:rows.size})};
}
