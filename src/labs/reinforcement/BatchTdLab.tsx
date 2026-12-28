"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { BATCH_AT, BATCH_EPISODES, BATCH_METHODS, BATCH_SEEDS, batchMc, batchTable, batchTdSweeps, certaintyEquivalence, countModel, EPISODE_PRESETS, parseEpisodes, walkEpisodes, type BatchMethod } from "@/lib/algorithms/batchTd";
import { rms, trueValues, WALK_NAMES, WALK_STATES, type Transition } from "@/lib/algorithms/tdPrediction";

const f3 = (x: number) => x.toFixed(3);
const TRUE = trueValues();

/** batchTable() rounded to 3 decimals: mean RMS after BATCH_AT episodes, and seeds where the method beats batch TD after 100; recomputed by a unit test. */
export const BATCH_TD_RECORDED: { method: BatchMethod; at: number[]; beatsTd: number }[] = [
  { method: "td", at: [0.409, 0.175, 0.117, 0.072, 0.053, 0.037], beatsTd: 0 },
  { method: "mcEvery", at: [0.409, 0.245, 0.17, 0.112, 0.079, 0.057], beatsTd: 23 },
  { method: "mcFirst", at: [0.409, 0.216, 0.147, 0.09, 0.064, 0.046], beatsTd: 25 },
];

function useBatchName() {
  const { t } = useT();
  return (m: BatchMethod) =>
    m === "td" ? t("batch TD(0)", "批量 TD(0)（batch TD）") : m === "mcEvery" ? t("batch Monte Carlo, every visit", "批量蒙特卡洛，每次访问（every-visit MC）") : t("batch Monte Carlo, first visit", "批量蒙特卡洛，首次访问（first-visit MC）");
}

type Source = string;

