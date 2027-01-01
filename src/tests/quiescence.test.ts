import { describe, expect, it } from "vitest";
import { disagreements, qChoose, qRows, quiesce, qValue, winningCells } from "@/lib/algorithms/quiescence";
import { dlValue, reachablePositions, WIN } from "@/lib/algorithms/depthLimited";
import { moveValues, optimalMoves } from "@/lib/algorithms/mcts";
import { Q_RECORDED } from "@/labs/multi-agent/QuiescenceLab";

describe("quiescence search", () => {
  it("finds the cells that complete a line", () => {
    expect(winningCells("XX.......", "X")).toEqual([2]);
    expect(winningCells("XXO.OO..X", "O")).toEqual([3, 6]);
    expect(winningCells("X...O....", "X")).toEqual([]);
  });

  it("resolves pending wins and forced blocks, and evaluates quiet positions", () => {
    // O must block at 2, then X at 6, O at 3, X at 5; the position is then quiet and scores +1 by open lines
    const r = quiesce("XX..O....");
    expect(r.value).toBe(1);
    expect(r.qNodes).toBe(4);
    expect(r.evaluated).toBe(1);
    // the player to move completes a line: a win, with nothing searched
    expect(quiesce("XX..OO...").value).toBe(WIN);
  });

  it("a quiet leaf keeps the open-lines score; with no depth limit left it agrees with plain search on quiet positions", () => {
    // empty-ish quiet positions: no line is one move from completion
    for (const b of ["X........", "X...O....", "....X...."]) expect(qValue(b, 0).value).toBe(dlValue(b, 0).value);
    // a double threat against the player to move is a forced loss
    expect(quiesce("XXO.OO..X").value).toBe(-WIN);
    expect(quiesce("XXO.OO..X").qNodes).toBe(2);
  });

  it("is exact wherever it reports a forced result, and at full depth agrees with minimax", () => {
    const exact = (b: string) => Math.max(...moveValues(b).map((m) => m.value));
    let forced = 0;
    for (const b of reachablePositions()) {
      const v = quiesce(b).value;
      if (Math.abs(v) === WIN) {
        forced++;
        const e = exact(b);
        const xToMove = [...b].filter((c) => c === "X").length === [...b].filter((c) => c === "O").length;
        expect(Math.sign(xToMove ? e : -e)).toBe(Math.sign(v));
      }
    }
    expect(forced).toBeGreaterThan(100);
    for (const b of ["X........", "X...O...X", "........."]) expect(optimalMoves(b)).toContain(qChoose(b, 9).move);
  });

  it("changes the choice in fewer positions as the limit grows", () => {
    const positions = reachablePositions();
    const counts = [1, 3, 5].map((d) => disagreements(d, positions).length);
    expect(counts[0]).toBeGreaterThan(counts[1]);
    expect(counts[1]).toBeGreaterThan(counts[2]);
  });

  it("matches the recorded table", () => {
    expect(qRows()).toEqual(Q_RECORDED);
  }, 120000);
});
