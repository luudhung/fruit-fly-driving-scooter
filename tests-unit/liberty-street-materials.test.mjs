import test from'node:test';import assert from'node:assert/strict';import{execFileSync}from'node:child_process';
test('real exporter classifies source crossing/junction panels without treating signs, rails or ceilings as a street',()=>{
 const program=`import ast,re,json
tree=ast.parse(open('tools/export-liberty-map.py').read());cls=next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name=='Exporter');method=next(n for n in cls.body if isinstance(n,ast.FunctionDef) and n.name=='semantic');scope={'re':re};exec(compile(ast.Module(body=[method],type_ignores=[]),'actual-exporter-semantic','exec'),scope);f=scope['semantic']
rows=[('overpass_h_mh12.model.001','DC_pedcrossPlain1'),('newjunt_mh10.model.001','DC_Juncsmooth01'),('ts_alley02_dc9.model.001','dc_juncsmooth02'),('footpath','DC_pedcrossPlain1'),('billboard','DC_pedcrossPlain1'),('rail','DC_Juncsmooth01'),('bridge','steel_roof'),('building','ordinary_concrete'),('brgsecixr__mh12.model.001','tf_HarlemBridge1'),('brgstneestend_mh12.model.001','dc_juncconcrete02'),('brgstnecentre_mh12.model.001','DC_Harlem_Bridge_Arch'),('brglampixr__mh12.model.001','tf_HarlemBridge1')]
print(json.dumps([f(None,a,b) for a,b in rows]))
`;
 assert.deepEqual(JSON.parse(execFileSync('python3',['-c',program],{encoding:'utf8'})),['road','road','road','walk',null,null,null,null,'road','road',null,null]);
});
