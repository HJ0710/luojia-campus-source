"""Verify a complete 3.0 delivery in place, without unpacking or running its contents."""
import argparse
import base64
import hashlib
import json
import posixpath
import re
import stat
import zipfile
from html.parser import HTMLParser
from pathlib import Path

TITLE = '珞珈漫游·校园版3.0'
OFFLINE, WEB, SOURCE = (TITLE + s for s in ('.html', '-网站.zip', '-源码.zip'))
RELEASE_INDEX = 'reports/release-index.json'
LEGACY_REPORT = 'reports/distribution-checks.json'
INDEX_NOTE = ('本索引仅记录本次交付的文件及其 SHA-256。各项测试可能在不同阶段或版本完成，'
              '测试时间、版本和范围以各报告及验收记录为准。')
DOCS = {'README.md', 'DATA.md', 'ACCEPTANCE.md', 'REFERENCES.md', 'DEVELOPMENT.md',
        'LICENSES.txt', 'tools/hpc/README.md'}
SITE_RESEARCH = {'research/ying/oldlibrary-photos.md', 'research/ying/oldhall-photos.md',
                 'research/ying/songqing-photos.md', 'research/ying/spring-methods.md',
                 'research/ying/sources.md', 'research/gis/north.osm'}
SPRING_MAPS = {'survey/cherry.webp', 'survey/ying-views.webp'}
SPRING_INPUTS = {'tools/cherry.py', 'tools/ying-bracket.py', 'src/campus/ying-bracket.json',
                 'src/campus/ying-glass.js', 'src/campus/guiyuan-green.js', 'scripts/cherry.mjs',
                 'src/campus/avenue-floor.js', 'scripts/avenue-floor-check.mjs', 'scripts/spring-checks.mjs',
                 'scripts/ying-views.mjs', 'scripts/cherry-check.mjs', 'scripts/ying-garden-check.mjs',
                 'research/ying/spring-methods.md'} | {'public/' + name for name in SPRING_MAPS}
WORKERS = {'src/terrain.worker.js', 'src/city.worker.js', 'src/landmark-worker.js', 'src/turf.worker.js'}
IMPORT = re.compile(r'''\b(?:from\s*|import\s*\(?\s*)["'](\.[^"']+)["']''')


def check(ok, message):
    if not ok:
        raise ValueError(message)


def same(actual, expected, what):
    if actual != expected:
        raise ValueError(f'{what} missing {sorted(expected - actual)}, unexpected {sorted(actual - expected)}')


def safe(name):
    for part in name.split('/'):
        check(part and part == part.rstrip(' .') and not re.search(r'[\x00-\x1f<>:"\\|?*]', part)
              and not re.fullmatch(r'(?i)(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?', part),
              f'Unsafe path {name!r}')
    check(not re.search(r'(?i)(?:^|/)(?:node_modules|dist|shots|\.git|\.campus-tmp-[^/]+)(?:/|$)'
                        r'|luojia-campus(?:-v[12])?(?:/|$)|珞珈漫游·校园版(?!3\.0)|(?:^|[/_-])v2(?:[./_-]|$)', name),
          f'Stale or private path {name}')
    return name


def manifest(raw):
    hashes = {}
    for line in raw.decode('utf-8').splitlines():
        match = re.fullmatch(r'([0-9a-f]{64})  (.+)', line)
        check(match, f'Invalid checksum line {line[:100]!r}')
        name = safe(match[2])
        check(name not in hashes, f'Duplicate checksum for {name}')
        hashes[name] = match[1]
    return hashes


def verify_hash(stream, digest, name):
    sha = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b''):
        sha.update(block)
    check(sha.hexdigest() == digest, f'SHA-256 mismatch for {name}')


