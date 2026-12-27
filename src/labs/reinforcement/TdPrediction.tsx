"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { errorCurve, INITIAL_V, mcEpisode, PRED_EPISODES, PRED_SEEDS, predictionRun, predictionTable, rms, tdEpisode, trueValues, WALK_NAMES, type PredMethod } from "@/lib/algorithms/tdPrediction";

const f3 = (x: number) => x.toFixed(3);
const TRUE = trueValues();
/** The settings drawn in the chart, as indices into PRED_SETTINGS. */
const CHARTED = [0, 2, 4, 5];

function useMethodName() {
  const { t } = useT();
  return (m: PredMethod, alpha: number) => (m === "td" ? t(`TD(0), α = ${alpha}`, `TD(0)，α = ${alpha}`) : t(`Monte Carlo, α = ${alpha}`, `蒙特卡洛（Monte Carlo），α = ${alpha}`));
}


/** One seeded run of both methods on the same episodes: step through the episodes and see every update. */
export function TdExplorer({ initialEpisode = 1 }: { initialEpisode?: number }) {
  const { t } = useT();
  const [seed, setSeed] = useState(1);
  const [alpha, setAlpha] = useState(0.1);
  const [episode, setEpisode] = useState(initialEpisode);
  const td = useMemo(() => predictionRun("td", alpha, seed, 50), [alpha, seed]);
  const mc = useMemo(() => predictionRun("mc", alpha, seed, 50), [alpha, seed]);
  const ep = td.episodes[episode - 1];
  const where = (next: number | null, r: number) => (next === null ? (r === 1 ? t("→ right end", "→ 右端") : t("→ left end", "→ 左端")) : `→ ${WALK_NAMES[next]}`);
  const tdNow = tdEpisode(td.values[episode - 1], ep, alpha);
  const mcNow = mcEpisode(mc.values[episode - 1], ep, alpha);
  const path = [...ep.map((x) => WALK_NAMES[x.s]), ep[ep.length - 1].r === 1 ? t("right end (reward 1)", "右端（回报 1）") : t("left end (reward 0)", "左端（回报 0）")];
  return (
    <div className="space-y-2 border border-line p-3" data-td={`${seed}|${alpha}|${episode}|${tdNow.v.map(f3).join(",")}|${mcNow.v.map(f3).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="w-28">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={20} onChange={setSeed} />
        </div>
        <div className="w-36">
          <Slider label={t("step size α", "步长 α")} value={alpha} min={0.01} max={0.3} step={0.01} onChange={(v) => setAlpha(Math.round(v * 100) / 100)} />
        </div>
        <div className="w-40">
          <Slider label={t("episode", "回合")} value={episode} min={1} max={50} onChange={setEpisode} />
        </div>
      </div>
      <p className="font-mono text-xs">
        {t(`episode ${episode}`, `第 ${episode} 回合`)}: {path.join(" → ")}
      </p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("state", "状态")}</th>
              <th className="pr-3 font-normal">{t("true", "真值")}</th>
              <th className="pr-3 font-normal">TD(0)</th>
              <th className="font-normal">{t("Monte Carlo", "蒙特卡洛（MC）")}</th>
            </tr>
          </thead>
          <tbody>
            {WALK_NAMES.map((name, i) => (
              <tr key={name} className="border-t border-line">
                <td className="pr-3">{name}</td>
                <td className="pr-3">{f3(TRUE[i])}</td>
                <td className="pr-3">
                  <span className="text-muted">{f3(td.values[episode - 1][i])} → </span>
                  {f3(tdNow.v[i])}
                </td>
                <td>
                  <span className="text-muted">{f3(mc.values[episode - 1][i])} → </span>
                  {f3(mcNow.v[i])}
                </td>
              </tr>
            ))}
            <tr className="border-t border-line text-muted">
              <td className="pr-3">{t("RMS error", "均方根误差")}</td>
              <td className="pr-3" />
              <td className="pr-3">{f3(rms(tdNow.v))}</td>
              <td>{f3(rms(mcNow.v))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="font-mono text-[11px]">
          <div className="text-muted">{t("TD(0) updates, made after every step", "TD(0) 更新：每一步之后进行")}</div>
          <ol>
            {tdNow.updates.map((u, k) => (
              <li key={k} className={u.delta === 0 ? "text-muted" : ""}>
                V({WALK_NAMES[u.s]}) ← {f3(u.before)} + {alpha}·[{u.r} + {u.next === null ? "0" : f3(u.nextValue)} − {f3(u.before)}] = {f3(u.after)}{" "}
                <span className="text-muted">
                  ({where(u.next, u.r)}, δ = {f3(u.delta)})
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="font-mono text-[11px]">
          <div className="text-muted">{t(`Monte Carlo updates, made when the episode ends; every return G is ${mcNow.updates[0].g}`, `蒙特卡洛更新：回合结束时进行；每个回报 G 都是 ${mcNow.updates[0].g}`)}</div>
          <ol>
            {mcNow.updates.map((u, k) => (
              <li key={k}>
                V({WALK_NAMES[u.s]}) ← {f3(u.before)} + {alpha}·[{u.g} − {f3(u.before)}] = {f3(u.after)}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Both start from V = ${INITIAL_V} everywhere and see the same episodes. TD(0) moves V(s) toward r + V(s'), its own current guess at the next state, so in the first episode only the last state's value changes; Monte Carlo moves every visited state toward the actual outcome. After ${episode} episode${episode === 1 ? "" : "s"} the RMS error is ${f3(rms(tdNow.v))} for TD(0) and ${f3(rms(mcNow.v))} for Monte Carlo.`,
          `两者都从处处 V = ${INITIAL_V} 出发，看到相同的回合。TD(0) 把 V(s) 移向 r + V(s')，即它自己对下一状态的当前猜测，所以在第一个回合里只有最后一个状态的价值改变；蒙特卡洛则把每个访问过的状态移向实际结果。${episode} 个回合后，TD(0) 的均方根误差为 ${f3(rms(tdNow.v))}，蒙特卡洛为 ${f3(rms(mcNow.v))}。`,
        )}
      </p>
    </div>
  );
}

