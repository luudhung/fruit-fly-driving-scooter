#!/usr/bin/env python3
"""Stream a GTA IV Blender scene into spatial, browser-ready glTF tiles.

Never starts Blender or loads the complete .blend into RAM. Only one mesh/tile
is decoded at once; embedded source textures are downsampled on demand. Requires
numpy and Pillow; fast-simplification is optional for the silhouette overview.
"""
from __future__ import annotations
import argparse, collections, functools, hashlib, importlib.util, io, json, math, os, re, struct, subprocess, sys, time, shutil
from pathlib import Path
import numpy as np
from importlib.machinery import SourceFileLoader
_bridge_cable_policy=SourceFileLoader("liberty_bridge_cable_policy",str(Path(__file__).with_name("liberty-bridge-cable-policy.py"))).load_module()
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'work/liberty-python'))
try:import fast_simplification
except ImportError:fast_simplification=None
spec=importlib.util.spec_from_file_location('blend_dna',Path(__file__).with_name('inspect-liberty-blend.py'));module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);BlendFile=module.BlendFile

class Exporter:
 def __init__(self,args):
  self.args=args;self.out=Path(args.output);self.out.mkdir(parents=True,exist_ok=True);(self.out/'tiles').mkdir(exist_ok=True);(self.out/'textures').mkdir(exist_ok=True)
  self.blend=BlendFile(args.input);self.b=self.blend;self.start=time.time();self.texture_cache={};self.material_cache={};self.errors=[];self.nav=[];self.facilities=[];self.filtered=collections.Counter();self.filtered_triangles=0;self.nav_count=0;self.spawn_point=None;self.spawn_tile=None;self.spawn_score=float("inf")
  self.meshblocks={x['address']:x for x in self.b.blocks if x['code']=='ME'}
  self.materialblocks={x['address']:x for x in self.b.blocks if x['code']=='MA'}
  self.imageblocks={x['address']:x for x in self.b.blocks if x['code']=='IM'}
  self.block_positions={x['address']:i for i,x in enumerate(self.b.blocks) if x['code']!='DATA'};self.data_scope={}
  self.images_by_name={self.b.id_name(x).lower():x for x in self.imageblocks.values()}
  self.objects=[]
  for block in self.b.blocks:
   if block['code']!='OB' or self.b.read(block,'type')!=1:continue
   if self.b.read(block,'restrictflag')&4:continue
   data=self.b.read(block,'data')
   if data not in self.meshblocks:continue
   matrix=np.array(self.b.read(block,'obmat'),dtype=np.float64).reshape(4,4).T
   self.objects.append({'name':self.b.id_name(block),'mesh':data,'matrix':matrix,'parent':self.b.read(block,'parent')})
  self.objects_by_name={obj['name']:obj for obj in self.objects}
  self.log('indexed',objects=len(self.objects),meshes=len(self.meshblocks),images=len(self.imageblocks))
 def log(self,stage,**extra):print(json.dumps({'stage':stage,'seconds':round(time.time()-self.start,1),**extra}),flush=True)
 def scope(self,address):
  result={};index=self.block_positions.get(address,-1)+1
  while index<len(self.b.blocks) and self.b.blocks[index]['code']=='DATA':
   block=self.b.blocks[index];result[block['address']]=block;index+=1
  self.data_scope=result
 def resolve(self,address):return self.data_scope.get(address) or self.b.by_address.get(address)
 def block_array(self,address,dtype,count):
  block=self.resolve(address)
  if not block or np.dtype(dtype).itemsize*count>block['bytes']:raise ValueError(f'Missing/truncated pointer {address}')
  self.b.file.seek(block['offset']);return np.fromfile(self.b.file,dtype=dtype,count=count)
 def field_at(self,block,key,offset=0):
  copy={**block,'offset':block['offset']+offset};return self.b.read(copy,key)
 def layers(self,mesh,key):
  f=self.b.fields(mesh['dna'])[key];self.b.file.seek(mesh['offset']+f['offset']);raw=self.b.file.read(f['bytes']);index=self.b.struct_by_name['CustomData'];fields=self.b.fields(index)
  address=struct.unpack_from('<Q',raw,fields['layers']['offset'])[0];count=struct.unpack_from('<i',raw,fields['totlayer']['offset'])[0]
  block=self.resolve(address)
  if not block:return[]
  size=self.b.lengths[self.b.structs[self.b.struct_by_name['CustomDataLayer']][0]];result=[]
  for n in range(count):
   layer={**block,'dna':self.b.struct_by_name['CustomDataLayer'],'offset':block['offset']+n*size}
   result.append({k:self.b.read(layer,k) for k in ['type','name','data']})
  return result
 @functools.lru_cache(maxsize=12)
 def mesh(self,address):
  mesh=self.meshblocks[address];self.scope(address);n=self.b.read(mesh,'totvert');count=self.b.read(mesh,'totpoly');loops=self.b.read(mesh,'totloop')
  vertex_pointer=self.b.read(mesh,'mvert')
  if self.resolve(vertex_pointer) and self.resolve(vertex_pointer)['bytes']>=n*16:vert=self.block_array(vertex_pointer,np.dtype([('co','<f4',(3,)),('tail','u1',(4,))]),n)['co'].copy()
  elif self.resolve(vertex_pointer) and self.resolve(vertex_pointer)['bytes']==n*12:vert=self.block_array(vertex_pointer,'<f4',n*3).reshape(-1,3)
  else:
   layers=self.layers(mesh,'vdata');position=next((l for l in layers if l['name']=='position'),None)
   if not position:raise ValueError('Missing position layer '+repr({'layers':layers,'vertices':n,'pointer':vertex_pointer,'block':self.b.by_address.get(vertex_pointer),'mesh':self.b.id_name(mesh)}))
   vert=self.block_array(position['data'],'<f4',n*3).reshape(-1,3)
  poly=self.block_array(self.b.read(mesh,'mpoly'),np.dtype([('start','<i4'),('count','<i4'),('material','<i2'),('flag','u1'),('pad','u1')]),count)
  loop=self.block_array(self.b.read(mesh,'mloop'),np.dtype([('v','<u4'),('e','<u4')]),loops)['v'].copy()
  uv=None
  for layer in self.layers(mesh,'ldata'):
   if layer['type']==49 or layer['name'].lower() in ['uvmap','uvmap.001']:
    block=self.resolve(layer['data'])
    if block and block['bytes']==loops*8:uv=self.block_array(layer['data'],'<f4',loops*2).reshape(-1,2);break
   if layer['type']==16:
    block=self.resolve(layer['data'])
    if block and block['bytes']==loops*12:uv=self.block_array(layer['data'],np.dtype([('uv','<f4',(2,)),('flag','<i4')]),loops)['uv'].copy();break
  # Current source consists of triangles; retain a fan fallback for other saves.
  if np.all(poly['count']==3):corner=poly['start'][:,None]+np.arange(3);material=poly['material'].copy()
  else:
   corner=[];material=[]
   for p in poly:
    for j in range(1,p['count']-1):corner.append([p['start'],p['start']+j,p['start']+j+1]);material.append(p['material'])
   corner=np.asarray(corner,dtype=np.int32);material=np.asarray(material,dtype=np.int16)
  faces=loop[corner];tex=uv[corner] if uv is not None else None
  mats=self.block_array(self.b.read(mesh,'mat'),'<u8',max(0,self.b.read(mesh,'totcol'))).tolist() if self.b.read(mesh,'totcol') else []
  return vert,faces,tex,material,mats
 def packed_image(self,image):
  self.scope(image['address']);packed=self.b.read(image,'packedfile')
  if not packed:
   first=(self.b.read_listbase(image,'packedfiles') or [0])[0];block=self.resolve(first)
   if block:
    packed=self.b.read(block,'packedfile')
  block=self.resolve(packed)
  if not block:return None
  size=self.b.read(block,'size');data=self.resolve(self.b.read(block,'data'))
  if not data or not size or size>data['bytes']:return None
  self.b.file.seek(data['offset']);return self.b.file.read(size)
 def material(self,address):
  if address in self.material_cache:return self.material_cache[address]
  block=self.materialblocks.get(address);name=self.b.id_name(block) if block else 'default';key=name.lower();image=self.images_by_name.get(key+'.tga') or self.images_by_name.get(key)
  if not image and block:
   self.scope(address);tree=self.resolve(self.b.read(block,'nodetree'))
   if tree:
    nextnode=(self.b.read_listbase(tree,'nodes') or [0])[0]
    while nextnode:
     node=self.resolve(nextnode)
     if not node:break
     linked=self.b.read(node,'id')
     if linked in self.imageblocks:
      image=self.imageblocks[linked];break
     nextnode=self.b.read(node,'next')
  texture=None;color=[.48,.48,.48,1]
  if block:
   rgb=[self.b.read(block,k) for k in ['r','g','b']]
   if all(v is not None for v in rgb):color=[*rgb,1]
  if image:
   imagekey=image['address'];texture=self.texture_cache.get(imagekey)
   if texture is None:
    filename=hashlib.sha256(self.b.id_name(image).encode()).hexdigest()[:16]+'.webp'
    cached=Path(self.args.texture_cache)/filename if getattr(self.args,'texture_cache',None) else None
    if cached and not cached.exists():cached=Path(self.args.texture_cache)/'textures'/filename
    packed=cached.read_bytes() if cached and cached.exists() else self.packed_image(image)
    if packed:
     try:
      im=Image.open(io.BytesIO(packed));im.thumbnail((self.args.texture_size,self.args.texture_size));alpha=im.mode in ['RGBA','LA'] and im.getextrema()[-1][0]<255
      im=im.convert('RGBA' if alpha else 'RGB');rgb=im.convert('RGB').resize((1,1)).getpixel((0,0));color=[*((v/255)**2.2 for v in rgb),1]
      target=self.out/'textures'/filename
      if not target.exists():im.save(target,format='WEBP',quality=76,method=3)
      texture={'url':'textures/'+filename,'bytes':target.stat().st_size,'width':im.width,'height':im.height,'alpha':alpha,'color':color};self.texture_cache[imagekey]=texture
     except Exception as error:self.errors.append({'texture':self.b.id_name(image),'error':str(error)});self.texture_cache[imagekey]=False
    else:self.texture_cache[imagekey]=False
   if texture:color=texture['color']
  value={'name':name,'color':color,'texture':texture or None};self.material_cache[address]=value;return value
 def world_points(self,vertices,matrix):
  p=vertices@matrix[:3,:3].T+matrix[:3,3];return np.stack((p[:,0]-self.center[0],p[:,2],-p[:,1]+self.center[1]),axis=1).astype(np.float32)
 def prepare(self):
  bounds_path=self.out/'source-bounds.json'
  if bounds_path.exists():
   saved=json.loads(bounds_path.read_text());self.center=saved['sourceCenter'];bounds=saved['bounds'];by_name={o['name']:o for o in saved['objects']}
   for obj in self.objects:
    if obj['name'] in by_name:obj.update(by_name[obj['name']])
    else:obj['skip']=True
  else:
   minimum=np.full(3,np.inf);maximum=-minimum;meshbounds={};rows=[]
   for i,obj in enumerate(self.objects):
    if obj['mesh'] not in meshbounds:
     v,*_=self.mesh(obj['mesh']);meshbounds[obj['mesh']]=(v.min(axis=0),v.max(axis=0))
    low,high=meshbounds[obj['mesh']];corners=np.array([[x,y,z] for x in [low[0],high[0]] for y in [low[1],high[1]] for z in [low[2],high[2]]]);p=corners@obj['matrix'][:3,:3].T+obj['matrix'][:3,3];a=p.min(axis=0);b=p.max(axis=0)
    # Corrupt/placeholder transforms cannot define the streaming world extent.
    if not np.isfinite(a).all() or max(b-a)>10000:obj['skip']=True;continue
    minimum=np.minimum(minimum,a);maximum=np.maximum(maximum,b);obj['sourceMin']=a.tolist();obj['sourceMax']=b.tolist();rows.append({'name':obj['name'],'sourceMin':a.tolist(),'sourceMax':b.tolist()})
    if i%3000==0:self.log('bounds',processed=i)
   self.center=((minimum+maximum)/2)[:2].tolist();bounds={'min':[float(minimum[0]-self.center[0]),float(minimum[2]),float(-maximum[1]+self.center[1])],'max':[float(maximum[0]-self.center[0]),float(maximum[2]),float(-minimum[1]+self.center[1])]};bounds_path.write_text(json.dumps({'sourceCenter':self.center,'bounds':bounds,'objects':rows}))
  self.bounds=bounds;self.groups=collections.defaultdict(list);retained_min=np.full(3,np.inf);retained_max=-retained_min
  for obj in self.objects:
   if obj.get('skip') or 'sourceMin' not in obj:continue
   reason=self.filter_reason(obj)
   if reason:
    self.filtered[reason]+=1;self.filtered_triangles+=self.b.read(self.meshblocks[obj['mesh']],'totpoly');continue
   low=np.array(obj['sourceMin']);high=np.array(obj['sourceMax']);mid=(low+high)/2;tx=math.floor((mid[0]-self.center[0])/self.args.tile_size);tz=math.floor((-mid[1]+self.center[1])/self.args.tile_size);obj['tile']=f'{tx}_{tz}';self.groups[obj['tile']].append(obj);retained_min=np.minimum(retained_min,low);retained_max=np.maximum(retained_max,high)
  self.bounds={'min':[float(retained_min[0]-self.center[0]),float(retained_min[2]),float(-retained_max[1]+self.center[1])],'max':[float(retained_max[0]-self.center[0]),float(retained_max[2]),float(-retained_min[1]+self.center[1])]}
  self.log('bounds-ready',bounds=self.bounds,sourceCenter=self.center,tiles=len(self.groups),filteredObjects=sum(self.filtered.values()),filteredTriangles=self.filtered_triangles,filterReasons=dict(self.filtered))
 def filter_reason(self,obj):
  name=obj['name'].lower()
  if getattr(self.args,'exterior_only',False):
   if re.search(r'(?:^|_)(?:int(?:heart|d|dtl[0-9]*)?|interior|inside|room)(?:_|\.|\d)|statue_(?:staircase|bannister)',name):return 'interior-detail'
   if re.search(r'seafloor|seabed|riverbed|oceanfloor',name) or obj.get('sourceMax',[0,0,0])[2]<-.5:return 'submerged-detail'
   low=np.array(obj.get('sourceMin',[9999,9999,0]));high=np.array(obj.get('sourceMax',[9999,9999,0]));mid=(low+high)/2
   if np.allclose(obj['matrix'],np.eye(4),atol=1e-5) and max(abs(mid[0]),abs(mid[1]))<450 and max(high[:2]-low[:2])<1000:return 'unplaced-origin-cluster'
  # The source retains unplaced model-library originals alongside placed .001 copies.
  # Their identity transforms stack thousands of complete models at source origin.
  placed=self.objects_by_name.get(obj['name']+'.001')
  if placed is not None and np.allclose(obj['matrix'],np.eye(4),atol=1e-5) and not np.allclose(placed['matrix'],np.eye(4),atol=1e-5):return 'unplaced-library-prototypes'
  extent=np.array(obj['sourceMax'])-np.array(obj['sourceMin']);span=float(max(extent));height=float(extent[2])
  # Suspension/structural cables are not disposable utility wires.
  if _bridge_cable_policy.is_bridge_cable_object(obj["name"]):return None
  # Road surfaces, entrances, major structure and vegetation always survive.
  if re.search(r'(?:road|asphalt|tarmac|highway|freeway|ground|terrain|pave|sidewalk|step|stair|door|entry|entrance|facade|bridge|tree|vegetation|bush|hedge)',name):return None
  if re.search(r'(?:wire|cable|graffiti|graff|decal|trash|rubbish|garbage|litter|dumpster|binbag)',name):return 'wires-decals-trash'
  if span<18 and re.search(r'(?:roof.*(?:det|detail|vent)|(?:vent|aircon|air_cond|acunit|antenna|aerial|satdish|satellite|chimney))',name):return 'small-roof-detail'
  if span<4 and height<3 and re.search(r'(?:prop|bottle|can_|cup_|paper|crate|cardboard|rubble|debris)',name):return 'tiny-props'
  return None
 def semantic(self,name,material):
  s=(name+' '+material).lower()
  if re.search(r'(?:pave|sidewalk|pavement|footpath)',s):return 'walk'
  # Pedestrian-crossing slabs and plain junction asphalt are road surfaces,
  # even when their owning object is named overpass/alley instead of road.
  if re.fullmatch(r'(?:dc_)?(?:pedcross[a-z0-9_]*|juncsmooth[0-9]*)',material.lower()) and not re.search(r'(?:sign|bill|lamp|wire|rail|overlay|olay|decal)',name,re.I):return 'road'
  if re.fullmatch(r'brg(?:centsecixr|secixr|stne(?:estend|wstend[a-c]))_+mh12\.model\.\d+',name,re.I) and re.fullmatch(r'(?:tf_HarlemBridge1|dc_juncconcrete02)',material,re.I):return 'road'
  if re.search(r'(?:road|asphalt|tarmac|highway|freeway|rdcrn)',s) and not re.search(r'(?:sign|bill|lamp|wire|rail|overlay|olay|decal)',s):return 'road'
  # These source names identify actual pedestrian floors missed by the older
  # road-only matcher. Structural tops never become road just because their
  # object happens to be part of a bridge.
  if re.search(r'(?:rail|track|sleeper|girder|strut|fence|cable|wire|pipe|lamp|light|sign|bill|barrier|bannister|handrail|roof|ceiling|canop|wall|pillar|support|ivy|graff|decal|overlay|olay|glue|glow|water|glass|window|door)',material,re.I):return None
  if re.search(r'(?:rail|ltrain|ivy|rocks|drlct|glow|sign|support|piles)',name,re.I):return None
  if re.search(r'(?:walk|footpath|footbridge|footway|pedestrian|pedbridge|ped_bridge|(?:^|_)path|path(?:\d|_)|concretepath|cobblepath|stonepath|plaza|courtyard|promenade|boardwalk|stair|step)',s):return 'walk'
  if re.search(r'(?:bridge|brdg|brdge|flyover|overpass|underpass|tunnel|tunl|tunnl)',name,re.I) and re.search(r'(?:concret|(?:^|_)conc(?:\d|_)|bridgewood|metwalk|dockgrnd|pathtile|bridgetile|bridgefloor|deck|^tf_bridge$)',material,re.I):return 'walk'
  return None
 def tile(self,key,objects,overview):
  road_surfaces=[]
  glb=GLB('../');tile_min=np.full(3,np.inf);tile_max=-tile_min;groups=collections.defaultdict(lambda: {'p':[],'uv':[]});overviewp=[];overviewf=[];overviewc=[];ovoffset=0;triangles=0
  for obj in objects:
   vertices,faces,tex,materials,mats=self.mesh(obj['mesh']);points=self.world_points(vertices,obj['matrix']);tile_min=np.minimum(tile_min,points.min(axis=0));tile_max=np.maximum(tile_max,points.max(axis=0))
   if np.linalg.det(obj['matrix'][:3,:3])<0:faces=faces[:,::-1];tex=tex[:,::-1] if tex is not None else None
   for material_idx in np.unique(materials):
    selection=materials==material_idx;f=faces[selection];p=points[f].reshape(-1,3);address=mats[int(material_idx)] if 0<=int(material_idx)<len(mats) else 0;mat=self.material(address);uv=tex[selection].reshape(-1,2).copy() if tex is not None else np.zeros((len(p),2),dtype=np.float32);uv[:,1]=1-uv[:,1]
    kind=self.semantic(obj['name'],mat['name'])
    tr=p.reshape(-1,3,3);norm=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(norm,axis=1);up=(norm[:,1]>.7*np.maximum(length,1e-8))&(length>1)
    if kind:
     for a,b,c in tr[up]:self.nav.append({'a':a.round(3).tolist(),'b':b.round(3).tolist(),'c':c.round(3).tolist(),'kind':kind,'name':obj['name'],'material':mat['name']})
    keep=np.ones(len(tr),dtype=bool)
    if getattr(self.args,'exterior_only',False):keep &= tr[:,:,1].max(axis=1)>=-.5
    if getattr(self.args,'procedural_park',False) and obj['name'].startswith('parkpiece') and mat['name'].lower() in ['hash_edb1c264','abs-leafyabs-leafy-a','cp_hold']:keep[:]=False
    if kind and getattr(self.args,'procedural_roads',False):
     floors=(norm[:,1]>.7*np.maximum(length,1e-8))&(length>1e-8)
     for a,b,c in tr[floors&keep]:road_surfaces.append({'a':a.round(3).tolist(),'b':b.round(3).tolist(),'c':c.round(3).tolist(),'kind':kind})
     keep &= ~floors
    if keep.any():
     groups[address]['p'].append(tr[keep].reshape(-1,3));groups[address]['uv'].append(uv.reshape(-1,3,2)[keep].reshape(-1,2));triangles+=int(keep.sum())
   # A per-object silhouette QEM overview, with real material-average colors.
   if len(faces)>8 and (max(points.max(axis=0)-points.min(axis=0))>8 or self.semantic(obj['name'],'') is not None):
    target=max(4,int(len(faces)*self.args.overview_ratio));p,inverse=np.unique(np.round(points,3),axis=0,return_inverse=True);f=inverse[faces]
    if fast_simplification:
     try:p,f=fast_simplification.simplify(p,f.astype(np.int32),target_count=target,agg=8)
     except Exception:pass
    if len(f)>target*4 and len(f)>1000:
     # Preserve geometry rather than sampling arbitrary triangles into holes.
     continue
    color=self.material(mats[0] if mats else 0)['color'][:3];overviewp.append(p.astype(np.float32));overviewf.append(f.astype(np.uint32)+ovoffset);overviewc.append(np.tile(np.array(color,dtype=np.float32),(len(p),1)));ovoffset+=len(p)
   if not re.search(r'(?:road|ground|terrain|pave|wire|lamp|tree|sign|billboard|rail|water|bridge|prop|light)',obj['name'],re.I):
    low=points.min(axis=0);high=points.max(axis=0)
    if high[1]-low[1]>3 and max(high[0]-low[0],high[2]-low[2])>5:self.facilities.append({'id':obj['name'],'kind':'building','x':float((low[0]+high[0])/2),'y':float(low[1]),'z':float((low[2]+high[2])/2),'bounds':{'min':low.tolist(),'max':high.tolist()}})
  primitives=[];atlas_bytes=0
  # A per-tile atlas stores UV wrapping in the shader, not baked UV coordinates.
  # Source texture repeat coordinates are retained without introducing seams.
  entries=[];seen={}
  for address in groups:
   mat=self.material(address);key_=mat['texture']['url'] if mat['texture'] else 'solid:'+str(mat['color'])
   if key_ not in seen:seen[key_]=len(entries);entries.append(mat)
  pages=[]
  for page_start in range(0,len(entries),225):
   page=entries[page_start:page_start+225];grid=math.ceil(math.sqrt(len(page)));cell=getattr(self.args,'atlas_cell_size',128);inner=cell-4;size=2**math.ceil(math.log2(grid*cell));atlas=Image.new('RGBA',(size,size),(128,128,128,255))
   for idx,mat in enumerate(page):
    left=(idx%grid)*cell;top=(idx//grid)*cell;texture=mat['texture']
    if texture:im=Image.open(self.out/texture['url']).convert('RGBA').resize((inner,inner),Image.Resampling.LANCZOS)
    else:im=Image.new('RGBA',(inner,inner),tuple(round(max(0,min(1,v))**(1/2.2)*255) for v in mat['color'][:3])+(255,))
    atlas.paste(im,(left+2,top+2));atlas.paste(im.crop((0,0,inner,1)).resize((inner,2)),(left+2,top));atlas.paste(im.crop((0,inner-1,inner,inner)).resize((inner,2)),(left+2,top+cell-2));atlas.paste(im.crop((0,0,1,inner)).resize((2,cell)),(left,top));atlas.paste(im.crop((inner-1,0,inner,inner)).resize((2,cell)),(left+cell-2,top))
   filename=f'atlas-{key}-{page_start//225}.webp';atlas.save(self.out/'textures'/filename,format='WEBP',quality=84,method=3);atlas_bytes+=size*size*4*4//3
   pages.append({'url':'textures/'+filename,'bytes':(self.out/'textures'/filename).stat().st_size,'width':size,'height':size,'alpha':True,'color':[1,1,1,1],'grid':grid})
  page_groups=collections.defaultdict(lambda:{'p':[],'uv':[],'c':[]})
  for address,group in groups.items():
   mat=self.material(address);key_=mat['texture']['url'] if mat['texture'] else 'solid:'+str(mat['color']);index=seen[key_];page_no=index//225;slot=index%225;page=pages[page_no];size=page['width'];grid=page['grid'];cell_size=getattr(self.args,'atlas_cell_size',128);cell=np.array([((slot%grid)*cell_size+2)/size,((slot//grid)*cell_size+2)/size,(cell_size-4)/size],dtype=np.float32);p=np.concatenate(group['p']);uv=np.concatenate(group['uv']);dest=page_groups[page_no];dest['p'].append(p);dest['uv'].append(uv);dest['c'].append(np.tile(cell,(len(p),1)))
  for page_no,group in page_groups.items():
   material={'name':'liberty-atlas-'+str(page_no),'color':[1,1,1,1],'texture':pages[page_no],'atlas':True};primitives.append(glb.primitive(np.concatenate(group['p']),uv=np.concatenate(group['uv']),colors=np.concatenate(group['c']),material=material))
  glb.add_mesh('tile:'+key,primitives);target=self.out/'tiles'/f'{key}.glb';glb.write(target)
  if self.args.simplify<1 and triangles:
   tool=Path(__file__).resolve().parents[1]/'work/liberty-node/node_modules/gltfpack/cli.js';optimized=target.with_suffix('.optimized.glb');report=target.with_suffix('.report.json')
   subprocess.run([self.args.node,str(tool),'-i',str(target),'-o',str(optimized),'-si',str(self.args.simplify),'-cc','-kn','-ke','-kv','-vc','16','-vtf','-tr','-r',str(report)],check=True,capture_output=True);optimized.replace(target)
   report_data=json.loads(report.read_text());triangles=report_data.get('render',{}).get('triangleCount',triangles);report.unlink()
  if overviewp:overview.add_mesh('tile:'+key,[overview.primitive(np.concatenate(overviewp),indices=np.concatenate(overviewf),colors=np.concatenate(overviewc))])
  textures={self.material(a)['texture']['url']:self.material(a)['texture'] for a in groups if self.material(a)['texture']};row={'id':key,'url':f'tiles/{key}.glb','bytes':target.stat().st_size,'triangles':triangles,'gpuBytes':triangles*3*32+atlas_bytes,'bounds':{'min':tile_min.tolist(),'max':tile_max.tolist()},'atlasPages':len(pages),'textures':[{'url':page['url'],'gpuBytes':page['width']*page['height']*4*4//3} for page in pages]}
  if getattr(self.args,'procedural_roads',False):
   roads=self.out/'road-surfaces';roads.mkdir(exist_ok=True);(roads/f'{key}.json').write_text(json.dumps({'triangles':road_surfaces},separators=(',',':')))
  navpath=self.out/'tiles'/f'{key}.nav.json';navpath.write_text(json.dumps({'coordinateSystem':'y-up','units':'metres','triangles':self.nav},separators=(',',':')))
  row['navigation']={'url':f'tiles/{key}.nav.json','triangles':len(self.nav),'bytes':navpath.stat().st_size}
  for triangle in self.nav:
   if self.nav_count:self.nav_writer.write(',')
   self.nav_writer.write(json.dumps(triangle,separators=(',',':')));self.nav_count+=1
   p=np.asarray([triangle['a'],triangle['b'],triangle['c']]);center=p.mean(axis=0);area=np.linalg.norm(np.cross(p[1]-p[0],p[2]-p[0]))*.5
   score=float(np.linalg.norm(center[[0,2]]-np.array([1100,1750])))+(0 if triangle['kind']=='road' else 1000)+(0 if area>=8 else 500)
   if score<self.spawn_score:self.spawn_point=center.tolist();self.spawn_tile=key;self.spawn_score=score
  self.nav.clear()
  self.log('tile',id=key,objects=len(objects),triangles=triangles,bytes=row['bytes'],materials=len(groups),textures=len(textures),navTriangles=row['navigation']['triangles']);return row
 def run(self):
  self.prepare();overview=GLB('');tiles=[];keys=sorted(self.groups);self.nav_writer=(self.out/'navigation-surfaces.json').open('w');self.nav_writer.write('{"coordinateSystem":"y-up","units":"metres","triangles":[')
  if getattr(self.args,'tiles',None):keys=[key for key in keys if key in self.args.tiles.split(',')]
  if self.args.sample:keys=sorted(keys,key=lambda key:abs(int(key.split('_')[0]))+abs(int(key.split('_')[1])))[:self.args.sample]
  for key in keys:tiles.append(self.tile(key,self.groups[key],overview))
  overview.write(self.out/'overview.glb')
  if overview.triangles>220000:
   tool=Path(__file__).resolve().parents[1]/'work/liberty-node/node_modules/gltfpack/cli.js';target=self.out/'overview.glb';optimized=self.out/'overview.optimized.glb';report=self.out/'overview.report.json';ratio=210000/overview.triangles
   subprocess.run([self.args.node,str(tool),'-i',str(target),'-o',str(optimized),'-si',str(ratio),'-cc','-kn','-ke','-kv','-vc','16','-r',str(report)],check=True,capture_output=True);optimized.replace(target);overview.triangles=json.loads(report.read_text())['render']['triangleCount'];report.unlink()
  self.nav_writer.write('],"facilities":'+json.dumps(self.facilities,separators=(',',':'))+'}');self.nav_writer.close()
  spawn=self.spawn_point or [0,100,0]
  manifest={'version':1,'name':'Liberty City','bounds':self.bounds,'sourceCenter':self.center,'units':'metres','spawn':{'position':[spawn[0],spawn[1]+1.7,spawn[2]],'heading':0,'tileId':self.spawn_tile},'overview':{'url':'overview.glb','bytes':(self.out/'overview.glb').stat().st_size,'triangles':overview.triangles},'tiles':tiles,'navigation':{'url':'navigation-surfaces.json','bytes':(self.out/'navigation-surfaces.json').stat().st_size},'source':{'fileBytes':Path(self.args.input).stat().st_size,'blenderVersion':self.b.version,'embeddedImages':len(self.imageblocks)},'stats':{'textures':len([v for v in self.texture_cache.values() if v]),'detailTriangles':sum(t['triangles'] for t in tiles),'filteredObjects':sum(self.filtered.values()),'filteredSourceTriangles':self.filtered_triangles,'filterReasons':dict(self.filtered),'navigationTriangles':self.nav_count,'materialErrors':self.errors}}
  (self.out/'manifest.json').write_text(json.dumps(manifest,indent=2));self.log('done',tiles=len(tiles),overviewTriangles=overview.triangles,navTriangles=self.nav_count,textures=manifest['stats']['textures']);self.b.close()
  subprocess.run([self.args.node,str(Path(__file__).with_name('verify-liberty-export.mjs')),str(self.out)],check=True)

class GLB:
 def __init__(self,prefix):
  self.prefix=prefix;self.data=bytearray();self.json={'asset':{'version':'2.0','generator':'Hansdrex streaming Blender DNA exporter'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'bufferViews':[],'accessors':[],'materials':[],'textures':[],'images':[],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}]};self.materials={};self.triangles=0
 def accessor(self,array,type_,component=5126,target=34962):
  array=np.ascontiguousarray(array);pad=(-len(self.data))%4;self.data.extend(b'\0'*pad);offset=len(self.data);raw=array.tobytes();self.data.extend(raw);view=len(self.json['bufferViews']);self.json['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(raw),'target':target});acc={'bufferView':view,'componentType':component,'count':len(array),'type':type_}
  if type_=='VEC3' and component==5126:acc['min']=array.min(axis=0).tolist();acc['max']=array.max(axis=0).tolist()
  self.json['accessors'].append(acc);return len(self.json['accessors'])-1
 def primitive(self,points,uv=None,indices=None,colors=None,material=None):
  points=np.asarray(points,dtype='<f4');attrs={'POSITION':self.accessor(points,'VEC3')};result={'attributes':attrs,'mode':4};faces=points.reshape(-1,3,3) if indices is None else points[indices]
  normals=np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0]);normals/=np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-12)
  if indices is None:attrs['NORMAL']=self.accessor(np.repeat(normals,3,axis=0).astype('<f4'),'VEC3');self.triangles+=len(points)//3
  else:
   result['indices']=self.accessor(np.asarray(indices,dtype='<u4').reshape(-1),'SCALAR',5125,34963);self.triangles+=len(indices)
   vertex_normals=np.zeros_like(points);np.add.at(vertex_normals,np.asarray(indices).reshape(-1),np.repeat(normals,3,axis=0));vertex_normals/=np.maximum(np.linalg.norm(vertex_normals,axis=1)[:,None],1e-12);attrs['NORMAL']=self.accessor(vertex_normals.astype('<f4'),'VEC3')
  if uv is not None:attrs['TEXCOORD_0']=self.accessor(np.asarray(uv,dtype='<f4'),'VEC2')
  if colors is not None:attrs['COLOR_0']=self.accessor(np.asarray(colors,dtype='<f4'),'VEC3')
  name=material['name'] if material else 'overview';index=self.materials.get(name)
  if index is None:
   mat={'name':name,'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1] if not material or material['texture'] else material['color'],'metallicFactor':0,'roughnessFactor':.9}}
   if material and material.get('atlas'):mat['extras']={'libertyAtlas':True}
   if material and material['texture']:
    tex=material['texture'];image=len(self.json['images']);self.json['images'].append({'uri':self.prefix+tex['url']});texture=len(self.json['textures']);self.json['extensionsUsed']=['EXT_texture_webp'];self.json['extensionsRequired']=['EXT_texture_webp'];self.json['textures'].append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':image}}});mat['pbrMetallicRoughness']['baseColorTexture']={'index':texture}
    if tex['alpha']:mat['alphaMode']='MASK';mat['alphaCutoff']=.5
   index=len(self.json['materials']);self.materials[name]=index;self.json['materials'].append(mat)
  result['material']=index;return result
 def add_mesh(self,name,primitives):
  if not primitives:return
  mesh=len(self.json['meshes']);self.json['meshes'].append({'name':name,'primitives':primitives});node=len(self.json['nodes']);self.json['nodes'].append({'name':name,'mesh':mesh,'extras':{'libertyTileId':name.removeprefix('tile:')}});self.json['scenes'][0]['nodes'].append(node)
 def write(self,path):
  self.json['buffers']=[{'byteLength':len(self.data)}];encoded=json.dumps(self.json,separators=(',',':')).encode();encoded+=b' '*((-len(encoded))%4);binary=bytes(self.data)+b'\0'*((-len(self.data))%4);length=12+8+len(encoded)+8+len(binary)
  with Path(path).open('wb') as f:f.write(struct.pack('<4sII',b'glTF',2,length));f.write(struct.pack('<I4s',len(encoded),b'JSON'));f.write(encoded);f.write(struct.pack('<I4s',len(binary),b'BIN\0'));f.write(binary)

def main():
 p=argparse.ArgumentParser();p.add_argument('input');p.add_argument('--output',required=True);p.add_argument('--texture-size',type=int,default=256);p.add_argument('--tile-size',type=int,default=256);p.add_argument('--simplify',type=float,default=.12);p.add_argument('--node',default='/Users/hansdrexluu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node');p.add_argument('--overview-ratio',type=float,default=.006);p.add_argument('--sample',type=int,default=0);p.add_argument('--tiles');p.add_argument('--exterior-only',action='store_true');p.add_argument('--procedural-roads',action='store_true');p.add_argument('--procedural-park',action='store_true');p.add_argument('--atlas-cell-size',type=int,choices=[32,64,128],default=128);p.add_argument('--texture-cache');args=p.parse_args();Exporter(args).run()
if __name__=='__main__':main()