def verify_zip(z):
    names = set()
    for info in z.infolist():
        name = safe(info.orig_filename)
        kind = stat.S_IFMT(info.external_attr >> 16)
        check(name == info.filename and kind in (0, stat.S_IFREG) and not info.external_attr & 0x10
              and not info.flag_bits & 1, f'Invalid member {name}')
        check(name.casefold() not in names, f'Duplicate archive member {name}')
        names.add(name.casefold())
    for name in names:
        parts = name.split('/')
        check(all('/'.join(parts[:i]) not in names for i in range(1, len(parts))), f'File blocks directory {name}')
    hashes = manifest(z.read('MANIFEST.sha256'))
    same(set(z.namelist()), set(hashes) | {'MANIFEST.sha256'}, 'ZIP manifest')
    check('MANIFEST.sha256' not in hashes, 'Manifest cannot contain itself')
    for name, digest in hashes.items():
        with z.open(name) as stream:
            verify_hash(stream, digest, name)
    return hashes


class Entry(HTMLParser):
    def __init__(self, data):
        super().__init__()
        self.scripts, self.styles, self.files = [], [], set()
        self.feed(data.decode('utf-8'))
        self.close()
        check(len(self.scripts) == len(self.styles) == 1, 'Expected one entry module and one stylesheet')

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag not in ('link', 'script', 'img', 'source'):
            return
        url = attrs.get('href' if tag == 'link' else 'src', '')
        if not url or url.startswith('data:'):
            return
        key = safe(url.removeprefix('./'))
        self.files.add(key)
        if tag == 'script':
            check(attrs.get('type') == 'module', 'Entry script must be a module')
            self.scripts.append(key)
        if tag == 'link' and attrs.get('rel') == 'stylesheet':
            self.styles.append(key)


def source_inputs(z, names):
    required = DOCS | WORKERS | {'package.json', 'package-lock.json', 'index.html', 'src/views.js',
        'scripts/package.py', 'scripts/verify-release.py', 'scripts/build.mjs', 'tools/requirements.txt',
        'research/admin/inscription.json', 'research/admin/REFERENCES.md', 'research/info/README.md',
        'research/ying/sources.md', 'research/ying/landmarks.md', 'tests/canopy.html'}
    if SPRING_INPUTS & names:
        required.update(SITE_RESEARCH | SPRING_INPUTS | {'tests/detail.mjs', 'tests/canopy.mjs',
                         'scripts/ying-check.mjs', 'scripts/xinghu-bank-check.mjs', 'scripts/guiyuan-check.mjs'})
    required.update('tools/hpc/' + x for x in ('prepare.py', 'bake.py', 'finish.py', 'light.sbatch', 'Invoke-LuojiaBake.ps1'))
    required.update('research/gis/' + x for x in ('explore.py', 'overpass.json', 'north.osm', 'south.osm',
                                                  'lake.osm', 'gedtm.npz', 'cnbh.npz', 'canopy.npz'))
    required.update(f'tests/{x}.mjs' for x in ('check', 'network', 'streaming', 'startup', 'compare', 'faults', 'settle'))
    required.update(f'tools/{x}.py' for x in ('features', 'greenery', 'mesh', 'parking', 'relief', 'roads', 'source'))
    pkg, lock = (json.loads(z.read(x)) for x in ('package.json', 'package-lock.json'))
    root = lock['packages']['']
    for obj in (pkg, lock, root):
        check(obj['name'] == 'luojia-campus-v3' and obj['version'] == '3.0.0', 'Wrong package identity')
    for key in ('dependencies', 'devDependencies'):
        check(root[key] == pkg[key], f'Outdated lockfile for {key}')
    for command in pkg['scripts'].values():
        required.update(re.findall(r'\bnode\s+([\w./-]+\.mjs)\b', command))
    account = z.read('tools/hpc/Invoke-LuojiaBake.ps1').decode('utf-8')
    check(re.findall(r"\[string\]\$Account='([^']*)'", account) == [''], 'HPC account must be blank')
    entry = Entry(z.read('index.html'))
    same(entry.files, {'src/main.js', 'src/style.css'}, 'Source entry')
    required.update(entry.files)
    workers = set()
    for name in names:
        if name.endswith(('.mjs', '.js')):
            text = z.read(name).decode('utf-8')
            for ref in IMPORT.findall(text):
                path, _, query = ref.partition('?')
                dest = safe(posixpath.normpath(posixpath.join(posixpath.dirname(name), path)))
                required.add(dest)
                if query == 'worker&inline':
                    workers.add(dest)
            if name in WORKERS:
                check('self.onmessage' in text and 'self.postMessage' in text, f'Missing worker handler {name}')
    check(required <= names, f'Missing source inputs {sorted(required - names)}')
    same(workers, WORKERS, 'Source worker imports')
    places = re.findall(r"add\('([^']+)'", z.read('src/views.js').decode('utf-8'))
    check(len(set(places)) == len(places) == 25, 'Expected 25 unique places')
    return places


