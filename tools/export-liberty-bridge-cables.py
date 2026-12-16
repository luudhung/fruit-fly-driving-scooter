#!/usr/bin/env python3
"""Restore exact placed structural bridge cable meshes discarded as utility wires.
Read-only source export, texture-free source geometry, no road/collision changes.
"""
import argparse,hashlib,importlib.util,json,shutil
from pathlib import Path
from types import SimpleNamespace
from importlib.machinery import SourceFileLoader
import numpy as np
policy=SourceFileLoader('bridge_cable_policy',str(Path(__file__).with_name('liberty-bridge-cable-policy.py'))).load_module()
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source');p.add_argument('output');p.add_argument('--bounds-cache',required=True);a=p.parse_args();out=Path(a.output);out.mkdir(parents=True,exist_ok=True);shutil.copyfile(a.bounds_cache,out/'source-bounds.json')
spec=importlib.util.spec_from_file_location('export',Path(__file__).with_name('export-liberty-map.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);e=m.Exporter(SimpleNamespace(input=a.source,output=str(out),tile_size=256,texture_size=256,exterior_only=True));e.prepare();glb=m.GLB('');records=[];allpoints=[]
for o in e.objects:
 if not policy.is_bridge_cable_object(o['name']) or o['name'].startswith('bbrijcablit'):continue
 assert not o.get('skip') and 'sourceMin' in o
 v,f,uv,which,slots=e.mesh(o['mesh']);world=e.world_points(v,o['matrix'])
 if np.linalg.det(o['matrix'][:3,:3])<0:f=f[:,::-1]
 points=world[f].reshape(-1,3);allpoints.append(points)
 records.append({'sourceObject':o['name'],'previousExclusion':'wires-decals-trash','triangles':len(f),'positionSha256':hashlib.sha256(points.tobytes()).hexdigest(),'bounds':{'min':points.min(axis=0).tolist(),'max':points.max(axis=0).tolist()}})
# One extra persistent draw call; flat source steel colour rather than old atlas.
points=np.concatenate(allpoints);glb.add_mesh('liberty-structural-bridge-cables',[glb.primitive(points,material={'name':'liberty-bridge-cable-steel','texture':None,'color':[.27,.31,.33,1]})]);glb.json['nodes'][-1].pop('extras',None);glb.write(out/'bridge-cables.glb');raw=(out/'bridge-cables.glb').read_bytes();report={'version':1,'coordinateSpace':'native-y-up','sourceSceneBytes':Path(a.source).stat().st_size,'sourceModified':False,'sourceVerticesMoved':0,'sourceObjects':len(records),'triangles':len(points)//3,'drawCalls':1,'textureBytes':0,'collision':False,'binaryBytes':len(raw),'binarySha256':hashlib.sha256(raw).hexdigest(),'records':records};(out/'bridge-cables-report.json').write_text(json.dumps(report,indent=2));e.b.close();print(json.dumps(report),flush=True)
