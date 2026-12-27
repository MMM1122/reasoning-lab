"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { ACTIONS, ARROW } from "@/lib/algorithms/mdp";
import {
  approxGrid,
  approxMdp,
  approxQLearning,
  approxStudy,
  blockSize,
  features,
  greedyAction,
  greedyRun,
  qHat,
  shortestSteps,
  APPROX_ALPHA,
  APPROX_EPISODES,
  APPROX_EPSILON,
  APPROX_GRIDS,
  APPROX_SEEDS,
  APPROX_STEP_CAP,
  FEATURE_KEYS,
  GREEDY_CAP,
  type ApproxGrid,
  type FeatureKey,
} from "@/lib/algorithms/approxQ";

const f2 = (x: number) => x.toFixed(2);
const MAX_EPISODES = 500;

export const featureName = (f: FeatureKey) =>
  ({
    table: { en: "table (one weight per cell)", zh: "表格（每格一个权重）" },
    rowcol: { en: "rows + columns", zh: "行 + 列" },
    coords: { en: "coordinates (a plane)", zh: "坐标（平面）" },
  })[f];

export const gridName = (g: ApproxGrid["key"]) => (g === "open" ? { en: "open room", zh: "空房间" } : { en: "room with a wall", zh: "有墙的房间" });

/** Learn with one feature set and show the greedy policy, its route and the learning curves. */
export function ApproxExplorer({ initialGrid = "open", initialFeatures = "rowcol", initialEpisodes = 25, initialSeed = 1 }: { initialGrid?: ApproxGrid["key"]; initialFeatures?: FeatureKey; initialEpisodes?: number; initialSeed?: number }) {
  const { t } = useT();
  const [gridKey, setGridKey] = useState<ApproxGrid["key"]>(initialGrid);
  const [feat, setFeat] = useState<FeatureKey>(initialFeatures);
  const [episodes, setEpisodes] = useState(initialEpisodes);
  const [seed, setSeed] = useState(initialSeed);
  const g = approxGrid(gridKey);
  const m = approxMdp(g);
  const res = useMemo(() => approxQLearning(approxGrid(gridKey), feat, episodes, seed), [gridKey, feat, episodes, seed]);
  const run = greedyRun(m, feat, res.w, g.start);
  const onPath = new Set(run.path.map(([r, c]) => `${r},${c}`));
  const phi0 = features(m, feat, ...g.start);
  const qStart = Math.max(...ACTIONS.map((a) => qHat(res.w, phi0, a)));
  const a0 = greedyAction(res.w, phi0);
  const best = shortestSteps(g);
  return (
    <div className="space-y-2 border border-line p-3" data-approx={`${gridKey}|${feat}|${episodes}|${seed}|${-run.steps}|${f2(qStart)}|${a0}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("grid", "网格")}</span>
          <select className={selectClass} value={gridKey} onChange={(e) => setGridKey(e.target.value as ApproxGrid["key"])}>
            {APPROX_GRIDS.map((gr) => (
              <option key={gr.key} value={gr.key}>
                {t(gridName(gr.key).en, gridName(gr.key).zh)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("features", "特征")}</span>
          <select className={selectClass} value={feat} onChange={(e) => setFeat(e.target.value as FeatureKey)}>
            {FEATURE_KEYS.map((f) => (
              <option key={f} value={f}>
                {t(featureName(f).en, featureName(f).zh)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-48">
          <Slider label={t("episodes", "回合")} value={episodes} min={1} max={MAX_EPISODES} step={1} onChange={setEpisodes} />
        </div>
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={APPROX_SEEDS} step={1} onChange={setSeed} />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="inline-grid gap-px border border-line bg-line" style={{ gridTemplateColumns: `repeat(${m.cols}, 2.75rem)` }} aria-label={t("greedy policy and route", "贪婪策略与路线")}>
          {m.cells.flatMap((row, r) =>
            row.map((cell, c) => {
              const k = `${r},${c}`;
              if (cell.wall) return <div key={k} className="h-11 bg-text/60" />;
              if (cell.terminal)
                return (
                  <div key={k} className="flex h-11 items-center justify-center bg-surface font-mono text-sm text-solution">
                    G
                  </div>
                );
              const phi = features(m, feat, r, c);
              const a = greedyAction(res.w, phi);
              const v = Math.max(...ACTIONS.map((b) => qHat(res.w, phi, b)));
              return (
                <div key={k} className={`flex h-11 flex-col items-center justify-center bg-surface font-mono leading-none ${onPath.has(k) ? "text-solution" : ""}`}>
                  <span className="text-sm">{ARROW[a]}</span>
                  <span className="text-[9px] text-muted">{Math.abs(v) >= 1000 ? v.toExponential(0) : v.toFixed(1)}</span>
                </div>
              );
            }),
          )}
        </div>
        <ul className="min-w-0 flex-1 list-disc space-y-0.5 pl-5 font-mono text-xs">
          <li>{t(`${4 * blockSize(m, feat)} weights (${blockSize(m, feat)} per action)`, `${4 * blockSize(m, feat)} 个权重（每个动作 ${blockSize(m, feat)} 个）`)}</li>
          <li>
            {run.reached
              ? t(`greedy route from the start: ${run.steps} steps (shortest ${best})`, `从起点出发的贪婪路线：${run.steps} 步（最短 ${best}）`)
              : t(`greedy route from the start: no arrival in ${GREEDY_CAP} steps (shortest ${best})`, `从起点出发的贪婪路线：${GREEDY_CAP} 步内未到达（最短 ${best}）`)}
          </li>
          <li>{t(`at the start: max q̂ = ${f2(qStart)}, greedy action ${ARROW[a0]}`, `起点处：max q̂ = ${f2(qStart)}，贪婪动作 ${ARROW[a0]}`)}</li>
          <li>{t(`exploring steps in episode ${episodes}: ${res.steps[episodes - 1]}${res.steps[episodes - 1] === APPROX_STEP_CAP ? " (cut off, no arrival)" : ""}`, `第 ${episodes} 回合的探索步数：${res.steps[episodes - 1]}${res.steps[episodes - 1] === APPROX_STEP_CAP ? "（被截断，未到达）" : ""}`)}</li>
        </ul>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Each cell shows the greedy action and max q̂ after ${episodes} episodes; green cells are the greedy route from the top-left start. Step reward −1, γ = 1, moves always succeed, ε = ${APPROX_EPSILON}, α = ${APPROX_ALPHA}, episodes cut off after ${APPROX_STEP_CAP} steps, weights start at 0.`,
          `每格显示 ${episodes} 回合后的贪婪动作和 max q̂；绿色的格是从左上角起点出发的贪婪路线。每步奖励 −1，γ = 1，移动总能成功，ε = ${APPROX_EPSILON}，α = ${APPROX_ALPHA}，回合在 ${APPROX_STEP_CAP} 步后截断，权重从 0 开始。`,
        )}
      </p>
    </div>
  );
}

