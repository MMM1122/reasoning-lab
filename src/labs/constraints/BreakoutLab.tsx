"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { breakoutInstance, breakoutSeed, localCsp, violatedList, BREAKOUT_BUDGET, BREAKOUT_SEEDS, LOCAL_KINDS, TABU_TENURE_CSP, type BinaryCsp, type BreakoutRow, type LocalKind } from "@/lib/algorithms/breakout";

/** breakoutRows() (recomputed by a unit test). */
export const BREAKOUT_RECORDED: BreakoutRow[] = [
  { problem: "queens8", seeds: 30, methods: [{ kind: "hill", solved: 4, median: 4 }, { kind: "restart", solved: 30, median: 22 }, { kind: "tabu", solved: 30, median: 8 }, { kind: "breakout", solved: 30, median: 15 }] },
  { problem: "queens16", seeds: 30, methods: [{ kind: "hill", solved: 1, median: 7 }, { kind: "restart", solved: 30, median: 234 }, { kind: "tabu", solved: 30, median: 16 }, { kind: "breakout", solved: 30, median: 23 }] },
  { problem: "colour30", seeds: 30, methods: [{ kind: "hill", solved: 2, median: 12 }, { kind: "restart", solved: 23, median: 189 }, { kind: "tabu", solved: 30, median: 49 }, { kind: "breakout", solved: 30, median: 37 }] },
  { problem: "colour60", seeds: 30, methods: [{ kind: "hill", solved: 0, median: null }, { kind: "restart", solved: 1, median: 716 }, { kind: "tabu", solved: 17, median: 286 }, { kind: "breakout", solved: 30, median: 172 }] },
  { problem: "colour100", seeds: 30, methods: [{ kind: "hill", solved: 0, median: null }, { kind: "restart", solved: 0, median: null }, { kind: "tabu", solved: 1, median: 369 }, { kind: "breakout", solved: 25, median: 366 }] },
];

/** tenureSweep(): tabu search's solved runs on the 60- and 100-vertex colourings (recomputed by a unit test). */
export const TENURE_RECORDED: { tenure: number; solved: number[] }[] = [
  { tenure: 5, solved: [0, 0] },
  { tenure: 10, solved: [3, 0] },
  { tenure: 20, solved: [17, 1] },
  { tenure: 40, solved: [15, 10] },
];

const kindLabel = (t: (en: string, zh: string) => string, k: LocalKind) =>
  k === "hill" ? t("hill climbing", "爬山法") : k === "restart" ? t("random restarts", "随机重启") : k === "tabu" ? t(`tabu search (tenure ${TABU_TENURE_CSP})`, `禁忌搜索（禁忌期 ${TABU_TENURE_CSP}）`) : t("breakout", "突围法");

const problemLabel = (t: (en: string, zh: string) => string, p: string) =>
  p.startsWith("queens") ? t(`${p.slice(6)}-queens`, `${p.slice(6)} 皇后`) : t(`colouring, ${p.slice(6)} vertices`, `着色，${p.slice(6)} 个顶点`);

