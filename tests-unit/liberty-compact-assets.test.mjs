import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {encodeLibertyCompactAsset,decodeLibertyCompactAssetNode,chooseLibertyCompactAsset} from '../tools/liberty-compact-assets.mjs';
import {decodeLibertyCompactAsset,readLibertyCompactHeader,readLibertyCompactResponse,validLibertyCompactMetadata} from '../src/liberty-compact-assets.ts';

const arrayBuffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const metadata=(bytes,sourceUrl='roads.bin')=>({format:'liberty-compact-v1',sourceUrl,decodedBytes:bytes.length,decodedSha256:sha(bytes)});
const fixtures=[Buffer.from([0]),Buffer.from([0,255,27]),Buffer.from([0,1,2,3,4]),Buffer.from('Exact JSON numbers: 0.1 -0 123456789.1234567 €'),Buffer.from(Array.from({length:8195},(_,i)=>(i*31^(i>>>2)*17)&255))];
const ieee=Buffer.alloc(83);
[0,0x80000000,0x7f800000,0xff800000,0x7fc00001,0x7f800001,0x00000001,0x007fffff,0x3dcccccd,0x3f800000,0xffffffff].forEach((v,i)=>ieee.writeUInt32LE(v,i*4));
ieee.set([1,2,3],80);fixtures.push(ieee);
const transforms=[{transform:'identity',stride:0},{transform:'byteplane',stride:0},{transform:'xor',stride:1},{transform:'xor',stride:3},{transform:'xor',stride:8},{transform:'delta',stride:1},{transform:'delta',stride:3},{transform:'delta',stride:8}];

test('all compact transforms preserve every bit, trailing byte and unaligned input',async()=>{
 for(const fixture of fixtures)for(const transform of transforms){
  const padded=Buffer.concat([Buffer.from([1,2,3]),fixture,Buffer.from([4,5])]),input=padded.subarray(3,3+fixture.length);
  const encoded=encodeLibertyCompactAsset(input,transform),header=readLibertyCompactHeader(arrayBuffer(encoded));
  assert.equal(header.decodedBytes,input.length);assert.equal(header.storedBytes,encoded.length);assert.equal(header.decodedSha256,sha(input));
  assert.equal(header.transform,transform.transform);assert.equal(header.stride,transform.stride);
  assert.deepEqual(encoded,encodeLibertyCompactAsset(input,transform),'encoding must be deterministic');
  assert.deepEqual(decodeLibertyCompactAssetNode(encoded),fixture,'independent Node decoder');
  assert.deepEqual(Buffer.from(await decodeLibertyCompactAsset(arrayBuffer(encoded),{compact:metadata(input)})),fixture,'actual browser codec');
 }
});

test('baseline passthrough preserves buffer identity and enforces both budgets',async()=>{
 const input=arrayBuffer(Buffer.from('baseline bytes'));
 assert.equal(readLibertyCompactHeader(input),null);
 assert.equal(await decodeLibertyCompactAsset(input),input);
 await assert.rejects(decodeLibertyCompactAsset(input,{maxStoredBytes:2}),/stored byte budget/);
 await assert.rejects(decodeLibertyCompactAsset(input,{maxDecodedBytes:2}),/decoded byte budget/);
 await assert.rejects(decodeLibertyCompactAsset(input,{compact:metadata(Buffer.from(input))}),/Missing Liberty compact/);
 await assert.rejects(decodeLibertyCompactAsset(input,{maxDecodedBytes:0}),/Invalid Liberty compact byte limit/);
});

test('unsupported and truncated envelope headers fail before decompression',async()=>{
 const input=encodeLibertyCompactAsset(Buffer.alloc(256,42));
 for(const[offset,value]of [[4,2],[8,99],[12,99],[16,0],[20,1],[24,1],[28,1]]){
  const corrupt=Buffer.from(input);corrupt.writeUInt32LE(value,offset);
  await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(corrupt)),/Invalid Liberty compact layout/);
  assert.throws(()=>decodeLibertyCompactAssetNode(corrupt),/Invalid Liberty compact layout/);
 }
 for(const size of [4,16,63])await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(input.subarray(0,size))),/Truncated Liberty compact header/);
 for(const stride of [0,65]){
  const corrupt=Buffer.from(input);corrupt.writeUInt32LE(2,12);corrupt.writeUInt32LE(stride,24);
  await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(corrupt)),/Invalid Liberty compact layout/);
 }
});

