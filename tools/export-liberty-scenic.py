#!/usr/bin/env python3
"""Real textured building silhouettes for the entire distant city, without boxes.
Keeps source roofs, facades, UVs and relative elevations, with an object-level
triangle floor and bounded simplification error. Does not generate collision.
"""
import argparse,collections,hashlib,importlib.util,json,math,re,shutil,struct,subprocess
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from PIL import Image
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def main():
 p=argparse.ArgumentParser();p.add_argument('input');p.add_argument('exterior');p.add_argument('groups');p.add_argument('output');p.add_argument('--tile');args=p.parse_args();root=Path(args.output);root.mkdir(parents=True,exist_ok=True);shutil.copy2(Path(args.exterior)/'source-bounds.json',root/'source-bounds.json')
 options=SimpleNamespace(input=args.input,output=str(root),tile_size=256,texture_size=256,texture_cache='work/liberty-optimized',exterior_only=True)
 exporter=m.Exporter(options);exporter.prepare();groups=json.loads(Path(args.groups).read_text());aliases={a for g in groups for a in g['aliases']};selected=collections.defaultdict(list)
 # Additional small facade pieces are retained only inside a real building.
 bins=collections.defaultdict(list)
 for g in groups:
  b=g['bounds']
  for x in range(math.floor(b['min'][0]/128),math.floor(b['max'][0]/128)+1):
   for z in range(math.floor(b['min'][2]/128),math.floor(b['max'][2]/128)+1):bins[x,z].append(b)
 excluded=re.compile(r'grass|parkpiece|pave|road|ground|grnd|terrain|wire|lamp|sign|billboard|tree|bush|rail|water|stair|step|pipe|vent|rubble|prop|decal|graff|ivy|hedge',re.I)
 for tile,objects in exporter.groups.items():
  if args.tile and tile!=args.tile:continue
  for o in objects:
   name=o['name'];a,b=o['sourceMin'],o['sourceMax'];low=np.array([a[0]-exporter.center[0],a[2],-b[1]+exporter.center[1]]);high=np.array([b[0]-exporter.center[0],b[2],-a[1]+exporter.center[1]])
   extra=False
   if not excluded.search(name) and re.search(r'win|roof|wall|facade|(?:^|_)det\d|(?:^|_)dtl',name,re.I):
    mid=(low+high)/2
    extra=any(np.all(low>=np.array(v['min'])-3)&np.all(high<=np.array(v['max'])+3) for v in bins[math.floor(mid[0]/128),math.floor(mid[2]/128)])
   landmark=bool(re.search(r'statue|liberty|bridge|brdg|brg',name,re.I)) and high[1]-low[1]>12
   if name in aliases or extra or landmark:selected[tile].append(o)
 addresses=set()
 for objects in selected.values():
  for o in objects:
   mesh=exporter.meshblocks[o['mesh']];exporter.scope(o['mesh']);count=exporter.b.read(mesh,'totcol');addresses.update(exporter.block_array(exporter.b.read(mesh,'mat'),'<u8',count).tolist() if count else [])
 materials={a:exporter.material(a) for a in sorted(addresses)};unique={};slots={};cell=32;grid=64;pages=[];page_alpha=[]
 for address,mat in materials.items():
  key=mat['texture']['url'] if mat['texture'] else 'solid:'+str(mat['color'])
  if key not in unique:
   index=len(unique);unique[key]=index;page=index//(grid*grid);slot=index%(grid*grid)
   while len(pages)<=page:pages.append(Image.new('RGBA',(cell*grid,cell*grid),(128,128,128,255)));page_alpha.append(False)
   image=Image.open(root/mat['texture']['url']).convert('RGBA').resize((28,28),Image.Resampling.LANCZOS) if mat['texture'] else Image.new('RGBA',(28,28),tuple([int(max(0,min(1,c))**(1/2.2)*255) for c in mat['color'][:3]]+[255]))
   x=(slot%grid)*cell;z=(slot//grid)*cell;pages[page].paste(image,(x+2,z+2));pages[page].paste(image.crop((0,0,28,1)).resize((28,2)),(x+2,z));pages[page].paste(image.crop((0,27,28,28)).resize((28,2)),(x+2,z+30));pages[page].paste(pages[page].crop((x+2,z,x+3,z+32)).resize((2,32)),(x,z));pages[page].paste(pages[page].crop((x+29,z,x+30,z+32)).resize((2,32)),(x+30,z));cutout=image.getextrema()[3][0]<250;pages[page].putpixel((x,z),(128,128,128,242 if cutout else 255));page_alpha[page]|=cutout
  index=unique[key];slot=index%(grid*grid);slots[address]=(index//(grid*grid),[((slot%grid)*cell+2)/(grid*cell),((slot//grid)*cell+2)/(grid*cell),28/(grid*cell)])
 textures=[]
 for i,image in enumerate(pages):
  url=f'textures/scenic-atlas-{i}.webp';image.save(root/url,format='WEBP',quality=86,method=4);textures.append({'url':url,'alpha':page_alpha[i]})
 exporter.log('scenic-selected',objects=sum(map(len,selected.values())),tiles=len(selected),textures=len(unique),atlasPages=len(pages));node='/Users/hansdrexluu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node';tile_files=[];reports=[]
 for tile,objects in sorted(selected.items()):
  target=root/'tiles'/f'{tile}.source.glb';out=m.GLB('');out.json['asset']['extras']={'tile':tile}
  for o in objects:
   vertices,faces,uv,indices,mats=exporter.mesh(o['mesh']);points=exporter.world_points(vertices,o['matrix'])
   if np.linalg.det(o['matrix'][:3,:3])<0:faces=faces[:,::-1];uv=uv[:,::-1] if uv is not None else None
   parts=collections.defaultdict(lambda:{'p':[],'uv':[],'c':[]})
   for mi in np.unique(indices):
    address=mats[int(mi)] if 0<=int(mi)<len(mats) else 0
    if address not in slots:continue
    mat=materials[address]
    if re.search(r'(?:^|_)(?:interior|inside|room|intfloor|intwall|intceil)(?:_|\d|$)',mat['name'],re.I):continue
    select=indices==mi;tr=points[faces[select]];normal=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(normal,axis=1);keep=(tr[:,:,1].max(1)>=-.5)&(length>1e-6)
    if exporter.semantic(o['name'],mat['name']):keep &= normal[:,1]<=.7*np.maximum(length,1e-8)
    tr=tr[keep]
    if not len(tr):continue
    tex=uv[select][keep].reshape(-1,2).copy() if uv is not None else np.zeros((len(tr)*3,2),dtype=np.float32);tex[:,1]=1-tex[:,1];page,transform=slots[address];g=parts[page];g['p'].append(tr.reshape(-1,3));g['uv'].append(tex);g['c'].append(np.tile(transform,(len(tr)*3,1)))
   primitives=[out.primitive(np.concatenate(g['p']),uv=np.concatenate(g['uv']),colors=np.concatenate(g['c']),material={'name':'scenic-atlas-'+str(page),'color':[1,1,1,1],'texture':textures[page],'atlas':True}) for page,g in parts.items()]
   out.add_mesh(o['name'],primitives)
  out.write(target);compact=root/'tiles'/f'{tile}.compact.glb';result=subprocess.run([node,str(Path(__file__).with_name('simplify-liberty-scenic.mjs')),str(target),str(compact)],check=True,capture_output=True,text=True);report=json.loads(result.stdout);reports.append({'tile':tile,**report});tile_files.append((tile,compact));target.unlink();exporter.log('scenic-tile',tile=tile,**report)
 # All compact tiles use uncompressed float attributes, making batching explicit.
 final=m.GLB('')
 for tile,file in tile_files:
  raw=file.read_bytes();jl=struct.unpack_from('<I',raw,12)[0];d=json.loads(raw[20:20+jl]);binary=raw[28+jl:]
  def read(index,size,dtype='<f4'):
   a=d['accessors'][index];v=d['bufferViews'][a['bufferView']];return np.frombuffer(binary,dtype=dtype,count=a['count']*size,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,size)
  primitives=[]
  for primitive in d['meshes'][0]['primitives']:
   if d['accessors'][primitive['indices']]['count']==0:continue
   a=primitive['attributes'];material=d['materials'][primitive['material']];page=int(material['name'].rsplit('-',1)[1]);primitives.append(final.primitive(read(a['POSITION'],3),uv=read(a['TEXCOORD_0'],2),colors=read(a['COLOR_0'],3),indices=read(primitive['indices'],1,'<u4').reshape(-1,3),material={'name':'scenic-atlas-'+str(page),'color':[1,1,1,1],'texture':textures[page],'atlas':True}))
  final.add_mesh('tile:'+tile,primitives)
 final.write(root/'overview.unpacked.glb');subprocess.run([node,'work/liberty-node/node_modules/gltfpack/cli.js','-i',str(root/'overview.unpacked.glb'),'-o',str(root/'overview.glb'),'-cc','-kn','-ke','-kv','-vc','16','-vpf','-vtf','-tr'],check=True,capture_output=True)
 report={'method':'actual source buildings and facades; no box replacements','tiles':len(tile_files),'objects':sum(r['objects'] for r in reports),'sourceTriangles':sum(r['sourceTriangles'] for r in reports),'triangles':sum(r['triangles'] for r in reports),'atlasPages':len(pages),'textureCells':len(unique),'atlasCell':32,'maxGeometryErrorMetres':1,'minimumObjectTriangles':48,'bytes':(root/'overview.glb').stat().st_size,'tileReports':reports};(root/'scenic-report.json').write_text(json.dumps(report,indent=2));exporter.b.close();print(json.dumps({k:v for k,v in report.items() if k!='tileReports'}))

if __name__=='__main__':main()
