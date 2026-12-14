"""Package only the current website and reproducible, public project inputs."""
from pathlib import Path, PurePosixPath
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
TITLE = "珞珈漫游·校园版3.0"
RELEASE_INDEX = 'reports/release-index.json'
LEGACY_REPORT = 'reports/distribution-checks.json'
INDEX_NOTE = ('本索引仅记录本次交付的文件及其 SHA-256。各项测试可能在不同阶段或版本完成，'
              '测试时间、版本和范围以各报告及验收记录为准。')
# The hall and gym notes also link to the reconstruction notes and the OSM extract.
SITE_RESEARCH = ("research/ying/oldlibrary-photos.md", "research/ying/oldhall-photos.md",
                 "research/ying/songqing-photos.md", "research/ying/spring-methods.md",
                 "research/ying/sources.md", "research/gis/north.osm")
DOCS = ("README.md", "DATA.md", "REFERENCES.md", "ACCEPTANCE.md", *SITE_RESEARCH)
GIS = ("explore.py", "overpass.json", "south.osm", "lake.osm",
       "gedtm.npz", "cnbh.npz", "canopy.npz")
HPC = ("prepare.py", "bake.py", "finish.py", "light.sbatch", "Invoke-LuojiaBake.ps1", "README.md")
RESEARCH = ("admin/inscription.json", "admin/REFERENCES.md", "info/README.md", "ying/landmarks.md")
PLACES = {name + ".jpg" for name in re.findall(r"add\('([^']+)'", (ROOT / "src/views.js").read_text(encoding="utf-8"))}
if len(PLACES) != 25:
    raise ValueError("Review the release place list before packaging")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def add(files, file, dest=None):
    file = Path(file)
    if not file.is_file():
        raise FileNotFoundError(file)
    key = str(dest or file.relative_to(ROOT)).replace("\\", "/")
    if PurePosixPath(key).is_absolute() or ".." in PurePosixPath(key).parts or key in files:
        raise ValueError("Unsafe or duplicate archive name " + key)
    files[key] = file


def public_assets(base):
    for folder in ("props", "places", "materials", "survey", "terrain"):
        for file in sorted((base / folder).iterdir()):
            if not file.is_file() or file.suffix.lower() not in (".png", ".jpg", ".webp", ".bin"):
                continue
            if file.name.startswith("wall-") or (folder == "places" and file.name not in PLACES):
                continue
            yield file


def materialize(name, value, source=False):
    data = value if isinstance(value, bytes) else value.read_bytes()
    if source and name == "tools/hpc/Invoke-LuojiaBake.ps1":
        text, count = re.subn(r"\[string\]\$Account='[^']*'", "[string]$Account=''", data.decode("utf-8"))
        if count != 1:
            raise ValueError("Account parameter was not found exactly once")
        data = text.encode("utf-8")
    return data


def bundle(name, files, source=False):
    target = ROOT / name
    temporary = target.with_suffix(".zip.tmp")
    hashes = {}
    with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as out:
        for key, value in sorted(files.items()):
            data = materialize(key, value, source)
            out.writestr(key, data)
            hashes[key] = sha(data)
        manifest = "".join(f"{digest}  {key}\n" for key, digest in hashes.items())
        out.writestr("MANIFEST.sha256", manifest.encode("utf-8"))
    with zipfile.ZipFile(temporary) as verify:
        if verify.testzip() is not None:
            raise ValueError("Corrupt ZIP")
        for key, digest in hashes.items():
            if sha(verify.read(key)) != digest:
                raise ValueError("Checksum mismatch " + key)
        if source:
            required = ("research/admin/inscription.json", "package-lock.json", "scripts/build.mjs",
                        "public/survey/relief.bin", "research/gis/explore.py")
            if not all(key in verify.namelist() for key in required):
                raise ValueError("Required build input is missing")
            account = verify.read("tools/hpc/Invoke-LuojiaBake.ps1").decode("utf-8")
            if "[string]$Account=''" not in account:
                raise ValueError("Distributed account must be empty")
    temporary.replace(target)
    if source:
        (ROOT / 'MANIFEST.sha256').write_bytes(manifest.encode('utf-8'))
    print(f"{name}  {len(files) + 1} files  {target.stat().st_size:,} bytes")
    return target


