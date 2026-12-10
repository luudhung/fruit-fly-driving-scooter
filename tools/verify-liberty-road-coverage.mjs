#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {roadCoverageProbe} from './liberty-road-coverage.mjs';
const directory=process.argv[2];
if(!directory)throw Error('Usage: node tools/verify-liberty-road-coverage.mjs <export-directory>');
const raw=await fs.readFile(path.join(directory,'roads.bin')),vertices=raw.readUInt32LE(8),count=raw.readUInt32LE(12);
const positions=new Float32Array(raw.buffer,raw.byteOffset+20,vertices*3),indices=new Uint32Array(raw.buffer,raw.byteOffset+20+vertices*12,count);
const coverage=roadCoverageProbe(positions,indices),tiles=[];let sourceTriangles=0,missingTriangles=0;
for(const file of (await fs.readdir(path.join(directory,'road-surfaces'))).filter(n=>n.endsWith('.json')).sort()){
 const source=JSON.parse(await fs.readFile(path.join(directory,'road-surfaces',file),'utf8'));let missing=0;
 for(const triangle of source.triangles){sourceTriangles++;if(coverage.missing(triangle)){missing++;missingTriangles++;}}
 if(missing)tiles.push({tile:file,missing});
}
console.log(JSON.stringify({sourceTriangles,missingTriangles,...coverage.stats(),tiles},null,2));coverage.dispose();
if(missingTriangles)process.exitCode=1;
