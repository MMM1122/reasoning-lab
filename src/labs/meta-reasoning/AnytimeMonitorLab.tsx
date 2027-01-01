"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { learnProfile, monitoredStop, monPolicy, monRun, monTraining, mstLength, oracleStop, stalledAt, ratioBin, stateAt, MON_CHUNK, MON_CITIES, MON_COSTS, MON_FRESH_FROM, MON_MIN_COUNT, MON_RATIO_BIN, MON_RULES, MON_STATES, MON_STEPS, MON_TEST, MON_TRAIN, type MonRow, type MonRule, type MonState } from "@/lib/algorithms/anytimeMonitor";

/** monRows() on the test runs the bins were chosen on (recomputed by a unit test). */
export const MON_RECORDED: MonRow[] = [
  { cost: 0.001, rule: "fixed", total: 3.8966, length: 3.8606, steps: 36, atLeastFixed: 1 },
  { cost: 0.001, rule: "length", total: 3.8954, length: 3.8598, steps: 35.65, atLeastFixed: 0.364 },
  { cost: 0.001, rule: "ratio", total: 3.8946, length: 3.8592, steps: 35.36, atLeastFixed: 0.747 },
  { cost: 0.001, rule: "both", total: 3.8959, length: 3.8626, steps: 33.32, atLeastFixed: 0.74 },
  { cost: 0.001, rule: "oracle", total: 3.868, length: 3.8465, steps: 21.5, atLeastFixed: 1 },
  { cost: 0.003, rule: "fixed", total: 3.9586, length: 3.8746, steps: 28, atLeastFixed: 1 },
  { cost: 0.003, rule: "length", total: 3.9542, length: 3.8761, steps: 26.03, atLeastFixed: 0.74 },
  { cost: 0.003, rule: "ratio", total: 3.953, length: 3.877, steps: 25.34, atLeastFixed: 0.677 },
  { cost: 0.003, rule: "both", total: 3.9483, length: 3.8799, steps: 22.8, atLeastFixed: 0.698 },
  { cost: 0.003, rule: "oracle", total: 3.9067, length: 3.8538, steps: 17.65, atLeastFixed: 1 },
  { cost: 0.01, rule: "fixed", total: 4.0896, length: 3.9196, steps: 17, atLeastFixed: 1 },
  { cost: 0.01, rule: "length", total: 4.0748, length: 3.9255, steps: 14.93, atLeastFixed: 0.782 },
  { cost: 0.01, rule: "ratio", total: 4.0738, length: 3.9253, steps: 14.86, atLeastFixed: 0.565 },
  { cost: 0.01, rule: "both", total: 4.0529, length: 3.9305, steps: 12.24, atLeastFixed: 0.898 },
  { cost: 0.01, rule: "oracle", total: 4.0079, length: 3.8829, steps: 12.5, atLeastFixed: 1 },
  { cost: 0.03, rule: "fixed", total: 4.3636, length: 4.0036, steps: 12, atLeastFixed: 1 },
  { cost: 0.03, rule: "length", total: 4.352, length: 4.0222, steps: 11, atLeastFixed: 0.706 },
  { cost: 0.03, rule: "ratio", total: 4.3303, length: 4.0114, steps: 10.63, atLeastFixed: 0.816 },
  { cost: 0.03, rule: "both", total: 4.2963, length: 3.9708, steps: 10.85, atLeastFixed: 0.886 },
  { cost: 0.03, rule: "oracle", total: 4.2259, length: 3.9221, steps: 10.13, atLeastFixed: 1 },
];
/** monRows("fresh") on later seeds, looked at once (recomputed by a unit test). */
export const MON_FRESH: MonRow[] = [
  { cost: 0.001, rule: "fixed", total: 3.8853, length: 3.8493, steps: 36, atLeastFixed: 1 },
  { cost: 0.001, rule: "length", total: 3.8835, length: 3.8484, steps: 35.19, atLeastFixed: 0.393 },
  { cost: 0.001, rule: "ratio", total: 3.8823, length: 3.846, steps: 36.24, atLeastFixed: 0.739 },
  { cost: 0.001, rule: "both", total: 3.8826, length: 3.8485, steps: 34.11, atLeastFixed: 0.737 },
  { cost: 0.001, rule: "oracle", total: 3.8552, length: 3.8337, steps: 21.44, atLeastFixed: 1 },
  { cost: 0.003, rule: "fixed", total: 3.9467, length: 3.8627, steps: 28, atLeastFixed: 1 },
  { cost: 0.003, rule: "length", total: 3.9425, length: 3.865, steps: 25.84, atLeastFixed: 0.732 },
  { cost: 0.003, rule: "ratio", total: 3.9413, length: 3.8638, steps: 25.86, atLeastFixed: 0.664 },
  { cost: 0.003, rule: "both", total: 3.9372, length: 3.868, steps: 23.08, atLeastFixed: 0.676 },
  { cost: 0.003, rule: "oracle", total: 3.8936, length: 3.8409, steps: 17.58, atLeastFixed: 1 },
  { cost: 0.01, rule: "fixed", total: 4.0741, length: 3.9041, steps: 17, atLeastFixed: 1 },
  { cost: 0.01, rule: "length", total: 4.0581, length: 3.9094, steps: 14.87, atLeastFixed: 0.777 },
  { cost: 0.01, rule: "ratio", total: 4.0591, length: 3.9092, steps: 14.99, atLeastFixed: 0.554 },
  { cost: 0.01, rule: "both", total: 4.0305, length: 3.9083, steps: 12.22, atLeastFixed: 0.903 },
  { cost: 0.01, rule: "oracle", total: 3.9932, length: 3.8703, steps: 12.29, atLeastFixed: 1 },
  { cost: 0.03, rule: "fixed", total: 4.339, length: 3.979, steps: 12, atLeastFixed: 1 },
  { cost: 0.03, rule: "length", total: 4.332, length: 4.0038, steps: 10.94, atLeastFixed: 0.691 },
  { cost: 0.03, rule: "ratio", total: 4.3104, length: 3.9889, steps: 10.72, atLeastFixed: 0.822 },
  { cost: 0.03, rule: "both", total: 4.2768, length: 3.9528, steps: 10.8, atLeastFixed: 0.887 },
  { cost: 0.03, rule: "oracle", total: 4.2098, length: 3.9089, steps: 10.03, atLeastFixed: 1 },
];

