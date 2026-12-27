# Windows installer redesign — 2026-11-11

The requested design is a **dark step-by-step wizard**. The welcome screen, install location, file-copy progress, and finish screen use neutral surfaces, clear Segoe UI headings and a three-step setup graphic. Progress keeps NSIS's real file percentage and readable operation details. The finished step opens automatically after successful installation.

The installer logic remains the pinned [Tauri CLI v2.11.2 NSIS template](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.11.2/crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi). Directory selection, existing-install maintenance, running-app checks, WebView2 provisioning, registry entries, shortcuts and uninstall behavior remain present. The app and website UI were not changed during this installer pass.

## Extraction measurements

The isolated harness extracts the **same 503,378,944 bytes** of real `foOm.exe` and `ffmpeg.exe`. It writes only to `target/installer-benchmark`, makes no registry or shortcut changes, and verifies both output SHA-256 hashes against their source files.

| Package | Harness bytes | Three extraction runs (seconds) | Median |
| --- | ---: | --- | ---: |
| Previous solid LZMA | 328,437,877 | 68.214 / 73.556 / 78.827 | 73.556 s |
| New non-solid zlib | 354,887,624 | 83.097 / 14.555 / 29.648 | 29.648 s |

The observed median is 2.48× faster (59.7% less time), with an approximately 8.1% larger package. Build time for these harnesses was 511.750 s versus 175.424 s. These are local extraction measurements, not complete install times or controlled cold-cache tests. **The first zlib run was slower than the first LZMA run. Faster first installation is not proven**, and the package is not advertised as installing instantly. Disk load, scanning and machine state can affect elapsed time; the cause of the run-to-run variation was not isolated.

[NSIS documents](https://nsis.sourceforge.io/Reference/SetCompressor) the compression methods and solid archive behavior. Integrity checking remains enabled. No security settings, antivirus exclusions, downloaded-runtime checks, core app features or bundled tools were removed to improve timing.

## Verification and limits

- Final Tauri NSIS bundle completed successfully after the revised theme, typography and artwork changes; no NSIS warnings were emitted in that final build.
- Preview NSIS script compiled with no warnings. It reuses the production theme and artwork. Its inspection-only pause is not part of the production template or timing harness.
- Native accessibility inspection exposed the revised welcome heading, content, Next and Cancel controls. Windows reported the preview process as responding.
- Native pixel appearance and keyboard navigation are **NOT VERIFIED**: window capture timed out for both the installer and an unmodified NSIS diagnostic window; automated input did not advance the page in this session.
- `target/installer-preview/installer-layout-reference.png` and `.html` are explicitly labeled **layout references**, not actual Windows screenshots. Borders and spacing in native NSIS depend on Windows and DPI scaling.
- `target/installer-preview/verification.json` records final artifact size/hash, benchmark data, scope and Desktop copy verification.
- The final installer is copied to the user's Desktop and its SHA-256 is checked against the built artifact. A matching `.exe.sha256` is written beside the built installer.
- A real reinstall/upgrade/uninstall was not run against the existing installation. Projects and recordings were left in place.

## Remaining manual review

Open the Desktop installer and inspect the welcome, existing-install options (if shown), destination, progress details and finish controls at normal and enlarged display scaling. Verify install/cancel/error behavior and project preservation on a disposable test installation before distributing a release. Native visual approval and a full release-readiness verdict remain outstanding.

Regeneration and benchmark commands are in `apps/desktop/tauri-shell/src-tauri/installer/README.md`.
