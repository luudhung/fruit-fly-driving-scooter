const MAGIC=0x4a4e434c,ESCAPE=-2147483648;
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const validMode=row=>row.length===3||Number.isInteger(row[3])&&row[3]>=1&&row[3]<=7;

function transformColumn(input,operation,stride){
 const count=input.length/4,out=Buffer.allocUnsafe(input.length);
 for(let i=0;i<count;i++){
  const current=input.readUInt32LE(i*4),previous=i>=stride?input.readUInt32LE((i-stride)*4):0;
  const value=operation==='xor'?(current^previous)>>>0:(current-previous)>>>0;
  out[i]=value&255;out[count+i]=value>>>8&255;out[count*2+i]=value>>>16&255;out[count*3+i]=value>>>24;
 }
 return out;
}

/** Null means the exact specialized layout is ineligible; the caller retains
 * the generic lossless codec. JSON must already be canonical, with nodes before
 * edges, so literal metadata and punctuation can be copied without rewriting. */
export function packLibertyCompactNavigation(input){
 if(input[0]!==123)return null;
 let source;const text=Buffer.from(input.buffer,input.byteOffset,input.byteLength).toString('utf8');try{source=JSON.parse(text);}catch{return null;}
 if(source?.format!=='liberty-navigation-packed-v2'||source.version!==1||!Array.isArray(source.nodes)||!source.nodes.length||!Array.isArray(source.edges)||JSON.stringify(source)!==text)return null;
 const keys=Object.keys(source);if(keys.indexOf('nodes')>=keys.indexOf('edges'))return null;
 const nodes=source.nodes.length,edges=source.edges.length;
 if(source.nodes.some(row=>!Array.isArray(row)||![3,4].includes(row.length)||!row.slice(0,3).every(finite)||!validMode(row)))return null;
 if(source.edges.some(row=>!Array.isArray(row)||![3,4].includes(row.length)||!row.slice(0,2).every(n=>Number.isInteger(n)&&n>=0&&n<nodes)||!Array.isArray(row[2])||row[2].length%3||!row[2].every(finite)||!validMode(row)))return null;
 const coordinates=nodes*3+source.edges.reduce((n,row)=>n+row[2].length,0);
 if(coordinates*4>64*1024*1024||nodes+edges*13>64*1024*1024)return null;
 const parts=['{','',''];let part=0;
 keys.forEach((key,i)=>{
  const field=(i?',':'')+JSON.stringify(key)+':';
  if(key==='nodes'){parts[0]+=field+'[';part=1;parts[1]=']';}
  else if(key==='edges'){parts[1]+=field+'[';part=2;parts[2]=']';}
  else parts[part]+=field+JSON.stringify(source[key]);
 });
 parts[2]+='}';
 const [prefix,between,suffix]=parts.map(s=>Buffer.from(s));
 const nodeModes=Buffer.alloc(nodes),edgeModes=Buffer.alloc(edges),from=Buffer.alloc(edges*4),to=Buffer.alloc(edges*4),via=Buffer.alloc(edges*4),values=Buffer.alloc(coordinates*4),escapes=[];
 let offset=0;
 const number=value=>{
  const integer=Math.round(value*1000);
  if(integer>ESCAPE&&integer<=2147483647&&Number.isInteger(integer)&&Object.is(integer/1000,value))values.writeInt32LE(integer,offset);
  else{const token=Buffer.from(String(value));if(!token.length||token.length>255)throw Error('Invalid compact navigation numeric token');values.writeInt32LE(ESCAPE,offset);escapes.push(Buffer.from([token.length]),token);}
  offset+=4;
 };
 source.nodes.forEach((row,i)=>{row.slice(0,3).forEach(number);nodeModes[i]=row.length===4?row[3]:0;});
 source.edges.forEach((row,i)=>{from.writeUInt32LE(row[0],i*4);to.writeUInt32LE(row[1],i*4);via.writeUInt32LE(row[2].length,i*4);row[2].forEach(number);edgeModes[i]=row.length===4?row[3]:0;});
 const escaped=Buffer.concat(escapes),header=Buffer.alloc(40);
 [MAGIC,1,nodes,edges,coordinates,prefix.length,between.length,suffix.length,escaped.length,0].forEach((value,i)=>header.writeUInt32LE(value,i*4));
 return Buffer.concat([header,prefix,between,suffix,nodeModes,edgeModes,transformColumn(from,'delta',1),transformColumn(to,'delta',1),transformColumn(via,'delta',1),transformColumn(values,'xor',3),escaped]);
}

