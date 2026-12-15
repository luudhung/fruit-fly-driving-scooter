import importlib.util,json,collections,shutil,re,time,argparse,hashlib
from types import SimpleNamespace
from pathlib import Path
import numpy as np
parser=argparse.ArgumentParser(description='Re-export reviewed street objects with missing crossing/junction floors; never edits the source scene.')
parser.add_argument('--materials',default=r'^(?:dc_)?(?:pedcross|juncsmooth)');parser.add_argument('source');parser.add_argument('output');parser.add_argument('--bounds-cache',required=True);parser.add_argument('--objects',default='validation/liberty-integration/source-street-panels/source-objects.json');args=parser.parse_args()
out=Path(args.output)
if out.exists():raise RuntimeError('Refusing to overwrite an existing source-floor export directory')
out.mkdir(parents=True);shutil.copyfile(args.bounds_cache,out/'source-bounds.json');reviewed={o['id'] for o in json.loads(Path(args.objects).read_text())};processed=set();mesh_fingerprints=[]
spec=importlib.util.spec_from_file_location('exp',Path('tools/export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
e=m.Exporter(SimpleNamespace(input=args.source,output=str(out),tile_size=256,texture_size=256,exterior_only=True));e.prepare()
selected={a:e.b.id_name(b) for a,b in e.materialblocks.items() if re.search(args.materials,e.b.id_name(b),re.I)};mesh_materials={};patches=[];totals=collections.Counter();objects=0
print(json.dumps({'materials':selected}),flush=True)
for tile,group in e.groups.items():
 for o in group:
  if o['name'] not in reviewed:continue
  processed.add(o['name']);address=o['mesh']
  if address not in mesh_materials:
   mesh=e.meshblocks[address];e.scope(address);count=e.b.read(mesh,'totcol');mesh_materials[address]=e.block_array(e.b.read(mesh,'mat'),'<u8',count).tolist() if count else []
  mats=mesh_materials[address];eligible=[i for i,a in enumerate(mats) if a in selected]
  if not eligible:continue
  vertices,faces,uv,materials,_=e.mesh(address);points=e.world_points(vertices,o['matrix']);triangles=[];fingerprint=hashlib.sha256(vertices.tobytes()+faces.tobytes()+materials.tobytes()+o['matrix'].tobytes()).hexdigest();mesh_fingerprints.append({'id':o['name'],'meshGeometrySha256':fingerprint})
  if np.linalg.det(o['matrix'][:3,:3])<0:faces=faces[:,::-1]
  for mi in eligible:
   tr=points[faces[materials==mi]];n=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(n,axis=1);keep=(n[:,1]>.7*np.maximum(length,1e-8))&(length>1e-6)&(tr[:,:,1].max(axis=1)>=-.5);tr=tr[keep]
   if len(tr):triangles.extend(tr.tolist());totals[selected[mats[mi]]]+=len(tr)
  if triangles:patches.append({'id':'source-unclassified:'+o['name'],'sourceTile':tile,'triangles':triangles});objects+=1
 if objects and len(patches)%20==0:print(json.dumps({'tile':tile,'objects':objects,'faces':sum(totals.values())}),flush=True)
if processed!=reviewed:raise RuntimeError('Reviewed source objects missing: '+str(sorted(reviewed-processed)))
result={'version':1,'coordinateSpace':'native-y-up','patches':patches};(out/'pavement.json').write_text(json.dumps(result,separators=(',',':')));report={'objects':objects,'faces':sum(totals.values()),'materials':dict(totals),'bytes':(out/'pavement.json').stat().st_size,'sourceVerticesMoved':0,'materialSelection':args.materials,'sourceSelection':'Placed upward faces matching the recorded material selection from every reviewed object. No road routes or spanning floors are invented.','sourceFileBytes':Path(args.source).stat().st_size,'sourceMeshes':mesh_fingerprints,'floorDataSha256':hashlib.sha256((out/'pavement.json').read_bytes()).hexdigest()};(out/'report.json').write_text(json.dumps(report,indent=2));e.b.close();print(json.dumps(report),flush=True)
