#!/usr/bin/env python3
"""Project only source-authored crossing bands into pedestrian floor recipes.
The spaces between zebra bars belong to the crossing. Ordinary asphalt does not.
"""
import argparse,collections,hashlib,importlib.util,json,math,re,shutil
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from PIL import Image
from liberty_clean_paint import masks
from liberty_crossing_bands import crossing_bands
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--infer-zebra-bands',action='store_true');p.add_argument('source');p.add_argument('output');p.add_argument('--bounds-cache',required=True);args=p.parse_args();out=Path(args.output)
if out.exists():raise RuntimeError('Refusing to overwrite crossing source export')
out.mkdir(parents=True);shutil.copyfile(args.bounds_cache,out/'source-bounds.json')
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
e=m.Exporter(SimpleNamespace(input=args.source,output=str(out),tile_size=256,texture_size=256,exterior_only=True));e.prepare();names={a:e.b.id_name(b) for a,b in e.materialblocks.items()};named={a for a,name in names.items() if re.search(r'ped.?cross|cross.?walk|zebra|(?:^|_)cross(?:_|$|[0-9])',name,re.I)};eligible=named|({a for a,name in names.items() if re.search(r'road|asphalt|tarmac|tarm|junc|freew|hiway|highway',name,re.I) and not re.search(r'parking|carpark|roof|ceiling|wall|under|curb|kerb|drain|rail|overlay|decal|mark',name,re.I)} if args.infer_zebra_bands else set());textures={};rows=[];records=[];unknown=collections.Counter();skipped=0

