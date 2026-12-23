"""Build an offline C109 address index. No personal plan or browser data is used.
Run python3 src/catalog.py /path/to/directory/containing/d1-d3-json [extra.csv]
The optional UTF-8 file must have circle_id,x_account headers.
"""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

src = Path(__file__).resolve().parent
dest = src.parent / 'dist'
data = Path(sys.argv[1])
coords = json.loads((dest/'updates.js').read_text().split('=',1)[1].strip(';\n'))['coords']
extra = src/'circle-x.json'
accounts = json.loads(extra.read_text()) if extra.exists() else {}
if len(sys.argv)>2:
    with open(sys.argv[2], newline='', encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            key=r['circle_id'].strip()
            name=r['x_account'].strip().lstrip('@')
            if not name:
                continue
            value='@'+name
            if key in accounts and accounts[key].lower()!=value.lower():
                raise ValueError(f'Conflicting X account for {key}')
            accounts[key]=value
for key,value in accounts.items():
    assert re.fullmatch(r'@[A-Za-z0-9_]{1,15}',value),key
seats = defaultdict(set)
index = {}
ids = set()
for day in (1,2,3):
    doc=json.loads((data/f'd{day}.json').read_text())
    for uid,circle,artist,loc,genre in doc['rows']:
        assert isinstance(uid,int) and uid not in ids
        ids.add(uid)
        assert re.fullmatch(r'[東西南].[0-9]{2}(?:ab|a|b)',loc),loc
        key=str(day)+loc[1:]
        assert key not in index and circle.strip()
        assert coords[loc[1:4]][0][0]==loc[0].replace('東','东'),loc
        seats[key[:4]].add(key[4:])
        index[key]=[uid,circle.strip(),artist.strip()]
        if str(uid) in accounts:
            index[key].append(accounts[str(uid)])
assert all(s in ({'a','b'},{'ab'}) for s in seats.values())
assert set(accounts).issubset({str(i) for i in ids})
assert len(index)==30193
print(len(index),'circles,',sum(bool(row[2]) for row in index.values()),'author names,',len(accounts),'public X matches')
out='const C109_CIRCLES='+json.dumps(index,ensure_ascii=False,separators=(',',':'))+';\n'
(dest/'circles.js').write_text(out,encoding='utf-8')
