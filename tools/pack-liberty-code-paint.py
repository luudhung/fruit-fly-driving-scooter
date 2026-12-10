#!/usr/bin/env python3
"""Compact paint per neighborhood with a 1.5 cm native geometry error limit.
Uses mmap so the full uncompressed paint export need not be copied into RAM.
"""
import argparse,importlib.util,json,mmap,struct,subprocess
from pathlib import Path
import numpy as np
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def arrays(doc,binary,index):
 a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']];size={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];dtype=np.dtype({5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]);stride=v.get('byteStride',size*dtype.itemsize);offset=v.get('byteOffset',0)+a.get('byteOffset',0)
 data=np.ndarray((a['count'],size),dtype=dtype,buffer=binary,offset=offset,strides=(stride,dtype.itemsize))
 if a.get('normalized'):return data.astype(np.float32)/(255 if a['componentType']==5121 else 65535)
 return data

def main():
 p=argparse.ArgumentParser();p.add_argument('directory');a=p.parse_args();root=Path(a.directory);cache=root/'packed-tiles';cache.mkdir(exist_ok=True);file=(root/'code-paint.unpacked.glb').open('rb');raw=mmap.mmap(file.fileno(),0,access=mmap.ACCESS_READ);length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);binary=memoryview(raw)[28+length:];node='/Users/hansdrexluu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node';tool='work/liberty-node/node_modules/gltfpack/cli.js';final=m.GLB('');reports=[]
 for n in doc['nodes']:
  if 'mesh' not in n:continue
  name=n['name'];plain=cache/(name.replace(':','-')+'.source.glb');packed=cache/(name.replace(':','-')+'.glb')
  if not packed.exists():
   out=m.GLB('');primitives=[];extent=1
   for primitive in doc['meshes'][n['mesh']]['primitives']:
    at=primitive['attributes'];points=arrays(doc,binary,at['POSITION']);colors=arrays(doc,binary,at['COLOR_0']);extent=max(extent,float(np.ptp(points,axis=0).max()));primitives.append(out.primitive(points,colors=colors))
   out.add_mesh(name,primitives);out.write(plain);subprocess.run([node,tool,'-i',str(plain),'-o',str(packed),'-noq','-kn','-ke','-kv','-sp','-si','0.04','-se',str(min(.001,.015/extent))],check=True,capture_output=True);plain.unlink()
  data=packed.read_bytes();jl=struct.unpack_from('<I',data,12)[0];d=json.loads(data[20:20+jl]);b=data[28+jl:];primitives=[];count=0
  for primitive in d['meshes'][0]['primitives']:
   at=primitive['attributes'];positions=arrays(d,b,at['POSITION']).astype(np.float32);factor=np.array(d['materials'][primitive['material']]['pbrMetallicRoughness'].get('baseColorFactor',[1,1,1,1])[:3]);colors=(arrays(d,b,at['COLOR_0'])[:,:3] if 'COLOR_0'in at else np.ones_like(positions))*factor;indices=arrays(d,b,primitive['indices']).reshape(-1,3) if 'indices'in primitive else np.arange(len(positions),dtype=np.uint32).reshape(-1,3);count+=len(indices);primitives.append(final.primitive(positions,colors=colors,indices=indices))
  final.add_mesh(name,primitives);reports.append({'tile':name,'triangles':count});print(json.dumps({'tile':name,'triangles':count}),flush=True)
 final.write(root/'code-paint.compact.glb');subprocess.run([node,tool,'-i',str(root/'code-paint.compact.glb'),'-o',str(root/'code-paint.glb'),'-cc','-kn','-ke','-kv','-vpf','-tr'],check=True,capture_output=True);report=json.loads((root/'paint-report.json').read_text());report['sourcePaintTriangles']=report['triangles'];report['triangles']=final.triangles;report['maxGeometryErrorMetres']=.015;report['bytes']=(root/'code-paint.glb').stat().st_size;report['packedTiles']=reports;(root/'paint-report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['tiles','materials','packedTiles']}))

if __name__=='__main__':main()
