import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';import * as THREE from 'three';
import {simplifyScenic,readGLB} from '../tools/simplify-liberty-scenic.mjs';
test('distant source geometry keeps an L-shaped building, roof height and facade atlas instead of a box',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'liberty-scenic-'));try{
  const input=path.join(dir,'source.glb'),output=path.join(dir,'far.glb');
  execFileSync('python3',['-c',`
import importlib.util,numpy as np,sys
s=importlib.util.spec_from_file_location('source','tools/rebuild-liberty-overview.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
source=np.concatenate([m.box_mesh([0,0,0],[10,15,3]),m.box_mesh([0,0,3],[3,15,10])]).reshape(-1,3,3);p=[]
def sub(a,b,c,n):
 if not n:p.extend([a,b,c]);return
 ab=(a+b)/2;bc=(b+c)/2;ca=(c+a)/2
 for tri in [(a,ab,ca),(ab,b,bc),(ca,bc,c),(ab,bc,ca)]:sub(*tri,n-1)
for a,b,c in source:sub(a,b,c,2)
p=np.asarray(p);g=m.module.GLB('');g.json['asset']['extras']={'tile':'test'};uv=p[:,[0,1]]/4;colors=np.tile([.01,.02,.03],(len(p),1));g.add_mesh('L-building',[g.primitive(p,uv=uv,colors=colors)]);g.write(sys.argv[1])
`,input]);
  const report=await simplifyScenic(input,output);assert.ok(report.triangles<report.sourceTriangles);assert.ok(report.triangles>=48);
  const {doc,binary}=readGLB(await fs.readFile(output)),primitive=doc.meshes[0].primitives[0];
  const attribute=(index,size,ctor=Float32Array)=>{const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];return new ctor(binary.buffer,binary.byteOffset+v.byteOffset,a.count*size);};
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(attribute(primitive.attributes.POSITION,3),3));geometry.setIndex(new THREE.BufferAttribute(attribute(primitive.indices,1,Uint32Array),1));
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.updateMatrixWorld();const ray=new THREE.Raycaster(new THREE.Vector3(8,100,8),new THREE.Vector3(0,-1,0));assert.equal(ray.intersectObject(mesh).length,0,'the missing L corner is not filled by a bounding box');ray.set(new THREE.Vector3(1,100,8),new THREE.Vector3(0,-1,0));assert.ok(Math.abs(ray.intersectObject(mesh)[0].point.y-15)<1e-6);
  const color=attribute(primitive.attributes.COLOR_0,3);assert.ok(color.every((v,i)=>Math.abs(v-[.01,.02,.03][i%3])<1e-6));assert.ok(primitive.attributes.TEXCOORD_0!==undefined);geometry.dispose();mesh.material.dispose();
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
