"""Pin Tauri's installer logic and apply the foOom presentation-only changes."""
from pathlib import Path
import hashlib
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'apps/desktop/tauri-shell/src-tauri/installer'
DEST.mkdir(parents=True, exist_ok=True)
URL = 'https://raw.githubusercontent.com/tauri-apps/tauri/tauri-cli-v2.11.2/crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi'
source = urllib.request.urlopen(URL, timeout=30).read()
EXPECTED_SHA256 = 'ee84148e405adc4d736a46456dd8345a644751bd1f28a335dd7fd833a32d7c3e'
if hashlib.sha256(source).hexdigest() != EXPECTED_SHA256:
    raise RuntimeError('The pinned upstream installer template has changed; review before regenerating.')
text = source.decode('utf-8')

def replace_once(old, new):
    global text
    if text.count(old) != 1:
        raise RuntimeError(f'Upstream template changed: {old[:80]}')
    text = text.replace(old, new, 1)

replace_once('SetCompressor /SOLID "{{compression}}"', 'SetCompressor /FINAL "{{compression}}"')
# Tauri's existing installer_hooks include loads theme.nsh before page macros.
replace_once('BrandingText "${COPYRIGHT}"', 'BrandingText "foOom ${VERSION}  /  Windows ${ARCH}"\nCaption "foOom Setup"\nSetFont "Segoe UI" 10\nShowInstDetails show')
replace_once('!insertmacro MUI_PAGE_WELCOME', '!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomPageShow\n!insertmacro MUI_PAGE_WELCOME')
replace_once('!insertmacro MUI_PAGE_DIRECTORY', '!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomPageShow\n!insertmacro MUI_PAGE_DIRECTORY')
replace_once('!insertmacro MUI_PAGE_INSTFILES', '!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomProgressShow\n!insertmacro MUI_PAGE_INSTFILES')
replace_once('!define MUI_FINISHPAGE_NOAUTOCLOSE', '; Continue to the finish page as soon as setup completes.')
replace_once('!insertmacro MUI_PAGE_FINISH', '!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomPageShow\n!insertmacro MUI_PAGE_FINISH')
replace_once('    nsDialogs::Show', '    Call FoomPageShow\n    nsDialogs::Show')
replace_once('  ; Copy main executable\n  File', '  ; Copy main executable\n  !insertmacro MUI_HEADER_TEXT "Installing the recorder and editor" "Step 1 of 3  /  Copying foOom to your device"\n  DetailPrint "[1/3] Installing foOom recorder and editor"\n  File')
replace_once('  ; Copy external binaries', '  !insertmacro MUI_HEADER_TEXT "Installing local media tools" "Step 2 of 3  /  Preparing video export"\n  DetailPrint "[2/3] Installing local media tools"\n  ; Copy external binaries')
replace_once('  ; Create uninstaller', '  !insertmacro MUI_HEADER_TEXT "Finishing setup" "Step 3 of 3  /  Registering the app and creating shortcuts"\n  DetailPrint "[3/3] Finishing setup and creating shortcuts"\n  ; Create uninstaller')
(DEST / 'installer.nsi').write_text('; Derived from Tauri CLI v2.11.2; MIT / Apache-2.0. See README.md.\n' + text, encoding='utf-8')
(DEST / 'upstream.sha256').write_text(hashlib.sha256(source).hexdigest() + '\n', encoding='utf-8')
print(DEST / 'installer.nsi')
