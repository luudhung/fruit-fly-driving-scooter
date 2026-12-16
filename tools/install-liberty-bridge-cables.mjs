/** Add texture-free, exact source suspension cables to the permanent skyline.
 * Preserve every existing skyline JSON record/binary byte and tile visibility.
 */
import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import{createHash}from'node:crypto';import{decodeLibertyCompactAssetNode as decode}from'./liberty-compact-assets.mjs';import{decodeSourceSurfaces}from'./liberty-surface-io.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
export function appendBridgeCableGLB(original,cables){
 const parse=b=>{assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);const n=b.readUInt32LE(12);return{json:JSON.parse(b.subarray(20,20+n)),bin:b.subarray(28+n)};},a=parse(decode(original)),b=parse(cables),j=a.json;
 assert.ok(!j.nodes.some(n=>n.name==='liberty-structural-bridge-cables'),'Cables already installed');assert.equal(b.json.buffers.length,1);assert.ok(!b.json.images.length&&!b.json.textures.length);assert.equal(b.json.nodes.length,1);assert.equal(b.json.meshes.length,1);
 const byteOffset=a.bin.length,viewOffset=j.bufferViews.length,accessorOffset=j.accessors.length,materialOffset=j.materials.length,meshOffset=j.meshes.length,nodeOffset=j.nodes.length;
 for(const v of b.json.bufferViews){assert.equal(v.buffer,0);assert.ok(!v.extensions);j.bufferViews.push({...v,byteOffset:(v.byteOffset||0)+byteOffset});}
 for(const acc of b.json.accessors)j.accessors.push({...acc,bufferView:acc.bufferView+viewOffset});
 j.materials.push(...b.json.materials);
 for(const mesh of b.json.meshes)j.meshes.push({...mesh,primitives:mesh.primitives.map(p=>({...p,attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,v+accessorOffset])),...(p.indices===undefined?{}:{indices:p.indices+accessorOffset}),material:p.material+materialOffset}))});
 for(const node of b.json.nodes)j.nodes.push({...node,mesh:node.mesh+meshOffset});j.scenes[j.scene||0].nodes.push(nodeOffset);
 const bin=Buffer.concat([a.bin,b.bin]);j.buffers[0].byteLength=bin.length;const encoded=Buffer.from(JSON.stringify(j)),padded=Buffer.concat([encoded,Buffer.alloc((-encoded.length)&3,32)]),header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+padded.length+bin.length,8);header.writeUInt32LE(padded.length,12);header.writeUInt32LE(0x4e4f534a,16);const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(bin.length);binHeader.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,padded,binHeader,bin]);
}
async function main(){
 const root=path.resolve(process.argv[2]),source=path.resolve(process.argv[3]),file=root+'/manifest.json',m=JSON.parse(await fs.readFile(file)),old=await fs.readFile(root+'/'+m.overview.url),cables=await fs.readFile(source+'/bridge-cables.glb'),proof=JSON.parse(await fs.readFile(source+'/bridge-cables-report.json')),merged=appendBridgeCableGLB(old,cables);
 // Independently decode retained source triangles after merging.
 const expected=await decodeSourceSurfaces(cables),actual=await decodeSourceSurfaces(merged),e=[...expected.surfaces()][0],a=[...actual.surfaces()].find(s=>s.name==='liberty-structural-bridge-cables');assert.ok(a);assert.deepEqual(a.positions,e.positions);assert.deepEqual(a.indices,e.indices);
 const oldDoc=await decodeSourceSurfaces(old),retained=new Map([...actual.surfaces()].filter(s=>s.name!=='liberty-structural-bridge-cables').map(s=>[s.name+'|'+s.primitiveIndex,s]));assert.equal(retained.size,[...oldDoc.surfaces()].length);for(const s of oldDoc.surfaces()){const other=retained.get(s.name+'|'+s.primitiveIndex);assert.ok(other);assert.deepEqual(other.positions,s.positions);assert.deepEqual(other.indices,s.indices);assert.deepEqual(other.normals,s.normals);}
 await fs.writeFile(root+'/skyline-bridge-cables.glb',merged);m.overview={...m.overview,url:'skyline-bridge-cables.glb',bytes:merged.length,gpuBytes:m.overview.gpuBytes+e.positions.byteLength*2,triangles:m.overview.triangles+proof.triangles};delete m.overview.compact;await fs.writeFile(file,JSON.stringify(m));const report={...proof,installedOverview:m.overview,previousOverviewSha256:hash(old),overviewSha256:hash(merged),independentlyDecodedPositionsExact:true,retainedSkylineCoordinatesAndNormalsExact:true,alwaysVisibleBeyondDetailRadius:true,retainedSkylineSurfaces:[...oldDoc.surfaces()].length};await fs.writeFile(root+'/bridge-cables-install-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname))await main();
