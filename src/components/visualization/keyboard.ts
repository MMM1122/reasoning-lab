/**
 * Keyboard controls shared by the graph editors (search graph, search grid, Bayesian network).
 * Enter/Space applies the current tool, arrow keys move (Shift = larger steps), Delete/Backspace removes,
 * + and − change a numeric value such as an edge cost, Escape cancels a half-finished action.
 */
export type KeyAction = { kind: "activate" } | { kind: "move"; dx: number; dy: number } | { kind: "delete" } | { kind: "cancel" } | { kind: "adjust"; delta: number } | null;

export function keyAction(key: string, shift = false, step = 2, bigStep = 6): KeyAction {
  const d = shift ? bigStep : step;
  switch (key) {
    case "Enter":
    case " ":
      return { kind: "activate" };
    case "ArrowLeft":
      return { kind: "move", dx: -d, dy: 0 };
    case "ArrowRight":
      return { kind: "move", dx: d, dy: 0 };
    case "ArrowUp":
      return { kind: "move", dx: 0, dy: -d };
    case "ArrowDown":
      return { kind: "move", dx: 0, dy: d };
    case "Delete":
    case "Backspace":
      return { kind: "delete" };
    case "Escape":
      return { kind: "cancel" };
    case "+":
    case "=":
      return { kind: "adjust", delta: 1 };
    case "-":
    case "_":
      return { kind: "adjust", delta: -1 };
    default:
      return null;
  }
}

/** Move a grid cursor by one cell (or `big` cells with Shift), clamped to the grid. */
export function moveCursor([r, c]: [number, number], dx: number, dy: number, rows: number, cols: number): [number, number] {
  return [Math.max(0, Math.min(rows - 1, r + Math.sign(dy) * (Math.abs(dy) > 2 ? 5 : 1))), Math.max(0, Math.min(cols - 1, c + Math.sign(dx) * (Math.abs(dx) > 2 ? 5 : 1)))];
}

/**
 * A free spot for a new node added from the keyboard: the candidate point (on a coarse lattice inside the margins)
 * farthest from every existing node. Deterministic, so the same graph always gets the same spot.
 */
export function freeSpot(nodes: { x: number; y: number }[], width: number, height: number, margin = 8): { x: number; y: number } {
  let best = { x: Math.round(width / 2), y: Math.round(height / 2) },
    bestD = -1;
  for (let y = margin; y <= height - margin; y += 4)
    for (let x = margin; x <= width - margin; x += 4) {
      const d = nodes.length ? Math.min(...nodes.map((n) => Math.hypot(n.x - x, n.y - y))) : Infinity;
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  return best;
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
