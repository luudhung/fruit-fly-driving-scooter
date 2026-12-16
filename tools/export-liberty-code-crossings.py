#!/usr/bin/env python3
"""Convert source junction slabs into code asphalt/crossing templates.
Street coordinates and UV transforms are retained; old worn paint is not used.
"""
import argparse,hashlib,importlib.util,json,re,shutil
from pathlib import Path
from types import SimpleNamespace
import numpy as np
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source');p.add_argument('output');p.add_argument('--bounds-cache',required=True);args=p.parse_args();out=Path(args.output)
if out.exists():raise RuntimeError('Refusing to overwrite a junction export')
out.mkdir(parents=True);shutil.copyfile(args.bounds_cache,out/'source-bounds.json');spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
e=m.Exporter(SimpleNamespace(input=args.source,output=str(out),tile_size=256,texture_size=256,exterior_only=True));e.prepare();names={a:e.b.id_name(b) for a,b in e.materialblocks.items()};eligible={a for a,n in names.items() if re.search(r'ped.?cross|cross.?walk|crossing|zebra|roadcross|(?:^|_)cross(?:_|$|[0-9])',n,re.I) and not re.search(r'pavement|sidewalk|roof|wall|grass|overlay|decal',n,re.I)};groups=[];sources=[];excluded=[];foot=[]

def clip(poly,lo,hi,axis):
 for limit,greater in [(lo,True),(hi,False)]:
  if not poly:return[]
  result=[]
  for i,a in enumerate(poly):
   b=poly[(i+1)%len(poly)];inside=a[axis]>=limit-1e-10 if greater else a[axis]<=limit+1e-10;other=b[axis]>=limit-1e-10 if greater else b[axis]<=limit+1e-10
   if inside:result.append(a)
   if inside!=other:
    t=(limit-a[axis])/(b[axis]-a[axis]);result.append(a+t*(b-a))
  poly=result
 return poly

