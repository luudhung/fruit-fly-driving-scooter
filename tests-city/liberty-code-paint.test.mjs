import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
test('code paint recovers center stripes and parking lines and follows source road grade without filling gaps',()=>{
 const result=execFileSync('python3',['-c',`
import importlib.util,numpy as np
from PIL import Image,ImageDraw
s=importlib.util.spec_from_file_location('paint','tools/export-liberty-code-paint.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
image=Image.new('RGB',(256,256),(65,65,65));d=ImageDraw.Draw(image);d.rectangle([120,0,125,255],fill=(235,190,30));d.rectangle([0,60,65,64],fill=(230,230,230));d.rectangle([0,120,65,124],fill=(230,230,230));d.rectangle([60,60,65,124],fill=(230,230,230))
assert not m.paint_rectangles(Image.new('RGB',(256,256),(230,230,230)))
faded=Image.new('RGB',(256,256),(65,65,65));ImageDraw.Draw(faded).rectangle([120,0,125,255],fill=(140,140,140));assert m.paint_rectangles(faded),'faded freeway paint must survive extraction'
wide=Image.new('RGB',(256,256),(65,65,65));ImageDraw.Draw(wide).rectangle([30,20,85,240],fill=(240,240,240));assert not m.paint_rectangles(wide),'broad pale slabs are not lane paint'
r=m.paint_rectangles(image);assert any(c[0]>c[2]*3 for *_,c in r);assert sum(c[0]==c[1] for *_,c in r)>=2
triangle=np.array([[0.,5.,0.],[0.,6.,10.],[10.,5.,0.]]);uv=np.array([[0.,0.],[0.,1.],[1.,0.]])
points,_=m.project_paint(triangle,uv,(.4,0,.6,1,[1,1,1]));assert points
for x,y,z in points:assert 4-1e-6<=x<=6+1e-6 and x+z<=10+1e-6 and abs(y-(5+z*.1+.035))<1e-6
assert not m.project_paint(triangle,uv,(.8,.8,1,1,[1,1,1]))[0]
repeat,_=m.project_paint(triangle,uv+np.array([2,-1]),(.4,0,.6,1,[1,1,1]),(2,-1));assert np.allclose(points,repeat)
native=m.native_projector();native_points,_=native(np.array([triangle]),np.array([uv]),[(.4,0,.6,1,[1,1,1])]);assert np.allclose(points,native_points,atol=1e-6)
print('paint grade, repeat and parking checks passed')
`],{encoding:'utf8'});assert.match(result,/checks passed/);
});
