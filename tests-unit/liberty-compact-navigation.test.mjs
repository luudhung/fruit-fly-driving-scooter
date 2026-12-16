import assert from 'node:assert/strict';
import {test} from 'node:test';
import {packLibertyCompactNavigation,unpackLibertyCompactNavigation} from '../tools/liberty-compact-navigation.mjs';
import {decodeLibertyCompactNavigation} from '../src/liberty-compact-navigation.ts';
import {encodeLibertyCompactAsset,decodeLibertyCompactAssetNode,chooseLibertyCompactAsset} from '../tools/liberty-compact-assets.mjs';
import {decodeLibertyCompactAsset,readLibertyCompactHeader} from '../src/liberty-compact-assets.ts';

const buffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
const fixture=()=>({version:1,format:'liberty-navigation-packed-v2',coordinateSystem:'y-up',labels:{0:'cổng-🌉',1:'other'},nodes:[[-25.023,25.459,186.347,2],[0,.001,-.01],[1,-2,3,7]],unchanged:{name:'nơi ở',ids:['a','b']},edges:[[0,1,[Math.PI,1/3,1e-7],2],[1,2,[1e21,-2147483.648,.3,5.01,6.1,7]]],bridgeWalksInstalled:['bridge-1']});

test('navigation integer reconstruction and literal fallbacks retain exact JSON bytes',async()=>{
 const raw=Buffer.from(JSON.stringify(fixture())),packed=packLibertyCompactNavigation(raw);
 assert.ok(packed);assert.ok(packed.readUInt32LE(32)>0,'exceptional numeric tokens are saved literally');
 assert.deepEqual(unpackLibertyCompactNavigation(packed,raw.length),raw,'independent Node row serialization');
 assert.deepEqual(Buffer.from(decodeLibertyCompactNavigation(packed,raw.length)),raw,'runtime direct byte writer');
 const encoded=encodeLibertyCompactAsset(raw,{transform:'navigation-v2'}),header=readLibertyCompactHeader(buffer(encoded));
 assert.equal(header.transform,'navigation-v2');assert.equal(header.packedBytes,packed.length);assert.equal(header.decodedBytes,raw.length);
 assert.deepEqual(Buffer.from(await decodeLibertyCompactAsset(buffer(encoded))),raw);
 assert.deepEqual(decodeLibertyCompactAssetNode(encoded),raw);
});

test('72 exceptional coordinates survive without float32 conversion or decimal rounding',async()=>{
 const graph=fixture();graph.nodes=Array.from({length:24},(_,i)=>[Math.PI+i/7,Math.E+i/11,1/3+i/13]);graph.edges=[];
 const raw=Buffer.from(JSON.stringify(graph)),packed=packLibertyCompactNavigation(raw);
 const escapes=packed.subarray(packed.length-packed.readUInt32LE(32));let at=0,count=0;
 while(at<escapes.length){at+=1+escapes[at];count++;}
 assert.equal(count,72);
 assert.deepEqual(Buffer.from(decodeLibertyCompactNavigation(packed,raw.length)),raw);
 assert.deepEqual(unpackLibertyCompactNavigation(packed,raw.length),raw);
});

test('every millimetre sign, leading decimal zero and trailing zero form is exact',()=>{
 const graph=fixture();graph.nodes=[];graph.edges=[];
 for(let n=-2500;n<=2500;n++)graph.nodes.push([n/1000,n/1000,n/1000]);
 const raw=Buffer.from(JSON.stringify(graph)),packed=packLibertyCompactNavigation(raw);
 assert.equal(packed.readUInt32LE(32),0);
 assert.deepEqual(Buffer.from(decodeLibertyCompactNavigation(packed,raw.length)),raw);
});

test('noncanonical JSON and unsupported graph shapes retain the generic codec',()=>{
 const graph=fixture();
 assert.equal(packLibertyCompactNavigation(Buffer.from(JSON.stringify(graph,null,2))),null);
 assert.equal(packLibertyCompactNavigation(Buffer.from(JSON.stringify({...graph,format:'other'}))),null);
 assert.equal(packLibertyCompactNavigation(Buffer.from(JSON.stringify({version:1,format:graph.format,edges:graph.edges,nodes:graph.nodes}))),null);
 assert.equal(packLibertyCompactNavigation(Buffer.from(JSON.stringify({...graph,nodes:[[1,2,3,0]]}))),null);
 assert.equal(packLibertyCompactNavigation(Buffer.from(JSON.stringify({...graph,edges:[[0,1,[1,2]]]}))),null);
 assert.equal(packLibertyCompactNavigation(Buffer.from('not json')),null);
 assert.throws(()=>encodeLibertyCompactAsset(Buffer.from('not json'),{transform:'navigation-v2'}),/Unsupported/);
});

