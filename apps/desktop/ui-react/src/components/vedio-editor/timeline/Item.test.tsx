// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Item from "./Item";

const mocks = vi.hoisted(() => ({ pointer: vi.fn() }));
vi.mock("dnd-timeline", () => ({ useItem: () => ({ setNodeRef: vi.fn(),
  attributes: { role: "button", tabIndex: 0 }, listeners: { onPointerDown: mocks.pointer },
  itemStyle: { width: 100, height: 30 }, itemContentStyle: {},
}) }));
vi.mock("@/contexts/I18nContext", () => ({ useScopedT: () => (key: string) => key }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("selects through the accessible outer button without clearing the timeline selection", () => {
  const select = vi.fn(), clear = vi.fn();
  render(<div onClick={clear}><Item id="zoom-1" rowId="row-zoom" span={{ start: 1000, end: 4000 }}
    isSelected onSelect={select}>Automatic shot</Item></div>);
  const button = screen.getByRole("button");
  fireEvent.click(button);
  expect(select).toHaveBeenCalledOnce();
  expect(clear).not.toHaveBeenCalled();
  expect(button.getAttribute("aria-pressed")).toBe("true");
});

it("supports Enter selection while retaining the drag library's pointer events", () => {
  const select = vi.fn();
  render(<Item id="zoom-1" rowId="row-zoom" span={{ start: 1000, end: 4000 }} onSelect={select}>Shot</Item>);
  fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
  expect(select).toHaveBeenCalledOnce();
  fireEvent.pointerDown(screen.getByRole("button"));
  expect(mocks.pointer).toHaveBeenCalledOnce();
});
