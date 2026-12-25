"""Restore four CC0 Victoria Rubin morphs to the unchanged Ruby face vertices."""
import argparse, copy, hashlib, json, struct
from pathlib import Path
SOURCE_SHA='b1372131bdbf233f46320146d565f342a7e4f6f4b8f2aefb301f1a283ec07e1e'
PICKS={'joy':'_ALL_Joy','angry':'_ALL_Angry','sorrow':'_ALL_Sorrow','fun':'_ALL_Fun'}
def open_glb(p):
    v=Path(p).read_bytes()
    assert struct.unpack_from('<III',v)==(0x46546c67,2,len(v))
    size,kind=struct.unpack_from('<II',v,12)
    assert kind==0x4e4f534a
    length,kind=struct.unpack_from('<II',v,size+20)
    assert kind==0x004e4942 and size+28+length==len(v)
    return json.loads(v[20:20+size]),v[size+28:]
def payload(doc,buf,i):
    a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']]
    assert 'sparse' not in a and v.get('byteStride',12)==12
    assert a['componentType']==5126 and a['type']=='VEC3'
    offset=v.get('byteOffset',0)+a.get('byteOffset',0)
    assert a['count']*12+a.get('byteOffset',0)<=v['byteLength']
    return buf[offset:offset+a['count']*12]
def align(data,pad=b'\0'):
    return data+pad*((-len(data))%4)
def restore(source,stock,out):
    assert hashlib.sha256(Path(source).read_bytes()).hexdigest()==SOURCE_SHA,'upstream source SHA mismatch'
    s,src=open_glb(source);d,stockbuf=open_glb(stock)
    dm=d['meshes'][0]; ds=dm['primitives']; ss=s['meshes'][0]['primitives']
    names=dm['extras']['targetNames']
    assert names==['blink','blinkLeft','blinkRight','aa','ih','ou','ee','oh','smile']
    assert len(ds)==len(ss)==10
    seen={}
    buf=bytearray(stockbuf)
    def add(i):
        if i in seen:return seen[i]
        a=copy.deepcopy(s['accessors'][i])
        data=payload(s,src,i)
        a['byteOffset']=0;a['bufferView']=len(d['bufferViews'])
        d['bufferViews'].append(dict(buffer=0,byteLength=len(data),byteOffset=len(buf),target=34962))
        buf.extend(align(data))
        seen[i]=len(d['accessors']);d['accessors'].append(a)
        return seen[i]
    for original,edited in zip(ss,ds):
        original_pos=payload(s,src,original['attributes']['POSITION'])
        edited_pos=payload(d,buf,edited['attributes']['POSITION'])
        assert original_pos==edited_pos,'face vertex order or positions changed'
        assert len(edited['targets'])==len(names)
        labels=original['extras']['targetNames']
        for name,suffix in PICKS.items():
            i=next(i for i,x in enumerate(labels) if x.endswith(suffix))
            target=original['targets'][i]
            assert set(target)=={'POSITION','NORMAL'}
            assert any(payload(s,src,target['POSITION']))
            edited['targets'].append({k:add(v) for k,v in target.items()})
        # The VRM primitive has legacy metadata listing all 41 shapes. Align
        # metadata with the derivative's actual 13 glTF targets.
        if 'targetNames' in edited.get('extras',{}):edited['extras']['targetNames']=names+list(PICKS)
    names.extend(PICKS)
    for n in d['nodes']:
        if n.get('mesh')==0 and 'weights' in n:n['weights']+=[0]*len(PICKS)
    if 'weights' in dm:dm['weights']+=[0]*len(PICKS)
    d['buffers'][0]['byteLength']=len(buf)
    j=align(json.dumps(d,ensure_ascii=False,separators=(',',':')).encode(),b' ')
    raw=struct.pack('<III',0x46546c67,2,28+len(j)+len(buf))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(buf),0x004e4942)+buf
    Path(out).write_bytes(raw)
    print(f'10 position arrays match exactly; restored {list(PICKS)}; {len(seen)} added accessors; {len(raw)} bytes')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source');p.add_argument('stock');p.add_argument('output');a=p.parse_args()
    restore(a.source,a.stock,a.output)
