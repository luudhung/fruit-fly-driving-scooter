/** Names for the fictional street network, adapted from NYC/NJ references.
 * This never changes geometry, traffic direction, routing or saved residents. */
export function libertyStreetDistrict(x,z){return x<640?'alderney':x<1750?'algonquin':z<540?'bohan':z<1450?'dukes':'broker';}
export function shortStreetName(name){
 return name.replace(/^East /,'E ').replace(/^West /,'W ').replace(/^North /,'N ').replace(/^South /,'S ')
  .replace(/ Avenue\b/g,' Ave').replace(/ Street\b/g,' St').replace(/ Boulevard\b/g,' Blvd').replace(/ Parkway\b/g,' Pkwy').replace(/ Expressway\b/g,' Expy').replace(/ Drive\b/g,' Dr').replace(/ Road\b/g,' Rd')
  .replace('Franklin D. Roosevelt Dr','FDR Dr').replace('Brooklyn Queens Expy','Brooklyn–Queens Expy');
}
const nearest=(rows,value)=>rows.reduce((best,row)=>Math.abs(row.at-value)<Math.abs(best.at-value)?row:best,rows[0]);
export function createLibertyStreetNames(data){
 if(data?.version!==1||!data.profiles||!Array.isArray(data.links)||!Array.isArray(data.junctions))throw Error('Invalid street name directory');
 const bins=new Map(),size=128;
 for(const link of data.links){const b=link.bounds;for(let x=Math.floor((b.min[0]-4)/size);x<=Math.floor((b.max[0]+4)/size);x++)for(let z=Math.floor((b.min[2]-4)/size);z<=Math.floor((b.max[2]+4)/size);z++){const k=x+','+z,list=bins.get(k)||[];list.push(link);bins.set(k,list);}}
 const base=(p,heading)=>{
  const district=libertyStreetDistrict(p.x,p.z),profile=data.profiles[district],eastWest=Math.abs(Math.sin(heading))>Math.abs(Math.cos(heading));
  const row=nearest(eastWest?profile.eastWest:profile.northSouth,eastWest?p.z:p.x);
  const name=district==='algonquin'?(p.x<1200?row.westName:row.eastName)||row.name:row.name;
  return{id:district+':'+name,name,short:shortStreetName(name),district,kind:'street'};
 };
 const at=(p,heading=0)=>{
  if(![p?.x,p?.y,p?.z,heading].every(Number.isFinite))return null;
  const candidates=(bins.get(Math.floor(p.x/size)+','+Math.floor(p.z/size))||[]).filter(row=>{const b=row.bounds;return p.x>=b.min[0]-2&&p.x<=b.max[0]+2&&p.z>=b.min[2]-2&&p.z<=b.max[2]+2&&p.y>=b.min[1]-2.5&&p.y<=b.max[1]+2.5;});
  candidates.sort((a,b)=>(b.kind==='access'?3:b.kind==='bridge'||b.kind==='tunnel'?2:1)-(a.kind==='access'?3:a.kind==='bridge'||a.kind==='tunnel'?2:1)||a.id.localeCompare(b.id));
  const link=candidates[0];return link?{...link,short:shortStreetName(link.name)}:base(p,heading);
 };
 return{at,base,junctions:data.junctions,links:data.links,profiles:data.profiles,provenance:data.provenance};
}