const EXPLORER_RUNS = 30;
const ruleLabel = (t: (en: string, zh: string) => string, r: MonRule) =>
  r === "fixed" ? t("fixed time", "固定时间") : r === "length" ? t("watch length", "看长度") : r === "ratio" ? t("watch length / MST", "看长度 / MST") : r === "both" ? t("watch ratio and stall", "看比值与停滞") : t("hindsight", "事后最优");
const stateLabel = (t: (en: string, zh: string) => string, k: MonState) =>
  k === "length" ? t("tour length", "路线长度") : k === "ratio" ? t("length / spanning-tree bound", "长度 / 生成树下界") : t("ratio and steps since the last improvement", "比值与距上次改进的步数");
const gapClosed = (rows: MonRow[], c: number, r: MonRule) => {
  const at = (x: MonRule) => rows.find((y) => y.cost === c && y.rule === x)!.total;
  return (at("fixed") - at(r)) / (at("fixed") - at("oracle"));
};
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Monitoring an anytime algorithm: when to stop a search whose answer keeps improving while time costs. */
export function AnytimeMonitorLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const closed = gapClosed(MON_RECORDED, 0.03, "both");
  const answer = closed < 0.1 ? 0 : closed <= 0.7 ? 1 : 2;
  const at = (c: number, r: MonRule) => MON_RECORDED.find((y) => y.cost === c && y.rule === r)!;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-mon-lab>
      <h3 className="font-medium">{t("When to stop an anytime search", "何时停止一个随时（anytime）搜索")}</h3>
      <p className="text-sm">
        {t(
          "An anytime algorithm always has an answer and improves it the longer it runs. If time costs something, when should it stop? One answer picks a stopping time in advance from how such runs usually go: the performance profile. Another watches the run and stops when the expected improvement from going on is no longer worth its cost. Watching can only help if what is watched says something about the future.",
          "随时算法（anytime algorithm）始终有一个答案，运行越久答案越好。如果时间有代价，它应该何时停止？一种做法是根据这类运行通常的情况（性能曲线，performance profile）事先选定停止时间。另一种做法是监视运行，当继续运行的期望改进不再值得其代价时停止。只有当被监视的东西能说明未来时，监视才有帮助。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Hansen and Zilberstein, "Monitoring and control of anytime algorithms: A dynamic programming approach" (Artificial Intelligence 126, 2001), with an algorithm and states of our own. The algorithm: random-restart 2-opt on ${MON_CITIES} random cities in the unit square; one step is ${MON_CHUNK} tried 2-opt moves, and the answer is the shortest tour seen so far, L_t. Stopping after t steps costs L_t + c·t. A conditional profile is learned from ${MON_TRAIN} training runs: how a watched state moves from step to step and how much L falls. Dynamic programming backwards from step ${MON_STEPS} gives, for each step and state, the expected fall minus the cost of the steps still to take; the monitor stops when that is not positive. Cells the training runs reached fewer than ${MON_MIN_COUNT} times follow the fixed schedule. Three states are tried: the length itself (in 0.25 bins), the length divided by the minimum spanning tree of the cities (a lower bound on every tour, in ${MON_RATIO_BIN} bins), and that ratio together with the steps since the length last fell (0–4).`,
          `参照 Hansen 和 Zilberstein 的《Monitoring and control of anytime algorithms: A dynamic programming approach》（Artificial Intelligence 126，2001），算法和状态由我们自己设定。算法：在单位正方形中 ${MON_CITIES} 个随机城市上做随机重启的 2-opt；一步是尝试 ${MON_CHUNK} 个 2-opt 移动，答案是目前见过的最短路线 L_t。在 t 步后停止的代价为 L_t + c·t。从 ${MON_TRAIN} 次训练运行中学习条件性能曲线：被监视的状态如何一步步变化、L 下降多少。从第 ${MON_STEPS} 步向后做动态规划，得到每一步、每个状态下期望下降减去剩余步数代价的值；该值不为正时监视器停止。训练运行到达次数少于 ${MON_MIN_COUNT} 次的格子按固定时间表执行。试了三种状态：长度本身（按 0.25 分箱）、长度除以城市的最小生成树（minimum spanning tree，任何路线长度的下界，按 ${MON_RATIO_BIN} 分箱），以及该比值加上距长度上次下降的步数（0–4）。`,
        )}
      </p>
      <MonitorExplorer />
      <Predict
        question={{
          en: `When each step costs 0.03, the fixed schedule stops after ${at(0.03, "fixed").steps} steps and pays ${at(0.03, "fixed").total.toFixed(3)} on average; stopping at the best step of each run in hindsight would pay ${at(0.03, "oracle").total.toFixed(3)}. How much of that gap does the monitor that watches the ratio and the stall close?`,
          zh: `每步代价为 0.03 时，固定时间表在 ${at(0.03, "fixed").steps} 步后停止，平均付出 ${at(0.03, "fixed").total.toFixed(3)}；事后在每次运行的最佳步停止会付出 ${at(0.03, "oracle").total.toFixed(3)}。监视比值与停滞的监视器能弥补这个差距的多少？`,
        }}
        options={[
          { en: "Almost none (under 10%)", zh: "几乎没有（不到 10%）" },
          { en: "A real part (10% to 70%)", zh: "相当一部分（10% 到 70%）" },
          { en: "Almost all (over 70%)", zh: "几乎全部（超过 70%）" },
        ]}
        answer={answer}
        explanation={{
          en: `About ${pct(closed)}: ${at(0.03, "both").total.toFixed(3)} against ${at(0.03, "fixed").total.toFixed(3)}. Watching the length alone closes ${pct(gapClosed(MON_RECORDED, 0.03, "length"))}: a tour of a given length may be nearly optimal for one set of cities and poor for another. Dividing by the spanning-tree bound puts every run on one scale (${pct(gapClosed(MON_RECORDED, 0.03, "ratio"))}), and the steps since the last improvement tell a descent still under way from one that has reached a local optimum. Much of the rest looks like luck the monitor cannot see: whether the next restart happens to land on a better tour.`,
          zh: `大约 ${pct(closed)}：${at(0.03, "both").total.toFixed(3)} 对 ${at(0.03, "fixed").total.toFixed(3)}。只看长度弥补 ${pct(gapClosed(MON_RECORDED, 0.03, "length"))}：同样长度的路线对一组城市可能接近最优，对另一组却很差。除以生成树下界把所有运行放到同一尺度上（${pct(gapClosed(MON_RECORDED, 0.03, "ratio"))}），而距上次改进的步数能区分仍在下降的过程和已到达局部最优的过程。剩下的差距看来大多是监视器看不到的运气：下一次重启是否恰好得到更好的路线。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MonitorTable />}
    </div>
  );
}

export function MonitorExplorer({ initialTrained = false, initialCost = 0.01, initialState = "both" as MonState, initialRun = 0 }: { initialTrained?: boolean; initialCost?: number; initialState?: MonState; initialRun?: number }) {
  const { t } = useT();
  const [trained, setTrained] = useState(initialTrained);
  if (!trained)
    return (
      <div className="space-y-2 border border-line p-3" data-mon="untrained">
        <p className="text-sm">{t(`The monitor needs a profile: run the algorithm ${MON_TRAIN} times from seeded cities and count how its state moves (about a second).`, `监视器需要一条性能曲线：从带种子的城市运行算法 ${MON_TRAIN} 次，统计其状态如何变化（约一秒）。`)}</p>
        <button type="button" className="border border-line px-3 py-1 font-mono text-xs hover:border-[var(--frontier)]" onClick={() => setTrained(true)}>
          {t(`▶ Learn the profile from ${MON_TRAIN} training runs`, `▶ 从 ${MON_TRAIN} 次训练运行学习性能曲线`)}
        </button>
      </div>
    );
  return <TrainedExplorer initialCost={initialCost} initialState={initialState} initialRun={initialRun} />;
}

function TrainedExplorer({ initialCost, initialState, initialRun }: { initialCost: number; initialState: MonState; initialRun: number }) {
  const { t } = useT();
  const [cost, setCost] = useState(initialCost);
  const [kind, setKind] = useState<MonState>(initialState);
  const [run, setRun] = useState(initialRun);
  const [stepRaw, setStepRaw] = useState<number | null>(null);
  const profile = useMemo(() => learnProfile(monTraining(), kind), [kind]);
  const pol = useMemo(() => monPolicy(profile, cost), [profile, cost]);
  const r = useMemo(() => monRun(MON_TRAIN + run), [run]);
  const data = useMemo(() => ({ best: r.best, mst: mstLength(r.pts) }), [r]);
  const mon = monitoredStop(pol, data);
  const orc = oracleStop(r.best, cost);
  const step = stepRaw ?? mon;
  const total = (s: number) => r.best[s - 1] + cost * s;
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setStepRaw(null);
  };
  const W = 300;
  const H = 120;
  const lo = Math.min(...r.best);
  // the first descent falls far; show the last 0.6 of length so later improvements stay visible
  const hi = Math.min(Math.max(...r.best), lo + 0.6);
  const px = (s: number) => 24 + ((W - 30) * (s - 1)) / (MON_STEPS - 1);
  const py = (L: number) => 8 + ((H - 24) * (hi - Math.min(L, hi))) / Math.max(1e-9, hi - lo);
  const state = stateAt(kind, data, step - 1);
  const stops = pol.stop[step - 1][state];
  const gain = pol.gain[step - 1][state];
  const tour = r.tours[step - 1];
  const marks: [number, string, string][] = [
    [pol.fixed, "var(--muted)", t("fixed", "固定")],
    [mon, "var(--frontier)", t("monitor", "监视")],
    [orc, "var(--solution)", t("hindsight", "事后")],
  ];
  return (
    <div className="space-y-2 border border-line p-3" data-mon={`${cost}|${kind}|${run + 1}|${pol.fixed},${mon},${orc}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("cost per step", "每步代价")}</span>
          <select className={`${selectClass} max-w-full`} value={cost} onChange={(e) => reset(setCost)(Number(e.target.value))}>
            {MON_COSTS.map((v) => (
              <option key={v} value={v}>{`c = ${v}`}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("state the monitor watches", "监视器观察的状态")}</span>
          <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => reset(setKind)(e.target.value as MonState)}>
            {MON_STATES.map((k) => (
              <option key={k} value={k}>
                {stateLabel(t, k)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Slider label={t("test run", "测试运行")} value={run} min={0} max={EXPLORER_RUNS - 1} onChange={reset(setRun)} format={(v) => t(`${v + 1} of ${EXPLORER_RUNS}`, `第 ${v + 1} 次，共 ${EXPLORER_RUNS} 次`)} />
        <Slider label={t("anytime step", "随时步")} value={step} min={1} max={MON_STEPS} onChange={(v) => setStepRaw(v)} format={(v) => t(`${v} of ${MON_STEPS}`, `第 ${v} 步，共 ${MON_STEPS} 步`)} />
      </div>
      <div className="flex flex-wrap gap-3">
        <figure className="min-w-0 flex-1 space-y-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[26rem] border border-line" role="img" aria-label={t("shortest tour length so far at each step, with the three stopping points", "每一步目前最短路线的长度，以及三个停止点")}>
            {marks.map(([s, col, lab], i) => (
              <g key={i}>
                <line x1={px(s)} x2={px(s)} y1={6} y2={H - 14} stroke={col} strokeDasharray={i === 0 ? "3 2" : undefined} />
                <text x={px(s) + 2} y={14 + 9 * i} fontSize={7} fill="var(--text)">
                  {lab}
                </text>
              </g>
            ))}
            <line x1={px(step)} x2={px(step)} y1={6} y2={H - 14} stroke="var(--current)" strokeWidth={2} strokeOpacity={0.5} />
            <polyline points={r.best.map((L, i) => `${px(i + 1)},${py(L)}`).join(" ")} fill="none" stroke="var(--text)" strokeWidth={1.2} />
            <text x={2} y={py(hi) + 3} fontSize={7} fill="var(--muted)">
              {hi < Math.max(...r.best) ? `≥${hi.toFixed(1)}` : hi.toFixed(1)}
            </text>
            <text x={2} y={py(lo) + 3} fontSize={7} fill="var(--muted)">
              {lo.toFixed(1)}
            </text>
            <text x={px(1)} y={H - 4} fontSize={7} fill="var(--muted)">
              1
            </text>
            <text x={px(MON_STEPS)} y={H - 4} fontSize={7} textAnchor="end" fill="var(--muted)">
              {MON_STEPS}
            </text>
          </svg>
          <figcaption className="max-w-[26rem] font-mono text-[11px] text-muted">
            {t("Shortest tour so far against steps; dashed: the fixed stop, green lines: the monitor's stop and the best stop in hindsight; amber: the step shown.", "目前最短路线长度随步数的变化；虚线：固定停止点，绿色线：监视器的停止点和事后最佳停止点；琥珀色：当前显示的步。")}
          </figcaption>
        </figure>
        <svg viewBox="0 0 104 104" className="h-32 w-32 shrink-0 border border-line" role="img" aria-label={t("the shortest tour so far", "目前最短的路线")}>
          <polygon points={tour.map((i) => `${2 + 100 * r.pts[i][0]},${2 + 100 * r.pts[i][1]}`).join(" ")} fill="none" stroke="var(--frontier)" strokeWidth={1} />
          {r.pts.map((p, i) => (
            <circle key={i} cx={2 + 100 * p[0]} cy={2 + 100 * p[1]} r={1.6} fill="var(--text)" />
          ))}
        </svg>
      </div>
      <p className="font-mono text-xs">
        {t(
          `step ${step}: L = ${r.best[step - 1].toFixed(3)}, L / MST = ${(r.best[step - 1] / data.mst).toFixed(2)} (bin ${ratioBin(r.best[step - 1], data.mst)}), steps since the last fall ${stalledAt(data, step - 1)}; expected gain from going on ${gain.toFixed(4)} → ${stops ? "stop" : "continue"}`,
          `第 ${step} 步：L = ${r.best[step - 1].toFixed(3)}，L / MST = ${(r.best[step - 1] / data.mst).toFixed(2)}（第 ${ratioBin(r.best[step - 1], data.mst)} 箱），距上次下降 ${stalledAt(data, step - 1)} 步；继续的期望收益 ${gain.toFixed(4)} → ${stops ? "停止" : "继续"}`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Fixed schedule: stop after ${pol.fixed} steps, paying ${total(pol.fixed).toFixed(3)}. Monitor: stop after ${mon}, paying ${total(mon).toFixed(3)}. Best in hindsight: ${orc}, paying ${total(orc).toFixed(3)}.`,
          `固定时间表：${pol.fixed} 步后停止，付出 ${total(pol.fixed).toFixed(3)}。监视器：${mon} 步后停止，付出 ${total(mon).toFixed(3)}。事后最佳：${orc} 步，付出 ${total(orc).toFixed(3)}。`,
        )}
      </p>
    </div>
  );
}

export function MonitorTable({ rows = MON_RECORDED, fresh = MON_FRESH }: { rows?: MonRow[]; fresh?: MonRow[] }) {
  const { t } = useT();
  const table = (label: string, rs: MonRow[]) => (
    <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="font-mono text-xs">
        <caption className="pb-1 text-left text-muted">{label}</caption>
        <thead>
          <tr className="text-left text-muted">
            <th className="min-w-20 pr-3 font-normal">{t("cost per step", "每步代价")}</th>
            {MON_RULES.map((r) => (
              <th key={r} className="whitespace-nowrap pr-3 font-normal">
                {ruleLabel(t, r)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MON_COSTS.map((c) => {
            const cells = MON_RULES.map((r) => rs.find((x) => x.cost === c && x.rule === r)!);
            const real = cells.filter((x) => x.rule !== "oracle");
            const best = real.reduce((a, b) => (b.total < a.total ? b : a));
            return (
              <tr key={c} className="border-t border-line">
                <td className="whitespace-nowrap pr-3">{c}</td>
                {cells.map((x) => (
                  <td key={x.rule} className={`whitespace-nowrap pr-3 ${x === best ? "font-semibold text-[var(--frontier)]" : x.rule === "oracle" ? "text-muted" : ""}`}>
                    {`${x.total.toFixed(3)} (${x.steps})`}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="space-y-2" data-mon-table={MON_COSTS.map((c) => `${c}:${pct(gapClosed(rows, c, "both"))}/${pct(gapClosed(fresh, c, "both"))}`).join(" ")}>
      {table(t(`Mean of L + c·t over ${MON_TEST.toLocaleString("en-US")} test runs (mean stopping step)`, `${MON_TEST.toLocaleString("en-US")} 次测试运行上 L + c·t 的均值（平均停止步）`), rows)}
      {table(t(`The same on ${MON_TEST.toLocaleString("en-US")} fresh runs (seeds from ${MON_FRESH_FROM}), looked at once`, `在 ${MON_TEST.toLocaleString("en-US")} 次新运行上（种子从 ${MON_FRESH_FROM} 起）的同一结果，只看了一次`), fresh)}
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Lower is better; the best real rule in each row is highlighted, and hindsight (greyed) is a ceiling no rule can reach. The bin widths and the minimum count were chosen after a first try on the first test runs: with finer bins and no minimum, sparse cells of the profile made the monitors stop in the middle of a descent, and every monitor did worse than the fixed schedule at every cost (by up to 0.14). The fresh runs were looked at only after those choices were fixed.",
          "越低越好；每行中最好的实际规则高亮显示，事后最优（灰色）是任何规则都达不到的上限。分箱宽度和最小次数是在第一批测试运行上初试之后选定的：箱分得更细、又没有最小次数时，性能曲线中稀疏的格子让监视器在下降途中停止，每个监视器在每种代价下都比固定时间表差（最多差 0.14）。新运行只在这些选择固定之后才看。",
        )}
      </p>
      <p className="text-sm">
        {t(
          `When time is cheap (c = 0.001) nothing matters much: every rule runs long and the monitors differ from the fixed schedule by less than 0.004. As time gets dearer, monitoring pays, and what is watched decides how much: the ratio with the stall closes ${pct(gapClosed(rows, 0.01, "both"))} of the gap to hindsight at c = 0.01 and ${pct(gapClosed(rows, 0.03, "both"))} at c = 0.03, the length alone only ${pct(gapClosed(rows, 0.01, "length"))} and ${pct(gapClosed(rows, 0.03, "length"))}. The fresh runs agree (${pct(gapClosed(fresh, 0.01, "both"))} and ${pct(gapClosed(fresh, 0.03, "both"))}). A monitor still loses on single runs: on test run 6 at c = 0.01 it stops after 9 steps, a later restart finds a much shorter tour by step 15, and the monitor pays 0.358 more than the fixed schedule.`,
          `时间便宜时（c = 0.001）差别不大：每个规则都运行很久，监视器与固定时间表相差不到 0.004。时间越贵，监视越值得，而看什么决定了值多少：比值加停滞在 c = 0.01 时弥补了与事后最优差距的 ${pct(gapClosed(rows, 0.01, "both"))}，在 c = 0.03 时弥补了 ${pct(gapClosed(rows, 0.03, "both"))}；只看长度只有 ${pct(gapClosed(rows, 0.01, "length"))} 和 ${pct(gapClosed(rows, 0.03, "length"))}。新运行的结果一致（${pct(gapClosed(fresh, 0.01, "both"))} 和 ${pct(gapClosed(fresh, 0.03, "both"))}）。监视器在单次运行上仍会吃亏：在 c = 0.01 的第 6 次测试运行中，它在 9 步后停止，而之后的一次重启在第 15 步前找到了短得多的路线，监视器比固定时间表多付 0.358。`,
        )}
      </p>
    </div>
  );
}
