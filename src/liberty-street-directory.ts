import{createLibertyStreetNames,libertyStreetDistrict}from'../worker/liberty-street-names.mjs';
import{libertyStreetNameData}from'../worker/liberty-street-name-data.mjs';
export type NamedStreet={id:string;name:string;short:string;district:string;kind:string};
export class LibertyStreetDirectory{
 readonly native=createLibertyStreetNames(libertyStreetNameData);
 readonly mapLabels:Array<{x:number;y:number;z:number;names:string[];heading:number}>;
 readonly scale:number;
 constructor(scale:number){this.scale=scale;if(!(scale>0))throw Error('Invalid street directory scale');const groups=new Map<string,Array<{x:number;y:number;z:number;heading:number;name:string}>>();
  for(const j of this.native.junctions)j.names.forEach((name,i)=>{const key=libertyStreetDistrict(j.x,j.z)+':'+name,rows=groups.get(key)||[];rows.push({...j,heading:j.heading+i*Math.PI/2,name});groups.set(key,rows);});
  this.mapLabels=[...groups.values()].map(rows=>{const x=rows.reduce((n,r)=>n+r.x,0)/rows.length,z=rows.reduce((n,r)=>n+r.z,0)/rows.length,row=rows.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b);return{x:row.x*scale,y:row.y*scale,z:row.z*scale,names:[row.name],heading:row.heading};});}
 at(p:{x:number;y:number;z:number},heading=0):NamedStreet|null{return this.native.at({x:p.x/this.scale,y:p.y/this.scale,z:p.z/this.scale},heading);}

}