test('malformed packed navigation counts and allocations are rejected before output',async()=>{
 const raw=Buffer.from(JSON.stringify(fixture())),packed=packLibertyCompactNavigation(raw);
 for(const[offset,value]of [[0,0],[4,2],[8,0xffffffff],[12,0xffffffff],[16,0xffffffff],[20,0],[24,0],[28,0],[32,0xffffffff],[36,1]]){
  const corrupt=Buffer.from(packed);corrupt.writeUInt32LE(value,offset);
  assert.throws(()=>decodeLibertyCompactNavigation(corrupt,raw.length),/Invalid Liberty compact navigation/);
  assert.throws(()=>unpackLibertyCompactNavigation(corrupt,raw.length),/Invalid Liberty compact navigation/);
 }
 assert.throws(()=>decodeLibertyCompactNavigation(packed.subarray(0,39),raw.length),/Invalid Liberty compact navigation/);
 assert.throws(()=>decodeLibertyCompactNavigation(packed,raw.length-1),/output overflow/);
 assert.throws(()=>decodeLibertyCompactNavigation(packed,raw.length+1),/output size mismatch/);
 const encoded=encodeLibertyCompactAsset(raw,{transform:'navigation-v2'});encoded.writeUInt32LE(64*1024*1024+1,28);
 await assert.rejects(decodeLibertyCompactAsset(buffer(encoded)),/packed byte budget/);
});

test('invalid numeric escape tokens and omitted coordinate values are rejected',()=>{
 const raw=Buffer.from(JSON.stringify(fixture())),packed=packLibertyCompactNavigation(raw),start=packed.length-packed.readUInt32LE(32);
 const invalid=Buffer.from(packed);invalid[start+1]=120;
 assert.throws(()=>decodeLibertyCompactNavigation(invalid,raw.length),/numeric token/);
 assert.throws(()=>unpackLibertyCompactNavigation(invalid,raw.length),/numeric token/);
 const missing=Buffer.from(packed);missing[start]=255;
 assert.throws(()=>decodeLibertyCompactNavigation(missing,raw.length),/Invalid Liberty compact navigation/);
 const invalidMode=Buffer.from(packed),modes=40+packed.readUInt32LE(20)+packed.readUInt32LE(24)+packed.readUInt32LE(28);invalidMode[modes]=8;
 assert.throws(()=>decodeLibertyCompactNavigation(invalidMode,raw.length),/Invalid Liberty compact navigation/);
});

test('measured selection considers navigation without changing the public envelope API',async()=>{
 const graph=fixture();graph.nodes=Array.from({length:3000},(_,i)=>[(i%37)*1.23,(i%11)*.125,Math.round(Math.sin(i)*1000)/1000,2]);graph.edges=Array.from({length:2999},(_,i)=>[i,i+1,[i/1000,2,3],2]);
 const raw=Buffer.from(JSON.stringify(graph)),result=chooseLibertyCompactAsset(raw,{sourceUrl:'navigation.json'});
 assert.ok(result.report.candidates.some(c=>c.transform==='navigation-v2'));
 assert.deepEqual(Buffer.from(await decodeLibertyCompactAsset(buffer(result.bytes))),raw);
});

test('dense source identity arrays preserve every retained ID through compact transport and direct routing columns',async()=>{
 const {packLibertyGraph}=await import('../tools/build-liberty-navigation.mjs'),{readLibertyRoutingSource}=await import('../src/liberty-routing-source.ts'),{routingTableNode,routingTableIndex}=await import('../worker/liberty-routing-tables.mjs');const graph={nodes:Array.from({length:64},(_,i)=>({id:String(i+128),x:i,y:0,z:0,modes:['walk','car']})),edges:[]};for(let i=1;i<64;i++)graph.edges.push({from:graph.nodes[i-1].id,to:graph.nodes[i].id,modes:['walk','car']});const packed=packLibertyGraph(graph);assert.ok(Array.isArray(packed.labels));const raw=Buffer.from(JSON.stringify(packed)),encoded=encodeLibertyCompactAsset(raw,{transform:'navigation-v2'}),loaded=await readLibertyRoutingSource(new Response(encoded));assert.equal(loaded.format,'packed-columns');for(let i=0;i<64;i++){assert.equal(routingTableNode(loaded.tables,i).id,graph.nodes[i].id);assert.equal(routingTableIndex(loaded.tables,graph.nodes[i].id),i);}
});
