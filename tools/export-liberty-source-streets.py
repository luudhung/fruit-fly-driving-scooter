#!/usr/bin/env python3
"""Audit/export all original street candidates, preserving exact placed faces.
The separate review inventory includes rejected structural surfaces; rejected
faces never become physics. Original .blend is mmap-read only.
"""
import argparse,collections,hashlib,importlib.util,json,re,shutil,time,struct
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from importlib.machinery import SourceFileLoader
roles=SourceFileLoader('street_roles',str(Path(__file__).with_name('liberty-street-classification.py'))).load_module()
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source');p.add_argument('output');p.add_argument('--bounds-cache',required=True);a=p.parse_args();out=Path(a.output)
if out.exists():raise RuntimeError('Refusing to overwrite source street audit')
out.mkdir(parents=True);shutil.copyfile(a.bounds_cache,out/'source-bounds.json');spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);e=m.Exporter(SimpleNamespace(input=a.source,output=str(out),tile_size=256,texture_size=256,exterior_only=True));e.prepare();restored_submerged=[]
# The visual export deliberately drops submerged objects. Recover only placed
# street/tunnel objects for the physics inventory, never library prototypes or
# the explicit tunnel-box test model. Dry/enclosure permission is audited later.
for obj in e.objects:
 if obj.get('skip') or 'sourceMin' not in obj or e.filter_reason(obj)!='submerged-detail' or not roles.INFRASTRUCTURE.search(obj['name']) or re.search(r'test|seafloor|seabed|riverbed|oceanfloor',obj['name'],re.I):continue
 low=np.array(obj['sourceMin']);high=np.array(obj['sourceMax']);mid=(low+high)/2
 if np.allclose(obj['matrix'],np.eye(4),atol=1e-5) and max(abs(mid[0]),abs(mid[1]))<450:continue
 if not re.search(r'\.\d+$',obj['name']):continue
 tx=int(np.floor((mid[0]-e.center[0])/256));tz=int(np.floor((-mid[1]+e.center[1])/256));obj['tile']=f'{tx}_{tz}';e.groups[obj['tile']].append(obj);restored_submerged.append(obj['name'])
names={address:e.b.id_name(block) for address,block in e.materialblocks.items()};records=[];review=[];totals=collections.Counter();start=time.monotonic();offset=0;geometry=out/'source-streets.f32';stream=geometry.open('wb');all_materials=collections.Counter()
for tile,objects in sorted(e.groups.items()):
 for o in objects:
  mesh=e.meshblocks[o['mesh']];e.scope(o['mesh']);count=e.b.read(mesh,'totcol');slots=e.block_array(e.b.read(mesh,'mat'),'<u8',count).tolist() if count else [];materials=[names.get(v,'') for v in slots];candidate=roles.INFRASTRUCTURE.search(o['name']) or any(roles.ROAD.search(n)or roles.WALK.search(n) for n in materials)
  if not candidate:continue
  vertices,faces,uv,which,slots=e.mesh(o['mesh']);world=e.world_points(vertices,o['matrix']);
  if np.linalg.det(o['matrix'][:3,:3])<0:faces=faces[:,::-1]
  fingerprint=hashlib.sha256(vertices.tobytes()+faces.tobytes()+which.tobytes()+o['matrix'].tobytes()).hexdigest()
  for mi in np.unique(which):
   material=names.get(slots[int(mi)],'') if 0<=int(mi)<len(slots) else '';triangles=world[faces[which==mi]];n=np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0]);length=np.linalg.norm(n,axis=1);tr=triangles[(n[:,1]>.7*np.maximum(length,1e-9))&(length>1e-6)];
   if not len(tr):continue
   role=roles.street_role(o['name'],material);old=e.semantic(o['name'],material);all_materials[material]+=len(tr)
   row={'id':o['name']+'|'+str(int(mi)),'sourceObject':o['name'],'sourceTile':tile,'sourceMaterial':material,'faces':len(tr),'oldRole':old,'role':role,'bounds':{'min':tr.min(axis=(0,1)).tolist(),'max':tr.max(axis=(0,1)).tolist()},'sourceGeometrySha256':fingerprint}
   if role:
    raw=tr.astype('<f4').tobytes();stream.write(raw);row['byteOffset']=offset;row['byteLength']=len(raw);row['floorSha256']=hashlib.sha256(raw).hexdigest();offset+=len(raw);records.append(row);totals[role]+=len(tr);totals['belowSeaFaces']+=int((tr[:,:,1].max(axis=1)<-.5).sum())
   else:review.append(row);totals['excludedUpwardFaces']+=len(tr)
 e.log('all-source-streets',tile=tile,acceptedFaces=totals['road']+totals['walk'],candidateObjects=len(records),elapsed=round(time.monotonic()-start,1))
stream.close();stat=Path(a.source).stat();report={'version':1,'coordinateSpace':'native-y-up','sourceScene':{'bytes':stat.st_size,'mtimeNs':stat.st_mtime_ns,'modified':False},'sourcePlacedObjects':sum(map(len,e.groups.values())),'sourceCandidateGroups':len(records)+len(review),'restoredSubmergedStreetObjects':restored_submerged,'acceptedGroups':len(records),'acceptedFaces':totals['road']+totals['walk'],'totals':dict(totals),'binary':geometry.name,'binaryBytes':offset,'binarySha256':hashlib.sha256(geometry.read_bytes()).hexdigest(),'sourceVerticesMoved':0,'classification':'material-first structural exclusion, all placed street candidates, normalY>.7; includes source underground streets for separate dry-floor verification','records':records,'review':review,'materials':dict(all_materials)};(out/'source-streets.json').write_text(json.dumps(report,separators=(',',':')));e.b.close();print(json.dumps({k:v for k,v in report.items() if k not in ['records','review','materials']}),flush=True)
