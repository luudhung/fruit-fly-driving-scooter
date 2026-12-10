#!/usr/bin/env python3
"""Use one gutter alpha texel to distinguish solid backs from cutout foliage.
Actual UVs begin two pixels inside each atlas cell; no image content is painted.
"""
import argparse,json
from pathlib import Path
import numpy as np
from PIL import Image
p=argparse.ArgumentParser();p.add_argument('directory');args=p.parse_args();root=Path(args.directory);count=0;cutouts=0
for file in (root/'textures').glob('atlas-*.webp'):
 with Image.open(file) as image:array=np.array(image.convert('RGBA'))
 cell=64
 for z in range(0,array.shape[0]-cell+1,cell):
  for x in range(0,array.shape[1]-cell+1,cell):
   cutout=bool((array[z+2:z+cell-2,x+2:x+cell-2,3]<250).any())
   array[z,x,3]=242 if cutout else 255;cutouts+=int(cutout)
 temporary=file.with_suffix('.tagged.webp');Image.fromarray(array).save(temporary,format='WEBP',quality=84,method=3);temporary.replace(file);count+=1
report={'atlases':count,'cutoutCells':cutouts,'gutterAlphaRole':{'solid':255,'cutout':242},'sourceUVsChanged':False};(root/'atlas-surface-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
