/**
 * Conflict-based search with its constraint tree recorded, and two ways to pick the conflict to split on.
 *
 * - "first": the earliest conflict (time, then agent order), as in Sharon, Stern, Felner and Sturtevant (2015).
 * - "cardinal": classify every conflict of the node by replanning both agents with the new constraint. A conflict is
 *   cardinal when both children cost more than the node, semi-cardinal when one does, and non-cardinal otherwise;
 *   split on the first cardinal conflict, else the first semi-cardinal one, else the first conflict (the rule of
 *   Boyarski et al.'s improved CBS, 2015, which classifies conflicts with multi-valued decision diagrams; here the
 *   classification replans directly, which gives the same classes at a higher low-level cost).
 *
 * The open list is ordered by sum of costs, then by creation order. Low-level work counts every space-time A*
 * expansion, including the replans done only to classify conflicts.
 */
import { MinHeap } from "./heap";
import { bfsFrom, conflicts, emptyBlocks, spaceTimeAstar, sumOfCosts, CBS_CAP, MAPF_AGENTS, MAPF_DENSITIES, MAPF_HORIZON, MAPF_INSTANCES, mapfInstance, type Conflict, type MapfInstance } from "./mapf";

export type ConflictChoice = "first" | "cardinal";
export type ConflictClass = "cardinal" | "semi" | "non";

export interface Constraint {
  agent: number;
  kind: "vertex" | "edge";
  /** vertex: [cell]; edge: the move [from, to] the agent may not make */
  cells: number[];
  t: number;
}

export interface TreeNode {
  id: number;
  parent: number | null;
  /** the constraint added at this node (null at the root) */
  added: Constraint | null;
  paths: number[][];
  cost: number;
  depth: number;
  /** set when the node is expanded: its conflict count, the conflict split on, and its class when known */
  order?: number;
  conflictCount?: number;
  split?: Conflict;
  splitClass?: ConflictClass;
  children?: number[];
}

export interface CbsTrace {
  nodes: TreeNode[];
  /** node ids in expansion order */
  expanded: number[];
  solution: number | null;
  capped: boolean;
  lowLevel: number;
}

const H = MAPF_HORIZON;

function childConstraint(cf: Conflict, agent: number): Constraint {
  return cf.kind === "vertex"
    ? { agent, kind: "vertex", cells: cf.cells, t: cf.t }
    : { agent, kind: "edge", cells: agent === cf.a ? cf.cells : [cf.cells[1], cf.cells[0]], t: cf.t };
}

