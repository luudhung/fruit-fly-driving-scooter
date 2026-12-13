/** Lossless storage envelope for immutable Liberty assets. Decoded bytes, not
 * stored bytes, remain the source of collision fingerprints and glTF semantics.
 * This is an on-disk codec; it does not depend on HTTP Content-Encoding. */
import {decodeLibertyCompactNavigation} from './liberty-compact-navigation.ts';
export type LibertyCompactMetadata = {
 format:'liberty-compact-v1';
 sourceUrl:string;
 decodedBytes:number;
 decodedSha256:string;
};
export type LibertyCompactOptions = {
 maxDecodedBytes?:number;
 maxStoredBytes?:number;
 compact?:LibertyCompactMetadata;
 /** Runs only after the canonical JSON bytes pass SHA-256 verification. */
 onVerifiedNavigationPacked?:(packed:Uint8Array,header:LibertyCompactHeader)=>void;
};
export type LibertyCompactResponseOptions = LibertyCompactOptions & {expectedStoredBytes?:number};
export type LibertyCompactHeader = {
 version:1;
 codec:'gzip';
 transform:'identity'|'byteplane'|'xor'|'delta'|'navigation-v2';
 stride:number;
 decodedBytes:number;
 packedBytes:number;
 storedBytes:number;
 decodedSha256:string;
};

const MAGIC=0x4350434c,HEADER_BYTES=64,DEFAULT_LIMIT=64*1024*1024;
const TRANSFORMS=['identity','byteplane','xor','delta','navigation-v2'] as const;
const hex=(bytes:Uint8Array)=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
const limit=(value:number|undefined)=>{
 const result=value??DEFAULT_LIMIT;
 if(!Number.isSafeInteger(result)||result<=0)throw Error('Invalid Liberty compact byte limit');
 return result;
};

export function validLibertyCompactMetadata(value:unknown):value is LibertyCompactMetadata{
 if(!value||typeof value!=='object')return false;
 const m=value as LibertyCompactMetadata;
 return m.format==='liberty-compact-v1'&&typeof m.sourceUrl==='string'&&m.sourceUrl.length>0
  &&Number.isSafeInteger(m.decodedBytes)&&m.decodedBytes>0
  &&typeof m.decodedSha256==='string'&&/^[a-f0-9]{64}$/.test(m.decodedSha256);
}

/** Read and validate the entire envelope layout before allocating output. Null
 * identifies an original unwrapped asset, so baseline maps remain compatible. */
export function readLibertyCompactHeader(input:ArrayBuffer):LibertyCompactHeader|null{
 if(input.byteLength<4)return null;
 const d=new DataView(input);
 if(d.getUint32(0,true)!==MAGIC)return null;
 if(input.byteLength<HEADER_BYTES)throw Error('Truncated Liberty compact header');
 const version=d.getUint32(4,true),codec=d.getUint32(8,true),transform=d.getUint32(12,true);
 const decodedBytes=d.getUint32(16,true),payloadBytes=d.getUint32(20,true),stride=d.getUint32(24,true),extra=d.getUint32(28,true),packedBytes=transform===4?extra:decodedBytes;
 if(version!==1||codec!==1||transform>=TRANSFORMS.length||!decodedBytes
  ||payloadBytes<18||payloadBytes!==input.byteLength-HEADER_BYTES||(transform===4?!packedBytes:extra!==0)
  ||(transform<2||transform===4?stride!==0:stride<1||stride>64))throw Error('Invalid Liberty compact layout');
 return{version:1,codec:'gzip',transform:TRANSFORMS[transform],stride,decodedBytes,packedBytes,storedBytes:input.byteLength,decodedSha256:hex(new Uint8Array(input,32,32))};
}

/** Restore byte planes and optional modular word prediction. All arithmetic is
 * integer arithmetic on the original little-endian bits, including float32 NaN,
 * signed zero, topology order and trailing bytes. No numerical quantization. */
function restoreWords(input:Uint8Array,transform:Exclude<LibertyCompactHeader['transform'],'navigation-v2'>,stride:number):ArrayBuffer{
 if(transform==='identity')return input.buffer as ArrayBuffer;
 const output=new ArrayBuffer(input.byteLength),d=new DataView(output),bytes=new Uint8Array(output);
 const words=Math.floor(input.byteLength/4);
 for(let i=0;i<words;i++){
  let value=(input[i]|input[words+i]<<8|input[words*2+i]<<16|input[words*3+i]<<24)>>>0;
  if(transform==='xor')value=(value^(i>=stride?d.getUint32((i-stride)*4,true):0))>>>0;
  else if(transform==='delta')value=(value+(i>=stride?d.getUint32((i-stride)*4,true):0))>>>0;
  d.setUint32(i*4,value,true);
 }
 bytes.set(input.subarray(words*4),words*4);
 return output;
}

