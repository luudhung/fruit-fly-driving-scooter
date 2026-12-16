#!/usr/bin/env python3
"""Compile complete original street floors without simplification or welding.
Only byte-identical Float32 vertices and oriented duplicate faces are shared.
No new gap-filling face, height offset or coarser polygon replaces the source.
"""
import argparse,hashlib,json,struct,re
from pathlib import Path
import numpy as np
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source');p.add_argument('output');a=p.parse_args();source=Path(a.source);out=Path(a.output)
if out.exists():raise RuntimeError('Refusing to overwrite compiled source streets')
out.mkdir(parents=True);metadata=json.loads((source/'source-streets.json').read_text());data=(source/metadata['binary']).read_bytes()
if hashlib.sha256(data).hexdigest()!=metadata['binarySha256']:raise RuntimeError('Original street export fingerprint mismatch')
parts=[];dry_parts=[];road_faces=0;counts={};ordered=[]
for role in ['road','walk']:
 for row in metadata['records']:
  if row['role']!=role:continue
  raw=data[row['byteOffset']:row['byteOffset']+row['byteLength']]
  if len(raw)!=row['faces']*36 or hashlib.sha256(raw).hexdigest()!=row['floorSha256']:raise RuntimeError('Source floor group mismatch')
  parts.append(np.frombuffer(raw,dtype='<f4').reshape(-1,3));dry_parts.append(np.full(row['faces'],bool(re.search(r'tunnel|tunl|tunnl|jers_tun',row['sourceObject'],re.I)),dtype=np.uint8));ordered.append(row)
  if role=='road':road_faces+=row['faces']
points=np.concatenate(parts);words=points.view('<u4').reshape(-1,3);unique,inverse=np.unique(words,axis=0,return_inverse=True);positions=unique.view('<f4');faces=inverse.reshape(-1,3).astype('<u4');del words,parts
if not np.array_equal(positions[faces.reshape(-1)].view('<u4'),points.view('<u4')):raise RuntimeError('Source coordinate moved during shared-vertex compilation')
# Rotations are the same oriented triangle. Reversed winding is never merged.
rotate=faces.argmin(axis=1);canonical=faces[np.arange(len(faces))[:,None],(np.arange(3)[None,:]+rotate[:,None])%3];_,first=np.unique(canonical,axis=0,return_index=True);first.sort();retained=faces[first];roads=int((first<road_faces).sum());vertices=len(positions);indices=retained.reshape(-1);header=struct.pack('<5I',0x4452434c,1,vertices,len(indices),roads*3);binary=header+positions.tobytes()+indices.astype('<u4').tobytes();(out/'roads.bin').write_bytes(binary)
dry_flags=np.concatenate(dry_parts)[first];road_flags=np.arange(len(retained))<roads
for name,flags in [('driving-mask.bin',road_flags),('dry-floor-mask.bin',dry_flags)]:
 packed=np.packbits(flags.astype(np.uint8),bitorder='little').tobytes();(out/name).write_bytes(struct.pack('<4s3I',b'LCDM',1,len(retained),len(packed))+packed)
report={'sourceBinarySha256':metadata['binarySha256'],'sourceCandidateGroups':metadata['sourceCandidateGroups'],'sourcePlacedObjects':metadata['sourcePlacedObjects'],'sourceFaces':metadata['acceptedFaces'],'sourceRoadFaces':road_faces,'sourceWalkFaces':len(faces)-road_faces,'vertices':vertices,'triangles':len(retained),'dryTunnelTriangles':int(dry_flags.sum()),'roadTriangles':roads,'walkTriangles':len(retained)-roads,'byteIdenticalDuplicateFacesRemoved':len(faces)-len(retained),'vertexWeldTolerance':0,'surfaceApproximation':0,'sourceVerticesMoved':0,'allSourceCoordinatesBitExact':True,'bytes':len(binary),'sha256':hashlib.sha256(binary).hexdigest(),'belowSeaFacesRequireSeparateDryVerification':metadata['totals']['belowSeaFaces'],'scope':'All accepted source street candidates; classification review and independent whole-network floor/car checks are required before publishing. Not a proof of unknown/mislabelled source geometry.'};(out/'roads-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
