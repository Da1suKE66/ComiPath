"""Export a fillable C109 address list without personal plan records or X follows."""
import csv, json, sys
from pathlib import Path

dist=Path(__file__).resolve().parents[1]/'dist'
def data(filename):
    return json.loads((dist/filename).read_text(encoding='utf-8').split('=',1)[1].strip(';\n'))
def cell(s):
    return "'"+s if s.lstrip().startswith(('=','+','-','@')) or s.startswith(('\t','\r','\n')) else s

catalog=data('circles.js')
coords=data('updates.js')['coords']
out=Path(sys.argv[1])
with out.open('x',encoding='utf-8-sig',newline='') as handle:
    writer=csv.writer(handle)
    writer.writerow(['circle_id','x_account','日别','展馆','摊位号','社团名','作者名','目录链接'])
    for key,row in catalog.items():
        uid,circle,author,*accounts=row
        account=accounts[0].lstrip('@') if accounts else ''
        writer.writerow([uid,account,key[0],coords[key[1:4]][0],key[1:],cell(circle),cell(author),
            'https://comicmarket-labo.com/c109/circle/'+str(uid)+'/'])
with out.open('r',encoding='utf-8-sig',newline='') as handle:
    rows=list(csv.DictReader(handle))
assert len(rows)==len(set(r['circle_id'] for r in rows))==len(catalog)
assert len(set((r['日别'],r['展馆'],r['摊位号']) for r in rows))==len(rows)
print(len(rows),'rows,',sum(bool(r['x_account']) for r in rows),'verified X fields')
