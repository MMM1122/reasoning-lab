"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { findCell, initialH, LRTA_GRIDS, LRTA_TRIALS, runLrta, type LrtaPreset } from "@/lib/algorithms/lrta";

const PRESETS = Object.keys(LRTA_GRIDS) as LrtaPreset[];

function usePresetName() {
  const { t } = useT();
  return (p: LrtaPreset) => (p === "open" ? t("open room", "空旷房间") : p === "cup" ? t("cup facing away", "背向目标的杯形") : t("spiral", "螺旋"));
}

/** Learning real-time A*: plan one step, move, raise h; repeat trials until the path settles. */
export function LrtaLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const cup = useMemo(() => runLrta(LRTA_GRIDS.cup, LRTA_TRIALS), []);
  const first = cup.trials[0].path.length - 1;
  return (
    <div className="space-y-3" data-lrta-lab>
      <h3 className="font-medium">{t("Searching while moving: learning real-time A* (LRTA*)", "边走边搜索：学习实时 A*（LRTA*）")}</h3>
      <p className="text-sm">
        {t(
          "A* plans the whole route before taking a step. A robot that must act at once can afford only a little lookahead. LRTA* looks one step ahead: in cell s it scores each open neighbour n by f(n) = 1 + h(n), raises h(s) to the lowest score if that is higher, and moves to that neighbour. Raising h(s) records what the agent has learned: this cell is further from the goal than the heuristic claimed. h starts as the Manhattan distance and is kept between trials, so each run from the same start is better informed than the last. With an admissible starting heuristic the trials eventually follow a shortest path.",
          "A* 在迈出第一步之前规划整条路线。必须立刻行动的机器人只承担得起很少的前瞻。LRTA* 只看一步：在格子 s，它给每个可走的邻居 n 打分 f(n) = 1 + h(n)，如果最低分更高就把 h(s) 提高到最低分，然后走向那个邻居。提高 h(s) 记录了智能体学到的东西：这个格子离目标比启发式声称的更远。h 从曼哈顿距离开始，并在各次试验之间保留，所以从同一起点出发的每次运行都比上一次了解得更多。初始启发式可采纳（admissible）时，试验最终会走最短路径。",
        )}
      </p>
      <LrtaExplorer />
      <Predict
        question={{
          en: "The cup: the agent starts inside a cup whose opening faces away from the goal. Is its first trial's path a shortest path?",
          zh: "杯形：智能体从一个开口背向目标的杯子里出发。它第一次试验的路径是最短路径吗？",
        }}
        options={[
          { en: "Yes: like A*, it uses an admissible heuristic", zh: "是：像 A* 一样，它使用可采纳启发式" },
          { en: "No, it wanders first, but later trials find a shortest path", zh: "不是，它先绕弯，但之后的试验会找到最短路径" },
          { en: "No, and repeating trials never fixes it", zh: "不是，而且重复试验也无法纠正" },
        ]}
        answer={first > cup.optimal && cup.settledAt !== null ? 1 : first === cup.optimal ? 0 : 2}
        explanation={{
          en: `No: the first trial takes ${first} steps against a shortest path of ${cup.optimal}. The heuristic points straight at the goal, through the cup's wall, so the agent walks into the bottom of the cup and must raise h there, cell by cell, until the way out looks cheaper. Those raised values stay, and from trial ${cup.settledAt} on every trial takes the shortest path. Admissibility guarantees A*'s first answer because A* compares whole paths before moving; LRTA* commits to each step, so admissibility only guarantees where the trials end up.`,
          zh: `不是：第一次试验走了 ${first} 步，而最短路径是 ${cup.optimal} 步。启发式穿过杯壁直指目标，所以智能体走进杯底，必须在那里一格一格地提高 h，直到出口看起来更便宜。这些提高的值被保留下来，从第 ${cup.settledAt} 次试验起每次都走最短路径。可采纳性保证 A* 的第一个答案，因为 A* 在移动前比较整条路径；LRTA* 每一步都立即执行，所以可采纳性只保证试验最终的去向。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <LrtaChart />}
    </div>
  );
}

/** The grid after a chosen trial: the path walked and how much each cell's h has risen so far. */
export function LrtaExplorer({ initial = "open" }: { initial?: LrtaPreset }) {
  const { t } = useT();
  const presetName = usePresetName();
  const [preset, setPreset] = useState<LrtaPreset>(initial);
  const [trial, setTrial] = useState(1);
  const g = LRTA_GRIDS[preset];
  // h after the chosen trial: rerun up to that trial
  const run = useMemo(() => runLrta(g, trial), [g, trial]);
  const full = useMemo(() => runLrta(g, LRTA_TRIALS), [g]);
  const h0 = useMemo(() => initialH(g), [g]);
  const tr = run.trials[trial - 1];
  const len = tr.path.length - 1;
  const [sr, sc] = findCell(g, "S");
  const [gr, gc] = findCell(g, "G");
  const rows = g.rows.length;
  const cols = g.rows[0].length;
  const cell = 26;
  const maxRise = Math.max(1, ...run.h.flatMap((row, r) => row.map((v, c) => (Number.isFinite(v) ? v - h0[r][c] : 0))));
  const pts = tr.path.map(([r, c]) => `${c * cell + cell / 2},${r * cell + cell / 2}`).join(" ");
  return (
    <div className="space-y-2 border border-line p-3" data-lrta={`${preset}|${trial}|${len}|${run.optimal}|${full.settledAt ?? "-"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("grid", "网格")}</span>
          <select className={selectClass} value={preset} onChange={(e) => setPreset(e.target.value as LrtaPreset)}>
            {PRESETS.map((p) => (
              <option key={p} value={p}>
                {presetName(p)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("trial", "试验")} value={trial} min={1} max={LRTA_TRIALS} onChange={setTrial} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${cols * cell} ${rows * cell}`} className="block h-auto w-full max-w-sm" role="img" aria-label={t(`Grid after trial ${trial}: the path walked and the rise in h of each cell`, `第 ${trial} 次试验后的网格：走过的路径和每个格子 h 的增量`)}>
          {g.rows.map((row, r) =>
            [...row].map((ch, c) => {
              const wall = ch === "#";
              const rise = wall ? 0 : run.h[r][c] - h0[r][c];
              return (
                <g key={`${r}-${c}`}>
                  <rect x={c * cell} y={r * cell} width={cell} height={cell} fill={wall ? "var(--muted)" : rise > 0 ? `color-mix(in srgb, var(--warning) ${Math.round(15 + (60 * rise) / maxRise)}%, var(--surface))` : "var(--surface)"} stroke="var(--border)" strokeWidth={0.5} />
                  {!wall && (
                    <text x={c * cell + cell / 2} y={r * cell + cell / 2 + 3.5} textAnchor="middle" fontSize={9} fill="var(--muted)" fontFamily="monospace">
                      {run.h[r][c]}
                    </text>
                  )}
                </g>
              );
            }),
          )}
          <polyline points={pts} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeOpacity={0.8} strokeLinejoin="round" />
          <circle cx={sc * cell + cell / 2} cy={sr * cell + cell / 2} r={7} fill="none" stroke="var(--accent)" strokeWidth={2} />
          <rect x={gc * cell + 5} y={gr * cell + 5} width={cell - 10} height={cell - 10} fill="none" stroke="var(--solution)" strokeWidth={2} />
        </svg>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("numbers: h after this trial; shading: how much h has risen above the Manhattan distance; circle: start; square: goal", "数字：本次试验后的 h；阴影：h 高出曼哈顿距离的程度；圆：起点；方框：目标")}</p>
      <p className="text-sm">
        {t(
          `Trial ${trial}: ${len} steps (shortest path ${run.optimal}), raising h in ${tr.updates} cells. ${full.settledAt === null ? `Within ${LRTA_TRIALS} trials the path does not settle.` : full.settledAt === 1 ? "Every trial already takes a shortest path: the heuristic never misleads here." : `From trial ${full.settledAt} on, every trial takes a shortest path.`}`,
          `第 ${trial} 次试验：${len} 步（最短路径 ${run.optimal}），在 ${tr.updates} 个格子提高了 h。${full.settledAt === null ? `${LRTA_TRIALS} 次试验内路径没有稳定下来。` : full.settledAt === 1 ? "每次试验都已经走最短路径：这里启发式从不误导。" : `从第 ${full.settledAt} 次试验起，每次都走最短路径。`}`,
        )}
      </p>
    </div>
  );
}

/** Path length per trial on the three grids. */
export function LrtaChart() {
  const { t } = useT();
  const presetName = usePresetName();
  const runs = useMemo(() => Object.fromEntries(PRESETS.map((p) => [p, runLrta(LRTA_GRIDS[p], LRTA_TRIALS)])) as Record<LrtaPreset, ReturnType<typeof runLrta>>, []);
  const data = Array.from({ length: LRTA_TRIALS }, (_, k) => ({ trial: k + 1, ...Object.fromEntries(PRESETS.map((p) => [p, runs[p].trials[k].path.length - 1])) }));
  const colours = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
  return (
    <figure className="space-y-1" data-lrta-chart={PRESETS.map((p) => `${p}:${runs[p].trials.map((x) => x.path.length - 1).join(",")}`).join("|")}>
      <figcaption className="font-mono text-[11px] text-muted">{t("path length on each trial (h kept between trials)", "每次试验的路径长度（h 在试验之间保留）")}</figcaption>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Path length per trial", "每次试验的路径长度")} desc={t(`For trials 1 to ${LRTA_TRIALS} of LRTA* from the same start, the number of steps taken on the open room, the cup and the spiral grids.` + CHART_KEYS.en, `LRTA* 从同一起点出发的第 1 到第 ${LRTA_TRIALS} 次试验，在空旷房间、杯形和螺旋网格上所走的步数。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="trial" type="number" domain={[1, LRTA_TRIALS]} ticks={Array.from({ length: LRTA_TRIALS }, (_, k) => k + 1)} stroke="var(--muted)" fontSize={11} label={{ value: t("trial", "试验"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, "auto"]} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
            {PRESETS.map((p, i) => (
              <Line key={p} type="linear" dataKey={p} name={presetName(p)} stroke={colours[i]} strokeWidth={2} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          `Shortest paths: ${PRESETS.map((p) => `${presetName(p)} ${runs[p].optimal}`).join(", ")}. In the open room the Manhattan distance is exact, so nothing is learned and every trial is optimal. In the cup and the spiral the first trial is long (${runs.cup.trials[0].path.length - 1} and ${runs.spiral.trials[0].path.length - 1} steps) because the agent must fill in the heuristic's "depressions" before it can leave them. Later trials are not always shorter than the one before (the spiral goes ${runs.spiral.trials.slice(1, 5).map((x) => x.path.length - 1).join(", ")}): raising h in one place can make a different detour look attractive for a while. What is guaranteed is the end point, a shortest path, once the heuristic is accurate along it.`,
          `最短路径：${PRESETS.map((p) => `${presetName(p)} ${runs[p].optimal}`).join("，")}。空旷房间里曼哈顿距离就是精确值，所以什么也学不到，每次试验都最优。杯形和螺旋中第一次试验很长（${runs.cup.trials[0].path.length - 1} 步和 ${runs.spiral.trials[0].path.length - 1} 步），因为智能体必须先填平启发式的“洼地”才能离开它们。后面的试验并不总比前一次短（螺旋依次为 ${runs.spiral.trials.slice(1, 5).map((x) => x.path.length - 1).join("、")}）：在一处提高 h 可能让另一条弯路暂时显得诱人。有保证的是终点：一旦启发式沿最短路径变得准确，就走最短路径。`,
        )}
      </p>
    </figure>
  );
}
