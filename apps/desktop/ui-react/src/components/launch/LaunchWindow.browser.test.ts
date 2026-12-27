import React from "react";
import { page } from "vitest/browser";
import "../../styles.css";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "../ui/tooltip";
import { LaunchWindow } from "./LaunchWindow";

const mocks = vi.hoisted(() => ({
  recorder: {} as Record<string, unknown>,
  nativeSetHudSize: vi.fn(),
  nativePersistPlacement: vi.fn(),
  nativeMoveBy: vi.fn(),
  nativeSetIgnoreMouseEvents: vi.fn(),
  nativeGetSelectedSource: vi.fn(),
  nativeOpenSourceSelector: vi.fn(),
  nativeHideHud: vi.fn(),
  nativeCloseHud: vi.fn(),
  nativeSwitchToEditor: vi.fn(),
  nativeGetPlatform: vi.fn(),
  savePreferences: vi.fn(),
}));

vi.mock("@/contexts/I18nContext", () => ({
  useScopedT: () => (key: string) => key,
}));

vi.mock("@/lib/userPreferences", () => ({
  loadUserPreferences: () => ({}),
  saveUserPreferences: mocks.savePreferences,
}));

vi.mock("@/native", () => ({
  nativeBridgeClient: { system: { getPlatform: mocks.nativeGetPlatform } },
}));

vi.mock("../../hooks/useScreenRecorder", () => ({
  useScreenRecorder: () => mocks.recorder,
}));

vi.mock("../../hooks/useAudioLevelMeter", () => ({
  useAudioLevelMeter: () => ({ level: 0 }),
}));

vi.mock("../../hooks/useCameraDevices", () => ({
  useCameraDevices: () => ({
    devices: [],
    selectedDeviceId: "",
    setSelectedDeviceId: vi.fn(),
    isLoading: false,
    error: null,
  }),
}));

vi.mock("../../hooks/useMicrophoneDevices", () => ({
  useMicrophoneDevices: () => ({
    devices: [],
    selectedDeviceId: "default",
    setSelectedDeviceId: vi.fn(),
  }),
}));

