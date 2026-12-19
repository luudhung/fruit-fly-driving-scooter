import {packLibertyGraph} from './build-liberty-navigation.mjs';
/** Keep every original driving node/edge/portal, with walking permission removed.
 * Pedestrians receive a separate graph made only from source sidewalks/crossings.
 * No car surface, proximity jump or synthetic road-centre walk node is added. */
export function combineLibertyModeGraphs(source,pedestrian){
 if(source?.format!=='liberty-navigation-packed-v2'||!Array.isArray(source.nodes)||!Array.isArray(source.edges)||!Array.isArray(pedestrian?.nodes)||!Array.isArray(pedestrian.edges))throw Error('Invalid mode graph inputs');
 const map=new Map(),nodes=[],edges=[];const names=bits=>[...(bits&2?['car']:[]),...(bits&4?['scooter']:[])];
 for(let i=0;i<source.nodes.length;i++){const p=source.nodes[i],mode=(p[3]??3)&6;if(!mode)continue;const id=source.labels?.[i]??String(i);map.set(i,id);nodes.push({id,x:p[0],y:p[1],z:p[2],modes:names(mode)});}
 for(const row of source.edges){const mode=(row[3]??((source.nodes[row[0]][3]??3)&(source.nodes[row[1]][3]??3)))&6;if(!mode)continue;if(!map.has(row[0])||!map.has(row[1]))throw Error('Driving edge has a non-driving endpoint');const flat=row[2],via=[];for(let i=0;i<flat.length;i+=3)via.push({x:flat[i],y:flat[i+1],z:flat[i+2]});edges.push({from:map.get(row[0]),to:map.get(row[1]),via,modes:names(mode)});}
 const used=new Set(nodes.map(n=>n.id));for(const n of pedestrian.nodes){const id='foot:'+n.id;if(used.has(id))throw Error('Source node identity collides with pedestrian namespace');used.add(id);nodes.push({...n,id,modes:['walk']});}
 for(const e of pedestrian.edges)edges.push({...e,from:'foot:'+e.from,to:'foot:'+e.to,modes:['walk']});
 return{packed:packLibertyGraph({nodes,edges}),counts:{sourceDrivingNodes:map.size,sourceDrivingEdges:edges.length-pedestrian.edges.length,pedestrianNodes:pedestrian.nodes.length,pedestrianEdges:pedestrian.edges.length}};
}
