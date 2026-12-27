import { afterEach, describe, expect, it } from "vitest";
import "./LaunchWindow.module.css";

afterEach(() => document.body.replaceChildren());

describe("toolbar position picker clipping", () => {
  for (const edge of ["left", "right", "top", "bottom"] as const) {
    it(`keeps the ${edge} dock's position menu clickable outside the bar`, () => {
      const root = document.createElement("div");
      root.className = "studio-recorder";
      const bar = document.createElement("div");
      bar.dataset.trayLayout = edge;
      Object.assign(bar.style, {
        position: "absolute", left: `${innerWidth / 2 - 40}px`, top: `${innerHeight / 2 - 40}px`,
        width: "80px", height: "80px",
      });
      const menu = document.createElement("button");
      menu.textContent = "Dock toolbar left";
      Object.assign(menu.style, {
        position: "absolute", width: "40px", height: "30px",
        left: edge === "right" ? "-48px" : edge === "left" ? "88px" : "20px",
        top: edge === "bottom" ? "-38px" : edge === "top" ? "88px" : "20px",
      });
      bar.append(menu);
      root.append(bar);
      document.body.append(root);
      const rect = menu.getBoundingClientRect();
      expect(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)).toBe(menu);
    });
  }
});
