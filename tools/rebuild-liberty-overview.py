#!/usr/bin/env python3
"""Build a bounded, solid far LOD from physical building groups and actual floors.

Far buildings are empty exterior boxes. Floor cells are sampled only inside
actual source triangles, then merged into rectangles. This is visual LOD only;
precise detail/collision/navigation assets are untouched. No atlas is needed.
"""
import argparse,collections,hashlib,importlib.util,json,math,re,time
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from PIL import Image
spec=importlib.util.spec_from_file_location('liberty_export',Path(__file__).with_name('export-liberty-map.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


def box_mesh(low,high):
 p=np.array([[x,y,z] for x in [low[0],high[0]] for y in [low[1],high[1]] for z in [low[2],high[2]]],dtype=np.float32)
 f=np.array([[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]],dtype=np.uint32)
 return p[f].reshape(-1,3)


def rasterize(cells,triangle,kind,cell=4):
 a,b,c=np.asarray(triangle,dtype=np.float64);den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
 if abs(den)<1e-6:return
 low=np.floor(np.minimum(np.minimum(a,b),c)[[0,2]]/cell).astype(int);high=np.floor(np.maximum(np.maximum(a,b),c)[[0,2]]/cell).astype(int)
 xs,zs=np.meshgrid(np.arange(low[0],high[0]+1),np.arange(low[1],high[1]+1));x=(xs+.5)*cell;z=(zs+.5)*cell
 u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den
 v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den
 valid=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1+1e-7)
 y=np.rint(u*a[1]+v*b[1]+(1-u-v)*c[1]).astype(int)
 for ix,iz,iy in zip(xs[valid],zs[valid],y[valid]):
  key=(int(ix),int(iz),int(iy));cells[key]=max(kind,cells.get(key,0))


def rectangles(cells):
 layers=collections.defaultdict(set)
 for (x,z,y),kind in cells.items():layers[y,kind].add((x,z))
 for (y,kind),points in layers.items():
  for x,z in sorted(points,key=lambda p:(p[1],p[0])):
   if (x,z) not in points:continue
   width=1
   while (x+width,z) in points:width+=1
   depth=1
   while all((xx,z+depth) in points for xx in range(x,x+width)):depth+=1
   for zz in range(z,z+depth):
    for xx in range(x,x+width):points.remove((xx,zz))
   yield x,z,y,width,depth,kind


def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('input');parser.add_argument('export');parser.add_argument('groups');parser.add_argument('output');parser.add_argument('--sample-tile');parser.add_argument('--cell',type=float,default=4)
 args=parser.parse_args();root=Path(args.export);out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
 exporter=module.Exporter(SimpleNamespace(input=args.input,output=str(root),tile_size=256));exporter.prepare()
 groups=json.loads(Path(args.groups).read_text());by_tile=collections.defaultdict(list);objects={o['name']:o for rows in exporter.groups.values() for o in rows};cache={};counts=collections.Counter();glb=module.GLB('');tile_stats=[]
 def tint(name):
  obj=objects.get(name)
  if not obj:return [.18,.20,.21]
  mesh=exporter.meshblocks[obj['mesh']];exporter.scope(obj['mesh']);n=exporter.b.read(mesh,'totcol')
  mats=exporter.block_array(exporter.b.read(mesh,'mat'),'<u8',n).tolist() if n else []
  for address in mats:
   if address in cache:return cache[address]
   block=exporter.materialblocks.get(address);mat=exporter.b.id_name(block).lower() if block else ''
   image=exporter.images_by_name.get(mat+'.tga') or exporter.images_by_name.get(mat)
   if not image:continue
   filename=hashlib.sha256(exporter.b.id_name(image).encode()).hexdigest()[:16]+'.webp';file=root/'textures'/filename
   if file.exists():
    with Image.open(file) as im:color=[max(.035,min(.55,(v/255)**2.2)) for v in im.convert('RGB').resize((1,1)).getpixel((0,0))]
    cache[address]=color;return color
  return [.18,.20,.21]
 for group in groups:
  obj=objects.get(group['id']);b=group['bounds'];tile=obj['tile'] if obj else f"{math.floor((b['min'][0]+b['max'][0])/512)}_{math.floor((b['min'][2]+b['max'][2])/512)}"
  by_tile[tile].append(group)
 colors={0:[.12,.15,.095],1:[.25,.26,.245],2:[.095,.105,.11]}
 for tile,source_objects in exporter.groups.items():
  if args.sample_tile and tile!=args.sample_tile:continue
  cells={};points=[];shades=[]
  navpath=root/'tiles'/f'{tile}.nav.json'
  nav=json.loads(navpath.read_text()) if navpath.exists() else {'triangles':[]}
  for t in nav['triangles']:rasterize(cells,[t['a'],t['b'],t['c']],2 if t['kind']=='road' else 1,args.cell)
  del nav
  # Ground, parks and coastline surfaces are not all semantic navigation.
  # Rasterize actual upward faces; never cover an island with one bounding quad.
  for obj in source_objects:
   if not re.search(r'(?:ground|grnd|(?:^|_)land|terrain|grass)',obj['name'],re.I):continue
   vertices,faces,uv,materials,mats=exporter.mesh(obj['mesh']);p=exporter.world_points(vertices,obj['matrix'])
   if np.linalg.det(obj['matrix'][:3,:3])<0:faces=faces[:,::-1]
   tr=p[faces];normal=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(normal,axis=1)
   for t in tr[(normal[:,1]>.75*np.maximum(length,1e-8))&(length>1)]:rasterize(cells,t,0,args.cell)
  for x,z,y,w,d,kind in rectangles(cells):
   x*=args.cell;z*=args.cell;w*=args.cell;d*=args.cell
   p=np.array([[x,y,z],[x,y,z+d],[x+w,y,z+d],[x,y,z],[x+w,y,z+d],[x+w,y,z]],dtype=np.float32)
   points.append(p);shades.append(np.tile(colors[kind],(6,1)));counts['floorRectangles']+=1
  for group in by_tile[tile]:
   b=group['bounds'];p=box_mesh(b['min'],b['max']);points.append(p);shades.append(np.tile(tint(group['id']),(len(p),1)));counts['buildingShells']+=1
  # Large trees and actual bridge uprights retain a cheap distant silhouette.
  for obj in source_objects:
   name=obj['name'];is_tree=bool(re.search(r'tree|vegetation',name,re.I));is_bridge=bool(re.search(r'bridge|brg|brdg',name,re.I))
   if not is_tree and not is_bridge:continue
   a,b=obj['sourceMin'],obj['sourceMax'];low=[a[0]-exporter.center[0],a[2],-b[1]+exporter.center[1]];high=[b[0]-exporter.center[0],b[2],-a[1]+exporter.center[1]];extent=np.array(high)-low
   if extent[1]<6 or min(extent[0],extent[2])<1 or (is_bridge and max(extent[0],extent[2])>65):continue
   if is_tree:low[1]+=extent[1]*.35
   p=box_mesh(low,high);points.append(p);shades.append(np.tile([.055,.13,.055] if is_tree else [.18,.19,.20],(len(p),1)));counts['treeAndBridgeShells']+=1
  if points:
   start=glb.triangles;glb.add_mesh('tile:'+tile,[glb.primitive(np.concatenate(points),colors=np.concatenate(shades))]);tile_stats.append({'id':tile,'triangles':glb.triangles-start})
  exporter.log('proxy-overview',tile=tile,triangles=glb.triangles,methods=dict(counts))
 exporter.b.close();filename=out/'overview.glb';glb.write(filename)
 report={'triangles':glb.triangles,'bytes':filename.stat().st_size,'cellMetres':args.cell,'verticalQuantizationMetres':1,'tiles':tile_stats,'methods':dict(counts),'visualOnly':True,'detailAssetsChanged':False,'navigationChanged':False}
 (out/'overview-report.json').write_text(json.dumps(report,indent=2));print(json.dumps({**report,'tiles':len(tile_stats)}))


if __name__=='__main__':main()
