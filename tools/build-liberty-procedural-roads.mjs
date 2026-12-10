#!/usr/bin/env node
import fs from 'node:fs/promises';
import {orientLibertyPavement} from './orient-liberty-pavement.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {compactLibertySurfaces} from './build-liberty-navigation.mjs';
import {MeshoptSimplifier} from 'meshoptimizer';
import {sealPavementHoles} from './liberty-pavement-holes.mjs';
import {roadCoverageProbe} from './liberty-road-coverage.mjs';


export async function cacheProceduralRoadFile(directory,name,surfaceDirectory='road-surfaces'){
 const sourcePath=path.join(directory,surfaceDirectory,name),stat=await fs.stat(sourcePath),cache=path.join(directory,'.'+surfaceDirectory+'-cache',name),signature='render-floors-v2:'+stat.size+':'+stat.mtimeMs;
 try{const saved=JSON.parse(await fs.readFile(cache,'utf8'));if(saved.signature===signature)return saved;}catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}
 const source=JSON.parse(await fs.readFile(sourcePath,'utf8'));
 const compact=compactLibertySurfaces(source,{maxCellRadius:128,planeTolerance:.02,maxVertices:64,stitch:false,minNormalY:.69});
 const saved={signature,sourceTriangles:source.triangles.length,cells:compact.cells.map(c=>({kind:c.kind,poly:c.poly}))};
 await fs.mkdir(path.dirname(cache),{recursive:true});const temporary=cache+'.tmp';await fs.writeFile(temporary,JSON.stringify(saved));await fs.rename(temporary,cache);return saved;
}

/** Keep source polygon boundaries/grades, discard redundant coplanar vertices,
 * then encode only positions and two material ranges. No source road texture,
 * UV, facade atlas, source scene or interior is a browser dependency. */
