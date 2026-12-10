#!/usr/bin/env python3
"""Vectorize authored lane/parking paint, project it through original road UVs.
The browser receives colored paint polygons, not asphalt textures or their UVs.
Only source road triangles are clipped; gaps/water are never filled.
"""
import argparse,collections,ctypes,importlib.util,json,math,re,shutil,subprocess,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from liberty_clean_paint import clean_lane_rectangles,clean_crosswalk_rectangles
from types import SimpleNamespace
import numpy as np
from PIL import Image,ImageFilter
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def strips(mask):
 result=[]
 for vertical in [False,True]:
  pixels=mask.T if vertical else mask;active={}
  for y,row in enumerate(pixels):
   edges=np.flatnonzero(np.diff(np.pad(row.astype(np.int8),(1,1))));runs=[(int(a),int(b)) for a,b in zip(edges[::2],edges[1::2]) if b-a>=10];next_active={}
   for run in runs:
    match=next((k for k,v in active.items() if abs(v[0]-run[0])<=12 and abs(v[2]-run[1])<=12),None)
    previous=active.pop(match,None) if match is not None else None;rectangle=previous or [run[0],y,run[1],y+1];rectangle[0]=min(rectangle[0],run[0]);rectangle[2]=max(rectangle[2],run[1]);rectangle[3]=y+1;next_active[run]=rectangle
   for rectangle in active.values():
    x0,y0,x1,y1=rectangle
    if x1-x0>=4*(y1-y0) and y1-y0<=max(3,min(mask.shape)*.055):result.append([y0,x0,y1,x1] if vertical else rectangle)
   active=next_active
  for rectangle in active.values():
   x0,y0,x1,y1=rectangle
   if x1-x0>=4*(y1-y0) and y1-y0<=max(3,min(mask.shape)*.055):result.append([y0,x0,y1,x1] if vertical else rectangle)
 # Worn paint produces many nearly collinear fragments. Join only aligned
 # strokes of the same orientation, with a small gap, before UV projection.
 changed=True
 while changed:
  changed=False;merged=[]
  for r in result:
   horizontal=r[2]-r[0]>=r[3]-r[1];along=0 if horizontal else 1;across=1-along;found=False
   for q in merged:
    if horizontal!=(q[2]-q[0]>=q[3]-q[1]):continue
    t=max(r[across+2]-r[across],q[across+2]-q[across]);center=abs((r[across]+r[across+2]-q[across]-q[across+2])/2);gap=max(r[along]-q[along+2],q[along]-r[along+2],0)
    if center<=t*.7+2 and gap<=max(6,t*2):
     q[:]=[min(r[0],q[0]),min(r[1],q[1]),max(r[2],q[2]),max(r[3],q[3])];found=True;changed=True;break
   if not found:merged.append(r.copy())
  result=merged
 return [r for r in result if min(r[2]-r[0],r[3]-r[1])<=max(3,min(mask.shape)*.065) and max(r[2]-r[0],r[3]-r[1])>=4*min(r[2]-r[0],r[3]-r[1])]

def paint_rectangles(image):
 p=np.array(image.convert('RGBA'));r,g,b,a=[p[:,:,i].astype(np.float32) for i in range(4)];yellow=(r>115)&(g>95)&(b<np.minimum(r,g)*.74)&(a>128);minimum=np.minimum(np.minimum(r,g),b);threshold=155 if (a<128).mean()>.05 else max(108,float(np.median(minimum))+27);white=(minimum>threshold)&(np.maximum(np.maximum(r,g),b)-minimum<45)&(a>128)
 result=[]
 for mask,color in [(yellow,[.79,.61,.17]),(white,[.82,.82,.75])]:
  cleaned=np.array(Image.fromarray(mask.astype('uint8')*255).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3)))>0
  for x0,y0,x1,y1 in strips(cleaned):result.append((x0/image.width,y0/image.height,x1/image.width,y1/image.height,color))
 return result

