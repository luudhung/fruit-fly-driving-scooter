import test from 'node:test';import assert from 'node:assert/strict';
import {compileLibertyPlanarCodeFacades} from '../tools/liberty-planar-code-facades.mjs';
function wall(hole=false){const p=[],n=[],indices=[],styles=[],style={key:'brick-A',kind:'brick',srgb:[104,65,48]};for(let y=0;y<=12;y++)for(let x=0;x<=12;x++){p.push(x,y,0);n.push(0,0,1);styles.push(style);}for(let y=0;y<12;y++)for(let x=0;x<12;x++){if(hole&&x>=4&&x<8&&y>=4&&y<8)continue;const a=y*13+x,b=a+1,c=a+13,d=c+1;indices.push(a,b,c,b,d,c);}return{surface:{positions:Float32Array.from(p),normals:Float32Array.from(n),indices:Uint32Array.from(indices)},styles};}
const area=g=>{let sum=0;for(let i=0;i<g.indices.length;i+=3){const [a,b,c]=[g.indices[i],g.indices[i+1],g.indices[i+2]],p=g.positions;sum+=Math.abs((p[b*3]-p[a*3])*(p[c*3+1]-p[a*3+1])-(p[c*3]-p[a*3])*(p[b*3+1]-p[a*3+1]))/2;}return sum;};
test('actual texture-free facade rebuild reduces coplanar triangles while retaining source vertices, bounds and courtyard aperture',async()=>{
 for(const hole of [false,true]){const{surface,styles}=wall(hole),r=await compileLibertyPlanarCodeFacades(surface,styles,{opaqueStyle:()=>true});assert.equal(r.stats.retainedTriangles,0);assert.ok(r.stats.rebuiltTriangles<r.stats.sourceTriangles/2);assert.equal(r.groups.length,1);assert.equal(area(r.groups[0]),hole?128:144);
 const original=new Set();for(let i=0;i<surface.positions.length;i+=3)original.add([...surface.positions.subarray(i,i+3)].join(','));for(let i=0;i<r.groups[0].positions.length;i+=3)assert.ok(original.has([...r.groups[0].positions.subarray(i,i+3)].join(',')));
 if(hole)for(let i=0;i<r.groups[0].indices.length;i+=3){const ids=r.groups[0].indices.subarray(i,i+3),p=r.groups[0].positions,x=ids.reduce((s,v)=>s+p[v*3],0)/3,y=ids.reduce((s,v)=>s+p[v*3+1],0)/3;assert.ok(!(x>4&&x<8&&y>4&&y<8),'courtyard opening was filled');}
 }
});
test('unproven alpha cutouts, bridge exclusions, glass near street level and changing material styles remain original source faces',async()=>{
 const{surface,styles}=wall();for(const options of [{},{opaqueStyle:()=>true,eligibleVertex:()=>false}]){const r=await compileLibertyPlanarCodeFacades(surface,styles,options);assert.deepEqual(r.retainedIndices,surface.indices);assert.equal(r.groups.length,0);}
 const glass=styles.map(s=>({...s,key:'glass',kind:'glass'})),r=await compileLibertyPlanarCodeFacades(surface,glass,{opaqueStyle:()=>true});assert.ok(r.stats.retainedTriangles>0);for(const g of r.groups)for(let i=1;i<g.positions.length;i+=3)assert.ok(g.positions[i]>3.01);
 const mixed=styles.map((s,i)=>({...s,key:i%2?'left':'right'})),seams=await compileLibertyPlanarCodeFacades(surface,mixed,{opaqueStyle:()=>true});assert.deepEqual(seams.retainedIndices,surface.indices);
});