/** Average error over seeded runs for several step sizes of each method. */
export function TdTable() {
  const { t } = useT();
  const name = useMethodName();
  const { rows, curves } = useMemo(() => predictionTable(), []);
  const data = curves[0].map((_, e) => ({ episode: e, ...Object.fromEntries(CHARTED.map((i) => [`s${i}`, curves[i][e]])) }));
  const colours = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];
  const bestTd = rows.filter((r) => r.method === "td").reduce((a, b) => (b.at100 < a.at100 ? b : a));
  const bestMc = rows.filter((r) => r.method === "mc").reduce((a, b) => (b.at100 < a.at100 ? b : a));
  return (
    <div className="space-y-3" data-td-table={rows.map((r) => `${r.method}${r.alpha}:${f3(r.at10)}/${f3(r.at100)}/${r.bestAt}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("method", "方法")}</th>
              <th className="pr-3 font-normal">{t("after 10", "10 回合后")}</th>
              <th className="pr-3 font-normal">{t("after 100", "100 回合后")}</th>
              <th className="font-normal">{t("lowest (episode)", "最低（回合）")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.method}${r.alpha}`} className="border-t border-line">
                <td className="pr-3">{name(r.method, r.alpha)}</td>
                <td className="pr-3">{f3(r.at10)}</td>
                <td className="pr-3">{f3(r.at100)}</td>
                <td>
                  {f3(r.best)} ({r.bestAt})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(`RMS error of the five state values against the true values, averaged over ${PRED_SEEDS} seeded runs that share their episodes; it starts at ${f3(curves[0][0])}`, `五个状态价值相对真值的均方根误差，对 ${PRED_SEEDS} 次共享回合的带种子运行取平均；初始为 ${f3(curves[0][0])}`)}
      </p>
      <figure className="space-y-1" data-td-chart={CHARTED.map((i) => f3(curves[i][PRED_EPISODES])).join(",")}>
        <figcaption className="font-mono text-[11px] text-muted">{t("average RMS error after each episode", "每个回合后的平均均方根误差")}</figcaption>
        <div className="h-56 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Prediction error over episodes", "预测误差随回合变化")} desc={t(`RMS error of the value estimates after each of ${PRED_EPISODES} episodes, averaged over ${PRED_SEEDS} seeded runs, for TD(0) with α = 0.05 and 0.15 and Monte Carlo with α = 0.02 and 0.04.` + CHART_KEYS.en, `${PRED_EPISODES} 个回合中每个回合后价值估计的均方根误差，对 ${PRED_SEEDS} 次带种子运行取平均：TD(0) 取 α = 0.05 与 0.15，蒙特卡洛取 α = 0.02 与 0.04。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="episode" type="number" domain={[0, PRED_EPISODES]} ticks={[0, 25, 50, 75, 100]} stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 0.25]} ticks={[0, 0.05, 0.1, 0.15, 0.2, 0.25]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              {CHARTED.map((i, k) => (
                <Line key={i} type="linear" dataKey={`s${i}`} name={name(rows[i].method, rows[i].alpha)} stroke={colours[k]} strokeWidth={2} dot={false} strokeDasharray={rows[i].method === "mc" ? "5 3" : undefined} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm">
        {t(
          `On this task TD(0) is ahead at every step size tried: after 100 episodes the best TD(0) setting (α = ${bestTd.alpha}) is at ${f3(bestTd.at100)} against ${f3(bestMc.at100)} for the best Monte Carlo setting (α = ${bestMc.alpha}). A larger α learns faster at first but then keeps jumping around the true values, because each update chases one noisy sample; the TD(0) curves with larger α even rise again slightly after their lowest point. Monte Carlo's targets are unbiased but have high variance, since a whole episode's randomness lands in G; TD's targets depend on its own current estimates (bootstrapping), which is biased early on but much less noisy. That TD wins here is an empirical result for this chain and these step sizes, not a theorem; with function approximation or other tasks the comparison can go the other way.`,
          `在这个任务上，TD(0) 在所试的每个步长下都领先：100 个回合后，最好的 TD(0) 设置（α = ${bestTd.alpha}）为 ${f3(bestTd.at100)}，而最好的蒙特卡洛设置（α = ${bestMc.alpha}）为 ${f3(bestMc.at100)}。较大的 α 起初学得更快，但之后会一直在真值附近跳动，因为每次更新都追逐一个带噪声的样本；α 较大的 TD(0) 曲线在最低点之后甚至略有回升。蒙特卡洛的目标是无偏的，但方差大，因为整个回合的随机性都落在 G 上；TD 的目标依赖它自己的当前估计（自举，bootstrapping），早期有偏，但噪声小得多。TD 在这里胜出是这条链和这些步长下的经验结果，不是定理；在函数逼近或其他任务中，比较结果可能相反。`,
        )}
      </p>
    </div>
  );
}

