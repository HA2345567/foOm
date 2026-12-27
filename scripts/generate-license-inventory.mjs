import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const rootDir = path.resolve(import.meta.dirname, "..");
const uiPkgPath = path.join(rootDir, "apps", "desktop", "ui-react", "package.json");
const cargoLockPath = path.join(rootDir, "Cargo.lock");
const outputPath = path.join(rootDir, "docs", "DEPENDENCY_INVENTORY.md");

const uiPkg = JSON.parse(fs.readFileSync(uiPkgPath, "utf8"));
const cargoLock = fs.readFileSync(cargoLockPath, "utf8");

const cargoPackages = [];
for (const block of cargoLock.split("[[package]]").slice(1)) {
  const name = block.match(/^name = "([^"]+)"/m)?.[1];
  const version = block.match(/^version = "([^"]+)"/m)?.[1];
  const source = block.match(/^source = "([^"]+)"/m)?.[1] ?? "workspace";
  if (name && version) cargoPackages.push({ name, version, source });
}

let ffmpegVersion = "ffmpeg not found on PATH";
let ffmpegBuildConf = "";
try {
  ffmpegVersion = execFileSync("ffmpeg", ["-version"], { encoding: "utf8" }).trim();
} catch {
  // Keep fallback message
}
try {
  ffmpegBuildConf = execFileSync("ffmpeg", ["-buildconf"], { encoding: "utf8" }).trim();
} catch {
  // Optional
}

const gplFlag = /--enable-gpl/.test(ffmpegVersion) || /--enable-gpl/.test(ffmpegBuildConf);
const version3Flag = /--enable-version3/.test(ffmpegVersion) || /--enable-version3/.test(ffmpegBuildConf);
const nonfreeFlag = /--enable-nonfree/.test(ffmpegVersion) || /--enable-nonfree/.test(ffmpegBuildConf);

const lines = [
  "# Dependency, Asset & GPLv3 FFmpeg Inventory",
  "",
  `Generated: ${new Date().toISOString()}`,
  "",
  "## 1. FFmpeg Sidecar (Windows & macOS)",
  "",
  `- \`--enable-gpl\`: ${gplFlag ? "present" : "not detected"}`,
  `- \`--enable-version3\`: ${version3Flag ? "present" : "not detected"}`,
  `- \`--enable-nonfree\`: ${nonfreeFlag ? "present (WARNING: nonfree cannot be redistributed)" : "not present"}`,
  "",
  "```text",
  ffmpegVersion,
  "```",
  "",
  "## 2. Desktop UI Dependencies (`apps/desktop/ui-react/package.json`)",
  "",
  "| Package | Version Spec |",
  "| --- | --- |",
  ...Object.entries(uiPkg.dependencies ?? {}).map(([k, v]) => `| \`${k}\` | \`${v}\` |`),
  "",
  "## 3. Rust Workspace & Lockfile Crates (`Cargo.lock`)",
  "",
  `Total locked crates: **${cargoPackages.length}**`,
  "",
  "| Crate | Version | Source |",
  "| --- | --- | --- |",
  ...cargoPackages
    .filter((p) => p.source === "workspace" || ["tauri", "windows-sys", "rusqlite", "serde", "tokio"].includes(p.name))
    .map((p) => `| \`${p.name}\` | \`${p.version}\` | ${p.source === "workspace" ? "workspace" : "crates.io"} |`),
  "",
  "## 4. Bundled Runtime Assets",
  "",
  "- `apps/desktop/ui-react/public/mediapipe/` — MediaPipe Selfie Segmentation (Apache-2.0)",
  "- `apps/desktop/ui-react/public/models/` & `onnxruntime-web` WASM — Whisper Tiny local transcription runtime (Apache-2.0 / MIT)",
  "- `apps/desktop/ui-react/public/fonts/` — Bundled UI typography assets",
  "",
];

fs.writeFileSync(outputPath, lines.join("\n"), "utf8");
console.log(`Wrote ${outputPath} (${cargoPackages.length} locked Rust crates, ${Object.keys(uiPkg.dependencies ?? {}).length} UI dependencies).`);