/** Bounded stream decompression prevents a forged compressed input from growing
 * beyond the declared output allocation. WebCrypto verifies the original bytes
 * after inverse prediction; the gzip checksum alone covers only packed bytes. */
export async function decodeLibertyCompactAsset(input:ArrayBuffer,options:LibertyCompactOptions={}):Promise<ArrayBuffer>{
 const maxStoredBytes=limit(options.maxStoredBytes),maxDecodedBytes=limit(options.maxDecodedBytes);
 if(input.byteLength>maxStoredBytes)throw Error('Liberty compact asset exceeds stored byte budget');
 const header=readLibertyCompactHeader(input);
 if(options.compact&&!validLibertyCompactMetadata(options.compact))throw Error('Invalid Liberty compact metadata');
 if(!header){
  if(options.compact)throw Error('Missing Liberty compact envelope');
  if(input.byteLength>maxDecodedBytes)throw Error('Liberty asset exceeds decoded byte budget');
  return input;
 }
 if(header.decodedBytes>maxDecodedBytes)throw Error('Liberty compact asset exceeds decoded byte budget');
 if(header.packedBytes>maxDecodedBytes)throw Error('Liberty compact asset exceeds packed byte budget');
 if(options.compact&&(options.compact.decodedBytes!==header.decodedBytes||options.compact.decodedSha256!==header.decodedSha256))throw Error('Liberty compact metadata mismatch');
 if(typeof DecompressionStream==='undefined')throw Error('Liberty compact assets require gzip DecompressionStream support');
 const packed=new Uint8Array(header.packedBytes),payload=new Uint8Array(input,HEADER_BYTES);
 const stream=new ReadableStream<BufferSource>({start(controller){controller.enqueue(payload);controller.close();}});
 const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader();
 let offset=0;
 try{
  for(;;){
   const{done,value}=await reader.read();if(done)break;
   if(value.byteLength>packed.byteLength-offset)throw Error('Liberty compact decoded byte count overflow');
   packed.set(value,offset);offset+=value.byteLength;
  }
 }catch(error){await reader.cancel().catch(()=>{});throw error;}
 finally{reader.releaseLock();}
 if(offset!==packed.byteLength)throw Error('Liberty compact decoded byte count mismatch');
 const output=header.transform==='navigation-v2'?decodeLibertyCompactNavigation(packed,header.decodedBytes):restoreWords(packed,header.transform,header.stride);
 const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',output)));
 if(digest!==header.decodedSha256)throw Error('Liberty compact decoded fingerprint mismatch');
 if(header.transform==='navigation-v2')options.onVerifiedNavigationPacked?.(packed,header);
 return output;
}

/** Read fetched bytes with actual transfer and allocation limits, then decode.
 * Content-Length can describe an additional HTTP encoding, so only the stored
 * bytes returned by fetch are compared with manifest.bytes. */
export async function readLibertyCompactResponse(response:Response,options:LibertyCompactResponseOptions={}):Promise<ArrayBuffer>{
 if(!response.ok)throw Error(`Liberty asset HTTP ${response.status}`);
 const maxStoredBytes=limit(options.maxStoredBytes),expected=options.expectedStoredBytes;
 if(expected!==undefined&&(!Number.isSafeInteger(expected)||expected<=0||expected>maxStoredBytes))throw Error('Invalid Liberty stored byte count');
 const declared=Number(response.headers.get('content-length'));
 if(!response.headers.get('content-encoding')&&Number.isFinite(declared)&&declared>maxStoredBytes)throw Error('Liberty asset exceeds stored byte budget');
 const reader=response.body?.getReader();
 if(!reader){
  const bytes=await response.arrayBuffer();
  if(expected!==undefined&&bytes.byteLength!==expected)throw Error('Liberty stored byte count mismatch');
  return decodeLibertyCompactAsset(bytes,options);
 }
 const chunks:Uint8Array[]=[],fixed=expected===undefined?null:new Uint8Array(expected);
 let length=0;
 try{
  for(;;){
   const{done,value}=await reader.read();if(done)break;
   if(value.byteLength>maxStoredBytes-length||fixed&&value.byteLength>fixed.byteLength-length)throw Error('Liberty asset exceeds stored byte budget');
   if(fixed)fixed.set(value,length);else chunks.push(value);
   length+=value.byteLength;
  }
 }catch(error){await reader.cancel().catch(()=>{});throw error;}
 finally{reader.releaseLock();}
 if(expected!==undefined&&length!==expected)throw Error('Liberty stored byte count mismatch');
 const bytes=fixed??new Uint8Array(length);
 if(!fixed){let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}}
 return decodeLibertyCompactAsset(bytes.buffer,options);
}
