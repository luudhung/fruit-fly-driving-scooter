#!/usr/bin/env python3
"""Reassemble cached far tiles without reading/exporting the source again."""
import argparse,importlib.util,json,struct,subprocess
from pathlib import Path
import numpy as np
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
p=argparse.ArgumentParser();p.add_argument('directory');p.add_argument('exterior');p.add_argument('log');args=p.parse_args();root=Path(args.directory);allowed={t['id'] for t in json.loads((Path(args.exterior)/'manifest.json').read_text())['tiles']};records=[json.loads(l) for l in Path(args.log).read_text().splitlines() if '"stage": "scenic-tile"'in l];selected=next(json.loads(l) for l in Path(args.log).read_text().splitlines() if '"stage": "scenic-selected"'in l);final=m.GLB('');tiles=0
for file in sorted((root/'tiles').glob('*.compact.glb')):
 tile=file.name.removesuffix('.compact.glb')
 if tile not in allowed:continue
 raw=file.read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);binary=raw[28+length:]
 def read(index,size,dtype='<f4'):
  a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']];return np.frombuffer(binary,dtype=dtype,count=a['count']*size,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,size)
 primitives=[]
 for primitive in doc['meshes'][0]['primitives']:
  if not doc['accessors'][primitive['indices']]['count']:continue
  a=primitive['attributes'];material=doc['materials'][primitive['material']];page=int(material['name'].rsplit('-',1)[1]);texture={'url':f'textures/scenic-atlas-{page}.webp','alpha':True};primitives.append(final.primitive(read(a['POSITION'],3),uv=read(a['TEXCOORD_0'],2),colors=read(a['COLOR_0'],3),indices=read(primitive['indices'],1,'<u4').reshape(-1,3),material={'name':f'scenic-atlas-{page}','color':[1,1,1,1],'texture':texture,'atlas':True}))
 if primitives:final.add_mesh('tile:'+tile,primitives);tiles+=1
final.write(root/'overview.unpacked.glb');node='/Users/hansdrexluu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node';subprocess.run([node,'work/liberty-node/node_modules/gltfpack/cli.js','-i',str(root/'overview.unpacked.glb'),'-o',str(root/'overview.glb'),'-cc','-kn','-ke','-kv','-vc','16','-vpf','-vtf','-tr'],check=True,capture_output=True)
report={'method':'actual source buildings and facades; no box replacements','tiles':tiles,'objects':selected['objects'],'sourceTriangles':sum(r['sourceTriangles'] for r in records),'triangles':final.triangles,'atlasPages':selected['atlasPages'],'textureCells':selected['textures'],'atlasCell':32,'maxGeometryErrorMetres':1,'minimumTargetTrianglesPerPrimitive':48,'bytes':(root/'overview.glb').stat().st_size,'tileReports':records};(root/'scenic-report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='tileReports'}))
