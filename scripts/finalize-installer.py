"""Write installer verification evidence and optionally copy it to Desktop."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--desktop', type=Path)
args = parser.parse_args()
installer = root / 'target/release/bundle/nsis/foOom_0.2.0_x64-setup.exe'

def sha256(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

digest = sha256(installer)
payload_report = root / 'target/installer-preview/payload-verification.json'
payload_verified = False
if payload_report.is_file():
    payload_evidence = json.loads(payload_report.read_text(encoding='utf-8'))
    payload_verified = payload_evidence.get('status') == 'PASS' and payload_evidence.get('installerSha256') == digest
installer.with_suffix('.exe.sha256').write_text(f'{digest}  {installer.name}\n', encoding='utf-8')
results = {}
for codec in ['lzma', 'zlib']:
    source = root / f'target/installer-benchmark/{codec}/result.json'
    results[codec] = json.loads(source.read_text(encoding='utf-8-sig'))
desktop = None
if args.desktop:
    if not args.desktop.is_dir():
        raise RuntimeError('The supplied Desktop directory does not exist')
    desktop = args.desktop / installer.name
    shutil.copy2(installer, desktop)
    if sha256(desktop) != digest:
        raise RuntimeError('Desktop installer checksum does not match the built artifact')

report = {
    'installer': str(installer),
    'bytes': installer.stat().st_size,
    'sha256': digest,
    'desktop': str(desktop) if desktop else None,
    'branding': {'productName': 'foOom', 'logo': 'apps/desktop/ui-react/public/app-icon.png'},
    'benchmarks': results,
    'medianSpeedRatio': round(results['lzma']['medianSeconds'] / results['zlib']['medianSeconds'], 3),
    'verification': {
        'bundle': 'PASS: Tauri NSIS bundle completed',
        'payloadIntegrity': 'PASS: final installer payloads match the built executable and FFmpeg' if payload_verified else 'Benchmark snapshot verified; final artifact extraction not rechecked',
        'nativeWelcomeControls': 'Earlier design inspection only; final branding build not inspected natively',
        'nativeScreenshots': 'NOT VERIFIED: window capture times out for both redesigned and unmodified test windows',
        'actualInstallOrUpgrade': 'NOT RUN: existing app and projects were not changed by the extraction harness',
    },
    'timingLimit': 'Historical extraction-only comparison before the branding rebuild, three runs per codec on this machine. First zlib run was 83.097s; first-install improvement is not proven. The branding rebuild was not timed again.',
    'layoutReference': str(root / 'target/installer-preview/installer-layout-reference.html'),
}
out = root / 'target/installer-preview/verification.json'
out.write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps({key: report[key] for key in ['installer', 'bytes', 'sha256', 'desktop', 'medianSpeedRatio']}, indent=2))
