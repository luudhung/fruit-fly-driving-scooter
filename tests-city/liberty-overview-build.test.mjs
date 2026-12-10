import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
test('distant shells retain six exterior faces and sampled ground rectangles never bridge an empty cell',()=>{
 const result=execFileSync('python3',['-c',`
import importlib.util,numpy as np
spec=importlib.util.spec_from_file_location('overview','tools/rebuild-liberty-overview.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
p=m.box_mesh([0,0,0],[10,50,10]);assert p.shape==(36,3);assert np.allclose(p.min(0),[0,0,0]);assert np.allclose(p.max(0),[10,50,10])
triangles=p.reshape(-1,3,3);normal=np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0]);assert all(any(n[axis]>0 for n in normal) and any(n[axis]<0 for n in normal) for axis in range(3))
cells={}
for x in [0,8]:
 m.rasterize(cells,[[x,0,0],[x+4,0,0],[x,0,4]],2)
 m.rasterize(cells,[[x+4,0,0],[x+4,0,4],[x,0,4]],2)
assert set(cells)=={(0,0,0),(2,0,0)}
rects=list(m.rectangles(cells));assert len(rects)==2;assert all(r[3]==1 for r in rects)
print('closed shells; source floor gap preserved')
`],{encoding:'utf8'});assert.match(result,/source floor gap preserved/);
});
