# foOom branding — 2026-11-11

The public product name is **foOom**. The logo is the repository's existing white bird app icon, not the placeholder recording-circle symbol or the editor's previous clapperboard brand mark.

## Applied

- Installer title, footer, welcome/finish copy and phase messages use the exact `foOom` spelling.
- Installer header/sidebar bitmaps use `apps/desktop/ui-react/public/app-icon.png`, composited without redrawing or recoloring the logo. The existing Windows `icons/icon.ico` remains the installer and uninstaller icon.
- The desktop editor header and Settings header use that same existing app icon beside `foOom`. The About screen and desktop favicon already used the correct app icon.
- Product name, existing identifiers, settings keys, project paths and internal executable names remain compatible with the previous installation. The website UI was not edited in this pass.

## Verified

- TypeScript check passed.
- Desktop production UI build passed with the existing chunk-size and mixed-import warnings.
- Production browser verification passed with zero page errors. The checks require a loaded image in both the editor and Settings header and the exact `foOom` editor wordmark. Screenshots are in `target/desktop-design/editor.png` and `settings.png`.
- Source scan found no remaining short `foOm` display spelling in the active installer theme, generated template, artwork generator, or layout review generator. The internal `foOm.exe` filename is intentionally retained.
- ESLint reported no errors; the existing missing-dependencies warning for the export callback in `VideoEditor.tsx` remains outside this branding change.
- `target/installer-preview/branding-header.png` is the actual generated header artwork. The multi-screen installer reference remains a layout reference, not a native Windows capture.

Native installer screenshot/interaction verification remains unavailable in this Windows session, as documented in `INSTALLER_REDESIGN_VERIFICATION.md`. After the release build, `scripts/verify-installer-payload.py` and `scripts/finalize-installer.py` check the final payload and Desktop copy by SHA-256. Those results are written to `target/installer-preview/payload-verification.json` and `verification.json`.

Compression timings in the earlier installer report describe the previous branding snapshot. They have not been rerun for this branding-only rebuild.
