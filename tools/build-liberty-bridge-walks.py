#!/usr/bin/env python3
"""Continuous untextured Brooklyn promenade from the actual wooden deck faces."""
import importlib.util,json,numpy as np,re
from pathlib import Path
from types import SimpleNamespace
spec=importlib.util.spec_from_file_location('ex',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
root=Path('work/liberty-exterior');e=m.Exporter(SimpleNamespace(input='work/liberty-source/matcleanedup.blend',output=str(root),tile_size=256,exterior_only=True));e.prepare();names={a:e.b.id_name(b)for a,b in e.materialblocks.items()};triangles=[];sources=[]
for rows in e.groups.values():
 for o in rows:
  if not re.search(r'^bbrijroad_ks_',o['name'],re.I):continue
  v,f,uv,indices,materials=e.mesh(o['mesh']);eligible=[i for i,a in enumerate(materials)if re.search(r'boardwalk3|oldwoodboard',names.get(a,''),re.I)];tr=e.world_points(v,o['matrix'])[f];normal=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(normal,axis=1);keep=np.isin(indices,eligible)&(np.abs(normal[:,1])>.75*length)&(length>.001)
  triangles.extend(tr[keep]);sources.append(o['name'])
tr=np.asarray(triangles);path=[];widths=[];low=tr[:,:,0].min(1);high=tr[:,:,0].max(1)
for x in np.arange(float(low.min())+.15,float(high.max())-.15,1.5):
 segments=[]
 for triangle in tr[(low<=x)&(high>=x)]:
  hits=[]
  for i in range(3):
   a,b=triangle[i],triangle[(i+1)%3]
   if min(a[0],b[0])-1e-6<=x<=max(a[0],b[0])+1e-6 and abs(a[0]-b[0])>1e-6:
    t=(x-a[0])/(b[0]-a[0]);hits.append(a+(b-a)*t)
  if len(hits)>=2:
   hits.sort(key=lambda p:p[2]);a,b=hits[0],hits[-1];span=b[2]-a[2]
   if span>.01:segments.append((a[2],b[2],(a[1]+b[1])/2,span))
 if not segments:continue
 bins={}
 for a,b,y,length in segments:bins.setdefault(round(y/.4),[]).append((a,b,y,length))
 row=max(bins.values(),key=lambda row:sum(p[3]for p in row));z0=min(p[0]for p in row);z1=max(p[1]for p in row);width=z1-z0
 if width<1 or width>12:continue
 y=sum(p[2]*p[3]for p in row)/sum(p[3]for p in row);path.append({'x':round(float(x),3),'y':round(float(y)+.11,3),'z':round(float((z0+z1)/2),3)});widths.append(width)
if len(path)<20:raise RuntimeError('Missing actual Brooklyn walking deck')
width=round(float(np.median(widths)),2);result={'id':'brooklyn-promenade','name':'Brooklyn Bridge','width':width,'points':path,'sources':sources};(root/'bridge-walks.json').write_text(json.dumps([result]));print(json.dumps({'points':len(path),'width':width,'start':path[0],'end':path[-1],'sourceTriangles':len(tr)}))
