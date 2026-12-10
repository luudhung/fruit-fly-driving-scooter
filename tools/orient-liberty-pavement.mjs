import fs from'node:fs/promises';import path from'node:path';import{fileURLToPath}from'node:url';
/** Permanent ground is rendered from above and must support downward rays. */
export function orientLibertyPavement(buffer){
 const n=buffer.readUInt32LE(8),count=buffer.readUInt32LE(12),p=new Float32Array(buffer.buffer,buffer.byteOffset+20,n*3),ix=new Uint32Array(buffer.buffer,buffer.byteOffset+20+n*12,count);let flipped=0;
 for(let i=0;i<count;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3,y=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);if(y<0){const swap=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=swap;flipped++;}}
 return flipped;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){for(const name of['roads','greenery']){const file=path.join(process.argv[2],name+'.bin'),raw=await fs.readFile(file),flipped=orientLibertyPavement(raw);await fs.writeFile(file,raw);console.log(JSON.stringify({name,flipped}));}}