def clip_rectangle(poly,x0,y0,x1,y1):
 for axis,limit,greater in [(0,x0,True),(0,x1,False),(1,y0,True),(1,y1,False)]:
  if not poly:return []
  clipped=[]
  for i,a in enumerate(poly):
   b=poly[(i+1)%len(poly)];inside_a=a[axis]>=limit-1e-9 if greater else a[axis]<=limit+1e-9;inside_b=b[axis]>=limit-1e-9 if greater else b[axis]<=limit+1e-9
   if inside_a:clipped.append(a)
   if inside_a!=inside_b:
    t=(limit-a[axis])/(b[axis]-a[axis]);clipped.append([a[j]+t*(b[j]-a[j]) for j in range(2)])
  poly=clipped
 return poly

def project_paint(triangle,uv,rectangle,offset=(0,0)):
 x0,y0,x1,y1,color=rectangle;ox,oy=offset;poly=clip_rectangle(uv.tolist(),x0+ox,y0+oy,x1+ox,y1+oy)
 if len(poly)<3:return [],[]
 a,b,c=uv;det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 if abs(det)<1e-10:return [],[]
 points=[]
 for x,y in poly:
  u=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/det;v=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/det;points.append(triangle[0]+u*(triangle[1]-triangle[0])+v*(triangle[2]-triangle[0]))
 faces=[]
 for i in range(1,len(points)-1):
  face=np.array([points[0],points[i],points[i+1]]);normal=np.cross(face[1]-face[0],face[2]-face[0])
  if abs(normal[1])<.0003:continue
  if normal[1]<0:face=face[[0,2,1]]
  face[:,1]+=.035;faces.extend((np.round(face*200)/200).tolist())
 return faces,[color]*len(faces)

def native_projector():
 source=Path(__file__).with_name('liberty-paint-projector.cpp');library=Path('work')/('liberty-paint-projector.dylib' if sys.platform=='darwin' else 'liberty-paint-projector.so')
 if not library.exists() or library.stat().st_mtime<source.stat().st_mtime:subprocess.run(['clang++','-O3','-std=c++17',*(['-dynamiclib'] if sys.platform=='darwin' else ['-shared','-fPIC']),str(source),'-o',str(library)],check=True)
 lib=ctypes.CDLL(str(library.resolve()));pointer=ctypes.POINTER(ctypes.c_float);lib.liberty_project_paint.argtypes=[pointer,pointer,ctypes.c_size_t,ctypes.POINTER(ctypes.c_double),ctypes.c_size_t,ctypes.POINTER(pointer)];lib.liberty_project_paint.restype=ctypes.c_size_t;lib.liberty_free_paint.argtypes=[pointer]
 def project(triangles,uv,rectangles):
  triangles=np.ascontiguousarray(triangles,dtype=np.float32);uv=np.ascontiguousarray(uv,dtype=np.float32);rectangles=np.ascontiguousarray([[*r[:4],*r[4]] for r in rectangles],dtype=np.float64);result=pointer();count=lib.liberty_project_paint(triangles.ctypes.data_as(pointer),uv.ctypes.data_as(pointer),len(triangles),rectangles.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),len(rectangles),ctypes.byref(result));data=np.ctypeslib.as_array(result,shape=(count*6,)).reshape(-1,6).copy() if count else np.empty((0,6),dtype=np.float32);lib.liberty_free_paint(result);return data[:,:3],data[:,3:]
 return project

