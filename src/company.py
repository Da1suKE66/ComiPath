"""Build C109 corporate directory from the corrected official pamphlet.
Usage: python3 src/company.py /path/to/C109_Kigyou_Booth_Pamphlet.pdf
https://www.comiket.co.jp/info-a/C109/C109kigyou/   (2026-12-12 correction)
"""
from pathlib import Path
import re, sys, json, unicodedata
import pymupdf as pdf
from PIL import Image

out = Path(__file__).resolve().parents[1] / 'dist'
(out / 'maps').mkdir(exist_ok=True)
doc = pdf.open(sys.argv[1])
assert len(doc) == 48
names = {}
for page, columns, y0 in [(10,[168,304,439],435),(12,[40,172,305,437],465)]:
    lines = [(line['bbox'][0],line['bbox'][1],''.join(s['text'] for s in line['spans']).strip())
             for block in doc[page].get_text('dict', flags=0)['blocks'] for line in block.get('lines',[])]
    for x0 in columns:
        rows = sorted((y,t) for x,y,t in lines if abs(x-x0)<3 and y>=y0 and re.fullmatch(r'\d{3,4}',t))
        for j,(y,code) in enumerate(rows):
            end = min(y+23,rows[j+1][0]-2) if j<len(rows)-1 else y+12
            text = sorted((v,x,t) for x,v,t in lines if x0+21<x<x0+123 and y-2.5<=v<end and t and '▼' not in t)
            names[code] = unicodedata.normalize('NFKC',' '.join(t for v,x,t in text))

positions = {}
for page in [9,10,11]:
    for l,t,r,b,n,*_ in doc[page].get_text('words'):
        if n not in names or (page==10 and t>290):
            continue
        x,y=(l+r)/2,(t+b)/2
        if page==11:
            # Boundary islands straddle the two halls. Both crops include them.
            hall='南4' if y<460 else '南3'
            if n in {'2423','2424','2434'}: hall='南3'
        else:
            hall='西3' if page==9 and x<330 and y>=244 else '西4'
            if page==10: x+=doc[9].rect.width
        positions[n]=(hall,x,y)
print(len(names),len(positions),'missing',set(names)-set(positions))
assert len(names)==len(positions)==127 and all(names.values())
assert 'コスパ' in names['2242'] and names['2243']=='GEE!STORE'
assert names['1271']=='ビジュアルアーツ' and names['2221']=='アニプレックス'
scale=3
def render(index):
    p=doc[index].get_pixmap(matrix=pdf.Matrix(scale,scale),alpha=False)
    return Image.frombytes('RGB',(p.width,p.height),p.samples)
west=Image.new('RGB',(round(doc[9].rect.width*2*scale),round(doc[9].rect.height*scale)),'white')
west.paste(render(9),(0,0))
west.paste(render(10),(round(doc[9].rect.width*scale),0))
south=render(11)
maps={}
entries={}
for i,(hall,rect) in enumerate([('西3',(30,217,368,820)),('西4',(40,6,884,327)),('南3',(25,380,473,820)),('南4',(25,12,473,487))]):
    l,t,r,b=rect
    image=(west if i<2 else south).crop(tuple(k*scale for k in rect))
    src='maps/company-'+str(i)+'.webp'
    image.save(out/src,'WEBP',lossless=True)
    maps[hall]={'src':src,'ratio':image.width/image.height}
    for code,(h,x,y) in positions.items():
        if h!=hall:continue
        assert l<x<r and t<y<b,(code,h,x,y)
        entries[code]={'name':names[code],'hall':hall,'x':round((x-l)/(r-l)*100,4),'y':round((y-t)/(b-t)*100,4)}
data={'maps':maps,'entries':entries}
(out/'company.js').write_text('const CORPORATE='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
