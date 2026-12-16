"""Verify that the Android bundle contains the complete, exact PWA output."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

parser = argparse.ArgumentParser()
parser.add_argument('apk', type=Path)
parser.add_argument('--dist', type=Path, default=Path('dist'))
args = parser.parse_args()
with ZipFile(args.apk) as z:
    assert z.testzip() is None, 'Invalid APK archive'
    paths = [p for p in args.dist.rglob('*') if p.is_file()]
    assert paths, 'Production build missing'
    expected = {'assets/public/' + p.relative_to(args.dist).as_posix(): p for p in paths}
    for name, file in expected.items():
        assert file.read_bytes() == z.read(name), name
    packaged = {n for n in z.namelist() if n.startswith('assets/public/') and not n.endswith('/')}
    assert packaged - set(expected) <= {'assets/public/cordova.js', 'assets/public/cordova_plugins.js'}
    assert not any(n.endswith('.svg') for n in z.namelist()), 'SVG unexpectedly present'
    c = json.loads(z.read('assets/capacitor.config.json'))
    assert c['appId'] == 'app.quranreader.pwa'
    assert c['server']['androidScheme'] == 'https' and 'url' not in c['server']
    print(f'{len(expected)} production resources match; bridge uses bundled files')
data = args.apk.read_bytes()
print(f'{len(data)} bytes; SHA-256 {hashlib.sha256(data).hexdigest()}')
