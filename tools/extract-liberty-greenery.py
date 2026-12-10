#!/usr/bin/env python3
"""Recover real grass footprints, including mh_cp (Central/Middle Park).
Only base lawn materials and upward source faces become procedural greenery.
No cutout leaves, grass sprites, paths, water or new rectangular infill.
"""
import argparse,collections,importlib.util,json,re
from pathlib import Path
from types import SimpleNamespace
import numpy as np
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
p=argparse.ArgumentParser(description=__doc__);p.add_argument('input');p.add_argument('export');args=p.parse_args();root=Path(args.export);directory=root/'grass-surfaces';directory.mkdir(exist_ok=True)
exporter=module.Exporter(SimpleNamespace(input=args.input,output=str(root),tile_size=256,exterior_only=True));exporter.prepare();names={a:exporter.b.id_name(b) for a,b in exporter.materialblocks.items()};total=0;central=[];surfaces=[]
for tile,objects in exporter.groups.items():
 triangles=[]
 for obj in objects:
  mesh=exporter.meshblocks[obj['mesh']];exporter.scope(obj['mesh']);count=exporter.b.read(mesh,'totcol');mats=exporter.block_array(exporter.b.read(mesh,'mat'),'<u8',count).tolist() if count else []
  eligible={i:names.get(a,'') for i,a in enumerate(mats) if re.search(r'grass|lawn|turf',names.get(a,''),re.I) and not re.search(r'glue|leaf|decal|edge|blend|curb|weed|cutout|test|rock|painting|grass[y_]*(?:road|path)',names.get(a,''),re.I)}
  if obj['name'].startswith('parkpiece'):
   eligible.update({i:names.get(a,'') for i,a in enumerate(mats) if names.get(a,'').lower()=='hash_edb1c264'})
  if not eligible:continue
  vertices,faces,uv,materials,_=exporter.mesh(obj['mesh']);points=exporter.world_points(vertices,obj['matrix'])
  if np.linalg.det(obj['matrix'][:3,:3])<0:faces=faces[:,::-1]
  for index,name in eligible.items():
   tr=points[faces[materials==index]];norm=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(norm,axis=1);selected=tr[(norm[:,1]>.7*np.maximum(length,1e-8))&(length>.02)]
   if not len(selected):continue
   for a,b,c in selected:triangles.append({'a':a.round(3).tolist(),'b':b.round(3).tolist(),'c':c.round(3).tolist(),'kind':'walk'})
   entry={'object':obj['name'],'material':name,'triangles':len(selected),'min':selected.min(axis=(0,1)).tolist(),'max':selected.max(axis=(0,1)).tolist()};surfaces.append(entry)
   if obj['name'].startswith('parkpiece'):central.append(entry)
 if triangles:(directory/f'{tile}.json').write_text(json.dumps({'triangles':triangles},separators=(',',':')));total+=len(triangles)
 exporter.log('grass-only',tile=tile,triangles=total)
report={'triangles':total,'surfaces':surfaces,'centralParkSurfaces':central,'pathsAndWaterChanged':False};(root/'grass-source-report.json').write_text(json.dumps(report,indent=2));exporter.b.close();print(json.dumps({'triangles':total,'centralParkSurfaces':len(central)}))
