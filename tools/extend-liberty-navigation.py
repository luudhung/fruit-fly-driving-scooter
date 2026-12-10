#!/usr/bin/env python3
"""Recover actual source pedestrian/deck faces without touching render assets."""
import argparse, collections, importlib.util, json, re, subprocess, sys
from pathlib import Path
import numpy as np

spec=importlib.util.spec_from_file_location('liberty_export',Path(__file__).with_name('export-liberty-map.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)

def legacy_semantic(name,material):
 s=(name+' '+material).lower()
 if re.search(r'(?:pave|sidewalk|pavement|footpath)',s):return 'walk'
 if re.search(r'(?:road|asphalt|tarmac|highway|freeway|rdcrn)',s) and not re.search(r'(?:sign|bill|lamp|wire|rail|overlay|olay|decal)',s):return 'road'
 return None

def main():
 parser=argparse.ArgumentParser();parser.add_argument('input');parser.add_argument('--output',required=True);parser.add_argument('--apply',action='store_true');args=parser.parse_args();args.tile_size=256
 if args.apply and any((Path(args.output)/name).exists() for name in ('navigation-additions-applied.json','navigation-additions-backup')):raise RuntimeError('Navigation additions already applied or interrupted; refusing duplicate extraction/apply')
 exporter=module.Exporter(args);exporter.prepare();out=Path(args.output);directory=out/'navigation-additions';directory.mkdir(exist_ok=True)
 additions=collections.defaultdict(list);summary=[];material_names={address:exporter.b.id_name(block) for address,block in exporter.materialblocks.items()}
 for key,objects in exporter.groups.items():
  for obj in objects:
   mesh=exporter.meshblocks[obj['mesh']];exporter.scope(obj['mesh']);count=exporter.b.read(mesh,'totcol');mats=exporter.block_array(exporter.b.read(mesh,'mat'),'<u8',count).tolist() if count else []
   eligible={index:(exporter.semantic(obj['name'],material_names.get(address,'')),material_names.get(address,'')) for index,address in enumerate(mats) if legacy_semantic(obj['name'],material_names.get(address,'')) is None and exporter.semantic(obj['name'],material_names.get(address,'')) is not None}
   if not eligible:continue
   vertices,faces,uv,materials,_=exporter.mesh(obj['mesh']);points=exporter.world_points(vertices,obj['matrix'])
   if np.linalg.det(obj['matrix'][:3,:3])<0:faces=faces[:,::-1]
   for index,(kind,material) in eligible.items():
    triangles=points[faces[materials==index]];norm=np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0]);length=np.linalg.norm(norm,axis=1);selected=triangles[(norm[:,1]>.7*np.maximum(length,1e-8))&(length>1)]
    if not len(selected):continue
    for a,b,c in selected:additions[key].append({'a':a.round(3).tolist(),'b':b.round(3).tolist(),'c':c.round(3).tolist(),'kind':kind,'name':obj['name'],'material':material})
    summary.append({'name':obj['name'],'material':material,'kind':kind,'tile':key,'triangles':len(selected),'min':selected.min(axis=(0,1)).tolist(),'max':selected.max(axis=(0,1)).tolist()})
  exporter.log('navigation-only',tile=key,additionalTriangles=len(additions[key]))
 report={'additionalTriangles':sum(map(len,additions.values())),'tiles':sum(bool(v) for v in additions.values()),'surfaces':summary,'renderAssetsChanged':False}
 for key,triangles in additions.items():
  if triangles:(directory/f'{key}.nav.json').write_text(json.dumps({'coordinateSystem':'y-up','units':'metres','triangles':triangles},separators=(',',':')))
 (directory/'report.json').write_text(json.dumps(report,indent=2));exporter.b.close()
 if args.apply:
  subprocess.run([sys.executable,str(Path(__file__).with_name('apply-liberty-navigation-additions.py')),str(out)],check=True)
 print(json.dumps({'additionalTriangles':report['additionalTriangles'],'tiles':report['tiles'],'applied':args.apply}))

if __name__=='__main__':main()
