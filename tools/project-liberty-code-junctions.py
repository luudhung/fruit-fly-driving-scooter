#!/usr/bin/env python3
"""Give each connected source junction one continuous physical paint frame.
Photographic UV islands are evidence of the old art, not a street coordinate
system. Floor vertices remain unchanged; paint follows the source boundary.
"""
import argparse,hashlib,json,math,cmath,struct
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source');p.add_argument('output');a=p.parse_args();source=Path(a.source);out=Path(a.output)
if out.exists():raise RuntimeError('Refusing to overwrite projected junctions')
out.mkdir(parents=True);raw=(source/'junctions.json').read_bytes();old=json.loads(raw);groups=[];excluded=[];foot=[]
def f32(n):return struct.unpack('<f',struct.pack('<f',n))[0]
def mix(p,q,t):return [a+t*(b-a) for a,b in zip(p,q)]
def dot(p,q):return sum(a*b for a,b in zip(p,q))
def clip(poly,lo,hi,axis):
 for limit,greater in [(lo,True),(hi,False)]:
  result=[]
  for i,p in enumerate(poly):
   q=poly[(i+1)%len(poly)];inside=p[axis]>=limit-1e-10 if greater else p[axis]<=limit+1e-10;other=q[axis]>=limit-1e-10 if greater else q[axis]<=limit+1e-10
   if inside:result.append(p)
   if inside!=other:result.append(mix(p,q,(limit-p[axis])/(q[axis]-p[axis])))
  poly=result
  if not poly:break
 return poly
for group in old['groups']:
 ts=group['triangles'];parents=list(range(len(ts)));vertices={}
 def root(i):
  while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
  return i
 for i,t in enumerate(ts):
  for point in t['positions']:
   key=tuple(round(v,3) for v in point)
   if key in vertices:parents[root(i)]=root(vertices[key])
   else:vertices[key]=i
 components={}
 for i,t in enumerate(ts):components.setdefault(root(i),[]).append(t)
 for ordinal,rows in enumerate(components.values()):
  edges={}
  for t in rows:
   for i,p in enumerate(t['positions']):
    q=t['positions'][(i+1)%3];key=tuple(sorted((tuple(round(v,3) for v in p),tuple(round(v,3) for v in q))));edges.setdefault(key,[]).append((p,q))
  direction=0j
  for repeats in edges.values():
   if len(repeats)!=1:continue
   p,q=repeats[0];dx=q[0]-p[0];dz=q[2]-p[2];length=math.hypot(dx,dz)
   if length>.02:direction+=length*cmath.exp(4j*math.atan2(dz,dx))
  angle=cmath.phase(direction)/4;u=[math.cos(angle),0,math.sin(angle)];v=[-math.sin(angle),0,math.cos(angle)];points=[p for t in rows for p in t['positions']];projected=[[dot(p,u),dot(p,v)] for p in points];low=[min(p[k] for p in projected) for k in range(2)];span=[max(p[k] for p in projected)-low[k] for k in range(2)]
  if min(span)<6 or max(span)>160:excluded.append({'id':group['id'],'component':ordinal,'faces':len(rows),'nativeSpan':span});continue
  width_u=min(.24,2.5/span[0]);width_v=min(.24,2.5/span[1]);style=[max(4,min(100,round(span[0]/1.6))),max(4,min(100,round(span[1]/1.6))),float(width_u),float(width_v)];records=[];gid=group['id']+':'+str(ordinal)
  bands=[(width_u,0,1-width_u,width_v,u),(width_u,1-width_v,1-width_u,1,u),(0,width_v,width_u,1-width_v,v),(1-width_u,width_v,1,1-width_v,v)]
  for ti,t in enumerate(rows):
   triangle=t['positions'];uv=[[(dot(p,axis)-low[k])/span[k] for k,axis in enumerate([u,v])] for p in triangle];records.append({'positions':triangle,'uv':uv});dx=[uv[1][k]-uv[0][k] for k in range(2)];dy=[uv[2][k]-uv[0][k] for k in range(2)];det=dx[0]*dy[1]-dx[1]*dy[0]
   for x0,y0,x1,y1,d in bands:
    poly=clip([p for p in uv],x0,x1,0);poly=clip(poly,y0,y1,1)
    if len(poly)<3:continue
    pts=[]
    for p in poly:
     a,b=p[0]-uv[0][0],p[1]-uv[0][1];x=(a*dy[1]-b*dy[0])/det;y=(dx[0]*b-dx[1]*a)/det;pts.append([triangle[0][k]+x*(triangle[1][k]-triangle[0][k])+y*(triangle[2][k]-triangle[0][k]) for k in range(3)])
    for j in range(1,len(pts)-1):
     tr=[[f32(n) for n in p] for p in [pts[0],pts[j],pts[j+1]]];a=[tr[1][k]-tr[0][k] for k in range(3)];b=[tr[2][k]-tr[0][k] for k in range(3)];normal=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
     if math.sqrt(dot(normal,normal))<1e-6:continue
     if normal[1]<0:tr=[tr[0],tr[2],tr[1]]
     foot.append({'a':tr[0],'b':tr[1],'c':tr[2],'kind':'walk','source':{'object':group['id'],'material':group['sourceMaterial'],'face':ti,'crossingDirection':d,'codeTemplate':gid}})
  groups.append({'id':gid,'sourceTile':group['sourceTile'],'sourceMaterial':group['sourceMaterial'],'style':style,'triangles':records})
file=out/'junctions.json';file.write_text(json.dumps({'version':1,'coordinateSpace':'native-y-up','groups':groups},separators=(',',':')));floor=out/'crossing-floors.json';floor.write_text(json.dumps({'version':1,'coordinateSpace':'native-y-up','triangles':foot},separators=(',',':')))
report={'sourceDataSha256':hashlib.sha256(raw).hexdigest(),'dataSha256':hashlib.sha256(file.read_bytes()).hexdigest(),'pedestrianDataSha256':hashlib.sha256(floor.read_bytes()).hexdigest(),'sourceFaces':sum(len(g['triangles']) for g in groups),'sourceGroups':len(groups),'pedestrianFaces':len(foot),'sourcePositionsMoved':0,'paintFrame':'one boundary-aligned physical frame per connected source slab, independent of fragmented photograph UVs','crossingWidthNativeMetres':2.5,'excluded':excluded,'scope':'Four perimeter crossings clipped to exact original surfaces, clear centre and corner areas. Does not certify door-to-door pedestrian journeys.'};(out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='excluded'}))