test('decoded length, gzip checksum and original SHA-256 are all enforced',async()=>{
 const input=encodeLibertyCompactAsset(Buffer.alloc(4096,37),{transform:'xor',stride:3});
 await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(input),{maxDecodedBytes:4095}),/decoded byte budget/);
 const wrongHash=Buffer.from(input);wrongHash[32]^=1;
 await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(wrongHash)),/fingerprint mismatch/);
 assert.throws(()=>decodeLibertyCompactAssetNode(wrongHash),/fingerprint mismatch/);
 const wrongGzip=Buffer.from(input);wrongGzip[wrongGzip.length-8]^=1;
 await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(wrongGzip)));
 const tooShort=Buffer.from(input);tooShort.writeUInt32LE(8,16);
 await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(tooShort)),/decoded byte count overflow/);
 const tooLong=Buffer.from(input);tooLong.writeUInt32LE(4097,16);
 await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(tooLong)),/decoded byte count mismatch/);
 const header=Buffer.from(input.subarray(0,64)),payload=gzipSync(Buffer.alloc(8192));header.writeUInt32LE(payload.length,20);
 await assert.rejects(decodeLibertyCompactAsset(arrayBuffer(Buffer.concat([header,payload]))),/decoded byte count overflow/);
});

test('manifest decoded metadata must match the serialized envelope',async()=>{
 const raw=Buffer.alloc(128,7),input=arrayBuffer(encodeLibertyCompactAsset(raw)),compact=metadata(raw);
 assert.equal(validLibertyCompactMetadata(compact),true);
 assert.equal(validLibertyCompactMetadata({...compact,decodedBytes:-1}),false);
 assert.equal(validLibertyCompactMetadata({...compact,decodedSha256:'abcd'}),false);
 await assert.rejects(decodeLibertyCompactAsset(input,{compact:{...compact,decodedBytes:129}}),/metadata mismatch/);
 await assert.rejects(decodeLibertyCompactAsset(input,{compact:{...compact,decodedSha256:'0'.repeat(64)}}),/metadata mismatch/);
 await assert.rejects(decodeLibertyCompactAsset(input,{compact:{...compact,format:'future'}}),/Invalid Liberty compact metadata/);
});

test('bounded fetch verifies actual stored bytes and decodes a chunked response',async()=>{
 const raw=Buffer.alloc(2048,19),stored=encodeLibertyCompactAsset(raw,{transform:'delta',stride:8});
 const stream=new ReadableStream({start(controller){for(let at=0;at<stored.length;at+=7)controller.enqueue(stored.subarray(at,at+7));controller.close();}});
 const result=await readLibertyCompactResponse(new Response(stream),{expectedStoredBytes:stored.length,compact:metadata(raw)});
 assert.deepEqual(Buffer.from(result),raw);
 const unknown=await readLibertyCompactResponse(new Response(stored));assert.deepEqual(Buffer.from(unknown),raw);
 await assert.rejects(readLibertyCompactResponse(new Response(stored),{expectedStoredBytes:stored.length+1}),/stored byte count mismatch/);
 await assert.rejects(readLibertyCompactResponse(new Response(stored),{expectedStoredBytes:stored.length-1}),/stored byte budget/);
 await assert.rejects(readLibertyCompactResponse(new Response(stored),{maxStoredBytes:stored.length-1}),/stored byte budget/);
 await assert.rejects(readLibertyCompactResponse(new Response('missing',{status:404})),/HTTP 404/);
 await assert.rejects(readLibertyCompactResponse(new Response(stored,{headers:{'content-length':'5000'}}),{maxStoredBytes:4999}),/stored byte budget/);
 const httpEncoding=await readLibertyCompactResponse(new Response(stored,{headers:{'content-length':'5000','content-encoding':'gzip'}}),{maxStoredBytes:stored.length,expectedStoredBytes:stored.length});
 assert.deepEqual(Buffer.from(httpEncoding),raw,'HTTP transport encoding is independent of stored format');
});

test('oversized streamed response cancels its body instead of buffering it',async()=>{
 let canceled=false;
 const response=new Response(new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(128));},cancel(){canceled=true;}}));
 await assert.rejects(readLibertyCompactResponse(response,{maxStoredBytes:64}),/stored byte budget/);
 assert.equal(canceled,true);
});

test('measured selection keeps only material savings and records stored/decoded sizes',async()=>{
 const raw=Buffer.alloc(16384,27),result=chooseLibertyCompactAsset(raw,{sourceUrl:'release/roads.bin'});
 assert.ok(result.bytes.length<raw.length);assert.equal(result.compact.sourceUrl,'release/roads.bin');
 assert.equal(result.report.candidates.length,transforms.length);assert.equal(result.report.storedBytes,result.bytes.length);assert.equal(result.report.decodedBytes,raw.length);
 assert.deepEqual(Buffer.from(await decodeLibertyCompactAsset(arrayBuffer(result.bytes),{compact:result.compact})),raw);
 const small=chooseLibertyCompactAsset(Buffer.from('small'),{sourceUrl:'small.bin'});
 assert.equal(small.compact,null);assert.deepEqual(small.bytes,Buffer.from('small'));
 assert.throws(()=>chooseLibertyCompactAsset(raw,{transforms:[]}),/No Liberty compact transforms/);
});