/** Pick or type a set of episodes and see the three fixed points, the counted model behind TD, and the sweeps. */
export function BatchExplorer({ initialSource = "two", initialCount = 10 }: { initialSource?: Source; initialCount?: number }) {
  const { t } = useT();
  const [source, setSource] = useState<Source>(initialSource);
  const [text, setText] = useState(EPISODE_PRESETS.find((p) => p.key === initialSource)?.text ?? EPISODE_PRESETS[0].text);
  const [seed, setSeed] = useState(1);
  const [count, setCount] = useState(initialCount);
  const walk = source === "walk";
  const data = useMemo(() => {
    if (walk) return { names: WALK_NAMES, episodes: walkEpisodes(seed, count) as Transition[][] };
    return parseEpisodes(text);
  }, [walk, seed, count, text]);
  const ok = !("error" in data);
  const names = ok ? data.names : [];
  const n = names.length;
  const calc = useMemo(() => {
    if ("error" in data) return null;
    const m = data.names.length;
    const model = countModel(data.episodes, m);
    const maxVisits = Math.max(...model.visits);
    const alpha = 0.5 / maxVisits;
    return { episodes: data.episodes, model, maxVisits, td: certaintyEquivalence(data.episodes, m), every: batchMc(data.episodes, m, false), first: batchMc(data.episodes, m, true), sweeps: batchTdSweeps(data.episodes, m, alpha) };
  }, [data]);
  const episodes = calc?.episodes ?? [];
  const model = calc?.model ?? null;
  const maxVisits = calc?.maxVisits ?? 1;
  const td = calc?.td ?? [];
  const every = calc?.every ?? [];
  const first = calc?.first ?? [];
  const sweeps = calc?.sweeps ?? { v: [], sweeps: 0 };
  const errText = (e: string, line: number) =>
    e === "odd"
      ? t(`line ${line}: each state needs a reward after it`, `第 ${line} 行：每个状态后面都要有一个回报`)
      : e === "state"
        ? t(`line ${line}: a state name must start with a letter`, `第 ${line} 行：状态名必须以字母开头`)
        : e === "reward"
          ? t(`line ${line}: a reward must be a number`, `第 ${line} 行：回报必须是数字`)
          : e === "many"
            ? t("at most 8 states", "最多 8 个状态")
            : t("no episodes", "没有回合");
  const end = (s: number) => (walk ? (s === 0 ? t("left end", "左端") : t("right end", "右端")) : t("end", "结束"));
  const differs = ok && names.some((_, s) => Math.abs(td[s] - every[s]) > 1e-9 || Math.abs(td[s] - first[s]) > 1e-9);
  return (
    <div className="space-y-2 border border-line p-3" data-batch={ok ? `${source}|${walk ? `${seed}/${count}` : episodes.length}|${td.map(f3).join(",")}|${every.map(f3).join(",")}|${first.map(f3).join(",")}|${sweeps.sweeps}` : "error"}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("episodes", "回合")}</span>
          <select
            className={selectClass}
            value={source}
            onChange={(e) => {
              const v = e.target.value;
              setSource(v);
              const p = EPISODE_PRESETS.find((q) => q.key === v);
              if (p) setText(p.text);
            }}
          >
            {EPISODE_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {t(p.en, p.zh)}
              </option>
            ))}
            <option value="custom">{t("typed in", "自己输入")}</option>
            <option value="walk">{t("random walk A to E", "随机游走 A 到 E")}</option>
          </select>
        </label>
        {walk && (
          <>
            <div className="w-28">
              <Slider label={t("seed", "种子")} value={seed} min={1} max={20} onChange={setSeed} />
            </div>
            <div className="w-40">
              <Slider label={t("episodes seen", "已见回合数")} value={count} min={1} max={BATCH_EPISODES} onChange={setCount} />
            </div>
          </>
        )}
      </div>
      {!walk && (
        <>
          <textarea
            aria-label={t("episodes, one per line", "回合，每行一个")}
            className="h-28 w-full border border-line bg-surface p-2 font-mono text-xs"
            wrap="off"
            value={text}
            onChange={(e) => (setText(e.target.value), setSource("custom"))}
          />
          <p className="font-mono text-[11px] text-muted">{t("one episode per line: a state, the reward received on leaving it, the next state, its reward, … until the episode ends; no discounting", "每行一个回合：一个状态、离开它时得到的回报、下一个状态、它的回报……直到回合结束；不打折")}</p>
        </>
      )}
      {!ok && <p className="font-mono text-xs text-err">{t("Cannot read the episodes: ", "无法读取回合：")}{errText(data.error, data.line)}</p>}
      {ok && model && (
        <>
          {walk && (
            <p className="font-mono text-[11px] text-muted">
              {episodes.slice(0, 3).map((ep, k) => (
                <span key={k} className="block">
                  {t(`episode ${k + 1}`, `第 ${k + 1} 回合`)}: {ep.map((x) => WALK_NAMES[x.s]).join(" → ")} → {end(ep[ep.length - 1].r === 1 ? 1 : 0)} ({t("reward", "回报")} {ep[ep.length - 1].r})
                </span>
              ))}
              {episodes.length > 3 && <span className="block">{t(`… and ${episodes.length - 3} more`, `……还有 ${episodes.length - 3} 个`)}</span>}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="font-mono text-xs">
              <thead>
                <tr className="text-left align-bottom text-muted">
                  <th className="pr-3 font-normal">{t("state", "状态")}</th>
                  <th className="pr-3 font-normal">{t("visits", "访问次数")}</th>
                  <th className="pr-3 font-normal">{t("batch TD", "批量 TD")}</th>
                  <th className="pr-3 font-normal">{t("MC every visit", "MC 每次访问")}</th>
                  <th className="pr-3 font-normal">{t("MC first visit", "MC 首次访问")}</th>
                  {walk && <th className="font-normal">{t("true", "真值")}</th>}
                </tr>
              </thead>
              <tbody>
                {names.map((name, s) => (
                  <tr key={name} className="border-t border-line">
                    <td className="pr-3">{name}</td>
                    <td className="pr-3">{model.visits[s]}</td>
                    <td className="pr-3">{model.visits[s] ? f3(td[s]) : <span className="text-muted">{f3(td[s])}</span>}</td>
                    <td className={`pr-3 ${Math.abs(every[s] - td[s]) > 1e-9 ? "text-warn" : ""}`}>{f3(every[s])}</td>
                    <td className={`pr-3 ${Math.abs(first[s] - td[s]) > 1e-9 ? "text-warn" : ""}`}>{f3(first[s])}</td>
                    {walk && <td>{f3(TRUE[s])}</td>}
                  </tr>
                ))}
                {walk && (
                  <tr className="border-t border-line text-muted">
                    <td className="pr-3">{t("RMS error", "均方根误差")}</td>
                    <td className="pr-3" />
                    <td className="pr-3">{f3(rms(td))}</td>
                    <td className="pr-3">{f3(rms(every))}</td>
                    <td className="pr-3">{f3(rms(first))}</td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="font-mono text-[11px]">
            <div className="text-muted">{t("the model batch TD settles on: counted transitions and mean rewards", "批量 TD 收敛到的模型：数出的转移和平均回报")}</div>
            <ul>
              {names.map((name, s) =>
                model.visits[s] ? (
                  <li key={name}>
                    {name}: {model.next[s].map((c, to) => (c ? `${to === n ? end(s) : names[to]} ${c}/${model.visits[s]}` : null)).filter(Boolean).join(", ")}; r̂ = {f3(model.meanReward[s])} → V({name}) = {f3(td[s])}
                  </li>
                ) : null,
              )}
            </ul>
          </div>
          <p className="text-sm">
            {t(
              `Replaying all ${episodes.length} episode${episodes.length === 1 ? "" : "s"} with α = 0.5 / ${maxVisits} (the most visits of any state), batch TD(0) stops moving after ${sweeps.sweeps} sweep${sweeps.sweeps === 1 ? "" : "s"}, at the values in its column, which are exactly the values of the counted model above. ${differs ? "The amber cells are where Monte Carlo settles elsewhere: it averages the returns that actually followed each state and ignores what is known about the states that came next." : "Here all three agree."}`,
              `用 α = 0.5 / ${maxVisits}（任一状态的最多访问次数）重放全部 ${episodes.length} 个回合，批量 TD(0) 在 ${sweeps.sweeps} 轮扫描后不再变化，停在它那一列的值上，正好是上面数出的模型的价值。${differs ? "琥珀色的格子是蒙特卡洛停在别处的地方：它对每个状态之后实际得到的回报取平均，而不利用关于后续状态的已知信息。" : "这里三者一致。"}`,
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** Error of the three batch methods on the random walk, averaged over seeds. */
export function BatchTable() {
  const { t } = useT();
  const name = useBatchName();
  const { curves } = useMemo(() => batchTable(), []);
  const data = curves[0].map((_, e) => ({ episode: e, ...Object.fromEntries(BATCH_METHODS.map((m, k) => [m, Math.round(curves[k][e] * 10000) / 10000])) }));
  const colours = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
  const [td, ev, fi] = BATCH_TD_RECORDED;
  return (
    <div className="space-y-3" data-batch-table={BATCH_TD_RECORDED.map((r) => `${r.method}:${r.at.map(f3).join("/")}:${r.beatsTd}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("method", "方法")}</th>
              {BATCH_AT.map((e) => (
                <th key={e} className="pr-3 font-normal">
                  {t(`after ${e}`, `${e} 回合后`)}
                </th>
              ))}
              <th className="font-normal">{t(`runs beating batch TD after ${BATCH_EPISODES}`, `${BATCH_EPISODES} 回合后胜过批量 TD 的运行数`)}</th>
            </tr>
          </thead>
          <tbody>
            {BATCH_TD_RECORDED.map((r) => (
              <tr key={r.method} className="border-t border-line">
                <td className="pr-3">{name(r.method)}</td>
                {r.at.map((x, k) => (
                  <td key={k} className="pr-3">
                    {f3(x)}
                  </td>
                ))}
                <td>{r.method === "td" ? "—" : `${r.beatsTd} / ${BATCH_SEEDS}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(`RMS error of the five random-walk values against the true values, averaged over ${BATCH_SEEDS} seeded runs that share their episodes; states not yet visited keep 0.5. The error is ${f3(curves[0][0])} before any episode and rises after the first, because every method then gives each visited state that one episode's outcome, 0 or 1`, `随机游走五个价值相对真值的均方根误差，对 ${BATCH_SEEDS} 次共享回合的带种子运行取平均；尚未访问的状态保持 0.5。误差在任何回合之前为 ${f3(curves[0][0])}，第一个回合后上升，因为每种方法都把那一个回合的结果（0 或 1）给了每个访问过的状态`)}
      </p>
      <figure className="space-y-1" data-batch-chart={curves.map((c) => f3(c[BATCH_EPISODES])).join(",")}>
        <figcaption className="font-mono text-[11px] text-muted">{t("average RMS error after each number of episodes, every method replaying all of them", "每个回合数之后的平均均方根误差，每种方法都重放全部回合")}</figcaption>
        <div className="h-56 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Batch prediction error over episodes", "批量预测误差随回合变化")} desc={t(`RMS error of batch TD(0), batch every-visit Monte Carlo and batch first-visit Monte Carlo after each of ${BATCH_EPISODES} episodes, averaged over ${BATCH_SEEDS} seeded runs.` + CHART_KEYS.en, `批量 TD(0)、批量每次访问蒙特卡洛和批量首次访问蒙特卡洛在 ${BATCH_EPISODES} 个回合中每个回合后的均方根误差，对 ${BATCH_SEEDS} 次带种子运行取平均。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="episode" type="number" domain={[0, BATCH_EPISODES]} ticks={[0, 25, 50, 75, 100]} stroke="var(--muted)" fontSize={11} label={{ value: t("episodes seen", "已见回合数"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 0.45]} ticks={[0, 0.1, 0.2, 0.3, 0.4]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              {BATCH_METHODS.map((m, k) => (
                <Line key={m} type="linear" dataKey={m} name={name(m)} stroke={colours[k]} strokeWidth={2} dot={false} strokeDasharray={m === "td" ? undefined : "5 3"} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm">
        {t(
          `Batch TD(0) has the lowest average error after every number of episodes from 1 to 100: after 100 episodes its error is ${f3(td.at[5])}, against ${f3(fi.at[5])} for first-visit and ${f3(ev.at[5])} for every-visit Monte Carlo. All three see exactly the same data and all three replay it to convergence, so the gap is not about step sizes or learning speed; it is about what each method converges to. Monte Carlo finds the values that best fit the returns observed after each state. TD(0) finds the values of the Markov model estimated from the transitions, which pools what was learned about a state from every episode that passed through it. When the process really is Markov in these states, as this walk is, that pooling helps. It is not a guarantee for every run: Monte Carlo still ends closer in ${fi.beatsTd} (first visit) and ${ev.beatsTd} (every visit) of the ${BATCH_SEEDS} runs. First visit also beats every visit at every point. A likely reason, not tested here: a long episode that wanders back and forth gives every-visit Monte Carlo many copies of the same return, so one long walk counts as much as several short ones.`,
          `从 1 到 100 的每个回合数之后，批量 TD(0) 的平均误差都最低：100 个回合后，它的误差为 ${f3(td.at[5])}，首次访问蒙特卡洛为 ${f3(fi.at[5])}，每次访问蒙特卡洛为 ${f3(ev.at[5])}。三者看到完全相同的数据，都重放到收敛，所以差距与步长或学习速度无关，而在于每种方法收敛到什么。蒙特卡洛找到最贴合每个状态之后观察到的回报的价值。TD(0) 找到由转移估计出的马尔可夫模型的价值，它汇总了经过某个状态的每个回合所提供的信息。当过程在这些状态上确实是马尔可夫的（这个游走就是），这种汇总有帮助。但这不是对每次运行的保证：在 ${BATCH_SEEDS} 次运行中，蒙特卡洛仍有 ${fi.beatsTd} 次（首次访问）和 ${ev.beatsTd} 次（每次访问）更接近。首次访问也在每个点都胜过每次访问。一个可能的原因（这里没有检验）：一个来回游荡的长回合会给每次访问蒙特卡洛许多份相同的回报，于是一次长游走的分量抵得上几次短游走。`,
        )}
      </p>
    </div>
  );
}

/** Batch TD against batch Monte Carlo: what each converges to when it replays all the data. */
export function BatchTdLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const [td, ev, fi] = BATCH_TD_RECORDED;
  const best = BATCH_TD_RECORDED.reduce((a, b) => (b.at[5] < a.at[5] ? b : a)).method;
  return (
    <div className="space-y-3" data-batch-lab>
      <h3 className="font-medium">{t("Replaying all the data: batch TD against batch Monte Carlo", "重放全部数据：批量 TD 对比批量蒙特卡洛（batch TD vs batch Monte Carlo）")}</h3>
      <p className="text-sm">
        {t(
          "With a fixed step size, the comparison above mixes two things: how fast each method learns and where it is heading. Batch updating removes the first. After each new episode, the learner keeps every episode seen so far and replays all of them, adding up the updates over the whole batch before changing any value, with a small step size, until nothing changes. The answer then no longer depends on α. Batch Monte Carlo settles on the average return observed after each state (over every visit, or over the first visit in each episode); batch TD(0) settles on the values that satisfy V(s) = average over the observed transitions out of s of r + V(s'), which are the values of the maximum-likelihood Markov model counted from the data (the certainty-equivalence estimate).",
          "在固定步长下，上面的比较混合了两件事：每种方法学得多快，以及它朝哪里去。批量更新（batch updating）去掉前者。每来一个新回合，学习者保留目前见过的所有回合，把它们全部重放，先把整批的更新加起来再改变任何价值，步长很小，直到不再变化。这样答案就不再依赖 α。批量蒙特卡洛停在每个状态之后观察到的平均回报上（对每次访问取平均，或只对每个回合的首次访问取平均）；批量 TD(0) 停在满足 V(s) = 从 s 出发的观察到的转移上 r + V(s') 的平均 的价值上，也就是从数据数出的最大似然马尔可夫模型的价值（确定性等价估计，certainty equivalence）。",
        )}
      </p>
      <BatchExplorer />
      <Predict
        question={{
          en: `On the random walk, each method replays all its episodes to convergence after every new one. Over ${BATCH_SEEDS} seeded runs of ${BATCH_EPISODES} episodes, which ends with the lowest average error?`,
          zh: `在随机游走上，每来一个新回合，每种方法都把全部回合重放到收敛。在 ${BATCH_SEEDS} 次各 ${BATCH_EPISODES} 个回合的带种子运行中，哪个的平均误差最低？`,
        }}
        options={[
          { en: "Batch TD(0)", zh: "批量 TD(0)" },
          { en: "Batch Monte Carlo: with all the data replayed, averaging real returns cannot be beaten", zh: "批量蒙特卡洛：全部数据都重放后，对真实回报取平均无法被超越" },
          { en: "They tie: with all the data replayed, the step size no longer matters", zh: "打平：全部数据都重放后，步长不再重要" },
        ]}
        answer={best === "td" ? 0 : 1}
        explanation={{
          en: `Batch TD(0): ${f3(td.at[5])}, against ${f3(fi.at[5])} for first-visit and ${f3(ev.at[5])} for every-visit Monte Carlo. Replaying the data does remove the step size, but the methods still converge to different answers: Monte Carlo to the average returns, TD to the value of the model estimated from the transitions. The table shows the whole curve and how often Monte Carlo still wins a single run.`,
          zh: `批量 TD(0)：${f3(td.at[5])}，首次访问蒙特卡洛为 ${f3(fi.at[5])}，每次访问蒙特卡洛为 ${f3(ev.at[5])}。重放数据确实去掉了步长的影响，但两种方法仍收敛到不同的答案：蒙特卡洛收敛到平均回报，TD 收敛到由转移估计出的模型的价值。下表给出整条曲线，以及蒙特卡洛仍在单次运行中胜出的频率。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BatchTable />}
    </div>
  );
}
