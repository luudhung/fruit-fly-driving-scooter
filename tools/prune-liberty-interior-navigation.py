#!/usr/bin/env python3
"""Remove known interior-only navigation records without loading raw nav into RAM."""
import argparse,json,mmap,re,shutil
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('directory');args=p.parse_args();root=Path(args.directory);source=root/'navigation-surfaces.json';backup=root/'navigation-surfaces.pre-interior.json';temporary=root/'navigation-surfaces.no-interiors.tmp';marker=root/'interior-navigation-pruned.json'
if marker.exists():raise RuntimeError('Interior navigation already pruned')
if backup.exists():raise RuntimeError('Interior navigation backup already exists; inspect interrupted pruning before retry')
shutil.copy2(source,backup);pattern=re.compile(rb'(?:^|_)int(?:heart|d(?:tl\d*)?)(?:_|\.|$)',re.I);removed=0;kept=0
with backup.open('rb') as f,mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as raw,temporary.open('wb') as out:
 start=raw.find(b'"triangles":[')+len(b'"triangles":[');end=raw.find(b'],"facilities":')
 if start<12 or end<start:raise RuntimeError('Invalid source nav boundaries')
 out.write(raw[:start]);first=True
 for match in re.compile(rb'\{[^{}]*\}').finditer(raw,start,end):
  record=match.group();name=re.search(rb'"name":"([^"]*)"',record)
  if name and pattern.search(name.group(1)):removed+=1;continue
  if not first:out.write(b',')
  out.write(record);first=False;kept+=1
 facilities=json.loads(raw[end+len(b'],"facilities":'):-1]);original=len(facilities);facilities=[f for f in facilities if not pattern.search(f['id'].encode())]
 out.write(b'],"facilities":');out.write(json.dumps(facilities,separators=(',',':')).encode());out.write(b'}')
temporary.replace(source);report={'removedTriangles':removed,'keptTriangles':kept,'removedFacilities':original-len(facilities)};marker.write_text(json.dumps(report,indent=2));print(json.dumps(report))