export async function buildProceduralRoads(directory,{surfaceDirectory='road-surfaces',output='roads',lift=0}={}){
 const positions=[],vertices=new Map();let roads=[],walks=[],sourceTriangles=0,polygons=0;
 const vertex=p=>{const k=[p.x,p.y+lift,p.z].map(v=>Math.round(v*100)).join(',');let i=vertices.get(k);if(i===undefined){i=positions.length/3;positions.push(p.x,p.y+lift,p.z);vertices.set(k,i);}return i;};
 const straight=(a,b,c)=>{const ab=[b.x-a.x,b.y-a.y,b.z-a.z],ac=[c.x-a.x,c.y-a.y,c.z-a.z],length=Math.hypot(...ac),t=ab.reduce((s,v,i)=>s+v*ac[i],0)/(length*length||1);return t>=0&&t<=1&&Math.hypot(...ab.map((v,i)=>v-t*ac[i]))<=.005;};
 for(const name of (await fs.readdir(path.join(directory,surfaceDirectory))).filter(n=>n.endsWith('.json')).sort()){
  const compact=await cacheProceduralRoadFile(directory,name,surfaceDirectory);sourceTriangles+=compact.sourceTriangles;
  for(const cell of compact.cells){
   let poly=[...cell.poly],changed=true;
   while(changed&&poly.length>3){changed=false;for(let i=0;i<poly.length;i++)if(straight(poly[(i+poly.length-1)%poly.length],poly[i],poly[(i+1)%poly.length])){poly.splice(i,1);changed=true;break;}}
   const target=cell.kind==='road'?roads:walks,indices=poly.map(vertex);for(let i=1;i<indices.length-1;i++)target.push(indices[0],indices[i+1],indices[i]);polygons++;
  }
 }
 // With UV/material seams removed, geometry can simplify much further than
 // the textured source road. Keep topology and bound physical error to 2.5 cm;
 // Lock the source boundary so simplification cannot open cracks at curbs.
 await MeshoptSimplifier.ready;const before=(roads.length+walks.length)/3,points=Float32Array.from(positions);
 const simplify=indices=>indices.length>6?MeshoptSimplifier.simplify(Uint32Array.from(indices),points,3,Math.max(6,Math.floor(indices.length*.08/3)*3),.025,['ErrorAbsolute','Sparse','LockBorder'])[0]:Uint32Array.from(indices);
 roads=simplify(roads);walks=simplify(walks);
 const coverage=roadCoverageProbe(positions,[...roads,...walks]),repairs={road:[],walk:[]};let restoredSourceTriangles=0;
 for(const name of (await fs.readdir(path.join(directory,surfaceDirectory))).filter(n=>n.endsWith('.json')).sort()){
  const source=JSON.parse(await fs.readFile(path.join(directory,surfaceDirectory,name),'utf8'));
  for(const original of source.triangles){
   const triangle={...original,...Object.fromEntries(['a','b','c'].map(key=>[key,original[key].map((v,i)=>v+(i===1?lift:0))]))};
   if(!coverage.missing(triangle))continue;
   // Deliberately avoid the 1 cm weld for tiny repair faces.
   const start=positions.length/3;for(const p of [triangle.a,triangle.b,triangle.c])positions.push(...p);
   const cross=(triangle.b[0]-triangle.a[0])*(triangle.c[2]-triangle.a[2])-(triangle.b[2]-triangle.a[2])*(triangle.c[0]-triangle.a[0]);
   repairs[triangle.kind].push(start,cross<0?start+1:start+2,cross<0?start+2:start+1);restoredSourceTriangles++;
  }
 }
 const coverageReport={...coverage.stats(),restoredSourceTriangles};coverage.dispose();
 roads=[...roads,...repairs.road];walks=[...walks,...repairs.walk];
 const sealed=output==='roads'?[sealPavementHoles(positions,roads),sealPavementHoles(positions,walks,{maxArea:9,maxSpan:6,maxPerimeter:18})]:[];
 if(sealed.length){roads=sealed[0].indices;walks=sealed[1].indices;}
 const compactPositions=[],remap=new Map(),rewrite=indices=>Array.from(indices,index=>{let value=remap.get(index);if(value===undefined){value=compactPositions.length/3;compactPositions.push(positions[index*3],positions[index*3+1],positions[index*3+2]);remap.set(index,value);}return value;});
 roads=rewrite(roads);walks=rewrite(walks);
 const indexCount=roads.length+walks.length,bytes=20+compactPositions.length*4+indexCount*4,buffer=Buffer.alloc(bytes);buffer.write('LCRD',0);buffer.writeUInt32LE(1,4);buffer.writeUInt32LE(compactPositions.length/3,8);buffer.writeUInt32LE(indexCount,12);buffer.writeUInt32LE(roads.length,16);
 let offset=20;for(const value of compactPositions){buffer.writeFloatLE(value,offset);offset+=4;}for(const value of [...roads,...walks]){buffer.writeUInt32LE(value,offset);offset+=4;}
 const upwardFacesCorrected=orientLibertyPavement(buffer);
 await fs.writeFile(path.join(directory,output+'.bin'),buffer);
 const report={upwardFacesCorrected,sealedHoles:sealed.map(s=>s.holes),sourceTriangles,polygons,vertices:compactPositions.length/3,preSimplificationTriangles:before,triangles:indexCount/3,roadTriangles:roads.length/3,walkTriangles:walks.length/3,maxSurfaceErrorMetres:.025,vertexWeldMetres:.01,coverage:coverageReport,bytes,geometry:'source-shaped floors, locked boundaries, original-face coverage repairs, grade-separated, small enclosed paved punctures sealed; no open-boundary infill'};
 await fs.writeFile(path.join(directory,output+'-report.json'),JSON.stringify(report,null,2));
 const manifestPath=path.join(directory,'manifest.json'),manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));manifest[output]={url:output+'.bin',bytes,triangles:indexCount/3};await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2));return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await buildProceduralRoads(process.argv[2])));