def clip(poly,lo,hi,axis):
 for limit,greater in [(lo,True),(hi,False)]:
  if not poly:return []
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
  if re.search(r'roof|ceiling|window|billboard|sign|rail|train',o['name'],re.I):continue
  mesh=e.meshblocks[o['mesh']];e.scope(o['mesh']);count=e.b.read(mesh,'totcol');slots=e.block_array(e.b.read(mesh,'mat'),'<u8',count).tolist() if count else [];chosen=[i for i,a in enumerate(slots) if a in eligible]
  if not chosen:continue
  v,faces,uv,materials,slots=e.mesh(o['mesh'])
  if uv is None:continue
  world=e.world_points(v,o['matrix']);tex=uv.copy();tex[:,:,1]=1-tex[:,:,1]
  if np.linalg.det(o['matrix'][:3,:3])<0:faces=faces[:,::-1];tex=tex[:,::-1]
  object_faces=0
  for mi in chosen:
   address=slots[mi]
   if address not in textures:
    mat=e.material(address);image=mat['texture'];entry=None
    if image:
     white,_=masks(Image.open(out/image['url']));axis=0 if white.mean(axis=0).std()>white.mean(axis=1).std() else 1;profile=white.mean(axis=1-axis);positions=np.flatnonzero(profile>.18)
     # An absent crossing signal never grants permission over the whole road.
     if len(positions):entry={'axis':axis,'lo':float(positions.min()/len(profile)),'hi':float((positions.max()+1)/len(profile)),'textureSha256':hashlib.sha256((out/image['url']).read_bytes()).hexdigest()}
    textures[address]=entry
   entry=textures[address]
   if not entry and address in named:unknown[names[address]]+=1;continue
   if address in named:
    bands=[entry] if entry else []
   elif args.infer_zebra_bands and e.semantic(o['name'],names[address])=='road':
    material=e.material(address);texture=material['texture'];bands=[]
    if texture and not texture['alpha']:
     ids=np.flatnonzero(materials==mi);tr=world[faces[ids]];us=tex[ids];u=us[:,1]-us[:,0];v=us[:,2]-us[:,0];det=u[:,0]*v[:,1]-u[:,1]*v[:,0];valid=np.abs(det)>1e-8
     normal=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);valid&=normal[:,1]>.7*np.maximum(np.linalg.norm(normal,axis=1),1e-9)
     if valid.any():
      du=((tr[:,1]-tr[:,0])*v[:,1,None]-(tr[:,2]-tr[:,0])*u[:,1,None])/np.where(valid,det,1)[:,None];dv=((tr[:,2]-tr[:,0])*u[:,0,None]-(tr[:,1]-tr[:,0])*v[:,0,None])/np.where(valid,det,1)[:,None];bands=crossing_bands(Image.open(out/texture['url']),float(np.median(np.linalg.norm(du[valid],axis=1))),float(np.median(np.linalg.norm(dv[valid],axis=1))))
      for band in bands:band['textureSha256']=hashlib.sha256((out/texture['url']).read_bytes()).hexdigest()
   else:bands=[]
   for entry in bands:
    for source_face in np.flatnonzero(materials==mi):
     triangle=world[faces[source_face]];uvface=tex[source_face];normal=np.cross(triangle[1]-triangle[0],triangle[2]-triangle[0]);length=np.linalg.norm(normal)
     if length<1e-7 or normal[1]/length<.7 or triangle[:,1].max()<-.5:continue
     low=uvface.min(axis=0);high=uvface.max(axis=0)
     if np.max(high-low)>64:skipped+=1;continue
     affine=np.stack((uvface[1]-uvface[0],uvface[2]-uvface[0]),axis=1).astype(np.float64)
     if abs(np.linalg.det(affine))<1e-10:skipped+=1;continue
     inv=np.linalg.inv(affine);basis=np.zeros(2);basis[entry['axis']]=1;du,dv=inv@basis;direction=(du*(triangle[1]-triangle[0])+dv*(triangle[2]-triangle[0])).astype(np.float64);direction/=max(1e-12,np.linalg.norm(direction))
     for ox in range(math.floor(low[0]),math.floor(high[0])+1):
      for oy in range(math.floor(low[1]),math.floor(high[1])+1):
       rect=[ox,oy,ox+1,oy+1];along=entry['axis'];rect[along]=[ox,oy][along]+entry.get('alongLo',0);rect[along+2]=[ox,oy][along]+entry.get('alongHi',1);across=1-entry['axis'];rect[across]+=entry['lo'];rect[across+2]=[ox,oy][across]+entry['hi'];poly=[x.astype(np.float64) for x in uvface];poly=clip(poly,rect[0],rect[2],0);poly=clip(poly,rect[1],rect[3],1)
       if len(poly)<3:continue
       bary=[inv@(point-uvface[0]) for point in poly];points=[triangle[0].astype(np.float64)+u*(triangle[1]-triangle[0])+w*(triangle[2]-triangle[0]) for u,w in bary]
       for k in range(1,len(points)-1):
        tr=np.array([points[0],points[k],points[k+1]],dtype=np.float32);n=np.cross(tr[1]-tr[0],tr[2]-tr[0])
        if np.linalg.norm(n)<1e-6:continue
        if n[1]<0:tr=tr[[0,2,1]]
        rows.append({'a':tr[0].tolist(),'b':tr[1].tolist(),'c':tr[2].tolist(),'kind':'walk','source':{'object':o['name'],'material':names[address],'face':int(source_face),'crossingDirection':direction.tolist(),'bandEvidence':entry}});object_faces+=1
  if object_faces:records.append({'id':o['name'],'tile':tile,'faces':object_faces,'sourceGeometrySha256':hashlib.sha256(v.tobytes()+faces.tobytes()+tex.tobytes()+materials.tobytes()+o['matrix'].tobytes()).hexdigest()})
 if len(records):e.log('crossings',tile=tile,objects=len(records),triangles=len(rows))
result={'version':1,'coordinateSpace':'native-y-up','triangles':rows};file=out/'crossing-floors.json';file.write_text(json.dumps(result,separators=(',',':')));report={'sourceSceneBytes':Path(args.source).stat().st_size,'sourceSceneModified':False,'objects':len(records),'faces':len(rows),'dataSha256':hashlib.sha256(file.read_bytes()).hexdigest(),'materials':{names[a]:v for a,v in textures.items()},'unknownMaterialsExcluded':dict(unknown),'degenerateOrOversizedUvExcluded':skipped,'objectsEvidence':records,'scope':'Only source texture crossing bands, clipped through original upward UV triangles, with full zebra-bar gaps included. No ordinary-road walking permission. Body/physical-floor checks and graph connectivity are separate requirements.'};(out/'report.json').write_text(json.dumps(report,indent=2));e.b.close();print(json.dumps({k:v for k,v in report.items() if k not in ['objectsEvidence','materials']}),flush=True)
