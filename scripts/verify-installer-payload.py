"""Verify actual installer payloads without running an installation."""
import hashlib
import json
import os
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
archive = root / 'target/release/bundle/nsis/foOom_0.2.0_x64-setup.exe'
seven_zip = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / '7-Zip/7z.exe'
out = root / 'target/installer-payload-check'
out.mkdir(parents=True, exist_ok=True)

def sha256(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

listing = subprocess.run([str(seven_zip), 'l', '-slt', str(archive)], capture_output=True, text=True, check=True)
paths = [line.removeprefix('Path = ') for line in listing.stdout.splitlines() if line.startswith('Path = ')]
sources = {
    'foOm.exe': root / 'target/release/foOm.exe',
    'ffmpeg.exe': root / 'apps/desktop/tauri-shell/src-tauri/binaries/ffmpeg-x86_64-pc-windows-msvc.exe',
}
members = {}
for name in sources:
    matches = [path for path in paths if path.replace('\\', '/').split('/')[-1] == name]
    if len(matches) != 1:
        raise RuntimeError(f'Expected one archive member for {name}: {matches}')
    member = matches[0].replace('\\', '/')
    if member.startswith('/') or ':' in member or '..' in member.split('/'):
        raise RuntimeError(f'Unexpected archive member path: {member}')
    if not (out / member).resolve().is_relative_to(out.resolve()):
        raise RuntimeError('Extraction target escapes verification directory')
    members[name] = member
subprocess.run([str(seven_zip), 'x', '-y', f'-o{out}', str(archive), *members.values()], check=True, capture_output=True)
hashes = {}
for name, source in sources.items():
    expected = sha256(source)
    actual = sha256(out / members[name])
    if expected != actual:
        raise RuntimeError(f'Installer payload mismatch: {name}')
    hashes[name] = actual
report = {'status': 'PASS', 'installerSha256': sha256(archive), 'payloads': hashes, 'scope': 'Archive extraction only; no installation or registry changes.'}
destination = root / 'target/installer-preview/payload-verification.json'
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps(report, indent=2))
