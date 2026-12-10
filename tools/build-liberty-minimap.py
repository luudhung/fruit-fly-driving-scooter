#!/usr/bin/env python3
"""Raster cartography from the same compact source floors used by physics."""
import json,struct,sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
root=Path(sys.argv[1] if len(sys.argv)>1 else 'work/liberty-exterior');m=json.loads((root/'manifest.json').read_text());data=(root/m['roads']['url']).read_bytes();_,_,n,count,_=struct.unpack_from('<5I',data)
p=np.frombuffer(data,dtype='<f4',count=n*3,offset=20).reshape(-1,3);faces=np.frombuffer(data,dtype='<u4',count=count,offset=20+n*12).reshape(-1,3)
used=p[faces[np.max(p[faces,1],axis=1)>=-.5].reshape(-1)]
lo=used.min(axis=0).astype(float).tolist();hi=used.max(axis=0).astype(float).tolist()
for axis in [0,2]:lo[axis]-=100;hi[axis]+=100
b={'min':lo,'max':hi};w=2304;h=round(w*(hi[2]-lo[2])/(hi[0]-lo[0]));im=Image.new('RGB',(w,h),'#192b37');d=ImageDraw.Draw(im);sx=w/(hi[0]-lo[0]);sz=h/(hi[2]-lo[2]);point=lambda x,z:((x-lo[0])*sx,(z-lo[2])*sz)
s=json.loads((root/'source-bounds.json').read_text());objects={o['name']:o for o in s['objects']};entries=json.loads((root/'entrances.json').read_text())
for e in entries:
 for name in e.get('aliases',[]):
  o=objects.get(name)
  if not o:continue
  a=o['sourceMin'];c=o['sourceMax'];dx=c[0]-a[0];dz=c[1]-a[1]
  if 5<dx<200 and 5<dz<200 and c[2]-a[2]>5:
   x0,z0=point(a[0]-s['sourceCenter'][0],-c[1]+s['sourceCenter'][1]);x1,z1=point(c[0]-s['sourceCenter'][0],-a[1]+s['sourceCenter'][1]);d.rectangle((x0,z0,x1,z1),fill='#51585b')
for key in ['roads','greenery']:
 data=(root/m[key]['url']).read_bytes();_,_,n,count,road_count=struct.unpack_from('<5I',data);p=np.frombuffer(data,dtype='<f4',count=n*3,offset=20).reshape(-1,3);indices=np.frombuffer(data,dtype='<u4',count=count,offset=20+n*12).reshape(-1,3)
 for i,face in enumerate(indices):
  tr=p[face]
  if tr[:,1].max()<-.5:continue
  fill='#426d4a' if key=='greenery' else '#333a40' if i*3<road_count else '#78817e'
  d.polygon([point(float(v[0]),float(v[2])) for v in tr],fill=fill)
out=root/'minimap.webp';im.save(out,format='WEBP',quality=85,method=4);m['cartography']={'url':'minimap.webp','bytes':out.stat().st_size,'bounds':b};(root/'manifest.json').write_text(json.dumps(m,indent=2));print(json.dumps({'pixels':[w,h],'bytes':out.stat().st_size}))
