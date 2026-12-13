/** Exact byte reconstruction of canonical packed-v2 navigation JSON. Common
 * coordinates use reversible millimetre integers; exceptional numeric tokens
 * remain literal bytes. No graph, ID, precision or JSON property order changes. */
export function decodeLibertyCompactNavigation(packed:Uint8Array,decodedBytes:number):ArrayBuffer{
 const fail=()=>{throw Error('Invalid Liberty compact navigation layout');};
 if(packed.byteLength<40||!Number.isSafeInteger(decodedBytes)||decodedBytes<=0)fail();
 const h=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
 if(h.getUint32(0,true)!==0x4a4e434c||h.getUint32(4,true)!==1||h.getUint32(36,true)!==0)fail();
 const nodes=h.getUint32(8,true),edges=h.getUint32(12,true),coordinates=h.getUint32(16,true);
 const prefixBytes=h.getUint32(20,true),betweenBytes=h.getUint32(24,true),suffixBytes=h.getUint32(28,true),escapeBytes=h.getUint32(32,true);
 if(!nodes||coordinates<nodes*3||nodes*8+edges*9>decodedBytes||!prefixBytes||!betweenBytes||!suffixBytes
  ||40+prefixBytes+betweenBytes+suffixBytes+nodes+edges+edges*12+coordinates*4+escapeBytes!==packed.byteLength)fail();
 let at=40;
 const take=(count:number)=>{const part=packed.subarray(at,at+count);at+=count;return part;};
 const prefix=take(prefixBytes),between=take(betweenBytes),suffix=take(suffixBytes),nodeModes=take(nodes),edgeModes=take(edges);
 const column=(count:number,operation:'xor'|'delta',stride:number)=>{
  const input=take(count*4),output=new ArrayBuffer(count*4),d=new DataView(output);
  for(let i=0;i<count;i++){
   let value=(input[i]|input[count+i]<<8|input[count*2+i]<<16|input[count*3+i]<<24)>>>0;
   if(i>=stride){const previous=d.getUint32((i-stride)*4,true);value=operation==='xor'?(value^previous)>>>0:(value+previous)>>>0;}
   d.setUint32(i*4,value,true);
  }
  return d;
 };
 const from=column(edges,'delta',1),to=column(edges,'delta',1),via=column(edges,'delta',1),values=column(coordinates,'xor',3),escapes=take(escapeBytes);
 const output=new Uint8Array(decodedBytes);let offset=0,coordinate=0,escape=0;
 const byte=(value:number)=>{if(offset>=output.length)throw Error('Liberty compact navigation output overflow');output[offset++]=value;};
 const append=(value:Uint8Array)=>{if(value.byteLength>output.length-offset)throw Error('Liberty compact navigation output overflow');output.set(value,offset);offset+=value.byteLength;};
 const integer=(value:number)=>{
  const start=offset;
  do{byte(48+value%10);value=Math.floor(value/10);}while(value);
  for(let a=start,b=offset-1;a<b;a++,b--){const n=output[a];output[a]=output[b];output[b]=n;}
 };
 const number=()=>{
  if(coordinate>=coordinates)fail();
  let value=values.getInt32(coordinate++*4,true);
  if(value===-2147483648){
   if(escape>=escapes.length)fail();
   const length=escapes[escape++];if(!length||length>escapes.length-escape)fail();
   const token=escapes.subarray(escape,escape+length),text=new TextDecoder('utf-8',{fatal:true}).decode(token);
   if(!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text)||!Number.isFinite(Number(text)))throw Error('Invalid Liberty compact navigation numeric token');
   append(token);escape+=length;return;
  }
  if(value<0){byte(45);value=-value;}
  integer(Math.floor(value/1000));const fraction=value%1000;
  if(fraction){byte(46);byte(48+Math.floor(fraction/100));if(fraction%100){byte(48+Math.floor(fraction/10)%10);if(fraction%10)byte(48+fraction%10);}}
 };
 const mode=(value:number)=>{if(value>7)fail();if(value){byte(44);byte(48+value);}};
 append(prefix);
 for(let i=0;i<nodes;i++){
  if(i)byte(44);byte(91);number();byte(44);number();byte(44);number();mode(nodeModes[i]);byte(93);
 }
 append(between);
 for(let i=0;i<edges;i++){
  const a=from.getUint32(i*4,true),b=to.getUint32(i*4,true),count=via.getUint32(i*4,true);
  if(a>=nodes||b>=nodes||count%3||count>coordinates-coordinate)fail();
  if(i)byte(44);byte(91);integer(a);byte(44);integer(b);byte(44);byte(91);
  for(let j=0;j<count;j++){if(j)byte(44);number();}
  byte(93);mode(edgeModes[i]);byte(93);
 }
 append(suffix);
 if(coordinate!==coordinates||escape!==escapes.length||offset!==output.length)throw Error('Liberty compact navigation output size mismatch');
 return output.buffer;
}