/** Temporal-difference against Monte Carlo prediction on a random walk. */
export function TdPrediction() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const td10 = useMemo(() => errorCurve("td", 0.1)[10], []);
  const mc10 = useMemo(() => errorCurve("mc", 0.1)[10], []);
  const ans = Math.abs(td10 - mc10) < 0.01 ? 2 : td10 < mc10 ? 0 : 1;
  return (
    <div className="space-y-3" data-td-lab>
      <h3 className="font-medium">{t("Learning values from experience: TD(0) against Monte Carlo", "从经验中学习价值：TD(0) 对比蒙特卡洛（Monte Carlo）")}</h3>
      <p className="text-sm">
        {t(
          `Policy evaluation without a model. A random walk over states A to E starts at C and steps left or right with probability ½ each; leaving on the right gives reward 1, leaving on the left gives 0, and there is no discounting, so the true value of each state is the probability of leaving on the right: ${TRUE.map((v, i) => `${WALK_NAMES[i]} ${f3(v)}`).join(", ")}. Value iteration would compute these from the transition probabilities; here the learner only sees episodes. Monte Carlo waits for the episode's return G and moves V(s) a step α toward it; TD(0) updates after every step, toward r + V(s'), the reward plus its current estimate of the next state (bootstrapping).`,
          `没有模型的策略评估。在状态 A 到 E 上的随机游走从 C 出发，每步以 ½ 的概率向左或向右；从右边离开得回报 1，从左边离开得 0，且不打折，所以每个状态的真值就是从右边离开的概率：${TRUE.map((v, i) => `${WALK_NAMES[i]} ${f3(v)}`).join("，")}。价值迭代会根据转移概率算出这些值；这里学习者只看到回合。蒙特卡洛等到回合的回报 G，再把 V(s) 朝它移动步长 α；TD(0) 每一步之后就更新，目标是 r + V(s')，即回报加上它对下一状态的当前估计（自举，bootstrapping）。`,
        )}
      </p>
      <TdExplorer />
      <Predict
        question={{
          en: `Both methods use α = 0.1 and see the same episodes, averaged over ${PRED_SEEDS} seeded runs. After 10 episodes, which has the lower RMS error?`,
          zh: `两种方法都用 α = 0.1，看到相同的回合，对 ${PRED_SEEDS} 次带种子运行取平均。10 个回合后，哪个的均方根误差更低？`,
        }}
        options={[
          { en: "TD(0)", zh: "TD(0)" },
          { en: "Monte Carlo: it learns from real outcomes, not guesses", zh: "蒙特卡洛：它从真实结果而不是猜测中学习" },
          { en: "About the same", zh: "差不多" },
        ]}
        answer={ans}
        explanation={{
          en: `TD(0): ${f3(td10)} against ${f3(mc10)} for Monte Carlo (from ${f3(errorCurve("td", 0.1)[0])} at the start). Monte Carlo's targets are the true returns, but each is a single 0 or 1 that carries all the randomness of the walk; TD's targets lean on the neighbouring estimates, which average over many earlier episodes. The table below tries other step sizes.`,
          zh: `TD(0)：${f3(td10)}，蒙特卡洛为 ${f3(mc10)}（初始为 ${f3(errorCurve("td", 0.1)[0])}）。蒙特卡洛的目标是真实回报，但每个回报只是一个 0 或 1，承载了整个游走的随机性；TD 的目标依赖相邻状态的估计，而这些估计是对之前许多回合的平均。下表尝试了其他步长。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <TdTable />}
    </div>
  );
}
