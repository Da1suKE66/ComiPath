"""Package the static app in one portable HTML file, without saved edits."""
import sys,re,base64,mimetypes
from pathlib import Path

base=Path(__file__).resolve().parents[1]
dist=base/'dist'
target=Path(sys.argv[1]) if len(sys.argv)>1 else base/'build'/'ComiPath.html'
def inline(name):
    src=dist/name
    return 'data:'+mimetypes.guess_type(name)[0]+';base64,'+base64.b64encode(src.read_bytes()).decode()
page=(dist/'index.html').read_text()
logo_count=page.count('./logo.svg')
page=page.replace('./logo.svg',inline('logo.svg'))
def replace_style(m):
    css=(dist/m[1]).read_text()
    return '<style>\n'+css+'\n</style>'
page=re.sub(r'<link rel="stylesheet" href="\./([^"]+)">',replace_style,page)
files=re.findall(r'<script defer src="\./([^"]+)"></script>',page)
page=re.sub(r'<script defer src="\./([^"]+)"></script>\n?','',page)
scripts=[]
for file in files:
    data=(dist/file).read_text()
    if file in ('data.js','company.js'):
        names=set(re.findall(r'maps/[\w-]+\.(?:svg|webp)',data))
        for src in names:
            data=data.replace(src,inline(src))
    if file=='shikishi-photos.js':
        # Each public reference photo is embedded once, independently of personal JSON.
        keys=re.findall(r'"((?:\d{19}|fan\d+)-\d+)"',data)
        assert len(keys)==len(set(keys)) and data.count('const paperEmbedded={};')==1
        assets=','.join('"'+k+'":"'+inline('shikishi/'+k+'.jpg')+'"' for k in keys)
        data=data.replace('const paperEmbedded={};','const paperEmbedded={'+assets+'};')
    scripts.append('<script>\n'+data.replace('</script',r'<\/script')+'\n</script>')
license=(dist/'lucide-license.txt').read_text()
page=page.replace('</body>', '\n'.join(scripts)+'\n<!-- '+license.replace('--','–')+' -->\n</body>')
assert len(scripts)==25 and len(set(files))==len(files)
assert page.count('data:image/webp;')+page.count('data:image/svg+xml;')==12+logo_count
assert page.count('data:image/jpeg;base64,')==len(keys)
assert 'src="./' not in page and 'href="./' not in page and "url('./" not in page
target.parent.mkdir(parents=True,exist_ok=True)
target.write_text(page,encoding='utf-8')
print(target,target.stat().st_size)
