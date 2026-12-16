/** Remove only vehicle permissions that lack source road support. Node IDs,
 * positions, portal geometry and non-vehicle permissions never move or change. */
export function applyLibertyCarFloorPolicy(graph,roadAt,{spacing=.5}={}){
 if(!graph?.nodes||!graph.edges||typeof roadAt!=='function'||!(spacing>0))throw Error('Invalid car floor policy');
 const originals=new Map(graph.nodes.map(n=>[n.id,n])),nodes=[],byId=new Map(),vehicle=m=>m.includes('car')||m.includes('scooter'),reject=m=>m.filter(x=>x!=='car'&&x!=='scooter'),report={sourceVehicleNodes:0,removedVehicleNodes:0,sourceVehicleEdges:0,removedVehicleEdges:0,sourcePortalSamples:0,retiredVehicleOnlyNodeIds:[],retiredVehicleOnlyEdges:0};
 for(const original of graph.nodes){let modes=original.modes||['walk','car'];if(vehicle(modes)){report.sourceVehicleNodes++;if(!roadAt(original)){modes=reject(modes);report.removedVehicleNodes++;}}if(!modes.length){report.retiredVehicleOnlyNodeIds.push(original.id);continue;}const n={...original,modes};nodes.push(n);byId.set(n.id,n);}
 const edges=[];
 for(const original of graph.edges){const a=byId.get(original.from),b=byId.get(original.to);if(!a||!b){report.retiredVehicleOnlyEdges++;continue;}let modes=original.modes||(originals.get(original.from).modes||['walk','car']).filter(m=>(originals.get(original.to).modes||['walk','car']).includes(m));
  if(vehicle(modes)){report.sourceVehicleEdges++;const points=[a,...(original.via?(Array.isArray(original.via)?original.via:[original.via]):[]),b];let supported=vehicle(a.modes)&&vehicle(b.modes);
   for(let j=1;j<points.length&&supported;j++){const p=points[j-1],q=points[j],steps=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)/spacing));for(let i=0;i<=steps;i++){const t=i/steps;report.sourcePortalSamples++;if(!roadAt({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t})){supported=false;break;}}}
   if(!supported){modes=reject(modes);report.removedVehicleEdges++;}
  }
  if(!modes.length){report.retiredVehicleOnlyEdges++;continue;}edges.push({...original,modes});
 }
 return{graph:{...graph,nodes,edges},report};
}