def resources(places, spring=True):
    materials = {f'materials/{m}-{k}.jpg' for m in ('asphalt', 'bark', 'granite', 'grass', 'gravel')
                 for k in ('color', 'normal')}
    first = materials | {'survey/ambient.jpg'}
    lite = first | {'survey/trees.webp', 'materials/sky-spring.jpg', 'materials/sky-spring-alternate.jpg'}
    if spring:
        lite.update(SPRING_MAPS)
    original = {f'places/{p}.jpg' for p in places} | {'props/campus-signs.png', 'props/motto-inscription.png',
               'terrain/overview.bin', 'terrain/relief.bin'}
    original.update(f'survey/{s}.bin' for s in ('atlas', 'groves', 'relief', 'skyline', 'walking', 'xinghu'))
    variants = {'first/' + p for p in first} | {'lite/' + p for p in lite}
    return original, lite, variants


def worker_check(js):
    # Vite emits a worker source string, a Blob wrapper and a data URL fallback.
    starts = list(re.finditer(r'''([\w$]+)=['"`]\(function\(\)\{"use strict";''', js))
    found = []
    for i, match in enumerate(starts):
        chunk = js[match.end():starts[i+1].start() if i+1 < len(starts) else len(js)]
        if 'self.onmessage=' not in chunk:
            continue
        body, _, wrapper = chunk.partition('self.onmessage=')
        handler, _, wrapper = wrapper.partition('new Blob(')
        wrapper = wrapper[:750]
        var = match[1]
        check('self.postMessage(' in handler and f',{var}]' in wrapper and 'createObjectURL(' in wrapper
              and 'new Worker(' in wrapper and f'encodeURIComponent({var})' in wrapper,
              f'Incomplete inline worker {var}')
        if 'blocks:' in handler and 'pixels:' in handler:
            found.append('src/city.worker.js')
        elif 'payload:' in handler and 'transfers:' in handler:
            found.append('src/landmark-worker.js')
        elif 'grass:' in handler and 'turf:' in handler:
            found.append('src/turf.worker.js')
        elif 'terrain/overview.bin' in body:
            found.append('src/terrain.worker.js')
    same(set(found), WORKERS, 'Bundled workers')
    check(len(found) == len(WORKERS), 'Duplicate worker payload')


