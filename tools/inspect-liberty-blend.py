#!/usr/bin/env python3
"""Inspect .blend DNA and inventories without loading a potentially multi-GB scene."""
from __future__ import annotations
import argparse, collections, json, math, re, struct
from pathlib import Path

class BlendFile:
    def __init__(self, path):
        self.path=Path(path); self.file=self.path.open('rb'); header=self.file.read(12)
        if header[:7]!=b'BLENDER': raise ValueError('Not an uncompressed Blender file')
        self.pointer_size=8 if header[7:8]==b'-' else 4
        self.endian='<' if header[8:9]==b'v' else '>'
        self.version=header[9:12].decode(); self.block_struct=struct.Struct(self.endian+'4sI'+('Q' if self.pointer_size==8 else 'I')+'II')
        self.blocks=[]; self.by_address={}; self.code_bytes=collections.Counter(); self.code_counts=collections.Counter()
        while True:
            packed=self.file.read(self.block_struct.size)
            if not packed: break
            if len(packed)!=self.block_struct.size: raise ValueError('Truncated block header')
            code,size,address,dna,count=self.block_struct.unpack(packed); code=code.rstrip(b'\0').decode('ascii','replace'); offset=self.file.tell()
            row={'code':code,'bytes':size,'address':address,'dna':dna,'count':count,'offset':offset}
            self.blocks.append(row); self.by_address[address]=row; self.code_bytes[code]+=size; self.code_counts[code]+=1
            if code=='DNA1': self.file.seek(offset); self.read_dna(self.file.read(size))
            self.file.seek(offset+size)
            if code=='ENDB': break
        self.field_cache={}
    def read_dna(self, data):
        p=0
        def marker(expected):
            nonlocal p
            if data[p:p+4]!=expected: raise ValueError('Invalid DNA marker '+repr(data[p:p+4]))
            p+=4
        def u32():
            nonlocal p
            value=struct.unpack_from(self.endian+'I',data,p)[0]; p+=4; return value
        def strings(n):
            nonlocal p
            values=[]
            for _ in range(n):
                end=data.index(0,p);values.append(data[p:end].decode('utf8','replace'));p=end+1
            p=(p+3)&~3;return values
        marker(b'SDNA');marker(b'NAME');self.names=strings(u32());marker(b'TYPE');self.types=strings(u32());marker(b'TLEN')
        self.lengths=list(struct.unpack_from(self.endian+str(len(self.types))+'H',data,p));p+=len(self.types)*2;p=(p+3)&~3;marker(b'STRC');self.structs=[]
        for _ in range(u32()):
            ty,n=struct.unpack_from(self.endian+'HH',data,p);p+=4;fields=[]
            for _ in range(n):
                ft,fn=struct.unpack_from(self.endian+'HH',data,p);p+=4;fields.append((ft,fn))
            self.structs.append((ty,fields))
        self.struct_by_name={self.types[t]:i for i,(t,_) in enumerate(self.structs)}
    def fields(self,index):
        if index in self.field_cache:return self.field_cache[index]
        ti,fields=self.structs[index]; offset=0;result={}
        for ft,fn in fields:
            raw=self.names[fn]; dims=[int(n) for n in re.findall(r'\[(\d+)\]',raw)];count=math.prod(dims);pointer='*' in raw
            size=(self.pointer_size if pointer else self.lengths[ft])*count
            key=re.sub(r'\[.*','',raw).strip('*()')
            result[key]={'offset':offset,'bytes':size,'type':self.types[ft],'raw':raw,'count':count,'pointer':pointer};offset+=size
        if offset!=self.lengths[ti]: raise ValueError(f'DNA layout mismatch {self.types[ti]}: {offset} vs {self.lengths[ti]}')
        self.field_cache[index]=result;return result
    def read(self,block,key,fmt=None):
        field=self.fields(block['dna']).get(key)
        if not field:return None
        self.file.seek(block['offset']+field['offset']);raw=self.file.read(field['bytes'])
        if fmt:return struct.unpack(self.endian+fmt,raw)[0]
        if field['pointer']:return struct.unpack(self.endian+('Q' if self.pointer_size==8 else 'I')*field['count'],raw)[0]
        if field['type']=='char':return raw.split(b'\0',1)[0].decode('utf8','replace')
        if field['type'] in ['int','short','float','double']:
            code={'int':'i','short':'h','float':'f','double':'d'}[field['type']];values=struct.unpack(self.endian+code*field['count'],raw);return values[0] if len(values)==1 else list(values)
        return None
    def id_name(self,block):
        field=self.fields(block['dna']).get('id')
        if not field:return ''
        id_fields=self.fields(self.struct_by_name['ID']); name=id_fields['name'];self.file.seek(block['offset']+field['offset']+name['offset']);return self.file.read(name['bytes']).split(b'\0',1)[0].decode('utf8','replace')[2:]
    def read_listbase(self,block,key):
        field=self.fields(block['dna']).get(key)
        if not field:return None
        self.file.seek(block['offset']+field['offset']);return list(struct.unpack(self.endian+('Q' if self.pointer_size==8 else 'I')*2,self.file.read(self.pointer_size*2)))
    def close(self):self.file.close()

