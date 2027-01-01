"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { brtdp, BRTDP_GAP, BRTDP_SEEDS, BRTDP_TAUS, type BrtdpRow } from "@/lib/algorithms/brtdp";
import { laoSetGrids, LAO_EPS, LAO_INITS, LAO_NEAR, LAO_RTDP_TRIALS, LAO_SETS, type LaoSet } from "@/lib/algorithms/lao";
import { rtdpOptimal, type RtdpInit } from "@/lib/algorithms/rtdp";
import { INIT_NAMES } from "./RtdpLab";
import { LAO_RECORDED, methodLabel, setLabel } from "./LaoLab";

/** brtdpRows() (recomputed by a unit test). */
export const BRTDP_RECORDED: BrtdpRow[] = [
  { set: "room", init: "distance", tau: 2, settle: 126.8, touched: 12.6, settled: 5, certify: 340, certified: 5, runs: 5 },
  { set: "room", init: "distance", tau: 10, settle: 189.2, touched: 20.2, settled: 5, certify: 292.8, certified: 5, runs: 5 },
  { set: "room", init: "distance", tau: 50, settle: 219.6, touched: 23.6, settled: 5, certify: 406.4, certified: 5, runs: 5 },
  { set: "room", init: "loose", tau: 2, settle: 13616, touched: 92, settled: 5, certify: 13616, certified: 5, runs: 5 },
  { set: "room", init: "loose", tau: 10, settle: 13561.6, touched: 92, settled: 5, certify: 13570.4, certified: 5, runs: 5 },
  { set: "room", init: "loose", tau: 50, settle: 13537.2, touched: 92, settled: 5, certify: 13544, certified: 5, runs: 5 },
  { set: "near", init: "distance", tau: 2, settle: 316.3, touched: 26.1, settled: 150, certify: 749.2, certified: 150, runs: 150 },
  { set: "near", init: "distance", tau: 10, settle: 322.1, touched: 28.5, settled: 150, certify: 667.8, certified: 150, runs: 150 },
  { set: "near", init: "distance", tau: 50, settle: 399.8, touched: 32.8, settled: 150, certify: 703.3, certified: 150, runs: 150 },
  { set: "near", init: "loose", tau: 2, settle: 34731, touched: 201.2, settled: 150, certify: 34750.9, certified: 150, runs: 150 },
  { set: "near", init: "loose", tau: 10, settle: 34741.1, touched: 201.2, settled: 150, certify: 34790.6, certified: 150, runs: 150 },
  { set: "near", init: "loose", tau: 50, settle: 34996.2, touched: 201.2, settled: 150, certify: 35068.6, certified: 150, runs: 150 },
  { set: "far", init: "distance", tau: 2, settle: 5818.4, touched: 178.5, settled: 150, certify: 7822.7, certified: 150, runs: 150 },
  { set: "far", init: "distance", tau: 10, settle: 5917.6, touched: 182.8, settled: 150, certify: 6725.4, certified: 150, runs: 150 },
  { set: "far", init: "distance", tau: 50, settle: 6018, touched: 186.2, settled: 150, certify: 6457.7, certified: 150, runs: 150 },
  { set: "far", init: "loose", tau: 2, settle: 47194, touched: 199.3, settled: 150, certify: 47212.1, certified: 150, runs: 150 },
  { set: "far", init: "loose", tau: 10, settle: 45599, touched: 199.3, settled: 150, certify: 45620.4, certified: 150, runs: 150 },
  { set: "far", init: "loose", tau: 50, settle: 45526, touched: 199.3, settled: 150, certify: 45549.8, certified: 150, runs: 150 },
];

const EXPLORER_PROBLEMS = 10;
const f = (x: number) => x.toLocaleString("en-US");
const lao = (set: string, init: string, method: string) => LAO_RECORDED.find((r) => r.set === set && r.init === init && r.method === method)!;

