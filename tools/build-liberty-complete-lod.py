#!/usr/bin/env python3
"""Derive complete distant building surfaces from the verified near tiles.
This includes opaque building bodies that facility aliases do not describe.
"""
import argparse,hashlib,json,math,struct,subprocess
from pathlib import Path
import numpy as np
from PIL import Image
p=argparse.ArgumentParser();p.add_argument('exterior');p.add_argument('output');p.add_argument('--tile');a=p.parse_args();source=Path(a.exterior);root=Path(a.output);(root/'tiles').mkdir(parents=True,exist_ok=True);(root/'textures').mkdir(exist_ok=True);manifest=json.loads((source/'manifest.json').read_text());buildings=json.loads(Path('work/liberty-overview-building-groups.json').read_text());node='/Users/hansdrexluu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node';tool='work/liberty-node/node_modules/gltfpack/cli.js';unique={};pages=[];by_image={};cell=16;grid=128
for file in sorted((source/'textures').glob('atlas-*.webp')):
 if file.name.startswith('atlas-road-markings'):continue
 image=Image.open(file).convert('RGBA');mapping={'width':image.width,'slots':{}}
 for y in range(image.height//64):
  for x in range(image.width//64):
   im=image.crop((x*64+2,y*64+2,x*64+62,y*64+62)).resize((12,12),Image.Resampling.LANCZOS);array=np.array(im);key=hashlib.sha256((array//8).tobytes()).hexdigest();cutout=image.getpixel((x*64,y*64))[3]<250
   if key not in unique:
    index=len(unique);unique[key]=index;page=index//(grid*grid);slot=index%(grid*grid)
    while len(pages)<=page:pages.append(Image.new('RGBA',(2048,2048),(128,128,128,255)))
    left=(slot%grid)*cell;top=(slot//grid)*cell;dest=pages[page];dest.paste(im,(left+2,top+2));dest.paste(im.crop((0,0,12,1)).resize((12,2)),(left+2,top));dest.paste(im.crop((0,11,12,12)).resize((12,2)),(left+2,top+14));dest.paste(dest.crop((left+2,top,left+3,top+16)).resize((2,16)),(left,top));dest.paste(dest.crop((left+13,top,left+14,top+16)).resize((2,16)),(left+14,top));dest.putpixel((left,top),(128,128,128,242 if cutout else 255))
   index=unique[key];page=index//(grid*grid);slot=index%(grid*grid);mapping['slots'][f'{x},{y}']={'page':page,'color':[((slot%grid)*cell+2)/2048,((slot//grid)*cell+2)/2048,12/2048],'cutout':cutout}
 by_image[file.name]=mapping
for i,image in enumerate(pages):image.save(root/'textures'/f'scenic-complete-{i}.webp',format='WEBP',quality=86,method=4)
print(json.dumps({'stage':'complete-selected','textures':len(unique),'atlasPages':len(pages)}),flush=True)
for tile in manifest['tiles']:
 if a.tile and tile['id']!=a.tile:continue
 decoded=root/'tiles'/(tile['id']+'.decoded.glb');compact=root/'tiles'/(tile['id']+'.compact.glb');meta=root/'tiles'/(tile['id']+'.mapping.json')
 if compact.exists():continue
 def decoded_valid():
  if not decoded.exists() or decoded.stat().st_size<28:return False
  with decoded.open('rb') as f:header=f.read(12)
  return header[:4]==b'glTF' and struct.unpack_from('<I',header,8)[0]==decoded.stat().st_size
 if not decoded_valid():
  try:subprocess.run([node,tool,'-i',str(source/tile['url']),'-o',str(decoded),'-noq','-kn','-ke','-kv','-vc','16','-vtf','-tr'],check=True,capture_output=True,timeout=15)
  except subprocess.TimeoutExpired:
   if not decoded_valid():raise
 raw=decoded.read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);materials=[]
 for material in doc['materials']:
  texture=doc['textures'][material['pbrMetallicRoughness']['baseColorTexture']['index']];index=texture.get('extensions',{}).get('EXT_texture_webp',{}).get('source',texture.get('source'));materials.append(by_image[Path(doc['images'][index]['uri']).name])
 b=tile['bounds'];near=[g['bounds'] for g in buildings if g['bounds']['max'][0]>=b['min'][0]-5 and g['bounds']['min'][0]<=b['max'][0]+5 and g['bounds']['max'][2]>=b['min'][2]-5 and g['bounds']['min'][2]<=b['max'][2]+5];meta.write_text(json.dumps({'tile':tile['id'],'materials':materials,'pages':len(pages),'buildings':near}));result=subprocess.run([node,'tools/simplify-liberty-scenic.mjs',str(decoded),str(compact),str(meta)],check=True,capture_output=True,text=True);report=json.loads(result.stdout);(root/'tiles'/(tile['id']+'.report.json')).write_text(json.dumps(report));print(json.dumps({'stage':'complete-tile','tile':tile['id'],**report}),flush=True);decoded.unlink()
reports=[json.loads(p.read_text()) for p in (root/'tiles').glob('*.report.json')];report={'method':'complete verified exterior meshes; structural connected components; no facility-only omission; no boxes','triangles':sum(r['triangles'] for r in reports),'sourceTriangles':sum(r['sourceTriangles'] for r in reports),'components':sum(r['keptComponents'] for r in reports),'tiles':len(reports),'atlasPages':len(pages),'atlasCell':16,'textureCells':len(unique),'maxGeometryErrorMetres':.15};(root/'complete-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report),flush=True)
