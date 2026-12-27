// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CameraLayoutPicker } from "./CameraLayoutPicker";
afterEach(cleanup);
it("offers all five core camera modes plus directional split/stack layouts", () => {
  const change = vi.fn();
  render(<CameraLayoutPicker value="split-screen" onChange={change} />);
  expect(screen.getAllByRole("radio")).toHaveLength(9);
  expect(screen.getByRole("radio", { name: /cutout/i })).toBeTruthy();
  for (const label of ["Bubble", "Camera cutout", "Split screen", "Full camera", "Screen only"]) {
    fireEvent.click(screen.getByRole("radio", { name: label }));
  }
  expect(change.mock.calls.map(([value]) => value)).toEqual([
    "picture-in-picture",
    "camera-cutout",
    "split-screen",
    "camera-only",
    "no-webcam",
  ]);
});
it("moves keyboard focus and selection through the preset grid", () => {
  const change = vi.fn();
  render(<CameraLayoutPicker value="picture-in-picture" onChange={change} />);
  fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "ArrowDown" });
  expect(change).toHaveBeenCalledWith("split-screen");
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Split screen" }));
});
