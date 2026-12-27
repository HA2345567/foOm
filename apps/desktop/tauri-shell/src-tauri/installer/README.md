# foOom Windows setup

The product name is **foOom**. The existing bird app icon at `apps/desktop/ui-react/public/app-icon.png` is composited into both installer bitmaps without redrawing the logo. The native installer/uninstaller use the existing `icons/icon.ico`. Placeholder recording-circle marks are not used for product branding.

The installer uses the desktop's neutral palette and native Windows controls. It shows actual file extraction progress, a readable detail log, and three labeled phases. Windows keyboard navigation, DPI support, directory selection, existing-install maintenance, WebView2 checks, uninstall behavior and silent/update modes remain Tauri's implementation.

## Faster extraction

`tauri.conf.json` selects zlib. The custom template uses **non-solid** compression so launching the installer or accessing a later file does not require decompressing a preceding solid archive. Integrity checking stays enabled. The tradeoff is a somewhat larger download. No antivirus exclusions or verification bypasses are used.

Run the real-payload extraction comparison from the repository root:

```powershell
rtk proxy powershell -NoProfile -File scripts/benchmark-installer.ps1 -Compression lzma
rtk proxy powershell -NoProfile -File scripts/benchmark-installer.ps1 -Compression zlib
```

Each harness extracts the same built `foOm.exe` and FFmpeg three times into `target/installer-benchmark/<codec>/extracted`, records elapsed times and package size, and verifies both SHA-256 hashes. It writes no registry keys or shortcuts and does not launch or modify the installed app. Results measure extraction on this machine; WebView2 provisioning and existing-app upgrade work are outside that timing.

## Template maintenance

`installer.nsi` derives from [Tauri CLI v2.11.2](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.11.2/crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi). Its original dual MIT/Apache-2.0 licenses are included here. `upstream.sha256` records the source hash. Ordinary builds use the committed template and do not fetch it.

`scripts/prepare-installer-design.py` regenerates the presentation changes from the hash-checked upstream source. When upgrading Tauri CLI, review the upstream installer changes before changing the pinned URL/hash. The script checks every replacement and fails when its target is ambiguous.

`theme.nsh` contains the colors and page-show callbacks. `scripts/generate-installer-artwork.py` reproduces the 2x bitmap artwork from local Roboto; Pillow is required only to regenerate artwork. Both bitmaps are committed for offline builds. To repackage an already-built executable without recompiling Rust:

```powershell
rtk proxy bun x tauri bundle --bundles nsis --ci
```

Run that command in `apps/desktop/tauri-shell`.