export function cbsTrace(inst: MapfInstance, choice: ConflictChoice = "first", cap = CBS_CAP): CbsTrace {
  const counter = { n: 0 };
  const dists = inst.goals.map((g) => bfsFrom(inst.map, g));
  const nodes: TreeNode[] = [];
  const consOf = (id: number | null): Constraint[] => {
    const out: Constraint[] = [];
    for (let n = id; n !== null; n = nodes[n].parent) if (nodes[n].added) out.push(nodes[n].added!);
    return out;
  };
  const plan = (agent: number, cons: Constraint[]): number[] | null => {
    const b = emptyBlocks();
    for (const c of cons) {
      if (c.agent !== agent) continue;
      if (c.kind === "vertex") {
        b.vertex.add(c.cells[0] * (H + 1) + c.t);
        if (c.cells[0] === inst.goals[agent]) b.goalBlockedUntil = Math.max(b.goalBlockedUntil, c.t);
      } else b.edge.add(`${c.cells[0]},${c.cells[1]},${c.t}`);
    }
    return spaceTimeAstar(inst.map, inst.starts[agent], inst.goals[agent], b, dists[agent], counter);
  };
  const root = inst.starts.map((_, i) => plan(i, []));
  const trace: CbsTrace = { nodes, expanded: [], solution: null, capped: false, lowLevel: 0 };
  if (root.some((p) => !p)) return { ...trace, lowLevel: counter.n };
  nodes.push({ id: 0, parent: null, added: null, paths: root as number[][], cost: sumOfCosts(root as number[][]), depth: 0 });
  const open = new MinHeap<number>((p, q) => nodes[p].cost - nodes[q].cost || p - q);
  open.push(0);
  while (open.size) {
    const id = open.pop()!;
    const n = nodes[id];
    n.order = trace.expanded.length;
    trace.expanded.push(id);
    const all = conflicts(n.paths);
    n.conflictCount = all.length;
    if (!all.length) {
      trace.solution = id;
      break;
    }
    if (trace.expanded.length >= cap) {
      trace.capped = true;
      break;
    }
    const cons = consOf(id);
    // candidate children for a conflict: [constraint, replanned path or null] for each of its two agents
    const childrenOf = (cf: Conflict) =>
      [cf.a, cf.b].map((agent) => {
        const c = childConstraint(cf, agent);
        return { c, p: plan(agent, [...cons, c]) };
      });
    const classify = (cf: Conflict, kids: ReturnType<typeof childrenOf>): ConflictClass => {
      const up = kids.filter(({ c, p }) => !p || p.length > n.paths[c.agent].length).length;
      return up === 2 ? "cardinal" : up === 1 ? "semi" : "non";
    };
    let split = all[0];
    let kids: ReturnType<typeof childrenOf> | null = null;
    let cls: ConflictClass | undefined;
    if (choice === "cardinal") {
      let semi: { cf: Conflict; kids: ReturnType<typeof childrenOf> } | null = null;
      let first: ReturnType<typeof childrenOf> | null = null;
      for (const cf of all) {
        const k = childrenOf(cf);
        if (!first) first = k;
        const c = classify(cf, k);
        if (c === "cardinal") {
          split = cf;
          kids = k;
          cls = c;
          break;
        }
        if (c === "semi" && !semi) semi = { cf, kids: k };
      }
      if (!kids) {
        if (semi) {
          split = semi.cf;
          kids = semi.kids;
          cls = "semi";
        } else {
          split = all[0];
          kids = first!;
          cls = "non";
        }
      }
    } else {
      kids = childrenOf(split);
      cls = classify(split, kids);
    }
    n.split = split;
    n.splitClass = cls;
    n.children = [];
    for (const { c, p } of kids) {
      if (!p) continue;
      const paths = n.paths.slice();
      paths[c.agent] = p;
      const child: TreeNode = { id: nodes.length, parent: id, added: c, paths, cost: sumOfCosts(paths), depth: n.depth + 1 };
      nodes.push(child);
      n.children.push(child.id);
      open.push(child.id);
    }
  }
  trace.lowLevel = counter.n;
  return trace;
}

export interface ChoiceRow {
  density: number;
  agents: number;
  instances: number;
  /** solved by each rule, and stopped by the cap */
  firstSolved: number;
  cardinalSolved: number;
  firstCapped: number;
  cardinalCapped: number;
  /** over instances both solved: mean expanded nodes and mean low-level expansions */
  both: number;
  firstNodes: number;
  cardinalNodes: number;
  firstLow: number;
  cardinalLow: number;
  /** instances both solved where the cardinal rule expanded more nodes than the first-conflict rule */
  cardinalMore: number;
}

export function choiceRow(di: number, k: number, n = MAPF_INSTANCES, cap = CBS_CAP): ChoiceRow {
  const row: ChoiceRow = { density: MAPF_DENSITIES[di], agents: k, instances: n, firstSolved: 0, cardinalSolved: 0, firstCapped: 0, cardinalCapped: 0, both: 0, firstNodes: 0, cardinalNodes: 0, firstLow: 0, cardinalLow: 0, cardinalMore: 0 };
  for (let s = 0; s < n; s++) {
    const inst = mapfInstance(di, k, s);
    const f = cbsTrace(inst, "first", cap);
    const c = cbsTrace(inst, "cardinal", cap);
    if (f.solution !== null) row.firstSolved++;
    if (c.solution !== null) row.cardinalSolved++;
    if (f.capped) row.firstCapped++;
    if (c.capped) row.cardinalCapped++;
    if (f.solution === null || c.solution === null) continue;
    row.both++;
    row.firstNodes += f.expanded.length;
    row.cardinalNodes += c.expanded.length;
    row.firstLow += f.lowLevel;
    row.cardinalLow += c.lowLevel;
    if (c.expanded.length > f.expanded.length) row.cardinalMore++;
  }
  const d = row.both || 1;
  row.firstNodes /= d;
  row.cardinalNodes /= d;
  row.firstLow /= d;
  row.cardinalLow /= d;
  return row;
}

export { MAPF_AGENTS };