def website():
    files = {}
    add(files, DIST / "index.html", "index.html")
    html = (DIST / "index.html").read_text(encoding="utf-8")
    # Follow current hashed asset references, including any subsequent chunks.
    pending = set(re.findall(r'(?:src|href)="\./(assets/[^"?#]+)"', html))
    if not any(p.endswith(".js") for p in pending) or not any(p.endswith(".css") for p in pending):
        raise ValueError("Build the website before packaging")
    seen = set()
    while pending:
        key = pending.pop()
        if key in seen:
            continue
        seen.add(key)
        file = DIST / key
        add(files, file, key)
        if file.suffix in (".js", ".css"):
            text = file.read_text(encoding="utf-8")
            for candidate in (DIST / "assets").iterdir():
                if candidate.is_file() and candidate.name in text and candidate != file:
                    pending.add("assets/" + candidate.name)
    for file in public_assets(DIST):
        add(files, file, file.relative_to(DIST))
    for file in public_assets(ROOT / "public"):
        if file.parent.name in ("materials", "survey") and file.suffix != ".bin":
            relative = file.relative_to(ROOT / "public")
            small = DIST / "lite" / relative
            add(files, small, PurePosixPath("lite") / relative.as_posix())
    for sub in ("materials", "survey"):
        for file in (DIST / "first" / sub).glob("*.jpg"):
            add(files, file, file.relative_to(DIST))
    for name in DOCS:
        add(files, ROOT / name, name)
    add(files, ROOT / "DEVELOPMENT.md", "DEVELOPMENT.md")
    add(files, ROOT / "tools/hpc/README.md", "tools/hpc/README.md")
    add(files, DIST / "LICENSES.txt", "LICENSES.txt")
    return files


def source():
    files = {}
    for name in (*DOCS, "DEVELOPMENT.md", "index.html", "package.json", "package-lock.json"):
        add(files, ROOT / name)
    add(files, DIST / "LICENSES.txt", "LICENSES.txt")
    for file in sorted((ROOT / "src").rglob("*")):
        if file.is_file() and file.suffix in (".js", ".json", ".css"):
            add(files, file)
    for file in public_assets(ROOT / "public"):
        add(files, file)
    for script in sorted((ROOT / "scripts").iterdir()):
        if script.suffix in (".mjs", ".py"): add(files, script)
    for file in sorted((ROOT / "tools").glob("*.py")):
        add(files, file)
    add(files, ROOT / "tools/requirements.txt")
    for name in HPC:
        add(files, ROOT / "tools/hpc" / name)
    for script in sorted((ROOT / "tests").iterdir()):
        if script.suffix in (".mjs", ".html"): add(files, script)
    for name in GIS:
        add(files, ROOT / "research/gis" / name)
    for name in RESEARCH:
        add(files, ROOT / "research" / name)
    return files


def release_reports(site, offline_name, offline_sha):
    """Freeze one snapshot for both ZIPs. Never reuse an extracted release index."""
    reports = {}
    for path in sorted((ROOT / 'reports').glob('*.json')):
        name = path.relative_to(ROOT).as_posix()
        if name.casefold() == RELEASE_INDEX:
            continue
        if name.casefold() == LEGACY_REPORT:
            raise ValueError('Remove the obsolete 2.0 report before packaging: ' + name)
        data = path.read_bytes()
        json.loads(data)
        reports[name] = data
    website_hashes = {}
    for name in sorted(site):
        if name == 'index.html' or (name.startswith('assets/') and name.endswith('.js')):
            site[name] = materialize(name, site[name])
            website_hashes[name] = sha(site[name])
    index = {
        'version': '3.0.0', 'purpose': 'delivery-binding', 'note': INDEX_NOTE,
        'sha256': {
            'offline': {offline_name: offline_sha},
            'website': website_hashes,
            'reports': {name: sha(data) for name, data in reports.items()},
        },
    }
    # MANIFEST.sha256 in each ZIP covers the generated index itself.
    reports[RELEASE_INDEX] = (json.dumps(index, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    return reports


if __name__ == "__main__":
    offline = ROOT / (TITLE + ".html")
    if not offline.is_file():
        raise FileNotFoundError("Run npm run build first")
    offline_sha = sha(offline.read_bytes())
    site = website()
    reports = release_reports(site, offline.name, offline_sha)
    web = bundle(TITLE + "-网站.zip", {**site, **reports})
    src = bundle(TITLE + "-源码.zip", {**source(), **reports}, source=True)
    if sha(offline.read_bytes()) != offline_sha:
        raise ValueError('Offline HTML changed while packaging. Retry with a stable build.')
    (ROOT / RELEASE_INDEX).write_bytes(reports[RELEASE_INDEX])
    lines = [f"{offline_sha}  {offline.name}"] + [f"{sha(p.read_bytes())}  {p.name}" for p in (web, src)]
    (ROOT / "DELIVERY-SHA256.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
