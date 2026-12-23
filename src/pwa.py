"""Build a standalone ComiPath PWA from the same inputs as the offline guide.

No personal JSON, user media, source directory or host settings are ever globbed.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZipFile, ZIP_DEFLATED

project = Path(__file__).resolve().parents[1]
site = project / 'dist'
templates = project / 'pwa'
marker = '__COMIPATH_BUILD__'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def build():
    html = (site / 'index.html').read_text()
    files = {'lucide-license.txt', *re.findall(r'(?:src|href)="\./([^"]+)"', html)}
    assert sum(path.endswith('.js') for path in files) == 25
    assert all('/' not in name and not name.startswith('.') for name in files)
    desks = ''.join((site / name).read_text() for name in ('data.js', 'company.js'))
    maps = set(re.findall(r'maps/[\w-]+\.(?:svg|webp)', desks))
    gallery = (site / 'shikishi-photos.js').read_text()
    photos = {'shikishi/' + key + '.jpg' for key in re.findall(r'"((?:\d{19}|fan\d+)-\d+)"', gallery)}
    assert len(maps) == 12
    assets = {name: (site / name).read_bytes() for name in files | maps | photos}
    manifest = json.loads((templates / 'manifest.webmanifest').read_text())
    assert all(manifest[key] == './' for key in ('scope', 'id', 'start_url'))
    for name in ['manifest.webmanifest', 'pwa.css', 'pwa.js', *[i['src'].removeprefix('./') for i in manifest['icons']]]:
        assert '/' not in name and name not in assets
        assets[name] = (templates / name).read_bytes()
    html = html.replace('<title>', '''<meta name="comipath-build" content="__COMIPATH_BUILD__">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="ComiPath">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="referrer" content="no-referrer">
<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">
<link rel="manifest" href="./manifest.webmanifest" crossorigin="use-credentials">
<title>''').replace('</head>', '''<link rel="stylesheet" href="./pwa.css">
<script defer src="./pwa.js"></script>
</head>''').replace('<div id="screen">', '''<aside id="offlineBar" aria-label="安装和离线状态" hidden></aside>
  <div id="screen">''')
    assert html.count(marker) == 1
    worker = (templates / 'sw-template.js').read_text()
    assets['index.html'] = html.encode()
    # Include worker logic so an update always gets its own staging cache.
    key = digest(worker.encode() + b''.join(name.encode() + b'\0' + digest(data).encode()
                                          for name, data in sorted(assets.items())))[:20]
    assets['index.html'] = html.replace(marker, key).encode()
    hashes = {name: digest(data) for name, data in sorted(assets.items())}
    assert worker.count('__COMIPATH_ASSETS__') == 1 and worker.count(marker) == 1
    worker = worker.replace(marker, key).replace('__COMIPATH_ASSETS__', json.dumps(hashes, separators=(',', ':')))
    assets['sw.js'] = worker.encode()
    return assets, key


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, help='Additionally materialize the exact static site in an empty directory')
    parser.add_argument('--zip', type=Path, default=project / 'build' / 'ComiPath-C109-PWA.zip')
    args = parser.parse_args()
    assets, key = build()
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
        if any(args.out.iterdir()):
            parser.error('Use a new, empty --out directory.')
        for name, data in assets.items():
            path = args.out / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    if args.zip.suffix != '.zip':
        parser.error('Expected a ZIP destination')
    args.zip.parent.mkdir(parents=True, exist_ok=True)
    temp = args.zip.with_suffix('.zip.partial')
    with ZipFile(temp, 'w', compression=ZIP_DEFLATED) as bundle:
        for name, data in sorted(assets.items()):
            bundle.writestr(name, data)
    with ZipFile(temp) as bundle:
        assert set(bundle.namelist()) == set(assets)
        assert all(bundle.read(name) == data for name, data in assets.items())
    temp.replace(args.zip)
    print('ComiPath', key, len(assets), 'files', sum(map(len, assets.values())), 'bytes, verified', args.zip)


if __name__ == '__main__':
    main()