/** Bounded RTDP: two bounds, trials steered to where they disagree, and a test for when to stop. */
export function BrtdpLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const b = BRTDP_RECORDED.find((r) => r.set === "near" && r.init === "distance" && r.tau === 10);
  const rt = lao("near", "distance", "rtdp");
  const ratio = b ? b.certify / rt.settle : 1;
  const answer = ratio < 1 ? 0 : ratio <= 5 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border-t border-line pt-4" data-brtdp-lab>
      <h3 className="font-medium">{t("Bounded RTDP: an upper and a lower bound, and knowing when to stop", "有界 RTDP（Bounded RTDP）：上界、下界，以及何时停止")}</h3>
      <p className="text-sm">
        {t(
          "RTDP's values at the start approach V* from above, but RTDP cannot tell when they are close: it has nothing to compare them with. Bounded RTDP keeps a lower bound as well and backs up both. The difference between them at a state is how much is still unknown there. Trials act greedily on the upper bound, but move to each successor in proportion to its probability times its gap, so they go where the uncertainty that matters is; a trial ends when the successors are known well compared with the start. Once the gap at the start is small, the search can stop, and the gap is a guarantee on how far the start's value can be from V*.",
          "RTDP 在起点的值从上方逼近 V*，但 RTDP 无法判断何时已经足够接近：它没有可比较的东西。有界 RTDP 还维护一个下界，并对两者都做备份。两者在某个状态上的差，就是那里还有多少未知。试验按上界贪婪行动，但按各后继的概率乘以其差距的比例移动到后继，所以会去往真正要紧的不确定之处；当后继相对于起点已经了解得足够好时，试验结束。一旦起点处的差距变小，搜索就可以停止，而这个差距保证了起点的值离 V* 最多有多远。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After McMahan, Likhachev and Gordon, "Bounded real-time dynamic programming: RTDP with monotone upper bounds and performance guarantees" (ICML 2005). The upper bound is the RTDP lab's; the lower bound is the worst any trajectory can earn: the step reward on every step forever plus the pit's −1 once. Both bounds only move towards V* (each backup keeps the tighter of the old and new value). A trial ends when Σ P(y)(VU(y) − VL(y)) < (VU(s0) − VL(s0)) / τ, or after 200 steps, and then backs up its states again in reverse. The run stops when VU(s0) − VL(s0) ≤ ${BRTDP_GAP}. One visit backs up both bounds and counts as two backups. The grids are the LAO* lab's; ${BRTDP_SEEDS} seeds per grid.`,
          `参照 McMahan、Likhachev 和 Gordon 的《Bounded real-time dynamic programming: RTDP with monotone upper bounds and performance guarantees》（ICML 2005）。上界取自 RTDP 实验；下界是任何轨迹最差能得到的：每一步都拿步奖励直到永远，再加一次陷阱的 −1。两个界都只朝 V* 移动（每次备份保留新旧值中更紧的那个）。当 Σ P(y)(VU(y) − VL(y)) < (VU(s0) − VL(s0)) / τ 或走满 200 步时，试验结束，然后把它经过的状态倒序再备份一遍。当 VU(s0) − VL(s0) ≤ ${BRTDP_GAP} 时停止运行。一次访问同时备份两个界，记为两次备份。网格取自 LAO* 实验；每个网格 ${BRTDP_SEEDS} 个种子。`,
        )}
      </p>
      <BrtdpExplorer />
      {b && (
        <Predict
          question={{
            en: `On the 16 × 16 grids with the goal ${LAO_NEAR} moves away, RTDP's value at the start settles within 0.01 of V* after a mean of ${f(rt.settle)} backups, but RTDP cannot tell. Bounded RTDP (τ = 10) can stop once its two bounds at the start are within ${BRTDP_GAP}. How many backups does it need to reach that point?`,
            zh: `在目标在 ${LAO_NEAR} 步之外的 16 × 16 网格上，RTDP 在起点的值平均在 ${f(rt.settle)} 次备份后稳定在 V* 的 0.01 以内，但 RTDP 自己无法知道。有界 RTDP（τ = 10）一旦起点处两个界相差不超过 ${BRTDP_GAP} 就可以停止。它需要多少次备份才能到达这一点？`,
          }}
          options={[
            { en: `Fewer than ${f(rt.settle)}`, zh: `少于 ${f(rt.settle)}` },
            { en: "One to five times as many", zh: "是它的一到五倍" },
            { en: "More than five times as many", zh: "超过它的五倍" },
          ]}
          answer={answer}
          explanation={{
            en: `${f(b.certify)} on average, ${ratio.toFixed(1)} times as many. The upper bound settles after ${f(b.settle)} backups; each visit backs up both bounds, so that is ${f(Math.round(b.settle * 5) / 10)} visits, against RTDP's ${f(rt.settle)}. The rest is spent raising the lower bound, which starts far below V* and must be pulled up along every outcome a slip can lead to. RTDP, run for a fixed ${f(LAO_RTDP_TRIALS)} trials, spent ${f(rt.total)} backups on these grids; the stopping test is what the lower bound buys.`,
            zh: `平均 ${f(b.certify)} 次，是它的 ${ratio.toFixed(1)} 倍。上界在 ${f(b.settle)} 次备份后稳定；每次访问要备份两个界，所以那是 ${f(Math.round(b.settle * 5) / 10)} 次访问，而 RTDP 是 ${f(rt.settle)} 次。其余的花在抬高下界上：下界起初远低于 V*，必须沿着滑动可能导致的每个结果往上拉。RTDP 固定运行 ${f(LAO_RTDP_TRIALS)} 次试验，在这些网格上花了 ${f(rt.total)} 次备份；停止测试正是下界换来的东西。`,
          }}
          onReveal={() => setRevealed(true)}
        />
      )}
      {revealed && <BrtdpTable />}
    </div>
  );
}

