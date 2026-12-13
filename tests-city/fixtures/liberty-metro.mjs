import{createMetroSchedule,sampleMetroPolyline}from'../../worker/liberty-metro.mjs';
import{buildLibertyRoutingTables,createLibertyTableNavigation}from'../../worker/liberty-routing-tables.mjs';
const point=(x,z,y=0)=>({x,y,z});
export function metroFixture(){const services={version:1,landmarks:[],bindings:{},audit:{unconnected:[]},metro:{stations:[{id:'A',name:'A',...point(0,0)},{id:'X',name:'X',...point(1000,0)},{id:'B',name:'B',...point(1000,1000)}],lines:[{id:'L1',name:'First',color:1,segments:[{from:'A',to:'X',points:[point(0,0,12),point(1000,0,12)]}]},{id:'L2',name:'Second',color:2,segments:[{from:'X',to:'B',points:[point(1000,0,24),point(1000,1000,24)]}]}]}};for(const station of services.metro.stations){station.landings=[];for(const line of services.metro.lines){const s=createMetroSchedule(line),stop=s.stops.find(p=>p.stationId===station.id);if(stop)for(const side of[-1,1]){const p=sampleMetroPolyline(s.path,stop.distance,side*6);station.landings.push({x:p.x,y:p.y-.075,z:p.z,side,lineId:line.id});}}}return services;}
export function metroSourceNavigation(referenceRevision='fixture-source-v1'){
 const nodes=[point(-20,0),point(0,0),point(1000,0),point(1000,1000),point(1000,1020),point(1010,1020)].map((p,i)=>({...p,id:String(i),modes:['walk']})),edges=nodes.slice(1).map((p,i)=>({from:String(i),to:p.id,via:{x:(nodes[i].x+p.x)/2,y:0,z:(nodes[i].z+p.z)/2+2}}));
 return createLibertyTableNavigation(buildLibertyRoutingTables({nodes,edges}),{referenceRevision,anchorAllowed:()=>true});
}