/** How each feature set does on both grids over seeds 1…APPROX_SEEDS. */
export function ApproxTable() {
  const { t } = useT();
  const { rows, curves } = useMemo(() => approxStudy(), []);
  return (
    <div className="space-y-2" data-approx-table={rows.map((r) => `${r.grid}-${r.features}:${r.optimal.join("/")}|${r.arrivals.toFixed(1)}|${r.flips.toFixed(1)}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("grid", "网格")}</th>
              <th className="pr-3 font-normal">{t("features", "特征")}</th>
              <th className="pr-3 font-normal">{t("weights", "权重")}</th>
              {APPROX_EPISODES.map((e) => (
                <th key={e} className="pr-3 font-normal">
                  {e}
                </th>
              ))}
              <th className="pr-3 font-normal">{t("arrivals", "到达次数")}</th>
              <th className="font-normal">{t("flips", "翻转")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.grid}-${r.features}`} className="border-t border-line">
                <td className="pr-3">{t(gridName(r.grid).en, gridName(r.grid).zh)}</td>
                <td className="pr-3">{t(featureName(r.features).en, featureName(r.features).zh)}</td>
                <td className="pr-3">{r.weights}</td>
                {r.optimal.map((o, i) => (
                  <td key={i} className="pr-3">
                    {o}
                  </td>
                ))}
                <td className="pr-3">{r.arrivals.toFixed(1)}</td>
                <td>{r.flips.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Columns 10 to 500: seeds, of ${APPROX_SEEDS}, whose greedy route takes a shortest path after that many episodes. Arrivals: exploring episodes, of 500, that reached the goal within ${APPROX_STEP_CAP} steps. Flips: times the greedy route's return changed from one episode to the next in the last 100 episodes. Both are averaged over seeds.`,
          `第 10 到 500 列：经过那么多回合后，贪婪路线走最短路径的种子数（共 ${APPROX_SEEDS} 个）。到达次数：500 个探索回合中在 ${APPROX_STEP_CAP} 步内到达目标的回合数。翻转：最后 100 个回合中，贪婪路线的回报从一回合到下一回合发生变化的次数。两者都是对种子取平均。`,
        )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {APPROX_GRIDS.map((gr) => (
          <figure key={gr.key} className="min-w-0 space-y-1">
            <figcaption className="font-mono text-[11px] text-muted">{t(`${gridName(gr.key).en}: seeds, of ${APPROX_SEEDS}, whose greedy route is a shortest path after each episode`, `${gridName(gr.key).zh}：每回合之后贪婪路线是最短路径的种子数（共 ${APPROX_SEEDS} 个）`)}</figcaption>
            <div className="h-56 border border-line bg-surface/50 p-2">
              <ResponsiveContainer>
                <LineChart data={curves[gr.key].table.map((_, i) => ({ ep: i + 1, table: curves[gr.key].table[i], rowcol: curves[gr.key].rowcol[i], coords: curves[gr.key].coords[i] }))} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t(`Shortest routes by feature set, ${gridName(gr.key).en}`, `按特征集的最短路线，${gridName(gr.key).zh}`)} desc={t(`How many of ${APPROX_SEEDS} seeds have a greedy route that is a shortest path after each of ${MAX_EPISODES} episodes, for the table, rows plus columns, and coordinates.` + CHART_KEYS.en, `表格、行加列、坐标三种特征下，${MAX_EPISODES} 个回合中每回合之后贪婪路线为最短路径的种子数（共 ${APPROX_SEEDS} 个）。` + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                  <XAxis dataKey="ep" type="number" scale="log" domain={[1, MAX_EPISODES]} ticks={[1, 10, 25, 50, 100, 200, 500]} stroke="var(--muted)" fontSize={11} label={{ value: t("episodes (log scale)", "回合（对数刻度）"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                  <YAxis domain={[0, APPROX_SEEDS]} ticks={[0, 2, 4, 6, 8, 10]} stroke="var(--muted)" fontSize={11} width={28} />
                  <Tooltip {...tooltipStyle} />
                  <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                  <Line type="stepAfter" dataKey="table" name={t("table", "表格")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="stepAfter" dataKey="rowcol" name={t("rows + columns", "行 + 列")} stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="stepAfter" dataKey="coords" name={t("coordinates", "坐标")} stroke="var(--series-3)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </figure>
        ))}
      </div>
      <p className="text-sm">
        {t(
          "In the open room the true value of a move is −1 minus the distance from where it leads, and the distance is (rows to go) + (columns to go), so q̂ = u_a[row] + v_a[col] can equal it exactly. What one step teaches about a row is shared by every cell in that row, and every seed's greedy route is a shortest one after 25 episodes, against 200 for the table. Around a wall the distance is no longer a row part plus a column part, so no setting of the 48 weights is right everywhere, and each update trades one cell's error for another's: the greedy route flips between a shortest path and a loop about 36 times in the last 100 episodes, and after 500 episodes 7 of the 10 seeds happen to be on a shortest path. The table has a weight for each cell and settles. With coordinates, each action's value is a plane of 3 numbers, and the first greedy policy never reaches the goal: none of the 500 exploring episodes arrive, so every update says only \"one more −1\". With γ = 1 a move into a wall has a target of −1 plus its own value, so the values sink without limit, to about −12,000 at the start after 500 episodes, and the planes never tilt towards the goal. The table starts at 0 too, but there each tried action sinks on its own, so untried actions look better and get tried; sharing weights removes that accidental optimism. Features help when they match the problem's structure and hurt when they don't, and semi-gradient Q-learning with features has no general guarantee of converging (function approximation, bootstrapping and off-policy updates together are known as the deadly triad).",
          "在空房间里，一步移动的真实价值是 −1 减去它到达处与目标的距离，而距离等于（还要走的行数）+（还要走的列数），所以 q̂ = u_a[行] + v_a[列] 能恰好等于它。一步关于某一行学到的东西由该行的每个格共享，每个种子的贪婪路线在 25 个回合后都是最短的，而表格需要 200 个。绕墙时距离不再是行的部分加列的部分，所以 48 个权重怎么设都不能处处正确，每次更新都在用一个格的误差换另一个格的误差：最后 100 个回合中，贪婪路线在最短路径和兜圈子之间翻转了大约 36 次，500 个回合后 10 个种子中有 7 个恰好停在最短路径上。表格每格有一个权重，能够稳定下来。用坐标时，每个动作的价值是由 3 个数决定的平面，而最初的贪婪策略从未到达目标：500 个探索回合一个都没到达，所以每次更新只说“又一个 −1”。γ = 1 时，撞墙动作的目标是 −1 加上它自己的价值，所以价值无限下沉，500 个回合后起点处约为 −12,000，平面永远不会朝目标倾斜。表格也从 0 开始，但在那里每个试过的动作各自下沉，没试过的动作显得更好而被尝试；共享权重去掉了这种偶然的乐观。特征与问题的结构吻合时有帮助，不吻合时有害；带特征的半梯度 Q-learning 一般不保证收敛（函数逼近、自举和离策略更新三者合在一起被称为“致命三元组”，deadly triad）。",
        )}
      </p>
    </div>
  );
}

/** Q-learning with linear features instead of a table. */
export function ApproxQLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border border-line p-3" data-approx-lab>
      <h3 className="font-medium">{t("Q-learning with features instead of a table", "用特征代替表格的 Q-learning")}</h3>
      <p className="text-sm">
        {t(
          "A table keeps one number for every state and action, and learns each one separately. A linear function approximator keeps a weight vector w and computes q̂(s, a) = w · φ(s, a) from a few features of the state. The semi-gradient update replaces the table entry's update: δ = r + γ max_a' q̂(s', a') − q̂(s, a), then w ← w + (α/‖φ‖²) δ φ(s, a). Dividing by ‖φ‖², the squared length of the feature vector, makes q̂(s, a) move by exactly α δ, as in the table, but every other state that shares a feature moves too. It is semi-gradient because the target also depends on w but is held fixed. Three feature sets are tried, each with separate weights for the four actions: one indicator per cell, which is exactly the table; one indicator for the row plus one for the column, so q̂ = u_a[row] + v_a[col]; and the coordinates 1, row and column, so each action's value is a plane.",
          "表格为每个状态和动作各保留一个数，分别学习。线性函数逼近器保留一个权重向量 w，从状态的少数几个特征算出 q̂(s, a) = w · φ(s, a)。半梯度（semi-gradient）更新取代对表格条目的更新：δ = r + γ max_a' q̂(s', a') − q̂(s, a)，然后 w ← w + (α/‖φ‖²) δ φ(s, a)。除以特征向量长度的平方 ‖φ‖²，使 q̂(s, a) 恰好移动 α δ，和表格一样，但共享某个特征的其他状态也会跟着动。称为半梯度是因为目标也依赖 w，但被当作固定的。这里试三种特征集，四个动作各有一套权重：每格一个指示特征，正好就是表格；行的指示特征加列的指示特征，于是 q̂ = u_a[行] + v_a[列]；以及坐标 1、行和列，于是每个动作的价值是一个平面。",
        )}
      </p>
      <ApproxExplorer />
      <Predict
        question={{
          en: "Open room, 10 seeds. With the table, every seed's greedy route is a shortest path after 200 episodes, but not after 100. With rows + columns (48 weights instead of 140), when does that happen?",
          zh: "空房间，10 个种子。用表格时，200 个回合后每个种子的贪婪路线都是最短路径，100 个回合后还不是。用行 + 列（48 个权重而不是 140 个）时，什么时候能做到？",
        }}
        options={[
          { en: "Also around 200: each step makes the same update", zh: "也是 200 左右：每一步做的更新相同" },
          { en: "Much sooner, by 25: one step teaches every cell in the same row and column", zh: "早得多，25 个回合内：一步就教会同行同列的每个格" },
          { en: "Later: 48 weights have to compromise between cells", zh: "更晚：48 个权重必须在各格之间折中" },
          { en: "Never: 48 weights cannot hold 140 values", zh: "永远做不到：48 个权重装不下 140 个值" },
        ]}
        answer={1}
        explanation={{
          en: "By 25 episodes all 10 seeds take a shortest path (3 already after 10), while the table has 1 at 25 and 8 at 100. In the open room the true values are a row part plus a column part, so 48 weights lose nothing, and each update teaches a whole row and column. Fewer weights hurt only when the features cannot express the values: see the room with a wall below.",
          zh: "到 25 个回合时 10 个种子全部走最短路径（10 个回合后已有 3 个），而表格在 25 个回合时只有 1 个，100 个回合时 8 个。在空房间里，真实价值是行的部分加列的部分，所以 48 个权重不损失任何东西，而每次更新都教会一整行和一整列。权重少只有在特征无法表达这些价值时才有害：见下面有墙的房间。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ApproxTable />}
    </div>
  );
}