/** Independent Node reconstruction uses JSON.stringify on graph rows instead of
 * the runtime's byte writer. Exceptional values are parsed from saved tokens. */
export function unpackLibertyCompactNavigation(packed,decodedBytes){
 if(packed.length<40||packed.readUInt32LE(0)!==MAGIC||packed.readUInt32LE(4)!==1||packed.readUInt32LE(36)!==0)throw Error('Invalid Liberty compact navigation layout');
 const nodes=packed.readUInt32LE(8),edges=packed.readUInt32LE(12),coordinates=packed.readUInt32LE(16),prefixBytes=packed.readUInt32LE(20),betweenBytes=packed.readUInt32LE(24),suffixBytes=packed.readUInt32LE(28),escapeBytes=packed.readUInt32LE(32);
 if(!nodes||coordinates<nodes*3||nodes*8+edges*9>decodedBytes||!prefixBytes||!betweenBytes||!suffixBytes||40+prefixBytes+betweenBytes+suffixBytes+nodes+edges+edges*12+coordinates*4+escapeBytes!==packed.length)throw Error('Invalid Liberty compact navigation layout');
 let offset=40;
 const take=size=>{const result=packed.subarray(offset,offset+size);offset+=size;return result;};
 const prefix=take(prefixBytes),between=take(betweenBytes),suffix=take(suffixBytes),nodeModes=take(nodes),edgeModes=take(edges);
 const column=(count,operation,stride)=>{
  const input=take(count*4),output=Buffer.allocUnsafe(count*4);
  for(let i=0;i<count;i++){
   let value=(input[i]|input[count+i]<<8|input[count*2+i]<<16|input[count*3+i]<<24)>>>0;
   if(i>=stride){const previous=output.readUInt32LE((i-stride)*4);value=operation==='xor'?(value^previous)>>>0:(value+previous)>>>0;}
   output.writeUInt32LE(value,i*4);
  }
  return output;
 };
 const from=column(edges,'delta',1),to=column(edges,'delta',1),via=column(edges,'delta',1),values=column(coordinates,'xor',3),escapes=take(escapeBytes);
 let coordinate=0,escape=0;
 const number=()=>{
  if(coordinate>=coordinates)throw Error('Invalid Liberty compact navigation coordinate count');
  const value=values.readInt32LE(coordinate++*4);if(value!==ESCAPE)return value/1000;
  if(escape>=escapes.length)throw Error('Invalid Liberty compact navigation escapes');
  const length=escapes[escape++];if(!length||length>escapes.length-escape)throw Error('Invalid Liberty compact navigation escapes');
  const token=escapes.subarray(escape,escape+length).toString('utf8');escape+=length;
  if(!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(token)||!Number.isFinite(Number(token)))throw Error('Invalid Liberty compact navigation numeric token');
  return Number(token);
 };
 const withMode=(row,mode)=>{if(mode>7)throw Error('Invalid Liberty compact navigation mode');if(mode)row.push(mode);return row;};
 const nodeRows=Array.from({length:nodes},(_,i)=>withMode([number(),number(),number()],nodeModes[i]));
 const edgeRows=Array.from({length:edges},(_,i)=>{
  const a=from.readUInt32LE(i*4),b=to.readUInt32LE(i*4),count=via.readUInt32LE(i*4);
  if(a>=nodes||b>=nodes||count%3||count>coordinates-coordinate)throw Error('Invalid Liberty compact navigation edge');
  return withMode([a,b,Array.from({length:count},number)],edgeModes[i]);
 });
 if(coordinate!==coordinates||escape!==escapes.length)throw Error('Invalid Liberty compact navigation output size');
 const result=Buffer.concat([prefix,Buffer.from(JSON.stringify(nodeRows).slice(1,-1)),between,Buffer.from(JSON.stringify(edgeRows).slice(1,-1)),suffix]);
 if(result.length!==decodedBytes)throw Error('Liberty compact navigation output size mismatch');
 return result;
}