/** The breakout method: raise the weights of violated constraints at every local minimum. */
export function BreakoutLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = BREAKOUT_RECORDED.find((r) => r.problem === "colour100")!;
  const contenders = row.methods.slice(1);
  const top = contenders.reduce((a, b) => (b.solved > a.solved ? b : a));
  const answer = top.solved <= 3 ? 3 : LOCAL_KINDS.indexOf(top.kind) - 1;
  const by = (k: LocalKind) => row.methods.find((m) => m.kind === k)!;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-breakout-lab>
      <h3 className="font-medium">{t("Reshaping the landscape: the breakout method", "重塑地形：突围法")}</h3>
      <p className="text-sm">
        {t(
          "Random restarts throw away everything a search has learned, and tabu search keeps only a short memory of recent moves. The breakout method keeps a different memory: a weight on every constraint. Whenever no single change lowers the weighted number of violations, it does not move at all; it adds one to the weight of each constraint that is still violated. Those constraints now count for more, so a change that fixes them soon pays, even if it breaks lighter ones elsewhere.",
          "随机重启丢掉了搜索学到的一切，禁忌搜索只保留对最近几步的短期记忆。突围法（breakout method）保留另一种记忆：每个约束上的权重。每当没有任何单个改动能降低加权违反数时，它就不动，而是把每个仍被违反的约束的权重加一。这些约束从此分量更重，所以修复它们的改动很快就划算了，即使会破坏别处较轻的约束。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Morris, "The breakout method for escaping from local minima" (AAAI 1993). Every method here scans all single-variable changes once per step and breaks ties by lowest variable, then lowest value. Hill climbing stops at its first local minimum; random restarts start again from a fresh random assignment there; tabu search takes the best non-tabu change even when it is worse, forbids a variable's old value for ${TABU_TENURE_CSP} steps, and allows a tabu change that beats the best cost so far. Colouring instances are random graphs with a hidden 3-colouring (so each has a solution) and 2.3 edges per vertex, a new graph for each of the ${BREAKOUT_SEEDS} seeds; n-queens is one instance with ${BREAKOUT_SEEDS} random starts.`,
          `参照 Morris 的《The breakout method for escaping from local minima》（AAAI 1993）。这里每种方法每步都把所有单变量改动扫描一遍，平局时取编号最小的变量，再取最小的值。爬山法停在第一个局部极小；随机重启在那里从新的随机赋值重新开始；禁忌搜索取最好的非禁忌改动，哪怕它更差，把变量的旧值禁止 ${TABU_TENURE_CSP} 步，但若禁忌改动能胜过迄今最好的代价则允许。着色实例是带隐藏 3 着色的随机图（所以每个都有解），每个顶点 2.3 条边，${BREAKOUT_SEEDS} 个种子各一张新图；n 皇后是一个实例，配 ${BREAKOUT_SEEDS} 个随机起点。`,
        )}
      </p>
      <BreakoutExplorer />
      <Predict
        question={{
          en: `On 100-vertex colouring instances with ${BREAKOUT_BUDGET} scans per run, plain hill climbing solves none of ${row.seeds}. Which method solves the most?`,
          zh: `在 100 个顶点的着色实例上，每次运行 ${BREAKOUT_BUDGET} 次扫描，普通爬山法在 ${row.seeds} 次中一次也没解出。哪种方法解出最多？`,
        }}
        options={[
          { en: "Random restarts", zh: "随机重启" },
          { en: "Tabu search", zh: "禁忌搜索" },
          { en: "Breakout", zh: "突围法" },
          { en: "None of them solves more than a few", zh: "没有哪种能解出几个以上" },
        ]}
        answer={answer}
        explanation={{
          en: `Breakout solves ${by("breakout").solved} of ${row.seeds}, tabu search ${by("tabu").solved} and random restarts ${by("restart").solved}. A fresh random start on 100 vertices lands in a new local minimum with several violations, so restarting rarely gets closer. Tabu search keeps moving but wanders; the weights instead pile up on the constraints that keep coming back, and the search learns which ones matter on this instance.`,
          zh: `突围法在 ${row.seeds} 次中解出 ${by("breakout").solved} 次，禁忌搜索 ${by("tabu").solved} 次，随机重启 ${by("restart").solved} 次。在 100 个顶点上，一个新的随机起点会落入另一个带若干违反的局部极小，所以重启很少更接近解。禁忌搜索一直在动，但会四处游荡；而权重会堆积在反复出现的约束上，搜索由此学到在这个实例上哪些约束要紧。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BreakoutTable />}
    </div>
  );
}

const EXPLORER_PROBLEMS = ["colour30", "queens8", "queens16"];

/** Vertices on a circle; `moved` get a solid outer ring and `raised` a dashed amber one. */
export function GraphView({ csp, a, w, label, moved, raised }: { csp: BinaryCsp; a: number[]; w: number[]; label: string; moved?: Set<number>; raised?: Set<number> }) {
  const R = 120;
  const pos = (i: number) => [150 + R * Math.cos((2 * Math.PI * i) / csp.n - Math.PI / 2), 150 + R * Math.sin((2 * Math.PI * i) / csp.n - Math.PI / 2)];
  const fills = ["var(--frontier)", "var(--solution)", "var(--current)"];
  const bad = new Set(violatedList(csp, a));
  return (
    <svg viewBox="0 0 300 300" className="w-full max-w-[20rem] border border-line" role="img" aria-label={label}>
      {csp.pairs.map(([i, j], c) => {
        const [x1, y1] = pos(i);
        const [x2, y2] = pos(j);
        return <line key={`e${c}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={bad.has(c) ? "var(--error)" : "var(--muted)"} strokeWidth={Math.min(6, 0.6 + 0.8 * (w[c] - 1))} opacity={bad.has(c) || w[c] > 1 ? 0.95 : 0.35} strokeDasharray={bad.has(c) ? "4 2" : undefined} />;
      })}
      {Array.from({ length: csp.n }, (_, i) => {
        const [x, y] = pos(i);
        return (
          <g key={`v${i}`}>
            {moved?.has(i) && <circle cx={x} cy={y} r={11.5} fill="none" stroke="var(--text)" strokeWidth={1.8} />}
            {raised?.has(i) && <circle cx={x} cy={y} r={11.5} fill="none" stroke="var(--current)" strokeWidth={1.8} strokeDasharray="2 2" />}
            <circle cx={x} cy={y} r={8} fill={fills[a[i]]} stroke="var(--surface)" strokeWidth={1.5} />
            <text x={x} y={y + 3} textAnchor="middle" fontSize={8} fontWeight={600} fill="var(--surface)">{a[i] + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function BoardView({ n, a, csp, label }: { n: number; a: number[]; csp: BinaryCsp; label: string }) {
  const C = 240 / n;
  const bad = violatedList(csp, a);
  return (
    <svg viewBox="0 0 240 240" className="w-full max-w-[16rem] border border-line" role="img" aria-label={label}>
      {Array.from({ length: n * n }, (_, k) => (
        <rect key={k} x={(k % n) * C} y={Math.floor(k / n) * C} width={C} height={C} fill={((k % n) + Math.floor(k / n)) % 2 ? "var(--text)" : "none"} opacity={0.08} />
      ))}
      {bad.map((c) => {
        const [i, j] = csp.pairs[c];
        return <line key={`b${c}`} x1={(i + 0.5) * C} y1={(a[i] + 0.5) * C} x2={(j + 0.5) * C} y2={(a[j] + 0.5) * C} stroke="var(--error)" strokeWidth={1.2} strokeDasharray="4 2" />;
      })}
      {a.map((r, i) => <circle key={`q${i}`} cx={(i + 0.5) * C} cy={(r + 0.5) * C} r={C * 0.32} fill="var(--frontier)" />)}
    </svg>
  );
}

export function BreakoutExplorer({ initialProblem = "colour30", initialKind = "breakout" as LocalKind, initialSeed = 0 }: { initialProblem?: string; initialKind?: LocalKind; initialSeed?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [kind, setKind] = useState<LocalKind>(initialKind);
  const [s, setS] = useState(initialSeed);
  const csp = breakoutInstance(problem, s);
  const run = localCsp(csp, kind, breakoutSeed(s), BREAKOUT_BUDGET);
  const T = run.steps.length;
  const key = `${problem}|${kind}|${s}`;
  const [stState, setStep] = useState<{ key: string; v: number } | null>(null);
  const step = stState && stState.key === key ? Math.min(stState.v, T) : T;
  const a = run.assignments[step];
  const w = run.weights[step];
  const raises = run.steps.slice(0, step).filter((x) => x.raised).length;
  const maxW = Math.max(...w);
  const viol = violatedList(csp, a);
  const cost = viol.reduce((x, c) => x + (kind === "breakout" ? w[c] : 1), 0);
  const ev = step > 0 ? run.steps[step - 1] : null;
  const name = (v: number) => (problem.startsWith("queens") ? t(`column ${v + 1}`, `第 ${v + 1} 列`) : t(`vertex ${v + 1}`, `顶点 ${v + 1}`));
  const val = (x: number) => (problem.startsWith("queens") ? t(`row ${x + 1}`, `第 ${x + 1} 行`) : t(`colour ${x + 1}`, `颜色 ${x + 1}`));
  const pairName = (c: number) => `${name(csp.pairs[c][0])}–${name(csp.pairs[c][1])}`;
  const event = !ev
    ? t("the random start", "随机起点")
    : ev.move
      ? t(`step ${step}: ${name(ev.move.v)} from ${val(ev.move.from)} to ${val(ev.move.to)} (cost change ${ev.move.delta})`, `第 ${step} 步：${name(ev.move.v)} 从 ${val(ev.move.from)} 改为 ${val(ev.move.to)}（代价变化 ${ev.move.delta}）`)
      : ev.raised
        ? t(`step ${step}: local minimum, so the weights of ${ev.raised.length} violated constraint${ev.raised.length > 1 ? "s" : ""} go up by one`, `第 ${step} 步：局部极小，于是 ${ev.raised.length} 个被违反约束的权重各加一`)
        : ev.restart
          ? t(`step ${step}: local minimum, restart from a fresh random assignment`, `第 ${step} 步：局部极小，从新的随机赋值重新开始`)
          : t(`step ${step}: local minimum, hill climbing stops`, `第 ${step} 步：局部极小，爬山法停止`);
  const heavy = w.map((x, c) => [x, c]).filter(([x]) => x > 1).sort((p, q) => q[0] - p[0] || p[1] - q[1]).slice(0, 6);
  const outcome = run.solvedAt !== null ? t(`solved at step ${run.solvedAt}`, `在第 ${run.solvedAt} 步解出`) : kind === "hill" ? t(`stuck at a local minimum after ${T} steps`, `${T} 步后困在局部极小`) : t(`not solved within ${BREAKOUT_BUDGET} steps`, `${BREAKOUT_BUDGET} 步内没有解出`);
  return (
    <div className="space-y-2 border border-line p-3" data-breakout={`${problem}|${kind}|${s + 1}|${run.solvedAt ?? "-"},${run.steps.filter((x) => x.raised).length},${Math.max(...run.weights[T])}|${step}:${viol.length},${cost}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("breakout problem", "突围法问题")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {EXPLORER_PROBLEMS.map((p) => (
              <option key={p} value={p}>
                {problemLabel(t, p)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("local search method", "局部搜索方法")}</span>
          <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => setKind(e.target.value as LocalKind)}>
            {LOCAL_KINDS.map((k) => (
              <option key={k} value={k}>
                {kindLabel(t, k)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("breakout seed", "突围法种子")} value={s} min={0} max={BREAKOUT_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${BREAKOUT_SEEDS}`, `第 ${v + 1} 个，共 ${BREAKOUT_SEEDS} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("breakout step shown", "显示的突围法步骤")} value={step} min={0} max={T} onChange={(v) => setStep({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `${kindLabel(t, kind)}: ${outcome}. Shown: ${event}. ${viol.length} constraint${viol.length === 1 ? "" : "s"} violated${kind === "breakout" ? `, weighted cost ${cost}; ${raises} weight raises so far, heaviest weight ${maxW}` : ""}.`,
          `${kindLabel(t, kind)}：${outcome}。显示：${event}。${viol.length} 个约束被违反${kind === "breakout" ? `，加权代价 ${cost}；到目前为止加权 ${raises} 次，最大权重 ${maxW}` : ""}。`,
        )}
      </p>
      {kind === "breakout" && heavy.length > 0 && (
        <p className="font-mono text-[11px] text-muted">
          {t("heaviest constraints: ", "最重的约束：")}
          {heavy.map(([x, c]) => `${pairName(c)} ${x}`).join(", ")}
        </p>
      )}
      <figure className="space-y-1">
        {problem.startsWith("queens") ? (
          <BoardView n={csp.n} a={a} csp={csp} label={t(`the board at step ${step}`, `第 ${step} 步的棋盘`)} />
        ) : (
          <GraphView csp={csp} a={a} w={w} label={t(`the graph at step ${step}`, `第 ${step} 步的图`)} />
        )}
        <figcaption className="max-w-[20rem] font-mono text-[11px] text-muted">
          {problem.startsWith("queens")
            ? t("queens at the step shown; dashed red lines join attacking queens", "显示步骤的皇后；红色虚线连接互相攻击的皇后")
            : t("vertices with their colour number; dashed red edges are violated, and thicker edges carry larger weights", "顶点及其颜色编号；红色虚线边被违反，越粗的边权重越大")}
        </figcaption>
      </figure>
    </div>
  );
}

export function BreakoutTable({ rows = BREAKOUT_RECORDED }: { rows?: BreakoutRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-breakout-table={rows.map((r) => `${r.problem}/${r.methods.map((m) => m.solved).join(",")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Local search comparison table", "局部搜索对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("problem", "问题")}</th>
              {LOCAL_KINDS.map((k) => (
                <th key={k} className={head}>
                  {t(`${kindLabel(t, k)}: solved (median steps)`, `${kindLabel(t, k)}：解出（步数中位数）`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.problem} className="border-t border-line">
                <td className={cell}>{problemLabel(t, r.problem)}</td>
                {r.methods.map((m) => (
                  <td key={m.kind} className={cell}>{`${m.solved}/${r.seeds} (${m.median ?? "–"})`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${BREAKOUT_BUDGET} steps (scans) per run; median over the solved runs only. Tabu tenures on the 60- and 100-vertex colourings: ${TENURE_RECORDED.map((x) => `${x.tenure}: ${x.solved.join(" and ")}`).join("; ")} solved. The tenure of ${TABU_TENURE_CSP} in the table was chosen from this sweep, which favours tabu search slightly.`,
          `每次运行 ${BREAKOUT_BUDGET} 步（扫描）；中位数只在解出的运行上计算。禁忌期在 60 和 100 个顶点着色上的表现：${TENURE_RECORDED.map((x) => `${x.tenure}：${x.solved.join(" 和 ")}`).join("；")} 次解出。表中的禁忌期 ${TABU_TENURE_CSP} 是从这次扫描中挑的，对禁忌搜索略有偏袒。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On n-queens every method with an escape solves all 30 runs, and tabu search is quickest. On colouring the gap opens with size: at 60 vertices breakout solves every run and tabu search about half, and at 100 vertices only breakout solves most. No tabu tenure in the sweep came close. Breakout is not complete either, and its weights only grow, so on an instance with no solution it would run forever; Morris's analysis and later work (for example, weight decay and distributed breakout) address when and why it works.",
          "在 n 皇后上，每种带逃逸机制的方法都解出了全部 30 次，禁忌搜索最快。在着色上，差距随规模拉大：60 个顶点时突围法每次都解出，禁忌搜索大约一半；100 个顶点时只有突围法解出大多数。扫描中没有哪个禁忌期接近它。突围法也不完备，而且权重只增不减，所以在无解的实例上它会永远运行下去；Morris 的分析和后来的工作（例如权重衰减和分布式突围法）讨论了它何时以及为何有效。",
        )}
      </p>
    </div>
  );
}
