import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const baseURL = process.env.FOOM_TEST_BASE_URL ?? "http://localhost:5174";
const output = new URL("../target/layout-verification/", import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 960 } });
await context.addInitScript(({ baseURL }) => {
  localStorage.setItem("foom-current-recording-session", JSON.stringify({
    screenVideoPath: new URL("/__autozoom-layout-screen.mp4", baseURL).href,
    webcamVideoPath: new URL("/__autozoom-layout-webcam.mp4", baseURL).href,
    durationMs: 3000, createdAt: 1, cursorCaptureMode: "system",
  }));
}, { baseURL });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", error => errors.push(String(error)));
const presets = [["Screen + camera", "screen-right"], ["Camera + screen", "camera-left"],
  ["Camera above", "camera-above"], ["Screen above", "screen-above"], ["Split screen", "split-screen"],
  ["Full camera", "camera-only"], ["Screen only", "screen-only"]];
// Assertions poll real rendered controls; no application modules are mocked.
async function visible(locator) { await locator.waitFor({ state: "visible", timeout: 60000 }); }
async function attribute(locator, name, value) {
  await page.waitForFunction(({ label, role, name, value }) => [...document.querySelectorAll(`[role="${role}"]`)].some(el => el.getAttribute("aria-label") === label && el.getAttribute(name) === value),
    { label: await locator.getAttribute("aria-label"), role: await locator.getAttribute("role"), name, value });
}
try {
  await page.goto(new URL("/index.html?windowType=editor", baseURL).href);
  await visible(page.getByRole("radio", { name: "Split screen", exact: true }));
  await page.waitForFunction(() => [...document.querySelectorAll("video")].filter(v => v.videoWidth > 0 && v.readyState >= 2).length >= 2, null, { timeout: 60000 });
  for (const [label, file] of presets) {
    const choice = page.getByRole("radio", { name: label, exact: true });
    await choice.click(); await attribute(choice, "aria-checked", "true");
    await visible(page.getByRole("tab", { name: "Camera controls", exact: true }));
    await page.screenshot({ path: new URL(`${file}.png`, output).pathname.replace(/^\/(\w:)/, "$1"), fullPage: true });
  }
  assert.equal(await page.getByRole("radio", { name: /cutout/i }).count(), 0);
  await page.getByRole("radio", { name: "Camera overlay", exact: true }).click();
  const cameraSize = page.getByRole("slider", { name: "Camera size", exact: true });
  await cameraSize.focus(); await cameraSize.press("End");
  await page.waitForFunction(() => document.querySelector('input[aria-label="Camera size"]').value === "50");
  await page.getByRole("button", { name: "Circle", exact: true }).click();
  await page.getByRole("checkbox", { name: "Mirror camera", exact: true }).check();
  await page.getByRole("button", { name: "Reset camera controls", exact: true }).click();
  assert.equal(await cameraSize.inputValue(), "25");
  assert.equal(await page.getByRole("checkbox", { name: "Mirror camera", exact: true }).isChecked(), false);
  await page.getByRole("tab", { name: "Screen controls", exact: true }).click();
  const padding = page.getByRole("slider", { name: "Screen padding", exact: true });
  await padding.focus(); await padding.press("Home");
  await page.waitForFunction(() => document.querySelector('input[aria-label="Screen padding"]').value === "0");
  const corners = page.getByRole("slider", { name: "Screen corner radius", exact: true });
  await corners.focus(); await corners.press("End");
  await page.waitForFunction(() => document.querySelector('input[aria-label="Screen corner radius"]').value === "40");
  await page.getByRole("button", { name: "Set backdrop #303238", exact: true }).click();
  await page.screenshot({ path: new URL("workspace.png", output).pathname.replace(/^\/(\w:)/, "$1"), fullPage: true });
  await page.setViewportSize({ width: 1100, height: 768 });
  await page.getByRole("radio", { name: "Split screen", exact: true }).click();
  await page.screenshot({ path: new URL("workspace-1100.png", output).pathname.replace(/^\/(\w:)/, "$1"), fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, "Workspace overflows the desktop viewport");
  assert.deepEqual(errors, []);
  await writeFile(new URL("workspace-report.json", output), JSON.stringify({ presets: presets.map(p => p[0]), interactions: ["camera size", "shape", "mirror", "reset", "screen padding", "backdrop"], viewports: [[1440,960],[1100,768]], pageErrors: errors }, null, 2));
  console.log("Layout workspace verified at two desktop sizes; screenshots and report saved.");
} finally { await browser.close(); }