vi.mock("../../lib/requestCameraAccess", () => ({
  requestCameraAccess: vi.fn().mockResolvedValue({ success: true, granted: true }),
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function makeRecorderState(overrides: Record<string, unknown> = {}) {
  return {
    recording: false,
    finalizing: false,
    paused: false,
    elapsedSeconds: 0,
    countdownValue: null,
    toggleRecording: vi.fn(),
    togglePaused: vi.fn(),
    canPauseRecording: true,
    restartRecording: vi.fn(),
    cancelRecording: vi.fn(),
    microphoneEnabled: false,
    setMicrophoneEnabled: vi.fn(),
    microphoneDeviceId: undefined,
    setMicrophoneDeviceId: vi.fn(),
    setMicrophoneDeviceName: vi.fn(),
    systemAudioEnabled: false,
    setSystemAudioEnabled: vi.fn(),
    webcamEnabled: false,
    setWebcamEnabled: vi.fn().mockResolvedValue(true),
    webcamDeviceId: undefined,
    setWebcamDeviceId: vi.fn(),
    setWebcamDeviceName: vi.fn(),
    cursorCaptureMode: "system",
    setCursorCaptureMode: vi.fn(),
    ...overrides,
  };
}

function installNativeBridge() {
  mocks.nativeSetHudSize.mockResolvedValue({ success: true });
  mocks.nativePersistPlacement.mockResolvedValue({ success: true });
  mocks.nativeMoveBy.mockResolvedValue({ success: true });
  mocks.nativeSetIgnoreMouseEvents.mockResolvedValue({ success: true });
  mocks.nativeGetSelectedSource.mockResolvedValue({
    id: "screen:1",
    name: "Display 1",
    type: "display",
  });
  mocks.nativeOpenSourceSelector.mockResolvedValue({ opened: true });
  mocks.nativeHideHud.mockResolvedValue({ success: true });
  mocks.nativeCloseHud.mockResolvedValue({ success: true });
  mocks.nativeSwitchToEditor.mockResolvedValue({ success: true });
  mocks.nativeGetPlatform.mockResolvedValue("win32");

  window.electronAPI = {
    ...window.electronAPI,
    setHudOverlaySize: mocks.nativeSetHudSize,
    persistHudOverlayPlacement: mocks.nativePersistPlacement,
    moveHudOverlayBy: mocks.nativeMoveBy,
    setHudOverlayIgnoreMouseEvents: mocks.nativeSetIgnoreMouseEvents,
    getSelectedSource: mocks.nativeGetSelectedSource,
    openSourceSelector: mocks.nativeOpenSourceSelector,
    requestScreenAccess: vi.fn().mockResolvedValue({ granted: true }),
    hudOverlayHide: mocks.nativeHideHud,
    hudOverlayClose: mocks.nativeCloseHud,
    switchToEditor: mocks.nativeSwitchToEditor,
  } as typeof window.electronAPI;
}

function renderToolbar() {
  return render(
    React.createElement(TooltipProvider, null, React.createElement(LaunchWindow)),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.recorder = makeRecorderState();
  installNativeBridge();
});


afterEach(() => cleanup());

describe("native toolbar surface geometry", () => {
  it("keeps idle toolbar controls legible and large enough to click", async () => {
    await page.viewport(1024, 320);
    renderToolbar();
    await waitFor(() => expect(screen.getByTestId("launch-source-selector-button")).toBeVisible());
    const bar = screen.getByRole("group", { name: "Recording controls" });
    for (const button of bar.querySelectorAll("button")) {
      const bounds = button.getBoundingClientRect();
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
    }
    if (import.meta.env.VITE_TOOLBAR_SCREENSHOT === "1") {
      await page.screenshot({ path: "target/toolbar-verification/floating-toolbar.png", element: bar });
    }
  });

  it("shows the elapsed time and connects stop and pause in the compact HUD", async () => {
    await page.viewport(1024, 320);
    mocks.recorder = makeRecorderState({ recording: true, elapsedSeconds: 23 });
    renderToolbar();
    const stop = screen.getByRole("button", { name: "Stop recording and open editor" });
    expect(stop).toHaveTextContent("00:23");
    if (import.meta.env.VITE_TOOLBAR_SCREENSHOT === "1") {
      const bar = screen.getByRole("group", { name: "Recording controls" });
      await page.screenshot({ path: "target/toolbar-verification/recording-toolbar.png", element: bar });
    }
    fireEvent.click(screen.getByRole("button", { name: "tooltips.pauseRecording" }));
    expect(mocks.recorder.togglePaused).toHaveBeenCalledOnce();
    fireEvent.click(stop);
    expect(mocks.recorder.toggleRecording).toHaveBeenCalledOnce();
  });

  for (const edge of ["left", "right", "top", "bottom"] as const) {
    it(`keeps the ${edge} settings popover and confirmation inside the native surface`, async () => {
      await page.viewport(720, 520);
      mocks.nativeSetHudSize.mockImplementation(async (width: number, height: number) => {
        await page.viewport(width, height);
        return { success: true };
      });
      const { rerender } = renderToolbar();
      fireEvent.click(screen.getByRole("button", { name: "Recorder settings" }));
      fireEvent.click(screen.getByTestId(`launch-tray-position-${edge}`));
      await waitFor(() => expect(document.querySelector("[data-tray-layout]")?.getAttribute("data-tray-layout")).toBe(edge));
      fireEvent.click(screen.getByRole("button", { name: "Recorder settings" }));
      const menu = screen.getByRole("dialog");
      await waitFor(() => {
        const bounds = menu.getBoundingClientRect();
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.top).toBeGreaterThanOrEqual(0);
        expect(bounds.right).toBeLessThanOrEqual(innerWidth);
        expect(bounds.bottom).toBeLessThanOrEqual(innerHeight);
      });
      mocks.recorder = makeRecorderState({ recording: true });
      rerender(React.createElement(TooltipProvider, null, React.createElement(LaunchWindow)));
      fireEvent.click(screen.getByRole("button", { name: "Finish or discard this recording" }));
      const dialog = screen.getByRole("dialog");
      await waitFor(() => {
        const bounds = dialog.getBoundingClientRect();
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.top).toBeGreaterThanOrEqual(0);
        expect(bounds.right).toBeLessThanOrEqual(innerWidth);
        expect(bounds.bottom).toBeLessThanOrEqual(innerHeight);
        const button = screen.getByRole("button", { name: "Discard recording" });
        const rect = button.getBoundingClientRect();
        expect(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)).toBe(button);
      });
    });
  }
});