def website(z, names):
    html = z.read('index.html')
    entry = Entry(html)
    for path, ext in ((entry.scripts[0], 'js'), (entry.styles[0], 'css')):
        check(re.fullmatch(r'assets/index-[\w-]+\.' + ext, path), f'Unexpected build entry {path}')
    check(re.search(rb'<title>[^<]*3\.0</title>', html), 'Website title is out of date')
    seen, pending, javascript = set(), set(entry.files), []
    while pending:
        name = pending.pop()
        if name in seen:
            continue
        check(name in names, f'Broken website reference {name}')
        seen.add(name)
        if not name.endswith(('.js', '.css')):
            continue
        text = z.read(name).decode('utf-8')
        if name.endswith('.js'):
            javascript.append(text)
            refs = IMPORT.findall(text)
            refs.extend(re.findall(r'''new (?:URL|Worker)\(\s*["'](\.[^"']+)["']''', text))
            # Dynamic survey, texture and place names are checked separately.
            for path in re.findall(r'''["'`](?:\./)?((?:survey|terrain|places|materials|props|assets|lite|first)/[\w./-]+\.(?:bin|png|webp|jpg|js|css))["'`]''', text):
                check(safe(path) in names, f'Missing JS resource {path}')
                if path.startswith('assets/'):
                    pending.add(path)
        else:
            refs = re.findall(r'''url\(\s*["']?([^"')\s]+)''', text)
        for ref in refs:
            if not ref.startswith(('data:', '#')):
                dest = posixpath.normpath(posixpath.join(posixpath.dirname(name), ref.partition('?')[0]))
                pending.add(safe(dest))
    same({n for n in names if n.startswith('assets/')}, {n for n in seen if n.startswith('assets/')}, 'Website assets')
    worker_check('\n'.join(javascript))
    return entry


def offline(path, site, entry, hashes, expected):
    raw = path.read_bytes()
    start, end = b'<script>window.__STOCK=', b';document.currentScript.remove()</script>'
    check(raw.count(start) == raw.count(end) == 1, 'Missing or duplicate inline asset store')
    left, right = raw.index(start) + len(start), raw.index(end)
    header = raw[:left]
    check(not re.search(rb'<(?:script|link)\b[^>]*(?:src|href)="(?!data:)', header, re.I),
          'Offline entry still depends on an external script, style or preload')
    check(re.search(rb'<title>[^<]*3\.0</title>', header), 'Offline title is out of date')
    # Read one base64 entry at a time to keep memory bounded on small machines.
    item = re.compile(rb'"([\w./-]+)":"([^"]+)"([,}])')
    check(raw[left:left+1] == b'{', 'Invalid inline asset store')
    cursor, seen = left + 1, set()
    while cursor < right:
        m = item.match(raw, cursor, right)
        check(m and (m[3] == b'}') == (m.end() == right), f'Malformed asset store at {cursor}')
        name = m[1].decode('ascii')
        check(name in expected and name not in seen, f'Unexpected or duplicate embedded asset {name}')
        seen.add(name)
        data = m[2]
        if not name.endswith('.bin'):
            mime = {'jpg': 'jpeg', 'png': 'png', 'webp': 'webp'}[name.rsplit('.', 1)[1]]
            marker = f'data:image/{mime};base64,'.encode()
            check(data.startswith(marker), f'Wrong data URI type for {name}')
            data = data[len(marker):]
        check(hashlib.sha256(base64.b64decode(data, validate=True)).hexdigest() == hashes[name],
              f'Offline image or data differs from website {name}')
        cursor = m.end()
    same(seen, expected, 'Offline resources')
    js = re.sub(br'</script', lambda _: br'<\/script', site.read(entry.scripts[0]), flags=re.I)
    css = site.read(entry.styles[0])
    check(b'<script type="module">' + js + b'</script>' in raw, 'Offline JavaScript differs')
    check(b'<style>' + css + b'</style>' in raw, 'Offline CSS differs')