def main():
 p=argparse.ArgumentParser();p.add_argument('input');p.add_argument('exterior');p.add_argument('output');p.add_argument('--tile');args=p.parse_args();root=Path(args.output);root.mkdir(parents=True,exist_ok=True);shutil.copy2(Path(args.exterior)/'source-bounds.json',root/'source-bounds.json');e=m.Exporter(SimpleNamespace(input=args.input,output=str(root),tile_size=256,texture_size=256,texture_cache='work/liberty-optimized',exterior_only=True));e.prepare();names={a:e.b.id_name(b) for a,b in e.materialblocks.items()};cached={};triangles=0;materials=set();objects=0;tile_reports=[];glb=m.GLB('');parking=0
 forbidden=re.compile(r'arrow|sign|bill|wall|roof|window|wire|pipe|door|pothole|damage|gravel|works|glue|curb|kerb|grass|support|underside|rdunder|barrier|drain|cable|girder|fence|strut|arch|pillar|pilar',re.I)
 project=native_projector()
 for tile,rows in sorted(e.groups.items()):
  if args.tile and tile!=args.tile:continue
  points=[];colors=[];tile_objects=0;point_count=0
  for obj in rows:
   if re.search(r'arrow|decal|roadmark|road_mark|olay|overlay|glue',obj['name'],re.I):continue
   mesh=e.meshblocks[obj['mesh']];e.scope(obj['mesh']);count=e.b.read(mesh,'totcol');mats=e.block_array(e.b.read(mesh,'mat'),'<u8',count).tolist() if count else [];eligible=[]
   for i,address in enumerate(mats):
    name=names.get(address,'');kind=e.semantic(obj['name'],name)
    if forbidden.search(name):continue
    if (kind=='road' and re.search(r'road|tarmac|tarm|rdplain|rd1|freew.*(?:base|variation|offramp|lines)|freewy.*(?:exit|sngl)|mankyfreeway|junc|mainroad|bxe_rd',name,re.I)) or re.search(r'ped.?cross|cross.?walk|zebra|road.?mark|parking.?line|parkingbay|parking.?bay|carpark|parkinglot',name,re.I):eligible.append(i)
   if not eligible:continue
   vertices,faces,uv,indices,mats=e.mesh(obj['mesh'])
   if uv is None:continue
   world=e.world_points(vertices,obj['matrix'])
   if np.linalg.det(obj['matrix'][:3,:3])<0:faces=faces[:,::-1];uv=uv[:,::-1]
   had_paint=False
   for mi in eligible:
    address=mats[mi]
    if address not in cached:
     mat=e.material(address);texture=mat['texture'];rectangles=clean_lane_rectangles(Image.open(root/texture['url'])) if texture else [];bins=collections.defaultdict(list)
     for rectangle in rectangles:
      x0,y0,x1,y1,_=rectangle
      for x in range(max(0,int(x0*16)),min(15,int(x1*16))+1):
       for y in range(max(0,int(y0*16)),min(15,int(y1*16))+1):bins[x,y].append(rectangle)
     cached[address]=(rectangles,bins)
    rectangles,bins=cached[address]
    crossing=bool(re.search(r'ped.?cross|crossing|zebra',names.get(address,''),re.I))
    if not rectangles and not crossing:continue
    select=indices==mi;tr=world[faces[select]];tex=uv[select].copy();tex[:,:,1]=1-tex[:,:,1];norm=np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0]);length=np.linalg.norm(norm,axis=1);keep=(norm[:,1]>.7*np.maximum(length,1e-8))&(length>1e-5)&(tr[:,:,1].max(1)>=-.5)
    if crossing:
     material=e.material(address);texture=material['texture'];rectangles=clean_crosswalk_rectangles(Image.open(root/texture['url']),tr[keep],tex[keep])if texture and keep.any() else []
    p,c=project(tr[keep],tex[keep],rectangles)
    if len(p):points.append(p);colors.append(c);point_count+=len(p);had_paint=True
    if had_paint:materials.add(names.get(address,str(address)));parking+=int(bool(re.search(r'parking|carpark',names.get(address,''),re.I)))
   if had_paint:objects+=1;tile_objects+=1
  if points:glb.add_mesh('paint:'+tile,[glb.primitive(np.concatenate(points),colors=np.concatenate(colors))]);triangles+=point_count//3
  tile_reports.append({'tile':tile,'triangles':point_count//3,'objects':tile_objects});e.log('code-paint',tile=tile,triangles=triangles)
 glb.write(root/'code-paint.unpacked.glb');report={'triangles':triangles,'objects':objects,'materials':sorted(materials),'parkingMaterialUses':parking,'method':'source texture paint vectorized and clipped to original UV triangles; no asphalt texture dependency','tiles':tile_reports};(root/'paint-report.json').write_text(json.dumps(report,indent=2));e.b.close();print(json.dumps({k:v for k,v in report.items() if k not in ['tiles','materials']}))

if __name__=='__main__':main()
