import {retriangulateLibertyPlanarFaces} from './liberty-planar-topology.mjs';

/** Compile only attributed, opaque source facade faces. Coordinates are
 * never rounded or relocated; disconnected walls, holes, colour boundaries and
 * non-facade triangles keep their original boundary. The caller must prove the
 * source atlas cell is opaque and that all vertices belong to a building.
 * This compiler does not infer a building from a bounding box or a road. */
export async function compileLibertyPlanarCodeFacades(surface,styles,{eligibleVertex=()=>true,opaqueStyle=()=>false}={}){
 const {positions:p,normals:n,indices:input}=surface;
 if(!(p instanceof Float32Array)||p.length%3||!n||n.length!==p.length||styles.length!==p.length/3||input.length%3)throw Error('Invalid source facade buffers');
 const groups=new Map(),retained=[];let eligibleTriangles=0;
 const vertex=(id,axis)=>p[id*3+axis];
 for(let at=0;at<input.length;at+=3){
  const ids=[input[at],input[at+1],input[at+2]];
  if(!ids.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/3))throw Error('Source facade index outside buffer');
  const style=styles[ids[0]],same=style&&['brick','masonry','glass'].includes(style.kind)&&Array.isArray(style.srgb)&&style.srgb.length===3&&style.srgb.every(v=>Number.isInteger(v)&&v>=0&&v<=255)&&ids.every(i=>styles[i]?.key===style.key&&eligibleVertex(i))&&opaqueStyle(style);
  let flat=false;
  if(same){
   const ab=[0,1,2].map(k=>vertex(ids[1],k)-vertex(ids[0],k)),ac=[0,1,2].map(k=>vertex(ids[2],k)-vertex(ids[0],k)),normal=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],length=Math.hypot(...normal);
   // Curved facades retain their authored triangles and vertex normals. Only
   // exactly coplanar connected interiors may be retriangulated below; smooth
   // source shading alone is not a reason to keep a GTA texture dependency.
   flat=length>1e-10&&Math.abs(normal[1]/length)<.24&&(style.kind!=='glass'||ids.every(i=>vertex(i,1)>3.01));
  }
  if(!flat){retained.push(...ids);continue;}
  eligibleTriangles++;
  let group=groups.get(style.key);if(!group){group={style,positions:[],normals:[],indices:[],vertices:new Map()};groups.set(style.key,group);}
  for(const i of ids){
   const point=[p[i*3],p[i*3+1],p[i*3+2]],normal=[n[i*3],n[i*3+1],n[i*3+2]],key=point.join(',')+'|'+normal.join(',');let id=group.vertices.get(key);
   if(id===undefined){id=group.positions.length/3;group.positions.push(...point);group.normals.push(...normal);group.vertices.set(key,id);}group.indices.push(id);
  }
 }
 const output=[];let rebuiltTriangles=0,vertices=0;
 for(const g of groups.values()){
  const positions=Float32Array.from(g.positions),normals=Float32Array.from(g.normals),indices=Uint32Array.from(g.indices);
  const reduced=retriangulateLibertyPlanarFaces(positions,indices);
  const ids=[],remap=new Map(),rewrite=Uint32Array.from(reduced,i=>{let j=remap.get(i);if(j===undefined){j=ids.length;ids.push(i);remap.set(i,j);}return j;});
  const compactPositions=new Float32Array(ids.length*3),compactNormals=new Float32Array(ids.length*3);
  for(let i=0;i<ids.length;i++){compactPositions.set(positions.subarray(ids[i]*3,ids[i]*3+3),i*3);compactNormals.set(normals.subarray(ids[i]*3,ids[i]*3+3),i*3);}
  output.push({style:g.style,positions:compactPositions,normals:compactNormals,indices:rewrite,sourceTriangles:indices.length/3});rebuiltTriangles+=rewrite.length/3;vertices+=ids.length;
 }
 return{groups:output,retainedIndices:Uint32Array.from(retained),stats:{sourceTriangles:input.length/3,eligibleTriangles,rebuiltTriangles,retainedTriangles:retained.length/3,outputTriangles:retained.length/3+rebuiltTriangles,codeVertices:vertices,positionQuantization:0,simplifierError:0,sourceTexturesNeededByCodeFaces:0,unattributedSourceFacesRetained:true}};
}