def verify_reports(web, site, source, offline_sha):
    """Compare the binding to independently checked ZIP and delivery hashes."""
    reports = {n for n in site if n.startswith('reports/')}
    same({n for n in source if n.startswith('reports/')}, reports, 'Reports in both ZIPs')
    check(RELEASE_INDEX in reports, 'Missing 3.0 report index')
    check(all(re.fullmatch(r'reports/[^/]+\.json', n) for n in reports), 'Unexpected report path')
    check(LEGACY_REPORT not in {n.casefold() for n in reports}, 'Obsolete 2.0 distribution report')
    for name in reports:
        check(source[name] == site[name], f'Different report {name}')
        if name != RELEASE_INDEX:
            json.loads(web.read(name))
    expected = {
        'version': '3.0.0', 'purpose': 'delivery-binding', 'note': INDEX_NOTE,
        'sha256': {
            'offline': {OFFLINE: offline_sha},
            'website': {n: sha for n, sha in site.items()
                        if n == 'index.html' or (n.startswith('assets/') and n.endswith('.js'))},
            'reports': {n: site[n] for n in reports if n != RELEASE_INDEX},
        },
    }
    check(json.loads(web.read(RELEASE_INDEX)) == expected, 'Stale or invalid release report index')
    return reports


def verify_reference_links(web, names):
    for name in {'REFERENCES.md'} | SITE_RESEARCH:
        if not name.endswith('.md'):
            continue
        text = web.read(name).decode('utf-8')
        refs = set()
        for url in re.findall(r'\]\(([^)]+)\)', text):
            if url.startswith(('https://', 'http://', '#')):
                continue
            path = url.partition('#')[0].partition('?')[0]
            dest = safe(posixpath.normpath(posixpath.join(posixpath.dirname(name), path)))
            check(dest in names, f'Broken reference in {name}: {url}')
            refs.add(dest)
        if name == 'REFERENCES.md':
            articles = {p for p in SITE_RESEARCH if p.endswith(('-photos.md', 'spring-methods.md'))}
            check(articles <= refs, f'Missing article links {sorted(articles - refs)}')


def verify(directory):
    delivery = manifest((directory / 'DELIVERY-SHA256.txt').read_bytes())
    same(set(delivery), {OFFLINE, WEB, SOURCE}, 'Delivery')
    for name, digest in delivery.items():
        path = directory / name
        check(path.is_file() and not path.is_symlink(), f'Missing or invalid delivery file {name}')
        with path.open('rb') as stream:
            verify_hash(stream, digest, name)
    with zipfile.ZipFile(directory / WEB) as web, zipfile.ZipFile(directory / SOURCE) as src:
        site, source = verify_zip(web), verify_zip(src)
        places = source_inputs(src, set(source))
        # A pre-spring 3.0 archive has none of the new inputs. Partial sets fail source_inputs.
        spring = bool(SPRING_INPUTS & source.keys())
        docs = DOCS | SITE_RESEARCH if spring else DOCS
        original, lite, variants = resources(places, spring)
        same({n for n in source if n.startswith('public/')}, {'public/' + n for n in original | lite}, 'Source resources')
        entry = website(web, set(site))
        reports = verify_reports(web, site, source, delivery[OFFLINE])
        same(set(site), {'index.html'} | docs | reports | original | lite | variants |
             {n for n in site if n.startswith('assets/')}, 'Website files')
        if spring:
            verify_reference_links(web, site)
        for name in docs:
            check(source[name] == site[name], f'Different documentation {name}')
        for name in original:
            check(source['public/' + name] == site[name], f'Different source asset {name}')
            if name.endswith('.bin'):
                with web.open(name) as stream:
                    check(stream.read(2) == b'\x1f\x8b', f'Invalid gzip resource {name}')
        # The standalone build reads the original survey instead of a second copy.
        embedded = (original | lite) - {'terrain/relief.bin'}
        offline(directory / OFFLINE, web, entry, site, embedded)
        print(f'OK: {len(delivery)} SHA-256 deliveries, {len(site)} website files, {len(source)} source files, '
              f'{len(WORKERS)} inline workers, {len(places)} places, {len(embedded)} embedded assets, '
              f'{len(reports) - 1} indexed reports')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, nargs='?', default=Path(__file__).resolve().parent.parent)
    try:
        verify(parser.parse_args().directory)
    except (OSError, ValueError, KeyError, zipfile.BadZipFile, RuntimeError) as exc:
        parser.exit(1, f'Verification failed: {exc}\n')
