#!/usr/bin/env python3
"""Add one shared repeating window tile to the solid distant building shells.

Horizontal terrain/roof vertices sample the white texel. Coarse buildings keep
actual material tints and receive inexpensive window rhythms at street scale.
"""
import argparse,json,struct
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw


def style(directory):
 root=Path(directory);file=root/'overview.glb';raw=file.read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);data=bytearray(raw[28+length:]);(root/'textures').mkdir(exist_ok=True)
 texture=Image.new('RGB',(64,64),(255,255,255));draw=ImageDraw.Draw(texture)
 draw.rectangle([10,7,53,55],fill=(112,135,149));draw.rectangle([13,10,49,51],fill=(85,112,129));draw.line([10,32,53,32],fill=(202,211,214),width=2);draw.line([32,7,32,55],fill=(198,207,209),width=2);draw.rectangle([8,56,55,59],fill=(218,219,214));texture.save(root/'textures/overview-facades.webp',quality=88)
 def attribute(index):
  a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']];assert a['componentType']==5126 and a['type']=='VEC3'
  return np.frombuffer(data,dtype='<f4',count=a['count']*3,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3).copy()
 for mesh in doc['meshes']:
  for primitive in mesh['primitives']:
   p=attribute(primitive['attributes']['POSITION']);n=attribute(primitive['attributes']['NORMAL']);color=attribute(primitive['attributes']['COLOR_0']);uv=np.zeros((len(p),2),dtype='<f4')
   vertical=np.abs(n[:,1])<.25;trees=(color[:,1]>color[:,0]*1.6)&(color[:,1]>color[:,2]*1.6);bridge=np.max(np.abs(color-np.array([.18,.19,.20])),axis=1)<1e-5;walls=vertical&~trees&~bridge
   uv[walls,0]=np.where(np.abs(n[walls,0])>.5,p[walls,2],p[walls,0])/3.1;uv[walls,1]=p[walls,1]/3.4
   data.extend(b'\0'*((-len(data))%4));view=len(doc['bufferViews']);doc['bufferViews'].append({'buffer':0,'byteOffset':len(data),'byteLength':uv.nbytes,'target':34962});data.extend(uv.tobytes());a=len(doc['accessors']);doc['accessors'].append({'bufferView':view,'componentType':5126,'count':len(uv),'type':'VEC2'});primitive['attributes']['TEXCOORD_0']=a
 doc['images']=[{'uri':'textures/overview-facades.webp'}];doc['textures']=[{'sampler':0,'extensions':{'EXT_texture_webp':{'source':0}}}];doc['extensionsUsed']=['EXT_texture_webp'];doc['extensionsRequired']=['EXT_texture_webp']
 for material in doc['materials']:material['pbrMetallicRoughness']['baseColorTexture']={'index':0}
 doc['buffers'][0]['byteLength']=len(data);encoded=json.dumps(doc,separators=(',',':')).encode();encoded+=b' '*((-len(encoded))%4);data.extend(b'\0'*((-len(data))%4));total=12+8+len(encoded)+8+len(data)
 with file.open('wb') as out:out.write(struct.pack('<4sII',b'glTF',2,total));out.write(struct.pack('<I4s',len(encoded),b'JSON'));out.write(encoded);out.write(struct.pack('<I4s',len(data),b'BIN\0'));out.write(data)
 print(json.dumps({'bytes':total,'textureBytes':(root/'textures/overview-facades.webp').stat().st_size}))


if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('directory');style(p.parse_args().directory)