def main():
    parser=argparse.ArgumentParser();parser.add_argument('input');parser.add_argument('--output',required=True);args=parser.parse_args();blend=BlendFile(args.input)
    summary={'source':str(blend.path),'fileBytes':blend.path.stat().st_size,'blenderVersion':blend.version,'blockCount':len(blend.blocks),'blocks':dict(blend.code_counts),'blockBytes':dict(blend.code_bytes),'objects':[],'meshes':[],'images':[],'materials':[],'libraries':[],'packedBytes':0}
    for block in blend.blocks:
        if block['dna']>=len(blend.structs):continue
        ty=blend.types[blend.structs[block['dna']][0]]
        if ty=='Object' and block['code']=='OB':
            summary['objects'].append({'name':blend.id_name(block),'data':blend.read(block,'data'),'location':blend.read(block,'loc'),'scale':blend.read(block,'size'),'matrix':blend.read(block,'obmat'),'type':blend.read(block,'type'),'restrictflag':blend.read(block,'restrictflag')})
        elif ty=='Mesh' and block['code']=='ME':
            summary['meshes'].append({'name':blend.id_name(block),'address':block['address'],'vertices':blend.read(block,'totvert'),'polygons':blend.read(block,'totpoly'),'loops':blend.read(block,'totloop'),'materials':blend.read(block,'totcol')})
        elif ty=='Image' and block['code']=='IM':
            summary['images'].append({'name':blend.id_name(block),'path':blend.read(block,'filepath') or blend.read(block,'name'),'address':block['address'],'source':blend.read(block,'source'),'packedfile':blend.read(block,'packedfile'),'packedfiles':blend.read_listbase(block,'packedfiles')})
        elif ty=='Material' and block['code']=='MA':summary['materials'].append({'name':blend.id_name(block),'address':block['address'],'rgba':[blend.read(block,k) for k in ['r','g','b','a']]})
        elif ty=='Library' and block['code']=='LI':summary['libraries'].append({'name':blend.id_name(block),'path':blend.read(block,'filepath') or blend.read(block,'name')})
        elif ty=='PackedFile':
            value=blend.read(block,'size');summary['packedBytes']+=max(0,value or 0)*block['count']
    summary['counts']={k:len(summary[k]) for k in ['objects','meshes','images','materials','libraries']};summary['totalVertices']=sum(m['vertices'] or 0 for m in summary['meshes']);summary['totalPolygons']=sum(m['polygons'] or 0 for m in summary['meshes']);summary['estimatedTriangles']=sum(max(0,(m['loops'] or 0)-2*(m['polygons'] or 0)) for m in summary['meshes'])
    Path(args.output).parent.mkdir(parents=True,exist_ok=True);Path(args.output).write_text(json.dumps(summary,indent=2));blend.close();print(json.dumps({k:summary[k] for k in ['fileBytes','blenderVersion','blockCount','counts','totalVertices','totalPolygons','estimatedTriangles','packedBytes']}))
if __name__=='__main__':main()
