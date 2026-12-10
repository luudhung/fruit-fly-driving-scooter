#!/usr/bin/env python3
"""Retain only authored crosswalk/line decals over procedural street geometry."""
import argparse,importlib.util,io,json,re,shutil
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from PIL import Image
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
p=argparse.ArgumentParser();p.add_argument('input');p.add_argument('cache');p.add_argument('output');args=p.parse_args();root=Path(args.output);root.mkdir(parents=True,exist_ok=True);shutil.copy2(Path(args.cache)/'source-bounds.json',root/'source-bounds.json')

class Markings(m.Exporter):
 def __init__(self,options):
  super().__init__(options);self.masked={};self.marked={a for a,b in self.materialblocks.items() if re.search(r'ped.?cross|cross.?walk|zebra|road.?line|road.?mark|lane.?line|rd.?line|parking.?line|parking.?bay|resparking|whiteline|(?:road|asphalt|freeway).*stripe',self.b.id_name(b),re.I)}
 def material(self,address):
  if address in self.masked:return self.masked[address]
  original=super().material(address);mat={**original};texture=mat['texture']
  if texture:
   image=np.array(Image.open(self.out/texture['url']).convert('RGBA'));r,g,b,a=[image[:,:,i].astype(np.float32) for i in range(4)];white=(np.minimum(np.minimum(r,g),b)>180)&(np.maximum(np.maximum(r,g),b)-np.minimum(np.minimum(r,g),b)<60);yellow=(r>115)&(g>95)&(b<np.minimum(r,g)*.74)
   # These materials are authored pedestrian crossing footprints. Replace their
   # worn stencil with clean white zebra bars, keeping the original UV mapping,
   # exact street boundary and grade. Plain asphalt elsewhere stays transparent.
   if 'pedcross' in mat['name'].lower():
    columns=(np.arange(image.shape[1])+.5)/image.shape[1]
    white=np.broadcast_to(((columns*6)%1)<.42,white.shape).copy();yellow[:]=False
   image[:,:,3]=np.where((white|yellow)&(a>128),255,0);image[:,:,:3]=np.where(yellow[:,:,None],np.array([221,186,70]),np.array([238,238,232]));url='textures/masked-'+Path(texture['url']).name;Image.fromarray(image).save(self.out/url,format='WEBP',quality=90,method=3);mat['texture']={**texture,'url':url,'alpha':True,'bytes':(self.out/url).stat().st_size}
  self.masked[address]=mat;return mat
 def filter_reason(self,obj):
  reason=super().filter_reason(obj)
  if reason:return reason
  mesh=self.meshblocks[obj['mesh']];self.scope(obj['mesh']);count=self.b.read(mesh,'totcol');mats=self.block_array(self.b.read(mesh,'mat'),'<u8',count).tolist() if count else []
  return None if any(a in self.marked for a in mats) else 'not-road-markings'
 def mesh(self,address):
  vertices,faces,uv,materials,mats=super().mesh(address);eligible=[i for i,a in enumerate(mats) if a in self.marked];mask=np.isin(materials,eligible)
  return vertices,faces[mask],uv[mask] if uv is not None else None,materials[mask],mats

options=SimpleNamespace(input=args.input,output=str(root),tile_size=256,texture_size=256,texture_cache=str(Path(args.cache)/'textures'),exterior_only=True,procedural_roads=False,atlas_cell_size=64,simplify=1,overview_ratio=.006)
exporter=Markings(options);exporter.prepare();exporter.nav_writer=io.StringIO();m.fast_simplification=None
objects=[o for rows in exporter.groups.values() for o in rows];row=exporter.tile('road-markings',objects,m.GLB(''));exporter.b.close();(root/'markings-report.json').write_text(json.dumps(row,indent=2));print(json.dumps({'objects':len(objects),'triangles':row['triangles'],'bytes':row['bytes']}))
