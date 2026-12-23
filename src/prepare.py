"""One-time static data preparation. Inputs: the C109 workbook, C109 Appeal (PDF).
Run with python3 src/prepare.py workbook.xlsx venue.pdf. All positions are PDF table centres.
"""
import sys, json, re
from pathlib import Path
from collections import Counter,defaultdict
base=Path(__file__).resolve().parents[1]
import openpyxl
import pymupdf as fitz
from PIL import Image

out=base/'dist'
if len(sys.argv)!=3:
    raise SystemExit(__doc__)
xls,pdf=map(Path,sys.argv[1:])
(out/'maps').mkdir(exist_ok=True)
w=openpyxl.load_workbook(xls,data_only=True)
d=fitz.open(pdf)
# Keep the columns that border the neighbouring East hall inside their own crops.
halls={'东1':(2,(678,50,1001,426)), '东2':(2,(331,50,686,426)), '东3':(2,(20,50,336,426)),
       '东7':(3,(20,95,825,900)), '西1':(4,(118,672,430,1155)), '西2':(4,(448,672,744,1155)),
       '南1':(4,(480,295,763,546)), '南2':(4,(480,52,763,295))}
tables={}
def append(letter,rows):
    for x,y,r,b,label,*_ in rows:
        assert re.fullmatch(r'\d\d',label),label
        key=letter+label
        assert key not in tables,key
        tables[key]=((x+r)/2,(y+b)/2)
def grouped(rows):
    pos=0
    for i,z in enumerate(rows):
        if not z[4].isdigit():
            append(z[4],rows[pos:i])
            pos=i+1
    assert pos==len(rows)
# Validate the exact text run order against this edition of the official plan.
e,b,s=[d[k].get_text('words') for k in [2,3,4]]
grouped(e[84:747])
append('ハ',e[748:796])
append('ノ',e[797:845])
grouped(e[845:1455])
append('セ',e[1456:1504])
append('ス',e[1505:1553])
grouped(e[1553:2216])
append('ア',e[2216:2296]+e[2299:2310])
grouped(b[:1037])
grouped(s[:865])
append('a',s[869:923])
append('め',s[960:1028]+s[1031:1035])
grouped(s[1035:2502])
def rows(name):
    return [r for r in w[name].iter_rows(min_row=6) if str(r[2].value).startswith('C109')]
def uid(row):
    date,_,hall,num=[c.value for c in row[1:5]]
    return f'{date.day-28}-{hall}-{num}'
def link(c):
    return c.hyperlink.target if c.hyperlink and c.hyperlink.target.startswith('https://') else ''
evidence=defaultdict(list)
for r in rows('匹配依据'):
    evidence[uid(r)].append(dict(name=r[5].value,handle=r[6].value,genre=r[9].value,source=link(r[11]),catalog=link(r[12])))
booths=[]
for r in rows('摊位日程'):
    date,_,hall,code,name,circle,role,mode,_,hint=[c.value for c in r[1:11]]
    ident=uid(r)
    x,y=tables[code[:3]]
    _,(x0,y0,x1,y1)=halls[hall]
    assert x0<x<x1 and y0<y<y1,(ident,x,y)
    assert evidence[ident]
    booths.append(dict(id=ident,day=date.day-28,hall=hall,code=code,name=name,circle=circle or '',mode=mode,
        hint=hint or '',artists=evidence[ident],x=round((x-x0)/(x1-x0)*100,4),y=round((y-y0)/(y1-y0)*100,4)))
assert len({z['id'] for z in booths})==len(booths)==len(evidence) and booths
print('Booths',Counter(z['day'] for z in booths),Counter(z['hall'] for z in booths))
print('Tightest crop margins in percent',min(min(z['x'],100-z['x'],z['y'],100-z['y']) for z in booths))
maps={}
for i,(h,(pg,box)) in enumerate(halls.items()):
    rect=fitz.Rect(box)
    scale=2600/max(rect.width,rect.height)
    pix=d[pg].get_pixmap(matrix=fitz.Matrix(scale,scale),clip=rect,alpha=False)
    target=f'maps/hall-{i}.webp'
    Image.frombytes("RGB",(pix.width,pix.height),pix.samples).save(out/target,"WEBP",lossless=True)
    maps[h]=dict(src=target,ratio=round(pix.width/pix.height,6))
(out/'data.js').write_text('const GUIDE = '+json.dumps(dict(booths=booths,maps=maps),ensure_ascii=False,separators=(',',':'))+';\n')