for tile,objects in sorted(e.groups.items()):
 for o in objects:
  if re.search(r'freeway|freewy|frew(y|ay)|highway|hiway|motorway|runway|airport|ramp|roof|ceiling|rail|train|sign|bill',o['name'],re.I):continue
  mesh=e.meshblocks[o['mesh']];e.scope(o['mesh']);count=e.b.read(mesh,'totcol');slots=e.block_array(e.b.read(mesh,'mat'),'<u8',count).tolist() if count else [];chosen=[i for i,a in enumerate(slots) if a in eligible and e.semantic(o['name'],names[a])=='road']
  if not chosen:continue
  v,faces,uv,materials,slots=e.mesh(o['mesh'])
  if uv is None:excluded.append({'id':o['name'],'reason':'missing-UV'});continue
  world=e.world_points(v,o['matrix']);tex=uv.copy();tex[:,:,1]=1-tex[:,:,1]
  if np.linalg.det(o['matrix'][:3,:3])<0:faces=faces[:,::-1];tex=tex[:,::-1]
  evidence=hashlib.sha256(v.tobytes()+faces.tobytes()+tex.tobytes()+materials.tobytes()+o['matrix'].tobytes()).hexdigest()
  for mi in chosen:
   ids=np.flatnonzero(materials==mi);tr=world[faces[ids]];us=tex[ids];normal=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(normal,axis=1);u=us[:,1]-us[:,0];w=us[:,2]-us[:,0];det=u[:,0]*w[:,1]-u[:,1]*w[:,0];keep=(normal[:,1]>.7*np.maximum(length,1e-9))&(length>1e-6)&(np.abs(det)>1e-8)&(tr[:,:,1].max(axis=1)>=-.5)
   tr=tr[keep];us=us[keep];ids=ids[keep];u=u[keep];w=w[keep];det=det[keep]
   if not len(tr):continue
   du=((tr[:,1]-tr[:,0])*w[:,1,None]-(tr[:,2]-tr[:,0])*u[:,1,None])/det[:,None];dv=((tr[:,2]-tr[:,0])*u[:,0,None]-(tr[:,1]-tr[:,0])*w[:,0,None])/det[:,None];metres_u=float(np.median(np.linalg.norm(du,axis=1)));metres_v=float(np.median(np.linalg.norm(dv,axis=1)))
   if min(metres_u,metres_v)<6 or max(metres_u,metres_v)>160:excluded.append({'id':o['name'],'material':names[slots[mi]],'reason':'non-junction-UV-scale','metres':[metres_u,metres_v]});continue
   # Opposite edge crossings leave a central driving area. UV edge offsets are
   # in native metres, so wide roads do not produce oversized zebra bars.
   width_u=min(.24,2.5/metres_u);width_v=min(.24,2.5/metres_v);count_u=max(4,min(100,round(metres_u/1.6)));count_v=max(4,min(100,round(metres_v/1.6)));style=[count_u,count_v,width_u,width_v];gid=o['name']+'|'+str(mi);records=[]
   for k,(triangle,uvface) in enumerate(zip(tr,us)):
    low=uvface.min(axis=0);high=uvface.max(axis=0)
    if np.max(high-low)>16:continue
    records.append({'positions':triangle.tolist(),'uv':uvface.tolist()});inv=np.linalg.inv(np.stack((uvface[1]-uvface[0],uvface[2]-uvface[0]),axis=1).astype(np.float64))
    # Full bands, including the spaces between bars, form the pedestrian policy.
    bands=[(0,0,1,width_v,0),(0,1-width_v,1,1,0),(0,width_v,width_u,1-width_v,1),(1-width_u,width_v,1,1-width_v,1)]
    for ox in range(int(np.floor(low[0])),int(np.floor(high[0]))+1):
     for oy in range(int(np.floor(low[1])),int(np.floor(high[1]))+1):
      for x0,y0,x1,y1,axis in bands:
       poly=clip([p.astype(np.float64) for p in uvface],x0+ox,x1+ox,0);poly=clip(poly,y0+oy,y1+oy,1)
       if len(poly)<3:continue
       points=[]
       for p in poly:
        a,b=inv@(p-uvface[0]);points.append(triangle[0].astype(np.float64)+a*(triangle[1]-triangle[0])+b*(triangle[2]-triangle[0]))
       direction=du[k] if axis==0 else dv[k];direction=direction/max(1e-12,np.linalg.norm(direction))
       for j in range(1,len(points)-1):
        t=np.array([points[0],points[j],points[j+1]],dtype=np.float32);n=np.cross(t[1]-t[0],t[2]-t[0])
        if np.linalg.norm(n)<1e-6:continue
        if n[1]<0:t=t[[0,2,1]]
        foot.append({'a':t[0].tolist(),'b':t[1].tolist(),'c':t[2].tolist(),'kind':'walk','source':{'object':o['name'],'material':names[slots[mi]],'face':int(ids[k]),'crossingDirection':direction.tolist(),'codeTemplate':gid}})
   if records:groups.append({'id':gid,'sourceTile':tile,'sourceMaterial':names[slots[mi]],'style':style,'triangles':records});sources.append({'id':gid,'sourceGeometrySha256':evidence,'nativeUvMetres':[metres_u,metres_v],'faces':len(records)})
 e.log('code-crossings',tile=tile,groups=len(groups),pedestrianFaces=len(foot))
data={'version':1,'coordinateSpace':'native-y-up','groups':groups};file=out/'junctions.json';file.write_text(json.dumps(data,separators=(',',':')));floors=out/'crossing-floors.json';floors.write_text(json.dumps({'version':1,'coordinateSpace':'native-y-up','triangles':foot},separators=(',',':')));report={'sourceSceneBytes':Path(args.source).stat().st_size,'sourceSceneModified':False,'dataSha256':hashlib.sha256(file.read_bytes()).hexdigest(),'pedestrianDataSha256':hashlib.sha256(floors.read_bytes()).hexdigest(),'sourceGroups':len(groups),'sourceFaces':sum(len(g['triangles']) for g in groups),'pedestrianFaces':len(foot),'bytes':file.stat().st_size,'crossingWidthNativeMetres':2.5,'sourceRoadCoordinatesRetained':True,'sources':sources,'excluded':excluded,'scope':'Code templates on existing source-authored urban junction slabs. Native source positions/UVs retained. Crossings run along the perimeter, leave the central driving area open, and exclude motorway/runway/ramp objects. Physical floor/body/access validation remains separate.'};(out/'report.json').write_text(json.dumps(report,indent=2));e.b.close();print(json.dumps({k:v for k,v in report.items() if k not in ['sources','excluded']}),flush=True)