export function BrtdpExplorer({ initialSet = "near" as LaoSet, initialProblem = 0, initialInit = "distance" as RtdpInit, initialTau = 10 }) {
  const { t } = useT();
  const [set, setSet] = useState<LaoSet>(initialSet);
  const [p, setP] = useState(initialProblem);
  const [init, setInit] = useState<RtdpInit>(initialInit);
  const [tau, setTau] = useState(initialTau);
  const [kRaw, setK] = useState<number | null>(null);
  const grid = useMemo(() => laoSetGrids(set, EXPLORER_PROBLEMS)[set === "room" ? 0 : p], [set, p]);
  const run = useMemo(() => brtdp(grid, init, 7, tau, { keepTrials: true }), [grid, init, tau]);
  const vStar = useMemo(() => rtdpOptimal(grid.m)[grid.start[0]][grid.start[1]], [grid]);
  const last = run.trials.length;
  const k = Math.min(Math.max(1, kRaw ?? Math.ceil(last / 2)), last);
  const tr = run.trials[k - 1];
  const { m, start } = grid;
  const reset = <V,>(fn: (v: V) => void) => (v: V) => {
    fn(v);
    setK(null);
  };
  const maxGap = Math.max(1e-9, ...run.trials[0].gaps);
  const cell = 20;
  const onPath = new Set(tr.path.map(([r, c]) => r * m.cols + c));
  const line = tr.path.map(([r, c]) => `${c * cell + cell / 2},${r * cell + cell / 2}`).join(" ");
  // bounds over trials
  const W = 300;
  const H = 110;
  const ys = run.trials.flatMap((x) => [x.upper, x.lower]).concat([run.upperTrace[0], run.lowerTrace[0], vStar]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const px = (i: number) => 4 + ((W - 8) * i) / Math.max(1, last);
  const py = (v: number) => H - 6 - ((H - 12) * (v - lo)) / Math.max(1e-9, hi - lo);
  const upperLine = [`${px(0)},${py(run.upperTrace[0])}`, ...run.trials.map((x, i) => `${px(i + 1)},${py(x.upper)}`)].join(" ");
  const lowerLine = [`${px(0)},${py(run.lowerTrace[0])}`, ...run.trials.map((x, i) => `${px(i + 1)},${py(x.lower)}`)].join(" ");
  const sel = (label: string, value: string, fn: (v: string) => void, opts: [string, string][]) => (
    <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
      <span className="font-mono text-muted">{label}</span>
      <select className={`${selectClass} max-w-full`} value={value} onChange={(e) => fn(e.target.value)}>
        {opts.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="space-y-2 border border-line p-3" data-brtdp={`${set}|${set === "room" ? 1 : p + 1}|${init}|${tau}|${last}|${run.backups}|${k}|${tr.upper.toFixed(3)}|${tr.lower.toFixed(3)}`}>
      <div className="flex flex-wrap items-end gap-4">
        {sel(t("Bounded RTDP grid", "有界 RTDP 网格"), set, (v) => reset(setSet)(v as LaoSet), LAO_SETS.map((s) => [s, setLabel(t, s)]))}
        {sel(t("Bounded RTDP upper bound", "有界 RTDP 上界"), init, (v) => reset(setInit)(v as RtdpInit), LAO_INITS.map((i) => [i, t(INIT_NAMES[i].en, INIT_NAMES[i].zh)]))}
        {sel("τ", String(tau), (v) => reset(setTau)(Number(v)), BRTDP_TAUS.map((x) => [String(x), `τ = ${x}`]))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {set !== "room" && <Slider label={t("Bounded RTDP problem", "有界 RTDP 问题")} value={p} min={0} max={EXPLORER_PROBLEMS - 1} onChange={reset(setP)} format={(v) => t(`${v + 1} of ${EXPLORER_PROBLEMS}`, `第 ${v + 1} 个，共 ${EXPLORER_PROBLEMS} 个`)} />}
        <Slider label={t("Bounded RTDP trial", "有界 RTDP 试验")} value={k} min={1} max={last} onChange={setK} format={(v) => t(`${v} of ${last}`, `${v}，共 ${last}`)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="min-w-0 space-y-1">
          <svg viewBox={`0 0 ${m.cols * cell} ${m.rows * cell}`} className="w-full max-w-[20rem] border border-line" role="img" aria-label={t(`grid shaded by the gap between the bounds after trial ${k}, with the trial's path`, `按第 ${k} 次试验后两界之差着色的网格，以及该试验的路径`)}>
            {m.cells.flatMap((row, r) =>
              row.map((c, col) => {
                const i = r * m.cols + col;
                const x = col * cell;
                const y = r * cell;
                return (
                  <g key={i}>
                    <rect x={x} y={y} width={cell} height={cell} fill={c.wall ? "var(--text)" : c.terminal ? (c.reward > 0 ? "var(--solution)" : "var(--error)") : "var(--current)"} fillOpacity={c.wall || c.terminal ? 1 : Math.min(1, tr.gaps[i] / maxGap)} stroke="var(--border)" strokeWidth={0.5} />
                    {c.terminal && (
                      <text x={x + cell / 2} y={y + cell / 2 + 4} fontSize={10} textAnchor="middle" fill="var(--bg)" fontWeight={700}>
                        {c.reward > 0 ? "G" : "P"}
                      </text>
                    )}
                    {r === start[0] && col === start[1] && (
                      <text x={x + cell / 2} y={y + cell / 2 + 4} fontSize={10} textAnchor="middle" fill="var(--text)" fontWeight={700}>
                        S
                      </text>
                    )}
                  </g>
                );
              }),
            )}
            <polyline points={line} fill="none" stroke="var(--frontier)" strokeWidth={2} />
          </svg>
          <figcaption className="max-w-[20rem] font-mono text-[11px] text-muted">
            {t(
              `Amber shade: VU − VL after trial ${k}, relative to the largest gap after the first trial (unshaded: the bounds agree). Blue line: the trial's path (${tr.path.length} states, ${onPath.size} distinct). G goal, P pit, solid squares in the text colour: walls.`,
              `琥珀色深浅：第 ${k} 次试验后的 VU − VL，相对于第一次试验后最大的差距（无底色：两界一致）。蓝线：该试验的路径（${tr.path.length} 个状态，${onPath.size} 个不同）。G 目标，P 陷阱，与文字同色的实心方格：墙。`,
            )}
          </figcaption>
        </figure>
        <figure className="min-w-0 space-y-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[24rem]" role="img" aria-label={t("upper and lower bound at the start after each trial, with V*", "每次试验后起点处的上界和下界，以及 V*")}>
            <rect x={0} y={0} width={W} height={H} fill="none" stroke="var(--border)" />
            <line x1={0} x2={W} y1={py(vStar)} y2={py(vStar)} stroke="var(--muted)" strokeDasharray="4 3" />
            <polyline points={upperLine} fill="none" stroke="var(--frontier)" strokeWidth={1.5} />
            <polyline points={lowerLine} fill="none" stroke="var(--current)" strokeWidth={1.5} />
            <line x1={px(k)} x2={px(k)} y1={0} y2={H} stroke="var(--text)" strokeDasharray="3 2" />
          </svg>
          <figcaption className="max-w-[24rem] font-mono text-[11px] text-muted">
            {t(
              `Blue: VU(start); amber: VL(start); dashed: V*(start) = ${vStar.toFixed(3)}; after each of the ${last} trials.`,
              `蓝色：VU(start)；琥珀色：VL(start)；虚线：V*(start) = ${vStar.toFixed(3)}；${last} 次试验中每次之后的值。`,
            )}
          </figcaption>
        </figure>
      </div>
      <p className="text-sm">
        {t(
          `After trial ${k} (${f(tr.backups)} backups), the start's value lies between ${tr.lower.toFixed(3)} and ${tr.upper.toFixed(3)}; V* is ${vStar.toFixed(3)}. The run ${run.certified ? `stops after ${last} trials and ${f(run.backups)} backups, with the bounds within ${BRTDP_GAP}` : `reaches its limit of ${f(run.backups)} backups`}.`,
          `第 ${k} 次试验之后（${f(tr.backups)} 次备份），起点的值位于 ${tr.lower.toFixed(3)} 与 ${tr.upper.toFixed(3)} 之间；V* 为 ${vStar.toFixed(3)}。这次运行${run.certified ? `在 ${last} 次试验、${f(run.backups)} 次备份后停止，两界相差在 ${BRTDP_GAP} 以内` : `达到了 ${f(run.backups)} 次备份的上限`}。`,
        )}
      </p>
    </div>
  );
}

export function BrtdpTable({ rows = BRTDP_RECORDED }: { rows?: BrtdpRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  const lines = LAO_SETS.flatMap((set) =>
    LAO_INITS.flatMap((init) => [
      ...(["vi", "rtdp"] as const).map((m) => ({ set, init, name: methodLabel(t, m), settle: lao(set, init, m).settle, certify: null as number | null, total: lao(set, init, m).total, key: m })),
      ...BRTDP_TAUS.map((tau) => {
        const r = rows.find((x) => x.set === set && x.init === init && x.tau === tau)!;
        return { set, init, name: t(`Bounded RTDP, τ = ${tau}`, `有界 RTDP，τ = ${tau}`), settle: r.settle, certify: r.certify, total: r.certify, key: `b${tau}` };
      }),
    ]),
  );
  const b = (set: string, init: string, tau: number) => rows.find((x) => x.set === set && x.init === init && x.tau === tau)!;
  return (
    <div className="space-y-2" data-brtdp-table={rows.map((x) => `${x.set}/${x.init}/${x.tau}:${x.settle}/${x.certify}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Bounded RTDP comparison table", "有界 RTDP 对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("grids", "网格")}</th>
              <th className={`${head} min-w-36`}>{t("upper bound", "上界")}</th>
              <th className={`${head} min-w-36`}>{t("method", "方法")}</th>
              <th className={head}>{t("settled after", "稳定于")}</th>
              <th className={head}>{t("can stop after", "可停止于")}</th>
              <th className={head}>{t("backups run", "运行的备份")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((x) => (
              <tr key={`${x.set}${x.init}${x.key}`} className={`border-t border-line ${x.key.startsWith("b") ? "" : "text-muted"}`}>
                <td className={cell}>{setLabel(t, x.set)}</td>
                <td className={cell}>{x.init === "distance" ? t("distance", "距离") : t("loose", "宽松")}</td>
                <td className={cell}>{x.name}</td>
                <td className={cell}>{f(x.settle)}</td>
                <td className={cell}>{x.certify === null ? "–" : f(x.certify)}</td>
                <td className={cell}>{f(x.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Mean backups until the start's value (the upper bound for Bounded RTDP) stays within 0.01 of V*; until the gap at the start is at most ${BRTDP_GAP}, the point where Bounded RTDP stops; and backups run in all. Value iteration and RTDP (greyed) come from the LAO* table: value iteration stops when no value changes by more than ${LAO_EPS}, RTDP after ${f(LAO_RTDP_TRIALS)} trials. Every Bounded RTDP run reached the stopping gap (${f(rows.reduce((a, r) => a + r.certified, 0))} of ${f(rows.reduce((a, r) => a + r.runs, 0))}).`,
          `平均备份次数：直到起点的值（有界 RTDP 取上界）保持在 V* 的 0.01 以内；直到起点处的差距不超过 ${BRTDP_GAP}，即有界 RTDP 停止的时刻；以及总共运行的备份。值迭代和 RTDP（灰色）取自 LAO* 表：值迭代在没有值变化超过 ${LAO_EPS} 时停止，RTDP 运行 ${f(LAO_RTDP_TRIALS)} 次试验。每次有界 RTDP 运行都达到了停止差距（${f(rows.reduce((a, r) => a + r.runs, 0))} 次中的 ${f(rows.reduce((a, r) => a + r.certified, 0))} 次）。`,
        )}
      </p>
      {rows.length > 0 && (
        <p className="text-sm">
          {t(
            `Counted in backups, Bounded RTDP never settles sooner than RTDP here: on the near grids ${f(b("near", "distance", 10).settle)} against ${f(lao("near", "distance", "rtdp").settle)}, on the far grids ${f(b("far", "distance", 10).settle)} against ${f(lao("far", "distance", "rtdp").settle)}. Each visit backs up two values, so counted in visits it is the faster of the two on the 16 × 16 grids with the distance bound (halve its numbers), though not in the open room. What it adds is a stopping point: with the distance bound it can stop after ${f(b("near", "distance", 10).certify)} backups on the near grids and ${f(b("far", "distance", 10).certify)} on the far ones, where RTDP, with no such test, ran ${f(lao("near", "distance", "rtdp").total)} and ${f(lao("far", "distance", "rtdp").total)}. With the loose upper bound it needs ${f(b("near", "loose", 10).certify)} and ${f(b("far", "loose", 10).certify)}, more than value iteration's ${f(lao("near", "loose", "vi").total)} and ${f(lao("far", "loose", "vi").total)}: when both bounds are far off everywhere, the gaps send its trials over the whole grid. τ matters much less than the starting bound; a smaller τ ends trials later, which settles the upper bound a little sooner but reaches the stopping gap later on the far grids.`,
            `按备份次数计，这里有界 RTDP 从来不比 RTDP 更早稳定：在近目标网格上是 ${f(b("near", "distance", 10).settle)} 对 ${f(lao("near", "distance", "rtdp").settle)}，在远目标网格上是 ${f(b("far", "distance", 10).settle)} 对 ${f(lao("far", "distance", "rtdp").settle)}。每次访问备份两个值，所以按访问次数计，在 16 × 16 网格上用距离上界时它是两者中更快的（把它的数字减半），但在空旷房间里不是。它多出来的是一个停止点：用距离上界时，在近目标网格上 ${f(b("near", "distance", 10).certify)} 次备份后、在远目标网格上 ${f(b("far", "distance", 10).certify)} 次后即可停止，而没有这种测试的 RTDP 分别运行了 ${f(lao("near", "distance", "rtdp").total)} 和 ${f(lao("far", "distance", "rtdp").total)} 次。用宽松上界时它需要 ${f(b("near", "loose", 10).certify)} 和 ${f(b("far", "loose", 10).certify)} 次，多于值迭代的 ${f(lao("near", "loose", "vi").total)} 和 ${f(lao("far", "loose", "vi").total)} 次：当两个界处处都很离谱时，差距会把试验带遍整个网格。τ 的影响远小于初始上界；τ 越小试验结束得越晚，这让上界稍早稳定一点，但在远目标网格上更晚才达到停止差距。`,
          )}
        </p>
      )}
    </div>
  );
}
