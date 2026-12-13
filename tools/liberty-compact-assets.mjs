import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {packLibertyCompactNavigation,unpackLibertyCompactNavigation} from './liberty-compact-navigation.mjs';

export const LIBERTY_COMPACT_FORMAT='liberty-compact-v1';
const MAGIC=0x4350434c,HEADER_BYTES=64,TRANSFORMS=['identity','byteplane','xor','delta','navigation-v2'];
const hash=bytes=>createHash('sha256').update(bytes).digest();

/** Reversible bit prediction; numeric float values are never rounded or parsed. */
export function transformLibertyCompactWords(input,{transform='identity',stride=0}={}){
 if(!TRANSFORMS.includes(transform)||transform==='navigation-v2'||(transform==='xor'||transform==='delta'?(!Number.isInteger(stride)||stride<1||stride>64):stride!==0))throw Error('Invalid Liberty compact transform');
 if(transform==='identity')return Buffer.from(input.buffer,input.byteOffset,input.byteLength);
 const output=Buffer.allocUnsafe(input.byteLength),words=Math.floor(input.byteLength/4),source=new DataView(input.buffer,input.byteOffset,input.byteLength);
 for(let i=0;i<words;i++){
  const current=source.getUint32(i*4,true),previous=i>=stride?source.getUint32((i-stride)*4,true):0;
  const value=transform==='xor'?(current^previous)>>>0:transform==='delta'?(current-previous)>>>0:current;
  output[i]=value&255;output[words+i]=value>>>8&255;output[words*2+i]=value>>>16&255;output[words*3+i]=value>>>24;
 }
 output.set(input.subarray(words*4),words*4);
 return output;
}

export function restoreLibertyCompactWords(input,{transform='identity',stride=0}={}){
 if(!TRANSFORMS.includes(transform)||transform==='navigation-v2'||(transform==='xor'||transform==='delta'?(!Number.isInteger(stride)||stride<1||stride>64):stride!==0))throw Error('Invalid Liberty compact transform');
 const packed=Buffer.from(input.buffer,input.byteOffset,input.byteLength);
 if(transform==='identity')return packed;
 const output=Buffer.allocUnsafe(packed.length),words=Math.floor(packed.length/4);
 for(let i=0;i<words;i++){
  let value=(packed[i]|packed[words+i]<<8|packed[words*2+i]<<16|packed[words*3+i]<<24)>>>0;
  if(transform==='xor')value=(value^(i>=stride?output.readUInt32LE((i-stride)*4):0))>>>0;
  if(transform==='delta')value=(value+(i>=stride?output.readUInt32LE((i-stride)*4):0))>>>0;
  output.writeUInt32LE(value,i*4);
 }
 packed.copy(output,words*4,words*4);
 return output;
}

function envelope(input,packed,{transform,stride,level}){
 const payload=gzipSync(packed,{level});
 const output=Buffer.alloc(HEADER_BYTES+payload.byteLength);
 output.writeUInt32LE(MAGIC,0);output.writeUInt32LE(1,4);output.writeUInt32LE(1,8);
 output.writeUInt32LE(TRANSFORMS.indexOf(transform),12);output.writeUInt32LE(input.byteLength,16);
 output.writeUInt32LE(payload.byteLength,20);output.writeUInt32LE(stride,24);
 if(transform==='navigation-v2')output.writeUInt32LE(packed.byteLength,28);
 hash(input).copy(output,32);payload.copy(output,HEADER_BYTES);
 return output;
}

export function encodeLibertyCompactAsset(input,{transform='identity',stride=0,level=9}={}){
 if(!(input instanceof Uint8Array)||input.byteLength===0||input.byteLength>0xffffffff)throw Error('Invalid Liberty compact input');
 if(!Number.isInteger(level)||level<1||level>9)throw Error('Invalid Liberty compact gzip level');
 if(transform==='navigation-v2'&&stride!==0)throw Error('Invalid Liberty compact navigation stride');
 const packed=transform==='navigation-v2'?packLibertyCompactNavigation(input):transformLibertyCompactWords(input,{transform,stride});
 if(!packed)throw Error('Unsupported Liberty compact navigation input');
 return envelope(input,packed,{transform,stride,level});
}

/** Independent Node decoder is used by offline publisher/audits; browser tests
 * additionally decode the same envelope with the actual runtime implementation. */
