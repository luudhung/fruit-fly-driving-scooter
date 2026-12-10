#!/usr/bin/env python3
import argparse,importlib.util,json,struct,subprocess
from pathlib import Path
import numpy as np
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
p=argparse.ArgumentParser();p.add_argument('directory');a=p.parse_args();root=Path(a.directory);out=m.GLB('');tiles=0
for file in sorted((root/'tiles').glob('*.compact.glb')):
 raw=file.read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);binary=raw[28+length:]
 def read(index,size,dtype='<f4'):
  ac=doc['accessors'][index];v=doc['bufferViews'][ac['bufferView']];return np.frombuffer(binary,dtype=dtype,count=ac['count']*size,offset=v.get('byteOffset',0)+ac.get('byteOffset',0)).reshape(-1,size)
 primitives=[]
 for primitive in doc['meshes'][0]['primitives']:
  if not doc['accessors'][primitive['indices']]['count']:continue
  attrs=primitive['attributes'];page=primitive['material'];texture={'url':f'textures/scenic-complete-{page}.webp','alpha':True};primitives.append(out.primitive(read(attrs['POSITION'],3),uv=read(attrs['TEXCOORD_0'],2),colors=read(attrs['COLOR_0'],3),indices=read(primitive['indices'],1,'<u4').reshape(-1,3),material={'name':f'scenic-complete-{page}','color':[1,1,1,1],'texture':texture,'atlas':True}))
 if primitives:out.add_mesh('tile:'+file.name.removesuffix('.compact.glb'),primitives);tiles+=1
out.write(root/'overview.unpacked.glb');node='/Users/hansdrexluu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node';subprocess.run([node,'work/liberty-node/node_modules/gltfpack/cli.js','-i',str(root/'overview.unpacked.glb'),'-o',str(root/'overview.glb'),'-cc','-kn','-ke','-kv','-vc','16','-vpf','-vtf','-tr'],check=True,capture_output=True,timeout=90);report=json.loads((root/'complete-report.json').read_text());report.update({'tiles':tiles,'triangles':out.triangles,'bytes':(root/'overview.glb').stat().st_size});(root/'scenic-report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='records'}))
