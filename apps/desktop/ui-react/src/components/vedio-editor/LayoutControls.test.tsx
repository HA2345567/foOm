// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LayoutControls } from "./LayoutControls";
afterEach(cleanup);
const props = () => ({ preset: "picture-in-picture" as const, size: 25, shape: "rectangle" as const,
  mirrored: false, reactive: true, position: null, padding: 50, radius: 12, background: "#303238",
  onSize: vi.fn(), onShape: vi.fn(), onMirror: vi.fn(), onReactive: vi.fn(), onPosition: vi.fn(),
  onPadding: vi.fn(), onRadius: vi.fn(), onBackground: vi.fn(), onCommit: vi.fn(), onReset: vi.fn(),
});
it("uses the persisted padding limit and shows its actual percentage", () => {
  render(<LayoutControls {...props()} />);
  fireEvent.click(screen.getByRole("tab", { name: "Screen controls" }));
  expect(screen.getByRole("slider", { name: "Screen padding" }).getAttribute("max")).toBe("50");
  expect(screen.getByText("10%")).toBeTruthy();
});
it("routes camera controls and reset to the current editor settings", () => {
  const state = props(); render(<LayoutControls {...state} />);
  fireEvent.change(screen.getByRole("slider", { name: "Camera size" }), { target: { value: "40" } });
  fireEvent.click(screen.getByRole("button", { name: "Circle" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Mirror camera" }));
  fireEvent.click(screen.getByRole("button", { name: "Reset camera controls" }));
  expect(state.onSize).toHaveBeenCalledWith(40); expect(state.onShape).toHaveBeenCalledWith("circle");
  expect(state.onMirror).toHaveBeenCalledWith(true); expect(state.onReset).toHaveBeenCalledWith("camera");
});

it("connects composition, face framing, and silence hiding to editor actions", () => {
  const onPreset = vi.fn(), onFaceTracking = vi.fn(), onHideDuringSilence = vi.fn();
  render(<LayoutControls {...props()} onPreset={onPreset} onFaceTracking={onFaceTracking}
    onHideDuringSilence={onHideDuringSilence} />);
  fireEvent.click(screen.getByRole("radio", { name: "Full camera" }));
  expect(onPreset).toHaveBeenCalledWith("camera-only");
  fireEvent.click(screen.getByRole("checkbox", { name: "Face tracking" }));
  expect(onFaceTracking).toHaveBeenCalledWith(true);
  fireEvent.click(screen.getByRole("checkbox", { name: "Hide during silence" }));
  expect(onHideDuringSilence).toHaveBeenCalledWith(true);
});

it("edits the source-time boundaries of camera layout changes", () => {
  const onUpdateLayoutSegment = vi.fn();
  render(<LayoutControls {...props()} durationMs={10000} cameraLayoutRegions={[
    { id: "layout-test", startMs: 1000, endMs: 4000, layoutPreset: "camera-only" },
  ]} onUpdateLayoutSegment={onUpdateLayoutSegment} />);
  fireEvent.click(screen.getByText("Timeline layout changes"));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Start of layout-test" }), { target: { value: "1.5" } });
  expect(onUpdateLayoutSegment).toHaveBeenCalledWith("layout-test", { startMs: 1500 });
  fireEvent.change(screen.getByRole("spinbutton", { name: "End of layout-test" }), { target: { value: "5" } });
  expect(onUpdateLayoutSegment).toHaveBeenCalledWith("layout-test", { endMs: 5000 });
});
