#!/usr/bin/env python3
"""Retain solid skyline proxies and terrain; procedural roads replace nav LOD.
The original coarse geometry is an explicit input, not edited in place.
"""
import argparse,importlib.util,json,struct,shutil
from pathlib import Path
import numpy as np
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
p=argparse.ArgumentParser();p.add_argument('proxy');p.add_argument('export');args=p.parse_args();source=Path(args.proxy);root=Path(args.export);raw=(source/'overview.glb').read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);data=raw[28+length:];manifest=json.loads((root/'manifest.json').read_text());ids={t['id'] for t in manifest['tiles'] if t['triangles']};out=m.GLB('');removed=0

def attribute(index,size):
 a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']];return np.frombuffer(data,dtype='<f4',count=a['count']*size,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,size).copy()

texture={'url':'textures/overview-facades.webp','alpha':False}
for node in doc['nodes']:
 if 'mesh' not in node or node['name'].removeprefix('tile:') not in ids:continue
 primitives=[]
 for primitive in doc['meshes'][node['mesh']]['primitives']:
  a=primitive['attributes'];positions=attribute(a['POSITION'],3).reshape(-1,3,3);colors=attribute(a['COLOR_0'],3).reshape(-1,3,3);uv=attribute(a['TEXCOORD_0'],2).reshape(-1,3,2)
  # Roads/walkways have dedicated original-source geometry now. Lower the
  # coarse terrain by 0.55 m so its rounded raster cannot cover exact grass.
  road=np.all(np.max(np.abs(colors-np.array([.095,.105,.11])),axis=2)<1e-5,axis=1);walk=np.all(np.max(np.abs(colors-np.array([.25,.26,.245])),axis=2)<1e-5,axis=1);keep=~(road|walk);removed+=int((~keep).sum())
  positions=positions[keep];colors=colors[keep];uv=uv[keep]
  terrain=np.all(np.max(np.abs(colors-np.array([.12,.15,.095])),axis=2)<1e-5,axis=1);positions[terrain,:,1]-=.55
  if len(positions):primitives.append(out.primitive(positions.reshape(-1,3),uv=uv.reshape(-1,2),colors=colors.reshape(-1,3),material={'name':'overview','color':[1,1,1,1],'texture':texture}))
 out.add_mesh(node['name'],primitives)
(root/'textures').mkdir(exist_ok=True);shutil.copy2(source/'textures/overview-facades.webp',root/'textures/overview-facades.webp');target=root/'overview.unpacked.glb';out.write(target)
(root/'exterior-overview-report.json').write_text(json.dumps({'triangles':out.triangles,'removedRedundantFloorTriangles':removed,'bytes':target.stat().st_size},indent=2));print(json.dumps({'triangles':out.triangles,'removedFloors':removed}))
