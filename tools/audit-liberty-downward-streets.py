#!/usr/bin/env python3
"""Inventory downward source street faces for independent underside/orientation
review. This never adds a physical floor or modifies the original scene.
"""
import argparse,collections,hashlib,importlib.util,json,re,shutil
from pathlib import Path
from types import SimpleNamespace
import numpy as np
spec=importlib.util.spec_from_file_location('roles',Path(__file__).with_name('liberty-street-classification.py'));roles=importlib.util.module_from_spec(spec);spec.loader.exec_module(roles)
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source');p.add_argument('output');p.add_argument('--bounds-cache',required=True);a=p.parse_args();out=Path(a.output)
if out.exists():raise RuntimeError('Refusing to overwrite negative-floor audit')
out.mkdir(parents=True);shutil.copyfile(a.bounds_cache,out/'source-bounds.json');spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);e=m.Exporter(SimpleNamespace(input=a.source,output=str(out),tile_size=256,texture_size=256,exterior_only=True));e.prepare();names={v:e.b.id_name(b) for v,b in e.materialblocks.items()};records=[];offset=0;stream=(out/'downward.f32').open('wb')
for tile,objects in sorted(e.groups.items()):
 for o in objects:
  mesh=e.meshblocks[o['mesh']];e.scope(o['mesh']);count=e.b.read(mesh,'totcol');slots=e.block_array(e.b.read(mesh,'mat'),'<u8',count).tolist() if count else [];chosen=[i for i,address in enumerate(slots) if roles.street_role(o['name'],names.get(address,''))]
  if not chosen:continue
  vertices,faces,uv,which,slots=e.mesh(o['mesh']);world=e.world_points(vertices,o['matrix'])
  if np.linalg.det(o['matrix'][:3,:3])<0:faces=faces[:,::-1]
  for mi in chosen:
   tr=world[faces[which==mi]];n=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(n,axis=1);tr=tr[(n[:,1]<-.7*np.maximum(length,1e-9))&(length>1e-6)]
   if not len(tr):continue
   raw=tr.astype('<f4').tobytes();stream.write(raw);records.append({'id':o['name']+'|'+str(mi),'sourceObject':o['name'],'material':names.get(slots[mi],''),'role':roles.street_role(o['name'],names.get(slots[mi],'')),'faces':len(tr),'byteOffset':offset,'byteLength':len(raw),'bounds':{'min':tr.min(axis=(0,1)).tolist(),'max':tr.max(axis=(0,1)).tolist()}});offset+=len(raw)
stream.close();data=(out/'downward.f32').read_bytes();report={'coordinateSpace':'native-y-up','binary':'downward.f32','binarySha256':hashlib.sha256(data).hexdigest(),'groups':len(records),'faces':sum(r['faces'] for r in records),'records':records,'physicalFloorsAdded':0};(out/'report.json').write_text(json.dumps(report,separators=(',',':')));e.b.close();print(json.dumps({k:v for k,v in report.items() if k!='records'}))
