#!/usr/bin/env python3
"""Extract train paths from the actual placed GTA track top faces, not streets."""
import importlib.util,json,re
from pathlib import Path
from types import SimpleNamespace
import numpy as np
s=importlib.util.spec_from_file_location('ex',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
e=m.Exporter(SimpleNamespace(input='work/liberty-source/matcleanedup.blend',output='work/liberty-exterior',tile_size=256,exterior_only=True));e.prepare()
names={a:e.b.id_name(b)for a,b in e.materialblocks.items()};pieces=[];report=[]
for rows in e.groups.values():
 for o in rows:
  if not re.search(r'rail|track|eltrain|ltrn|eltrn|grasstrack|fm4trk|ho4trk|subway',o['name'],re.I) or re.search(r'light|fence|coast|embank|cargo|eltbar',o['name'],re.I):continue
  mesh=e.meshblocks[o['mesh']];e.scope(o['mesh']);n=e.b.read(mesh,'totcol');mats=e.block_array(e.b.read(mesh,'mat'),'<u8',n).tolist()if n else[]
  eligible=[i for i,a in enumerate(mats)if re.search(r'bks_tracks|bxe_tracks|bxe_ElTrak|Ks_ElTrak|et_railtrack',names.get(a,''),re.I)]
  if not eligible:continue
  v,f,uv,idx,_=e.mesh(o['mesh']);w=e.world_points(v,o['matrix']);tr=w[f];normal=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(normal,axis=1)
  keep=np.isin(idx,eligible)&(np.abs(normal[:,1])>.8*np.maximum(length,1e-8))&(tr[:,:,1].mean(1)>0)
  pts=tr[keep].reshape(-1,3)
  if len(pts)<12:continue
  center=pts[:,[0,2]].mean(0)
  if not(-600<center[0]<4200 and -500<center[1]<2600):continue
  vals,axes=np.linalg.eigh(np.cov(pts[:,[0,2]].T));axis=axes[:,-1];across=np.array([-axis[1],axis[0]]);along=(pts[:,[0,2]]-center)@axis;cross=(pts[:,[0,2]]-center)@across
  span=np.ptp(along)
  if span<30 or vals[-1]<vals[0]*2.5:continue
  slope,intercept=np.polyfit(along,pts[:,1],1)
  residual=pts[:,1]-(along*slope+intercept);good=np.abs(residual-np.median(residual))<1.2
  if good.sum()>8:slope,intercept=np.polyfit(along[good],pts[good,1],1)
  if abs(slope)>.12:continue
  # Sample the placed upper track strip at cross-sections. Small segments
  # preserve the authored bend and grade rather than flattening the rail route.
  path=[]
  for at in np.linspace(float(along.min())+1,float(along.max())-1,max(3,int(span/6))):
   selected=np.abs(along-at)<max(6,span/18)
   if selected.sum()<3:continue
   cs=cross[selected];x,z=center+axis*at+across*(float(np.quantile(cs,.1))+float(np.quantile(cs,.9)))/2;y=float(slope*at+intercept)+.1
   path.append({'x':round(float(x),3),'y':round(y,3),'z':round(float(z),3)})
  if len(path)>2:pieces.append({'points':path,'sources':[o['name']]});report.append({'source':o['name'],'length':round(float(span),2),'materials':[names.get(mats[i],'')for i in eligible]})
def distance(a,b):return np.linalg.norm(np.array([a[k]-b[k]for k in ['x','y','z']]))
# Remove coincident duplicate beds and LODs before connecting authored pieces.
unique=[]
for p in sorted(pieces,key=lambda p:len(p['points']),reverse=True):
 a,b=p['points'][0],p['points'][-1]
 if any(min(distance(a,q['points'][0])+distance(b,q['points'][-1]),distance(a,q['points'][-1])+distance(b,q['points'][0]))<16 for q in unique):continue
 unique.append(p)
changed=True
while changed:
 changed=False;best=None
 for i,p in enumerate(unique):
  for j,q in enumerate(unique):
   if j<=i:continue
   for rp in [False,True]:
    for rq in [False,True]:
     a=p['points'][::-1]if rp else p['points'];b=q['points'][::-1]if rq else q['points'];gap=distance(a[-1],b[0])
     if gap>16 or abs(a[-1]['y']-b[0]['y'])>max(.2,gap*.12):continue
     va=np.array([a[-1][k]-a[-2][k]for k in ['x','z']]);vb=np.array([b[1][k]-b[0][k]for k in ['x','z']]);dot=va@vb/(np.linalg.norm(va)*np.linalg.norm(vb))
     if dot<.65:continue
     if best is None or gap<best[0]:best=(gap,i,j,a,b)
 if best:
  _,i,j,a,b=best;unique[i]={'points':a+b,'sources':unique[i]['sources']+unique[j]['sources']};unique.pop(j);changed=True
lines=[]
for p in unique:
 length=sum(distance(a,b)for a,b in zip(p['points'],p['points'][1:]))
 if length<100:continue
 ident='R'+str(len(lines)+1);lines.append({'id':ident,'name':'Đường sắt GTA · '+ident,'color':0x7cb7ae,'authored':True,'trackOffset':0,'sources':p['sources'],'segments':[{'from':ident+'-a','to':ident+'-b','points':p['points']}]})
Path('work/liberty-exterior/authored-railways.json').write_text(json.dumps({'lines':lines,'audit':report},ensure_ascii=False));print(json.dumps({'railways':len(lines),'sources':sum(len(l['sources'])for l in lines),'length':sum(sum(distance(a,b)for a,b in zip(l['segments'][0]['points'],l['segments'][0]['points'][1:]))for l in lines)}),flush=True)
