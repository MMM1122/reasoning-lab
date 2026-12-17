import { describe, expect, it } from "vitest";
import { freeSpot, keyAction, moveCursor } from "@/components/visualization/keyboard";

describe("graph editor keyboard controls", () => {
  it("maps keys to editor actions", () => {
    expect(keyAction("Enter")).toEqual({ kind: "activate" });
    expect(keyAction(" ")).toEqual({ kind: "activate" });
    expect(keyAction("ArrowLeft")).toEqual({ kind: "move", dx: -2, dy: 0 });
    expect(keyAction("ArrowDown", true)).toEqual({ kind: "move", dx: 0, dy: 6 });
    expect(keyAction("Delete")).toEqual({ kind: "delete" });
    expect(keyAction("Backspace")).toEqual({ kind: "delete" });
    expect(keyAction("Escape")).toEqual({ kind: "cancel" });
    expect(keyAction("+")).toEqual({ kind: "adjust", delta: 1 });
    expect(keyAction("-")).toEqual({ kind: "adjust", delta: -1 });
    expect(keyAction("a")).toBeNull();
  });
  it("moves a grid cursor one cell (or five with Shift) and clamps at the border", () => {
    const step = (k: string, shift = false) => keyAction(k, shift, 1, 5) as { dx: number; dy: number };
    expect(moveCursor([3, 3], step("ArrowRight").dx, step("ArrowRight").dy, 10, 10)).toEqual([3, 4]);
    expect(moveCursor([3, 3], step("ArrowUp", true).dx, step("ArrowUp", true).dy, 10, 10)).toEqual([0, 3]);
    expect(moveCursor([9, 9], 1, 1, 10, 10)).toEqual([9, 9]);
  });
  it("places a new node away from existing ones, deterministically", () => {
    const nodes = [
      { x: 10, y: 10 },
      { x: 90, y: 50 },
    ];
    const p = freeSpot(nodes, 100, 60, 6);
    const d = Math.min(...nodes.map((n) => Math.hypot(n.x - p.x, n.y - p.y)));
    expect(d).toBeGreaterThan(30);
    expect(freeSpot(nodes, 100, 60, 6)).toEqual(p);
    expect(p.x).toBeGreaterThanOrEqual(6);
    expect(p.y).toBeLessThanOrEqual(54);
  });
});
