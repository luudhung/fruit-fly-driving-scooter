import {readLibertyGroundGeometry} from './liberty-ground-geometry.ts';

export type LibertyGroundChunk={start:number;count:number;roadCount:number;min:[number,number,number];max:[number,number,number]};
export type LibertyGroundDrawing={normal:Float32Array;index:Uint32Array;chunks:LibertyGroundChunk[]};

/** Two linear passes, exact source indices. No growing JS number arrays or
 * per-face vectors: the full city needs only one typed drawing index. */
export function buildLibertyGroundDrawing(buffer:ArrayBuffer):LibertyGroundDrawing{
 const {geometry,roadCount}=readLibertyGroundGeometry(buffer);
 geometry.computeVertexNormals();
 const p=geometry.getAttribute('position').array as Float32Array,source=geometry.index!.array as Uint32Array;
 const chunks:LibertyGroundChunk[]=[],bins=new Map<string,number>(),membership=new Uint16Array(source.length/3);
 for(let i=0;i<source.length;i+=3){
  const a=source[i]*3,b=source[i+1]*3,c=source[i+2]*3;
  const key=Math.floor((p[a]+p[b]+p[c])/768)+','+Math.floor((p[a+2]+p[b+2]+p[c+2])/768);
  let id=bins.get(key);
  if(id===undefined){id=chunks.length;if(id>=65536)throw Error('Too many code ground regions');bins.set(key,id);chunks.push({start:0,count:0,roadCount:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});}
  membership[i/3]=id;const chunk=chunks[id];chunk.count+=3;if(i<roadCount)chunk.roadCount+=3;
  for(let k=0;k<3;k++){
   chunk.min[k]=Math.min(chunk.min[k],p[a+k],p[b+k],p[c+k]);
   chunk.max[k]=Math.max(chunk.max[k],p[a+k],p[b+k],p[c+k]);
  }
 }
 let offset=0;for(const chunk of chunks){chunk.start=offset;offset+=chunk.count;}
 const index=new Uint32Array(source.length),road=new Uint32Array(chunks.length),walk=new Uint32Array(chunks.length);
 for(let i=0;i<source.length;i+=3){
  const id=membership[i/3],chunk=chunks[id];
  const at=chunk.start+(i<roadCount?road[id]:chunk.roadCount+walk[id]);
  index[at]=source[i];index[at+1]=source[i+1];index[at+2]=source[i+2];
  if(i<roadCount)road[id]+=3;else walk[id]+=3;
 }
 return{normal:geometry.getAttribute('normal').array as Float32Array,index,chunks};
}
