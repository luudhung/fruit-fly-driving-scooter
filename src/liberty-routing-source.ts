import{readLibertyCompactResponse,type LibertyCompactResponseOptions}from'./liberty-compact-assets.ts';
import{decodeLibertyPackedRouting}from'../worker/liberty-packed-routing.mjs';
import{buildLibertyRoutingTables,type LibertyRoutingTables}from'../worker/liberty-routing-tables.mjs';
import{unpackLibertyGraph,libertyGraphFromSurfaces}from'../worker/liberty-world.mjs';
type Options=Parameters<typeof buildLibertyRoutingTables>[1];
/** Keep the verified canonical JSON allocation out of the table builder's
 * lifetime. Only the small packed columns escape when that codec is available. */
type Transport={packed:Uint8Array;decodedBytes:number;fingerprint:string;bytes:null}|{packed:null;decodedBytes:0;fingerprint:'';bytes:ArrayBuffer};
async function transport(response:Response,options:LibertyCompactResponseOptions):Promise<Transport>{
 let packed:Uint8Array|null=null,decodedBytes=0,fingerprint='';
 const bytes=await readLibertyCompactResponse(response,{...options,onVerifiedNavigationPacked:(value,header)=>{packed=value;decodedBytes=header.decodedBytes;fingerprint=header.decodedSha256;}});
 const verified=packed as Uint8Array|null;
 return verified?{packed:verified,decodedBytes,fingerprint,bytes:null}:{packed:null,decodedBytes:0,fingerprint:'',bytes};
}
export async function readLibertyRoutingSource(response:Response,options:Options={},limits:LibertyCompactResponseOptions&{expectedFingerprint?:string;onStage?:(stage:string)=>void}={}):Promise<{tables:LibertyRoutingTables;fingerprint:string;format:'packed-columns'|'json'}>{
 const expected=limits.expectedFingerprint;if(expected!==undefined&&!/^[a-f0-9]{64}$/.test(expected))throw Error('Invalid expected routing fingerprint');
 limits.onStage?.('navigation decompression and fingerprint');const input=await transport(response,{maxStoredBytes:24*1024*1024,maxDecodedBytes:24*1024*1024,...limits});limits.onStage?.('navigation table construction');
 if(input.packed&&expected&&input.fingerprint!==expected)throw Error('Source routing fingerprint mismatch');
 if(input.packed)return{tables:decodeLibertyPackedRouting(input.packed,input.decodedBytes,options),fingerprint:input.fingerprint,format:'packed-columns'};
 const bytes=input.bytes!;const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');if(expected&&fingerprint!==expected)throw Error('Source routing fingerprint mismatch');let source=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 if(source?.triangles)source=libertyGraphFromSurfaces(source);else if(source?.format==='liberty-navigation-packed-v1')source=unpackLibertyGraph(source);
 return{tables:buildLibertyRoutingTables(source,options),fingerprint,format:'json'};
}
