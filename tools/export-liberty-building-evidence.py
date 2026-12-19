#!/usr/bin/env python3
"""Read-only source evidence for every existing building-group alias.
No mesh, building footprint, entrance, source texture or private state is edited.
"""
import argparse,collections,hashlib,importlib.util,json,re,shutil,time
from pathlib import Path
from types import SimpleNamespace
import numpy as np
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source');p.add_argument('groups');p.add_argument('output');p.add_argument('--bounds-cache',required=True);p.add_argument('--all-building-candidates',action='store_true');p.add_argument('--facades',action='store_true');a=p.parse_args();out=Path(a.output)
if out.exists():raise RuntimeError('Refusing to overwrite source evidence')
out.mkdir(parents=True);shutil.copyfile(a.bounds_cache,out/'source-bounds.json');groups=json.loads(Path(a.groups).read_text());spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);e=m.Exporter(SimpleNamespace(input=a.source,output=str(out),tile_size=256,texture_size=256,exterior_only=True));e.prepare();placed={o['name']:o for values in e.groups.values() for o in values};names={address:e.b.id_name(block) for address,block in e.materialblocks.items()};wanted={name for g in groups for name in g['aliases']};objects=[];missing=[];start=time.monotonic();initial=Path(a.source).stat()
original_aliases=len(wanted);facades=(out/'facades.f32').open('wb') if a.facades else None;facade_offset=0
if a.all_building_candidates:
 body_material=re.compile(r'brick|brck|brk|roof|window|(?:^|_)win(?:[0-9_]|$)|resi|tenem|storefront|shopfront|facade|concreterender|brownst|apartment|apt_',re.I)
 body_name=re.compile(r'building|bldg|house|apart|resid|mansion|office|hotel|hospital|school|church|cathedral|^bkn_bush_proj',re.I)
 for o in placed.values():
  low=o['sourceMin'];high=o['sourceMax'];dx,dz,height=high[0]-low[0],high[1]-low[1],high[2]-low[2]
  if height<4 or min(dx,dz)<3 or dx*dz<25:continue
  mesh=e.meshblocks[o['mesh']];e.scope(o['mesh']);count=e.b.read(mesh,'totcol');slots=e.block_array(e.b.read(mesh,'mat'),'<u8',count).tolist() if count else []
  if body_name.search(o['name']) or any(body_material.search(names.get(address,'')) for address in slots):wanted.add(o['name'])
 print(json.dumps({'stage':'body-candidate-selection','existingAliases':original_aliases,'selectedObjects':len(wanted)}),flush=True)
for i,name in enumerate(sorted(wanted)):
 o=placed.get(name)
 if o is None:missing.append({'name':name,'foundInSource':name in e.objects_by_name,'filteredReason':e.filter_reason(e.objects_by_name[name]) if name in e.objects_by_name else None});continue
 vertices,faces,uv,which,slots=e.mesh(o['mesh']);world=e.world_points(vertices,o['matrix'])
 if np.linalg.det(o['matrix'][:3,:3])<0:faces=faces[:,::-1]
 tr=world[faces];normal=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);twice=np.linalg.norm(normal,axis=1);ny=normal[:,1]/np.maximum(twice,1e-12);area=twice/2;centres=tr.mean(axis=1);lo=world.min(axis=0);hi=world.max(axis=0);materials=[]
 for mi in np.unique(which):
  pick=which==mi;material=names.get(slots[int(mi)],'') if 0<=int(mi)<len(slots) else '';surface=float(area[pick].sum());vertical=pick&(np.abs(ny)<.35);up=pick&(ny>.7);down=pick&(ny<-.7)
  row={'name':material,'faces':int(pick.sum()),'area':round(surface,4),'verticalArea':round(float(area[vertical].sum()),4),'upArea':round(float(area[up].sum()),4),'downArea':round(float(area[down].sum()),4),'upperUpArea':round(float(area[up&(centres[:,1]>lo[1]+(hi[1]-lo[1])*.65)].sum()),4),'bounds':{'min':tr[pick].min(axis=(0,1)).tolist(),'max':tr[pick].max(axis=(0,1)).tolist()}}
  if facades:
   raw=tr[vertical&(area>1e-6)].astype('<f4').tobytes();facades.write(raw);row.update({'facadeByteOffset':facade_offset,'facadeByteLength':len(raw),'facadeFaces':len(raw)//36});facade_offset+=len(raw)
  materials.append(row)
 row={'name':name,'mesh':e.b.id_name(e.meshblocks[o['mesh']]),'tile':o['tile'],'bounds':{'min':lo.tolist(),'max':hi.tolist()},'faces':len(faces),'sourceGeometrySha256':hashlib.sha256(vertices.tobytes()+faces.tobytes()+which.tobytes()+o['matrix'].tobytes()).hexdigest(),'materials':materials};objects.append(row)
 if i%100==0:print(json.dumps({'objects':i,'faces':sum(o['faces'] for o in objects),'seconds':round(time.monotonic()-start,1)}),flush=True)
# Nearby placed source names expose cases where a catalogue alias is only a
# trim/light overlay on a larger building. Bounds are inspection candidates,
# never automatic reassignment of tenants or doors.
nearby={}
for g in groups:
 if not re.search(r'curb|gutter|nitewin|nightl|ghostad|sgn|emis|cabl|boardwalk',g['id'],re.I):continue
 lo=np.array(g['bounds']['min']);hi=np.array(g['bounds']['max']);centre=(lo+hi)/2;options=[]
 for o in placed.values():
  if o['name'] in g['aliases']:continue
  a0=o['sourceMin'];b0=o['sourceMax'];a1=np.array([a0[0]-e.center[0],a0[2],-b0[1]+e.center[1]]);b1=np.array([b0[0]-e.center[0],b0[2],-a0[1]+e.center[1]])
  if b1[1]-a1[1]<5:continue
  gap=np.maximum(np.maximum(lo-b1,a1-hi),0);distance=float(np.linalg.norm(gap[[0,2]]))
  if distance<=3 and abs((a1[1]+b1[1])/2-centre[1])<50:options.append({'name':o['name'],'distanceXZ':distance,'bounds':{'min':a1.tolist(),'max':b1.tolist()}})
 options.sort(key=lambda o:(o['distanceXZ'],abs((np.array(o['bounds']['min'])+o['bounds']['max'])[1]/2-centre[1]),o['name']));nearby[g['id']]=options[:15]
if facades:facades.close()
final=Path(a.source).stat();assert(initial.st_size,initial.st_mtime_ns)==(final.st_size,final.st_mtime_ns);report={'version':1,'sourceSceneBytes':initial.st_size,'sourceMtimeNs':initial.st_mtime_ns,'sourceModified':False,'coordinateSpace':'native-y-up','sourceVerticesMoved':0,'groups':len(groups),'existingAliases':original_aliases,'selectedObjects':len(wanted),'objects':objects,'missing':missing,'nearbySourceObjects':nearby,**({'facadeBinary':'facades.f32','facadeBytes':facade_offset,'facadeSha256':hashlib.sha256((out/'facades.f32').read_bytes()).hexdigest()} if a.facades else {})};(out/'evidence.json').write_text(json.dumps(report,separators=(',',':')));e.b.close();print(json.dumps({'groups':len(groups),'selectedObjects':len(wanted),'objects':len(objects),'missing':len(missing),'seconds':round(time.monotonic()-start,1)}),flush=True)
