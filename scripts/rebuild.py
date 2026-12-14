"""Rebuild a trusted 3.0 delivery using only its source ZIP and the npm cache.

Run with --allow-network to retry npm ci online if the cache is incomplete.
The checksums detect transfer errors. Only run this on a trusted release,
as npm and the build execute code from the selected release.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile
import unicodedata
import zipfile

ROOT = Path(__file__).resolve().parent.parent
REPORT = ROOT / 'shots' / 'rebuild.json'
TITLE = '珞珈漫游·校园版3.0'
OFFLINE, WEB, SOURCE = (TITLE + suffix for suffix in ('.html', '-网站.zip', '-源码.zip'))
BUNDLE_DOCS = {'README.md', 'ACCEPTANCE.md', 'DEVELOPMENT.md', 'tools/hpc/README.md',
               'research/ying/oldlibrary-photos.md', 'research/ying/oldhall-photos.md',
               'research/ying/songqing-photos.md', 'research/ying/spring-methods.md',
               'research/ying/sources.md', 'research/gis/north.osm'}
BUILT_DOCS = {'LICENSES.txt', 'DATA.md', 'REFERENCES.md'}
PREFIX = 'luojia-rebuild-'


class Failure(Exception):
    """Only use fixed, path-free messages in user-visible reports."""


def require(test, message):
    if not test:
        raise Failure(message)


def digest(stream):
    sha = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        sha.update(chunk)
    return sha.hexdigest()


def file_hash(path):
    require(path.is_file() and not path.is_symlink(), 'Expected a regular release file')
    with path.open('rb') as stream:
        return digest(stream)


def checksums(data):
    result = {}
    for line in data.decode('utf-8').splitlines():
        match = re.fullmatch(r'([0-9a-f]{64})  (.+)', line)
        require(match and match[2] not in result, 'Malformed or duplicate checksum entry')
        result[match[2]] = match[1]
    return result


def check_archive(archive):
    """Validate every path and payload before writing the first member."""
    entries = archive.infolist()
    require(len(entries) <= 5000 and sum(x.file_size for x in entries) <= 1024**3,
            'Archive exceeds the 3.0 release size limit')
    seen = set()
    for info in entries:
        name = info.orig_filename
        require(name == info.filename and not info.flag_bits & 1 and not info.external_attr & 0x410
                and stat.S_IFMT(info.external_attr >> 16) in (0, stat.S_IFREG), 'Invalid ZIP member')
        key = unicodedata.normalize('NFC', name).casefold()
        for part in key.split('/'):
            require(part and part == part.rstrip(' .') and not part.startswith('.')
                    and part not in ('node_modules', 'dist')
                    and not re.search(r'[\x00-\x1f<>:"\\|?*]', part)
                    and not re.fullmatch(r'(?:aux|prn|con|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\..*)?', part),
                    'Unsafe ZIP path')
        require(key not in seen, 'Duplicate ZIP member')
        seen.add(key)
    for name in seen:
        parts = name.split('/')
        require(all('/'.join(parts[:i]) not in seen for i in range(1, len(parts))),
                'ZIP file and directory collision')
    manifest = 'MANIFEST.sha256'
    require(archive.getinfo(manifest).file_size < 2**20, 'Oversized ZIP manifest')
    expected = checksums(archive.read(manifest))
    require(manifest not in expected and set(archive.namelist()) == set(expected) | {manifest},
            'ZIP member list differs from its manifest')
    for name, sha in expected.items():
        with archive.open(name) as stream:
            require(digest(stream) == sha, 'ZIP member failed SHA-256 validation')
    return expected


def unpack(archive, folder):
    pkg = json.loads(archive.read('package.json'))
    require(pkg.get('name') == 'luojia-campus-v3' and pkg.get('version') == '3.0.0'
            and pkg['scripts'].get('build') == 'node scripts/build.mjs'
            and {'package-lock.json', 'scripts/build.mjs', 'index.html'} <= set(archive.namelist())
            and OFFLINE not in archive.namelist(), 'Unexpected or incomplete 3.0 source archive')
    for info in archive.infolist():
        target = folder / info.filename
        require(folder in target.resolve().parents, 'Extraction would escape the temporary directory')
        target.parent.mkdir(parents=True, exist_ok=True)
        with archive.open(info) as src, target.open('xb') as dst:
            shutil.copyfileobj(src, dst, length=1024 * 1024)


def run_npm(npm, folder, *args):
    # npm diagnostics may contain machine-specific paths. Retain no raw log.
    env = os.environ.copy()
    env.update({'npm_config_logs_max': '0', 'npm_config_update_notifier': 'false', 'CI': 'true'})
    for key in ('NODE_PATH', 'NODE_OPTIONS', 'INIT_CWD'):
        env.pop(key, None)
    return subprocess.run([npm, *args], cwd=folder, env=env, stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, check=False)


def install(npm, folder, report, allow_network):
    flags = ('--no-audit', '--no-fund')
    report['install'] = 'offline'
    attempt = run_npm(npm, folder, 'ci', '--offline', *flags)
    if attempt.returncode and (b'ENOTCACHED' in attempt.stdout or b'only-if-cached' in attempt.stdout):
        require(allow_network, 'npm cache incomplete. Run again with --allow-network to retry npm ci online.')
        report['install'] = 'online-retry'
        attempt = run_npm(npm, folder, 'ci', *flags)
    require(attempt.returncode == 0, 'npm ci failed. Check Node, npm and the dependency cache.')


def compare(expected, actual):
    missing = expected.keys() - actual.keys()
    extra = actual.keys() - expected.keys()
    matched = sum(expected[key] == actual[key] for key in expected.keys() & actual.keys())
    return {'expected': len(expected), 'matched': matched, 'missing': len(missing), 'extra': len(extra),
            'changed': len(expected) - len(missing) - matched}


def compare_build(folder, site, offline_sha, report):
    dist = folder / 'dist'
    require(dist.is_dir() and dist.resolve() == dist, 'Invalid build output directory')
    actual = {}
    for path in dist.rglob('*'):
        require(not path.is_symlink() and path.resolve() == path, 'Invalid build output path')
        if path.is_file():
            actual[path.relative_to(dist).as_posix()] = file_hash(path)
    expected = {name: sha for name, sha in site.items()
                if name not in BUNDLE_DOCS and not re.fullmatch(r'reports/[^/]+\.json', name)}
    require('index.html' in expected and all(any(n.startswith('assets/') and n.endswith(ext)
            for n in expected) for ext in ('.js', '.css')), 'Website bundle has no runnable entry')
    report['documents'] = compare({n: expected.pop(n) for n in BUILT_DOCS if n in expected},
                                  {n: actual.pop(n) for n in BUILT_DOCS if n in actual})
    report['runtime'] = compare(expected, actual)
    single = folder / OFFLINE
    report['offlineMatch'] = single.is_file() and file_hash(single) == offline_sha
    for group in ('documents', 'runtime'):
        counts = report[group]
        require(counts['matched'] == counts['expected'] and not counts['extra'],
                'Rebuilt website differs from the release')
    require(report['offlineMatch'], 'Rebuilt offline HTML differs from the release')


def rebuild(report, allow_network):
    report['stage'] = 'delivery'
    delivery = checksums((ROOT / 'DELIVERY-SHA256.txt').read_bytes())
    require(set(delivery) == {WEB, SOURCE, OFFLINE}, 'Unexpected delivery file list')
    for name, sha in delivery.items():
        require(file_hash(ROOT / name) == sha, 'Delivery SHA-256 mismatch')
    report['stage'] = 'archives'
    with zipfile.ZipFile(ROOT / WEB) as web:
        site = check_archive(web)
    report['websiteFiles'] = len(site)
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    require(npm, 'npm not found. Install Node.js with npm first.')
    with zipfile.ZipFile(ROOT / SOURCE) as source:
        report['sourceFiles'] = len(check_archive(source))
        temp = Path(tempfile.gettempdir()).resolve(strict=True)
        folder = Path(tempfile.mkdtemp(prefix=PREFIX, dir=temp))
        identity = folder.stat()
        try:
            report['stage'] = 'extract'
            require(folder.parent == temp and folder.resolve(strict=True) == folder,
                    'Unexpected temporary directory')
            unpack(source, folder)
            report['stage'] = 'install'
            install(npm, folder, report, allow_network)
            report['stage'] = 'build'
            build = run_npm(npm, folder, 'run', 'build')
            require(build.returncode == 0, 'npm run build failed in the clean source copy')
            report['stage'] = 'compare'
            compare_build(folder, site, delivery[OFFLINE], report)
        finally:
            # Recheck both location and identity immediately before recursive cleanup.
            require(folder.parent == temp and folder.name.startswith(PREFIX) and not folder.is_symlink()
                    and folder.resolve(strict=True) == folder and os.path.samestat(identity, folder.stat()),
                    'Temporary directory changed. Cleanup refused.')
            shutil.rmtree(folder)
    report.update(ok=True, stage='complete')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--allow-network', action='store_true', help='Retry npm ci online on a cache miss')
    args = parser.parse_args()
    report = {'ok': False}
    try:
        rebuild(report, args.allow_network)
    except Failure as exc:
        report['error'] = str(exc)
    except Exception as exc:
        # OS and subprocess error strings can include user names and absolute paths.
        report['error'] = type(exc).__name__
    text = json.dumps(report, ensure_ascii=False, indent=2)
    print(text)
    try:
        REPORT.parent.mkdir(exist_ok=True)
        if REPORT.parent.resolve() != REPORT.parent or REPORT.is_symlink():
            raise OSError
        REPORT.write_text(text + '\n', encoding='utf-8')
    except OSError:
        print('Unable to save the rebuild report.')
        return 1
    return 0 if report['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
