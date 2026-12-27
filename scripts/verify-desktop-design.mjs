import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";

const baseURL = process.env.FOOM_DESIGN_URL || "http://localhost:5174";
const output = path.resolve("target/desktop-design");
await mkdir(output, { recursive: true });
const clip = path.join(output, "demo.mp4");
const ffmpeg = path.resolve(
  "apps/desktop/tauri-shell/src-tauri/binaries/ffmpeg-x86_64-pc-windows-msvc.exe",
);
const fixture = spawnSync(
  ffmpeg,
  [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=960x540:rate=30",
    "-t",
    "2",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    clip,
  ],
  { windowsHide: true },
);
assert.equal(fixture.status, 0, fixture.stderr?.toString());
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(120000);
page.setDefaultNavigationTimeout(120000);
const errors = [];
const checks = [];
page.on("pageerror", (error) => errors.push(error.message));
async function capture(name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true });
}
async function checkChrome(selector) {
  const result = await page.locator(selector).evaluate(async (element) => {
    await document.fonts.load("400 12px Roboto");
    const style = getComputedStyle(element);
    return {
      font: style.fontFamily,
      fontLoaded: document.fonts.check("400 12px Roboto"),
      background: style.backgroundColor,
    };
  });
  assert.match(result.font, /Roboto/);
  assert.equal(result.fontLoaded, true);
  checks.push({ selector, ...result });
}
try {
  await page.goto(baseURL);
  await page.getByTestId("launch-record-button").waitFor();
  await checkChrome(".studio-recorder");
  assert.equal(await page.getByRole("heading", { name: "Your ideas, in motion." }).count(), 0);
  checks.push({ defaultRoute: "recorder", dashboardRemoved: true });
  for (const width of [900, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth);
    await capture(`recorder-${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Open editor", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import video", exact: true }).click();
  await (await chooser).setFiles(clip);
  await page.locator(".studio-inspector-content").waitFor();
  await page.waitForFunction(
    () => document.querySelector("video")?.readyState >= 2 && document.querySelector("canvas"),
  );
  await checkChrome(".foom-editor");
  await page.waitForFunction(() => {
    const logo = document.querySelector("img.studio-brand-symbol");
    return logo?.naturalWidth > 0 && document.querySelector(".studio-wordmark")?.textContent?.startsWith("foOom");
  });
  const inspector = await page.locator(".editor-settings-rail").boundingBox();
  assert.ok(inspector?.width >= 250, "Inspector remains usable");
  await capture("editor");
  for (const name of ["Timeline Tools", "Layout", "Captions", "Audio"]) {
    const tab = page.getByRole("button", { name, exact: true });
    if (await tab.isEnabled()) {
      await tab.click();
      await page.locator(".studio-inspector-content").waitFor();
      await capture(`inspector-${name.toLowerCase()}`);
    }
  }
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.2);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.locator(".studio-export-button").click();
  await page.locator(".studio-export-popover").waitFor();
  await capture("export");
  await page.keyboard.press("Escape");
  await page.goto(`${baseURL}/#/settings`);
  await page.locator(".settings-studio").waitFor();
  await checkChrome(".settings-studio");
  await page.waitForFunction(() => document.querySelector(".settings-brand img")?.naturalWidth > 0);
  await capture("settings");
  for (const name of ["Keyboard Shortcuts", "About"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await capture(`settings-${name.toLowerCase().replaceAll(" ", "-")}`);
  }
  await page.goto(`${baseURL}/?windowType=hud-overlay`);
  await page.getByTestId("launch-record-button").waitFor();
  assert.equal(await page.getByTestId("launch-record-button").isEnabled(), true);
  assert.equal(
    await page.locator("html").evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgba(0, 0, 0, 0)",
  );
  await page.locator("[data-tray-layout]").screenshot({ path: path.join(output, "recorder.png") });
  await page.goto(`${baseURL}/?windowType=source-selector`);
  await page
    .getByRole("button", { name: /Reload|Share|Cancel/i })
    .first()
    .waitFor();
  await capture("source-picker");
  assert.deepEqual(errors, [], "No unhandled browser errors");
  const report = { checks, errors, output, status: "PASS" };
  await writeFile(path.join(output, "verification.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
