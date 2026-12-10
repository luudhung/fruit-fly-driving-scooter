#!/usr/bin/env python3
"""Add only source-rasterized terrain below the new real facade LOD.
No previous building/bridge/tree boxes are copied into the new overview.
"""
import argparse,json,struct,subprocess
from pathlib import Path
import numpy as np

def main():
 p=argparse.ArgumentParser();p.add_argument('scenic');p.add_argument('terrain');p.add_argument('exterior');a=p.parse_args();root=Path(a.scenic);raw=(root/'overview.unpacked.glb').read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);data=bytearray(raw[28+length:]);source=(Path(a.terrain)/'overview.glb').read_bytes();n=struct.unpack_from('<I',source,12)[0];old=json.loads(source[20:20+n]);binary=source[28+n:];ids={t['id'] for t in json.loads((Path(a.exterior)/'manifest.json').read_text())['tiles']};added=0;material=len(doc['materials']);doc['materials'].append({'name':'scenic-source-terrain','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'roughnessFactor':1,'metallicFactor':0}})
 def read(index,size):
  acc=old['accessors'][index];v=old['bufferViews'][acc['bufferView']];return np.frombuffer(binary,dtype='<f4',count=acc['count']*size,offset=v.get('byteOffset',0)+acc.get('byteOffset',0)).reshape(-1,size)
 def add(array):
  array=np.ascontiguousarray(array,dtype='<f4');data.extend(b'\0'*((-len(data))%4));view=len(doc['bufferViews']);doc['bufferViews'].append({'buffer':0,'byteOffset':len(data),'byteLength':array.nbytes,'target':34962});data.extend(array.tobytes());index=len(doc['accessors']);doc['accessors'].append({'bufferView':view,'componentType':5126,'count':len(array),'type':'VEC3','min':array.min(0).tolist(),'max':array.max(0).tolist()});return index
 for node in old['nodes']:
  if 'mesh' not in node or node['name'].removeprefix('tile:') not in ids:continue
  primitives=[]
  for primitive in old['meshes'][node['mesh']]['primitives']:
   attrs=primitive['attributes'];colors=read(attrs['COLOR_0'],3).reshape(-1,3,3);keep=np.all(np.max(np.abs(colors-np.array([.12,.15,.095])),axis=2)<1e-5,axis=1)
   if not keep.any():continue
   points=read(attrs['POSITION'],3).reshape(-1,3,3)[keep].copy();points[:,:,1]-=.55;count=int(keep.sum());added+=count;primitives.append({'mode':4,'material':material,'attributes':{'POSITION':add(points.reshape(-1,3)),'NORMAL':add(np.tile([0,1,0],(count*3,1))),'COLOR_0':add(colors[keep].reshape(-1,3))}})
  if primitives:
   mesh=len(doc['meshes']);doc['meshes'].append({'primitives':primitives});index=len(doc['nodes']);doc['nodes'].append({'name':node['name'],'mesh':mesh,'extras':{'libertyTileId':node['name'].removeprefix('tile:')}});doc['scenes'][0]['nodes'].append(index)
 doc['buffers'][0]['byteLength']=len(data);encoded=json.dumps(doc,separators=(',',':')).encode();encoded+=b' '*((-len(encoded))%4);data.extend(b'\0'*((-len(data))%4));target=root/'overview.with-terrain.glb'
 target.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(encoded)+len(data))+struct.pack('<I4s',len(encoded),b'JSON')+encoded+struct.pack('<I4s',len(data),b'BIN\0')+data)
 node='/Users/hansdrexluu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node';subprocess.run([node,'work/liberty-node/node_modules/gltfpack/cli.js','-i',str(target),'-o',str(root/'overview.glb'),'-cc','-kn','-ke','-kv','-vc','16','-vpf','-vtf','-tr'],check=True,capture_output=True)
 report=json.loads((root/'scenic-report.json').read_text());report['buildingTriangles']=report['triangles'];report['sourceTerrainTriangles']=added;report['triangles']+=added;report['bytes']=(root/'overview.glb').stat().st_size;(root/'scenic-report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='tileReports'}))

if __name__=='__main__':main()
