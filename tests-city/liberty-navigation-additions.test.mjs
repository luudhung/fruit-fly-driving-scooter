import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const script=path.resolve('tools/apply-liberty-navigation-additions.py');
const triangle={a:[0,0,0],b:[4,0,0],c:[0,0,4],kind:'walk',name:'pedbridge',material:'tf_bridge'};
async function fixture(){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-additions-'));
 await fs.mkdir(path.join(root,'tiles'));await fs.mkdir(path.join(root,'navigation-additions'));
 const source={coordinateSystem:'y-up',units:'metres',triangles:[triangle],facilities:[{id:'house',bounds:{min:[0,0,4],max:[4,8,8]}}]},tile={coordinateSystem:'y-up',units:'metres',triangles:[triangle]};
 await fs.writeFile(path.join(root,'navigation-surfaces.json'),JSON.stringify(source));
 await fs.writeFile(path.join(root,'tiles/0_0.nav.json'),JSON.stringify(tile));
 await fs.writeFile(path.join(root,'manifest.json'),JSON.stringify({tiles:[{id:'0_0',url:'tiles/0_0.glb',navigation:{url:'tiles/0_0.nav.json',triangles:1}}],stats:{navigationTriangles:1}}));
 await fs.writeFile(path.join(root,'navigation-additions/0_0.nav.json'),JSON.stringify(tile));
 await fs.writeFile(path.join(root,'navigation-additions/report.json'),JSON.stringify({additionalTriangles:1,tiles:1,renderAssetsChanged:false,surfaces:[{tile:'0_0',kind:'walk',triangles:1}]}));
 await fs.writeFile(path.join(root,'tiles/0_0.glb'),'render must stay intact');
 return root;
}
const apply=root=>JSON.parse(execFileSync('python3',[script,root],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
test('staged source surfaces apply once with exact original backups, preserved facilities and no render mutations',async()=>{
 const root=await fixture();try{
  const original=await fs.readFile(path.join(root,'navigation-surfaces.json'));
  assert.equal(apply(root).state,'applied');
  const source=JSON.parse(await fs.readFile(path.join(root,'navigation-surfaces.json'))),manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json')));
  assert.equal(source.triangles.length,2);assert.equal(source.facilities[0].id,'house');assert.equal(manifest.stats.navigationTriangles,2);assert.equal(manifest.tiles[0].navigation.triangles,2);
  assert.deepEqual(await fs.readFile(path.join(root,'navigation-additions-backup/navigation-surfaces.json')),original);
  assert.equal(await fs.readFile(path.join(root,'tiles/0_0.glb'),'utf8'),'render must stay intact');
  assert.throws(()=>apply(root),/refusing duplicates/);assert.equal(JSON.parse(await fs.readFile(path.join(root,'navigation-surfaces.json'))).triangles.length,2);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('mismatched staged totals, escaped paths and interrupted journals fail before mutation',async()=>{
 for(const broken of ['totals','path','journal','invalid-triangle']){
  const root=await fixture();try{
   if(broken==='totals')await fs.writeFile(path.join(root,'navigation-additions/report.json'),JSON.stringify({additionalTriangles:2,tiles:1,renderAssetsChanged:false,surfaces:[{tile:'0_0',kind:'walk',triangles:1}]}));
   if(broken==='path'){const file=path.join(root,'manifest.json'),manifest=JSON.parse(await fs.readFile(file));manifest.tiles[0].navigation.url='../escape.json';await fs.writeFile(file,JSON.stringify(manifest));}
   if(broken==='journal')await fs.mkdir(path.join(root,'navigation-additions-backup'));
   if(broken==='invalid-triangle')await fs.writeFile(path.join(root,'navigation-additions/0_0.nav.json'),JSON.stringify({coordinateSystem:'y-up',triangles:[{...triangle,a:[0,null,0]}]}));
   const original=await fs.readFile(path.join(root,'navigation-surfaces.json'));
   assert.throws(()=>apply(root));assert.deepEqual(await fs.readFile(path.join(root,'navigation-surfaces.json')),original);
  }finally{await fs.rm(root,{recursive:true,force:true});}
 }
});
