/** Offline removal of legacy near-mesh street artwork covered by exact code
 * ground. All retained quantized positions/UVs/normals/atlas cells stay exact. */
import fs from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import*as THREE from'three';import{readLibertyGroundGeometry}from'../src/liberty-ground-geometry.ts';import{installLibertyGroundBVH}from'../src/liberty-ground-bvh.ts';import{decodeLibertyCompactAssetNode as dec,chooseLibertyCompactAsset}from'./liberty-compact-assets.mjs';import{decodeSourceSurfaces}from'./liberty-surface-io.mjs';import{encodeLibertyCodeSurfaceTile}from'./liberty-code-surface-glb.mjs';
const root=path.resolve(process.argv[2]),file=root+'/manifest.json',m=JSON.parse(await fs.readFile(file)),read=async a=>{const b=dec(await fs.readFile(root+'/'+a.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);},raw=await read(m.roads),g=readLibertyGroundGeometry(raw).geometry;await installLibertyGroundBVH(g,raw,await read(m.roads.bvh));const tree=g.boundsTree,ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
function floorAt(x,y,z){ray.origin.set(x,y+.08,z);return Boolean(tree.raycastFirst(ray,THREE.DoubleSide,0,.16));}
const hash=b=>createHash('sha256').update(b).digest('hex'),triangleKey=(p,a,b,c)=>{const points=[a,b,c].map(i=>[p[i*3],p[i*3+1],p[i*3+2]].join(','));return[points.join('|'),[points[1],points[2],points[0]].join('|'),[points[2],points[0],points[1]].join('|')].sort()[0];};
const report={status:'running',sourceGroundSha256:hash(Buffer.from(raw)),sourceVerticesMoved:0,coverageHeightTolerance:.08,nearTiles:0,changedTiles:0,removedFaces:0,records:[],scope:'Remove only upward near-art triangles whose three corners and four interior samples have original code floor within 8 cm (packed transform allowance). Remaining world-space oriented triangles independently match the encoder output. No model boxes, simplification or source vertex movement.'};
for(const tile of m.tiles){
 const input=await fs.readFile(root+'/'+tile.url),source=await decodeSourceSurfaces(input),rows=[];let total=0,removed=0;const expected=new Map();
 for(const s of source.surfaces()){
  const p=s.positions,ix=s.indices,kept=[],cache=new Uint8Array(p.length/3);const vertex=i=>{if(!cache[i])cache[i]=floorAt(p[i*3],p[i*3+1],p[i*3+2])?2:1;return cache[i]===2;};
  for(let at=0;at<ix.length;at+=3){const a=ix[at],b=ix[at+1],c=ix[at+2],ax=p[b*3]-p[a*3],ay=p[b*3+1]-p[a*3+1],az=p[b*3+2]-p[a*3+2],bx=p[c*3]-p[a*3],by=p[c*3+1]-p[a*3+1],bz=p[c*3+2]-p[a*3+2],nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;total++;let retire=ny>.7*Math.hypot(nx,ny,nz)&&vertex(a)&&vertex(b)&&vertex(c);
   if(retire)for(const w of[[1/3,1/3,1/3],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6]])if(!floorAt(...[0,1,2].map(k=>p[a*3+k]*w[0]+p[b*3+k]*w[1]+p[c*3+k]*w[2]))){retire=false;break;}
   if(retire)removed++;else{kept.push(a,b,c);const key=triangleKey(p,a,b,c);expected.set(key,(expected.get(key)||0)+1);}
  }
  rows.push({surface:s,compiled:{retainedIndices:Uint32Array.from(kept),groups:[]}});
 }
 report.nearTiles++;
 if(removed){
  // This encoder preserves all original raw accessors/matrices and performs
  // lossless meshopt coding. Verify retained world coordinates independently.
  const encoded=await encodeLibertyCodeSurfaceTile(source.json,rows,{id:tile.id}),roundtrip=await decodeSourceSurfaces(encoded.bytes);let compared=0;
  for(const s of roundtrip.surfaces())for(let at=0;at<s.indices.length;at+=3){const key=triangleKey(s.positions,s.indices[at],s.indices[at+1],s.indices[at+2]),count=expected.get(key)||0;assert.ok(count>0,'Retained original face changed: '+tile.id);if(count===1)expected.delete(key);else expected.set(key,count-1);compared++;}assert.equal(expected.size,0);assert.equal(compared,total-removed);
  const stored=chooseLibertyCompactAsset(encoded.bytes,{sourceUrl:tile.compact?.sourceUrl||tile.url.replace(/\.lcpc$/,'')}),url=tile.url.replace(/\.lcpc$/,'')+(stored.compact?'.lcpc':'');await fs.writeFile(root+'/'+url,stored.bytes);tile.url=url;tile.bytes=stored.bytes.length;tile.triangles=encoded.stats.totalTriangles;tile.gpuBytes=encoded.stats.decodedGeometryBytes+(tile.textures||[]).reduce((s,t)=>s+(t.gpuBytes||0),0);if(stored.compact)tile.compact=stored.compact;else delete tile.compact;report.changedTiles++;
 }
 report.removedFaces+=removed;report.records.push({id:tile.id,total,removed,remaining:total-removed,inputSha256:hash(input),outputBytes:tile.bytes,retainedOrientedFacesExact:true});console.log(JSON.stringify(report.records.at(-1)));await fs.writeFile(root+'/street-art-retirement-report.json',JSON.stringify(report));
}
report.status='passed-retained-geometry-and-source-floor-retirement';await fs.writeFile(file,JSON.stringify(m));await fs.writeFile(root+'/street-art-retirement-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({...report,records:undefined}));g.dispose();