export function decodeLibertyCompactAssetNode(input,{maxDecodedBytes=64*1024*1024,maxStoredBytes=64*1024*1024}={}){
 const bytes=Buffer.from(input.buffer,input.byteOffset,input.byteLength);
 if(!Number.isSafeInteger(maxDecodedBytes)||maxDecodedBytes<=0||!Number.isSafeInteger(maxStoredBytes)||maxStoredBytes<=0)throw Error('Invalid Liberty compact byte limit');
 if(bytes.byteLength>maxStoredBytes)throw Error('Liberty compact asset exceeds stored byte budget');
 if(bytes.byteLength<4||bytes.readUInt32LE(0)!==MAGIC){
  if(bytes.byteLength>maxDecodedBytes)throw Error('Liberty asset exceeds decoded byte budget');
  return bytes;
 }
 if(bytes.byteLength<HEADER_BYTES)throw Error('Truncated Liberty compact header');
 const version=bytes.readUInt32LE(4),codec=bytes.readUInt32LE(8),transform=bytes.readUInt32LE(12),length=bytes.readUInt32LE(16),payload=bytes.readUInt32LE(20),stride=bytes.readUInt32LE(24),extra=bytes.readUInt32LE(28),packedBytes=transform===4?extra:length;
 if(version!==1||codec!==1||transform>=TRANSFORMS.length||!length||payload<18||payload!==bytes.byteLength-HEADER_BYTES||(transform===4?!packedBytes:extra!==0)||(transform<2||transform===4?stride!==0:stride<1||stride>64))throw Error('Invalid Liberty compact layout');
 if(length>maxDecodedBytes)throw Error('Liberty compact asset exceeds decoded byte budget');
 if(packedBytes>maxDecodedBytes)throw Error('Liberty compact asset exceeds packed byte budget');
 const packed=gunzipSync(bytes.subarray(HEADER_BYTES),{maxOutputLength:packedBytes});
 if(packed.byteLength!==packedBytes)throw Error('Liberty compact decoded byte count mismatch');
 const output=transform===4?unpackLibertyCompactNavigation(packed,length):restoreLibertyCompactWords(packed,{transform:TRANSFORMS[transform],stride});
 if(!hash(output).equals(bytes.subarray(32,64)))throw Error('Liberty compact decoded fingerprint mismatch');
 return output;
}

/** Stable, measured candidate selection; identity wins equal-size ties. Only
 * smaller envelopes are returned for deployment; reports retain every trial. */
export function chooseLibertyCompactAsset(input,{sourceUrl='',transforms=[{transform:'identity',stride:0},{transform:'byteplane',stride:0},{transform:'xor',stride:1},{transform:'xor',stride:3},{transform:'xor',stride:8},{transform:'delta',stride:1},{transform:'delta',stride:3},{transform:'delta',stride:8}],level=9,minBytesSaved=128,navigation=true}={}){
 const candidates=[];let best=null;
 for(const options of transforms){
  const begin=performance.now(),bytes=encodeLibertyCompactAsset(input,{...options,level});
  const candidate={...options,bytes:bytes.length,encodeMs:performance.now()-begin};candidates.push(candidate);
  if(!best||bytes.length<best.bytes.length)best={bytes,...options};
 }
 if(navigation&&input[0]===123){
  const begin=performance.now(),packed=packLibertyCompactNavigation(input);
  if(packed){
   const transform='navigation-v2',stride=0,bytes=envelope(input,packed,{transform,stride,level});
   candidates.push({transform,stride,bytes:bytes.length,packedBytes:packed.length,encodeMs:performance.now()-begin});
   if(!best||bytes.length<best.bytes.length)best={bytes,transform,stride};
  }
 }
 if(!best)throw Error('No Liberty compact transforms selected');
 const use=input.byteLength-best.bytes.length>=minBytesSaved;
 const bytes=use?best.bytes:Buffer.from(input.buffer,input.byteOffset,input.byteLength);
 if(use&&!decodeLibertyCompactAssetNode(bytes).equals(Buffer.from(input.buffer,input.byteOffset,input.byteLength)))throw Error('Liberty compact roundtrip failed');
 return{bytes,compact:use?{format:LIBERTY_COMPACT_FORMAT,sourceUrl,decodedBytes:input.byteLength,decodedSha256:hash(input).toString('hex')}:null,
  report:{storedBytes:bytes.length,decodedBytes:input.byteLength,savedBytes:input.byteLength-bytes.length,selected:use?{transform:best.transform,stride:best.stride}:null,candidates}};
}
