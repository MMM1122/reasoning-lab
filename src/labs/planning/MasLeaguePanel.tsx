"use client";
import { useEffect, useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import type { MasLeagueAxis, MasLeagueRow, MasLeagueSummary, MasLeagueVariant, MergeStrategy, ShrinkStrategy, StepVariant } from "@/lib/algorithms/mas";
import type { LeagueInstanceConfig } from "@/lib/algorithms/league";
import type { MasBoundRow, MasVoteResult, MasVoteRow, MasVoteSizeRow } from "@/lib/algorithms/mas";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { round, toCSV } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";

const BASE: LeagueInstanceConfig = { domain: "road", blocks: 5, balls: 4, locations: 6, trucks: 1, packages: 2 };
const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);
type Domain = LeagueInstanceConfig["domain"];
/** the voted plan on held-out instances, against goal-distance shrinking */
type VoteOutcome = "fewer" | "same" | "more";
/** the number of voting instances with the fewest held-out expansions (the smallest when several tie), or "tie" when all three agree */
type SizeOutcome = "1" | "3" | "5" | "tie";
type BoundsOutcome = "gains" | "safe" | "hurts";
type Result = { rows: MasLeagueRow[]; summary: MasLeagueSummary[]; common: number; domain: Domain; bound: number; axis: MasLeagueAxis };

/** Every merge strategy on ten seeded random instances: what the building costs against what A* saves. */
export function MasLeaguePanel({ names }: { names: Record<MergeStrategy, string> }) {
  const { t } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [domain, setDomain] = useState<Domain>("road");
  const [bound, setBound] = useState(64);
  const [axis, setAxis] = useState<MasLeagueAxis>("merge");
  // the findings record links to the shrink-plan blocks, which live on the step axis: open it when one is asked for
  useEffect(() => {
    const open = (e: Event) => {
      const block = (e as CustomEvent<string>).detail;
      if (block.startsWith("data-mas-vote") || block === "data-mas-bounds") setAxis("step");
    };
    window.addEventListener("findings-go", open);
    return () => window.removeEventListener("findings-go", open);
  }, []);
  const [vote, setVote] = useState<(MasVoteResult & { domain: Domain; bound: number; prediction: VoteOutcome }) | null>(null);
  const [votePrediction, setVotePrediction] = useState<VoteOutcome | "">("");
  const [sizes, setSizes] = useState<{ rows: MasVoteSizeRow[]; domain: Domain; bound: number; prediction: SizeOutcome } | null>(null);
  const [sizePrediction, setSizePrediction] = useState<SizeOutcome | "">("");
  const [boundsRes, setBoundsRes] = useState<{ rows: MasBoundRow[]; domain: Domain; prediction: BoundsOutcome } | null>(null);
  const [boundsPrediction, setBoundsPrediction] = useState<BoundsOutcome | "">("");
  const shrinkName: Record<ShrinkStrategy, string> = {
    h: t("goal distance, then bisimulation (default)", "目标距离，再双模拟（默认）"),
    bisim: t("bisimulation alone", "仅双模拟"),
    random: t("random groups (seeded)", "随机分组（带种子）"),
  };
  const stepName: Record<StepVariant, string> = {
    "h-labels": t("goal distance + labels reduced at every step", "目标距离 + 每步约简标签"),
    "step-10": t("per-step choice, bisimulation when ≤ 10% forced", "逐步选择，被迫合并 ≤ 10% 时用双模拟"),
    "step-25": t("per-step choice, bisimulation when ≤ 25% forced", "逐步选择，被迫合并 ≤ 25% 时用双模拟"),
    "step-spread": t("per-step choice, bisimulation when N < distinct h values", "逐步选择，N 小于不同 h 值个数时用双模拟"),
    "step-check": t("per-step choice, shrink both ways and keep the higher sampled h", "逐步选择，两种收缩都试，保留采样 h 更高者"),
    "step-check2": t("per-step choice, build both products and keep the higher sampled h", "逐步选择，两个乘积都构建，保留采样 h 更高者"),
    "step-check-plan": t("one-step check, states along a cheapest plan", "一步检查，最便宜计划沿途的状态"),
    "step-search-4": t("first 4 shrinks searched (16 abstractions), best sampled h", "前 4 次收缩全搜索（16 个抽象），取采样 h 最高者"),
    "step-search-4-astar": t("first 4 shrinks searched, fewest A* expansions on 5 sampled sub-problems", "前 4 次收缩全搜索，取 5 个采样子问题上 A* 扩展最少者"),
    "step-search-4-astar-2": t("the same, 2 sub-problems capped at 500", "同上，2 个子问题、上限 500"),
    "step-search-4-shared": t("the A*-scored choice from the first instance, reused", "第一个实例上按 A* 打分的选择，重复使用"),
  };
  const variantName = (v: MasLeagueVariant) => (v in stepName ? stepName[v as StepVariant] : v in shrinkName ? shrinkName[v as ShrinkStrategy] : names[v as MergeStrategy]);
  const [stepPrediction, setStepPrediction] = useState<"" | "same" | "fewer" | "more">("");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = jobs.busy === "masleague";
  const domainName: Record<Domain, string> = {
    blocks: t("random towers, 5 blocks", "随机积木塔，5 块"),
    gripper: t("two-handed robot, 4 balls", "双手机器人，4 个球"),
    road: t("road delivery, 6 places, 2 packages", "道路配送，6 个地点、2 个包裹"),
  };
  const run = () => {
    setError(null);
    const d = domain,
      b = bound,
      ax = axis;
    jobs.run({ kind: "masleague", cfg: { ...BASE, domain: d }, seeds: SEEDS, bound: b, axis: ax }).then(
      (r) => r.kind === "masleague" && setRes({ rows: r.rows, summary: r.summary, common: r.common, domain: d, bound: b, axis: ax }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const shown = res && res.domain === domain && res.bound === bound && res.axis === axis ? res : null;
  const runVote = () => {
    if (votePrediction === "") return;
    setError(null);
    const d = domain,
      b = bound,
      pred = votePrediction;
    jobs.run({ kind: "masvote", cfg: { ...BASE, domain: d }, bound: b }).then(
      (r) => r.kind === "masvote" && setVote({ plans: r.plans, vote: r.vote, trainScoring: r.trainScoring, heldOut: r.heldOut, larger: r.larger, domain: d, bound: b, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const voteShown = vote && vote.domain === domain && vote.bound === bound ? vote : null;
  const runSizes = () => {
    if (sizePrediction === "") return;
    setError(null);
    const d = domain,
      b = bound,
      pred = sizePrediction;
    jobs.run({ kind: "masvotesize", cfg: { ...BASE, domain: d }, bound: b }).then(
      (r) => r.kind === "masvotesize" && setSizes({ rows: r.rows, domain: d, bound: b, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const sizesShown = sizes && sizes.domain === domain && sizes.bound === bound ? sizes : null;
  const runBounds = () => {
    if (boundsPrediction === "") return;
    setError(null);
    const d = domain,
      pred = boundsPrediction;
    jobs.run({ kind: "masbounds", cfg: { ...BASE, domain: d } }).then(
      (r) => r.kind === "masbounds" && setBoundsRes({ rows: r.rows, domain: d, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const boundsShown = boundsRes && boundsRes.domain === domain ? boundsRes : null;
  const fewest = shown ? Math.min(...shown.summary.map((s) => s.meanExpanded ?? Infinity)) : null;
  const bisimShare = (v: MasLeagueVariant) => {
    const mine = shown!.rows.filter((r) => r.variant === v && r.rule !== "fixed");
    if (!mine.length) return "—";
    return `${mine.reduce((a, r) => a + r.bisimShrinks, 0)} / ${mine.reduce((a, r) => a + r.shrinks, 0)}`;
  };
  const stepOutcome = (() => {
    if (!shown || shown.axis !== "step") return null;
    const a = shown.summary.find((x) => x.variant === "h-labels")?.meanExpanded,
      b = shown.summary.find((x) => x.variant === "step-10")?.meanExpanded;
    if (a == null || b == null) return null;
    return Math.abs(a - b) < 0.05 ? "same" : b > a ? "more" : "fewer";
  })();
  return (
    <div className="space-y-2 border-t border-line pt-3" data-mas-league>
      <p className="max-w-3xl text-xs text-muted">
        {t(
          "One problem can flatter a strategy. Here every strategy builds its abstraction on the same ten seeded random instances, and A* then uses it. “Abstract states built” adds up every product the strategy formed, real merges and trial merges alike: a deterministic measure of what the building costs. Compare it with the expansions it saves.",
          "一个问题可能偏袒某种策略。这里每种策略都在同样的十个带种子的随机实例上构建抽象，然后由 A* 使用。“构建的抽象状态”把策略形成的每个乘积都加起来，真实合并和试合并都算：这是构建代价的确定性度量。把它和节省下来的扩展数比较。",
        )}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Instances", "实例")}
          <select className={selectClass} value={domain} onChange={(e) => setDomain(e.target.value as Domain)} aria-label={t("Merge league domain", "合并联赛领域")}>
            {(["road", "gripper", "blocks"] as Domain[]).map((d) => (
              <option key={d} value={d}>
                {domainName[d]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Compare", "比较")}
          <select className={`${selectClass} max-w-full`} value={axis} onChange={(e) => setAxis(e.target.value as MasLeagueAxis)} aria-label={t("Merge league axis", "合并联赛比较对象")}>
            <option value="merge">{t("merge strategies (goal-distance shrinking)", "合并策略（按目标距离收缩）")}</option>
            <option value="shrink">{t("shrink strategies (goal-first merging)", "收缩策略（目标优先合并）")}</option>
            <option value="step">{t("per-step choice of shrinking and label reduction", "逐步选择收缩与标签约简")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          N
          <select className={selectClass} value={bound} onChange={(e) => setBound(Number(e.target.value))} aria-label={t("Merge league bound", "合并联赛界限")}>
            {[4, 9, 64, 256].map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <button className={buttonClass} onClick={run} disabled={running || (axis === "step" && !stepPrediction)}>
          {running
            ? t("Running…", "运行中…")
            : axis === "merge"
              ? t("▶ 5 strategies on 10 random instances", "▶ 5 种策略、10 个随机实例")
              : axis === "shrink"
                ? t("▶ 3 shrink strategies on 10 random instances", "▶ 3 种收缩策略、10 个随机实例")
                : t("▶ 12 step rules on 10 random instances", "▶ 12 种逐步规则、10 个随机实例")}
        </button>
        {running && (
          <button className={buttonClass} onClick={jobs.cancel}>
            {t("■ Stop", "■ 停止")}
          </button>
        )}
      </div>
      {axis === "step" && (
        <div className="space-y-1 border border-line bg-surface/70 p-3 text-[12.5px]">
          <p className="text-xs text-muted">
            {t(
              "A per-step rule decides at each merge with a cheap test instead of one fixed setting. Shrinking: the share of a system's states the bound forces together, 1 − limit / size; when it is small, bisimulation should need few merges and keep h for later steps, so the rule picks it; otherwise it keeps goal distances. Labels: exact label reduction only makes later shrinking lose less, so the rule reduces labels only on steps that shrink. “Label work” counts the transitions read to compare labels across the other systems.",
              "逐步规则在每次合并时用一个廉价的测试来决定，而不是固定一种设置。收缩：界限迫使一个系统合并的状态比例 1 − limit / size；比例小时，双模拟应该只需少量合并并为后续步骤保留 h，所以规则选它；否则保留目标距离。标签：精确的标签约简只会让之后的收缩损失更少，所以规则只在需要收缩的步骤约简标签。“标签工作量”统计在其他系统间比较标签时读取的迁移数。",
            )}
          </p>
          <label className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("Reducing labels only on steps that shrink, A* will expand…", "只在收缩步骤约简标签时，A* 扩展的节点会……")}</span>
            <select className={selectClass} value={stepPrediction} onChange={(e) => setStepPrediction(e.target.value as typeof stepPrediction)} aria-label={t("Step rule prediction", "逐步规则预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="same">{t("the same as reducing at every step", "与每步都约简相同")}</option>
              <option value="more">{t("more than reducing at every step", "比每步都约简更多")}</option>
              <option value="fewer">{t("fewer than reducing at every step", "比每步都约简更少")}</option>
            </select>
          </label>
        </div>
      )}
      {running && jobs.progress && (
        <p className="font-mono text-[11px] text-muted" aria-live="polite">
          {t(`${jobs.progress.done} of ${jobs.progress.total} instances…`, `${jobs.progress.done} / ${jobs.progress.total} 个实例…`)}
        </p>
      )}
      {error && <p className="text-err">{error}</p>}
      {shown && (
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Merge strategies on random instances", "随机实例上的合并策略")}>
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-2 py-1 font-normal">{t("strategy", "策略")}</th>
                  <th className="px-2 py-1 font-normal">{t("solved", "解出")}</th>
                  <th className="px-2 py-1 font-normal">{t("mean A* expanded", "平均 A* 扩展")}</th>
                  <th className="px-2 py-1 font-normal">{t("mean h(start) / h*", "平均 h(start) / h*")}</th>
                  <th className="px-2 py-1 font-normal">{t("abstract states built", "构建的抽象状态")}</th>
                  {shown.axis === "step" && <th className="px-2 py-1 font-normal">{t("label work", "标签工作量")}</th>}
                  {shown.axis === "step" && <th className="px-2 py-1 font-normal">{t("bisimulation shrinks", "双模拟收缩")}</th>}
                  <th className="px-2 py-1 font-normal">{t("build ms", "构建 ms")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.summary.map((s) => (
                  <tr key={s.variant} className={`border-b border-line/40 ${s.meanExpanded === fewest ? "text-accent" : ""}`} data-mas-league-row={s.variant} data-expanded={s.meanExpanded === null ? "" : round(s.meanExpanded, 1)} data-built={Math.round(s.meanBuilt)}>
                    <td className="px-2 py-0.5">{variantName(s.variant)}</td>
                    <td className="px-2 py-0.5">
                      {s.solved} / {SEEDS.length}
                    </td>
                    <td className="px-2 py-0.5">{s.meanExpanded === null ? "—" : round(s.meanExpanded, 1)}</td>
                    <td className="px-2 py-0.5">{s.meanRatio === null ? "—" : round(s.meanRatio, 2)}</td>
                    <td className="px-2 py-0.5">{Math.round(s.meanBuilt).toLocaleString()}</td>
                    {shown.axis === "step" && (
                      <td className="px-2 py-0.5" data-label-work={Math.round(s.meanLabelWork)}>
                        {Math.round(s.meanLabelWork).toLocaleString()}
                      </td>
                    )}
                    {shown.axis === "step" && <td className="px-2 py-0.5">{bisimShare(s.variant)}</td>}
                    <td className="px-2 py-0.5 text-muted">{Math.round(s.meanBuildMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.axis === "step" && stepOutcome && (
            <p className={`max-w-3xl text-[12px] ${stepOutcome === stepPrediction ? "text-solution" : "text-warn"}`} data-mas-step-verdict={stepOutcome}>
              {t(
                `With the 10% rule, A* expanded ${stepOutcome === "same" ? "the same number of nodes as" : stepOutcome === "more" ? "more nodes than" : "fewer nodes than"} with labels reduced at every step${stepOutcome === stepPrediction ? " — as you predicted." : " — not what you predicted."} Label reduction is exact, and leaving it out of steps that keep every state changed no expansions on the instances we tried (road, robot and towers at N = 64 and 256); it only saved comparison work. That is an observation on these instances, not a theorem. The shrink half of the rule is weaker: whenever it does pick bisimulation (the 25% rule more often), the bound usually cuts the bisimulation short, and a cut-short bisimulation mixes near and far states. So expansions can rise. The cheap test predicts how many states must merge, not whether the merged states have similar goal distances.`,
                `使用 10% 规则时，A* 扩展的节点${stepOutcome === "same" ? "与" : stepOutcome === "more" ? "多于" : "少于"}每步都约简标签时${stepOutcome === "same" ? "相同" : ""}${stepOutcome === stepPrediction ? "——与你的预测一致。" : "——与你的预测不同。"}标签约简是精确的；在我们试过的实例上（道路、机器人和积木塔，N = 64 和 256），在保留全部状态的步骤上不做约简没有改变任何扩展数，只节省了比较工作。这是对这些实例的观察，不是定理。规则的收缩部分较弱：每当它选择双模拟（25% 规则更常如此），界限通常会把双模拟截断，而被截断的双模拟会把近和远的状态混在一起，所以扩展数可能上升。这个廉价测试预测的是必须合并多少状态，而不是被合并的状态目标距离是否相近。`,
              )}
            </p>
          )}
          {shown.axis === "step" && (() => {
            const sp = shown.summary.find((x) => x.variant === "step-spread"),
              hl = shown.summary.find((x) => x.variant === "h-labels");
            if (!sp || !hl || sp.meanExpanded === null || hl.meanExpanded === null) return null;
            return (
              <p className="max-w-3xl text-[11px] text-muted" data-mas-spread={bisimShare("step-spread")}>
                {t(
                  `The spread test asks a different question: can goal-distance shrinking keep every h value apart (distinct h values ≤ the limit)? If so it keeps goal distances, which then lose no h now; only when it cannot does it try bisimulation. Here it picked bisimulation on ${bisimShare("step-spread")} shrinks, with ${round(sp.meanExpanded, 1)} expansions against ${round(hl.meanExpanded, 1)}. At N = 64 and 256 the systems never have more distinct h values than the limit, so it never picks bisimulation and cannot lose; at N = 4 it does, which on the instances we tried helped the robot and the towers and hurt road delivery. The one-step check (sixth rule) shrinks both ways and keeps the version whose own h is higher on 40 sampled states; it costs one extra shrink and shortest-path pass per shrink (counted as trials: ${shown.rows.filter((r) => r.variant === "step-check").reduce((a, r) => a + r.trials, 0)} here). On our instances it repairs the spread rule's losses at N = 9 but not road delivery's at N = 4, where it makes the same choices: a factor that looks better on its own can still combine into a weaker heuristic.`,
                  `分布测试问的是另一个问题：按目标距离收缩能否让每个 h 值分开（不同 h 值个数 ≤ 限制）？能则保留目标距离，此时不损失当前的 h；只有不能时才尝试双模拟。这里它在 ${bisimShare("step-spread")} 次收缩中选择了双模拟，扩展 ${round(sp.meanExpanded, 1)}，对比 ${round(hl.meanExpanded, 1)}。在 N = 64 和 256 时，系统的不同 h 值从不超过限制，所以它从不选双模拟，也就不会更差；在 N = 4 时它会选，在我们试过的实例上这对机器人和积木塔有帮助，对道路配送有害。一步检查（第六条规则）两种方式都收缩，保留自身 h 在 40 个采样状态上更高的那一个；每次收缩多付出一次收缩和一次最短路计算（这里计为试验：${shown.rows.filter((r) => r.variant === "step-check").reduce((a, r) => a + r.trials, 0)} 次）。在我们的实例上，它在 N = 9 时修复了分布规则的损失，但在 N = 4 时没有修复道路配送的损失——那里它做出相同的选择：单独看更好的因子，合并后仍可能得到更弱的启发式。`,
                )}
              </p>
            );
          })()}
          {shown.axis === "step" && (() => {
            const c1 = shown.summary.find((x) => x.variant === "step-check"),
              c2 = shown.summary.find((x) => x.variant === "step-check2");
            if (!c1 || !c2 || c1.meanExpanded === null || c2.meanExpanded === null) return null;
            const r1 = shown.rows.filter((r) => r.variant === "step-check"),
              r2 = shown.rows.filter((r) => r.variant === "step-check2");
            const b1 = r1.reduce((a, r) => a + r.bisimShrinks, 0),
              b2 = r2.reduce((a, r) => a + r.bisimShrinks, 0);
            return (
              <p className="max-w-3xl text-[11px] text-muted" data-mas-check2={`${round(c2.meanExpanded, 1)}|${round(c2.meanBuilt, 1)}`}>
                {t(
                  `The two-step check (seventh rule) goes one step further than the one-step check: for each candidate shrink it builds the real product with the partner system and scores the sampled states there, so it sees what the merge does with the factor. That costs a second product per shrink: ${round(c2.meanBuilt, 1)} states built on average against ${round(c1.meanBuilt, 1)}. Here it picked bisimulation on ${b2} shrinks against ${b1} for the one-step check, with ${round(c2.meanExpanded, 1)} expansions against ${round(c1.meanExpanded, 1)}. On the instances we tried (road, robot, towers at N = 4, 9, 64) the two checks chose the same shrink everywhere except one robot step at N = 9, and road delivery at N = 4 stays at 95.0 against 86.6. So the road loss is not visible one merge ahead: the sampled states score the bisimulation factor higher in the next product too, and the damage shows up only later in the merge order. The eighth rule tests whether the samples are to blame.`,
                  `两步检查（第七条规则）比一步检查多走一步：对每种候选收缩，它都与搭档系统构建真实的乘积，在那里给采样状态打分，因此能看到合并对这个因子做了什么。代价是每次收缩多一个乘积：平均构建 ${round(c2.meanBuilt, 1)} 个状态，对比 ${round(c1.meanBuilt, 1)}。这里它在 ${b2} 次收缩中选择了双模拟（一步检查为 ${b1} 次），扩展 ${round(c2.meanExpanded, 1)}，对比 ${round(c1.meanExpanded, 1)}。在我们试过的实例上（道路、机器人、积木塔，N = 4、9、64），两种检查除了 N = 9 时机器人的一步之外处处选择相同，道路配送在 N = 4 时仍是 95.0 对 86.6。所以道路的损失在向前看一次合并时还看不出来：采样状态在下一个乘积中也给双模拟因子更高的分，损害要到合并顺序更后面才显现。第八条规则检验是不是采样状态的问题。`,
                )}
              </p>
            );
          })()}
          {shown.axis === "step" && (() => {
            const c1 = shown.summary.find((x) => x.variant === "step-check"),
              cp = shown.summary.find((x) => x.variant === "step-check-plan");
            if (!c1 || !cp || c1.meanExpanded === null || cp.meanExpanded === null) return null;
            const rp = shown.rows.filter((r) => r.variant === "step-check-plan");
            const search = rp.reduce((a, r) => a + r.sampleSearch, 0) / Math.max(1, rp.length);
            const bp = rp.reduce((a, r) => a + r.bisimShrinks, 0),
              b1 = shown.rows.filter((r) => r.variant === "step-check").reduce((a, r) => a + r.bisimShrinks, 0);
            return (
              <p className="max-w-3xl text-[11px] text-muted" data-mas-check-plan={`${round(cp.meanExpanded, 1)}|${round(search, 1)}`}>
                {t(
                  `The eighth rule is the one-step check scored on different states: the states along one cheapest plan from the start and their successors (the states A* actually meets near the plan) instead of random walks. Finding that plan takes a uniform-cost search, ${round(search, 1)} expansions per instance here${search > cp.meanExpanded ? ", more than A* then needs with the finished abstraction" : ""}. It picked bisimulation on ${bp} shrinks (random walks: ${b1}), with ${round(cp.meanExpanded, 1)} expansions against ${round(c1.meanExpanded, 1)}. On the instances we tried, road delivery at N = 4 makes the same 12 bisimulation choices out of 190 with either kind of state and stays at 95.0 against 86.6, and on the robot at N = 9 the plan states do slightly worse (71.7 against 69.3). So the road loss is not about where the samples lie: every local score we tried prefers bisimulation at those steps, and the cost shows up only after later merges. The ninth rule tests whether step-by-step choice is to blame.`,
                  `第八条规则是在不同状态上打分的一步检查：从起点出发的一条最便宜计划沿途的状态及其后继（A* 在计划附近真正遇到的状态），而不是随机游走。找到这条计划需要一次一致代价搜索，这里每个实例扩展 ${round(search, 1)} 个状态${search > cp.meanExpanded ? "，比 A* 之后用完成的抽象所需的扩展还多" : ""}。它在 ${bp} 次收缩中选择了双模拟（随机游走：${b1} 次），扩展 ${round(cp.meanExpanded, 1)}，对比 ${round(c1.meanExpanded, 1)}。在我们试过的实例上，道路配送在 N = 4 时无论用哪种状态，都在 190 次中做出同样的 12 次双模拟选择，仍是 95.0 对 86.6；在 N = 9 的机器人上，计划状态略差（71.7 对 69.3）。所以道路的损失与采样位置无关：我们试过的每种局部打分在那些步骤上都偏好双模拟，代价要在之后的合并中才显现。第九条规则检验是不是逐步选择的问题。`,
                )}
              </p>
            );
          })()}
          {shown.axis === "step" && (() => {
            const c1 = shown.summary.find((x) => x.variant === "step-check"),
              sr = shown.summary.find((x) => x.variant === "step-search-4");
            if (!c1 || !sr || c1.meanExpanded === null || sr.meanExpanded === null) return null;
            return (
              <p className="max-w-3xl text-[11px] text-muted" data-mas-search={`${round(sr.meanExpanded, 1)}|${round(sr.meanBuilt, 1)}`}>
                {t(
                  `The ninth rule drops step-by-step choice for the first four shrinks: it builds all 16 combinations of goal distance and bisimulation for them (later shrinks use goal distance), finishes every abstraction, and keeps the one with the highest mean h on the walk samples. Here: ${round(sr.meanExpanded, 1)} expansions against ${round(c1.meanExpanded, 1)} for the one-step check, at ${round(sr.meanBuilt, 1)} states built on average against ${round(c1.meanBuilt, 1)}. On the instances we tried it helps the robot at N = 9 (58.6 against 69.3) and hurts the towers at N = 9 (29.3 against 27.6). On road delivery at N = 4 it still lands on 95.0, although one of the same 16 abstractions needs only 84.5 expansions on average (found by running A* with each of them, which uses the answer, so it is a measure of head-room, not a method). So the road loss is neither greediness nor where the samples lie: mean h on reachable states does not rank these abstractions the way A* expansions do. The tenth rule tests that directly.`,
                  `第九条规则对前四次收缩放弃逐步选择：为它们构建目标距离与双模拟的全部 16 种组合（之后的收缩用目标距离），完成每个抽象，保留在游走样本上平均 h 最高的那个。这里：扩展 ${round(sr.meanExpanded, 1)}，一步检查为 ${round(c1.meanExpanded, 1)}；平均构建 ${round(sr.meanBuilt, 1)} 个状态，对比 ${round(c1.meanBuilt, 1)}。在我们试过的实例上，它帮助了 N = 9 的机器人（58.6 对 69.3），却使 N = 9 的积木塔变差（29.3 对 27.6）。在 N = 4 的道路配送上它仍落在 95.0，尽管同样 16 个抽象中有一个平均只需扩展 84.5 次（这是用每个抽象运行 A* 找到的，用到了答案，所以它衡量的是上升空间，而不是一种方法）。所以道路的损失既不是贪心造成的，也与采样位置无关：可达状态上的平均 h 对这些抽象的排序与 A* 扩展数不一致。第十条规则直接检验这一点。`,
                )}
              </p>
            );
          })()}
          {shown.axis === "step" && (() => {
            const sh = shown.summary.find((x) => x.variant === "step-search-4"),
              sa = shown.summary.find((x) => x.variant === "step-search-4-astar");
            if (!sh || !sa || sh.meanExpanded === null || sa.meanExpanded === null) return null;
            const ra = shown.rows.filter((r) => r.variant === "step-search-4-astar");
            const work = ra.reduce((a, r) => a + r.sampleSearch, 0) / Math.max(1, ra.length);
            return (
              <p className="max-w-3xl text-[11px] text-muted" data-mas-search-astar={`${round(sa.meanExpanded, 1)}|${Math.round(work)}`}>
                {t(
                  `The tenth rule searches the same 16 abstractions but scores each by what A* actually does with it: the expansions it needs on 5 small problems that start from sampled states other than the start (capped at 2,000 each), so the real problem's answer is never used. Here: ${round(sa.meanExpanded, 1)} expansions against ${round(sh.meanExpanded, 1)} with mean-h scoring, at ${Math.round(work).toLocaleString()} scoring expansions per instance. On the instances we tried it recovers road delivery at N = 4 (84.7, against 95.0 with mean h and 84.5 for the best of the 16) and the towers at N = 4 (85.8 against 110.8), so mean h was the wrong score. But the scoring costs about 6,500 expansions per instance, far more than the search it improves: worth it only if the abstraction is reused for many searches.`,
                  `第十条规则搜索同样的 16 个抽象，但按 A* 实际使用它的表现打分：在 5 个从起点以外的采样状态出发的小问题上所需的扩展数（每个上限 2,000），所以从不使用真实问题的答案。这里：扩展 ${round(sa.meanExpanded, 1)}，平均 h 打分为 ${round(sh.meanExpanded, 1)}；每个实例打分扩展 ${Math.round(work).toLocaleString()} 次。在我们试过的实例上，它找回了 N = 4 的道路配送（84.7，平均 h 打分为 95.0，16 个中最好的为 84.5）和 N = 4 的积木塔（85.8 对 110.8），所以平均 h 是错误的分数。但打分每个实例约需 6,500 次扩展，远多于它所改进的搜索：只有当抽象被许多次搜索重复使用时才值得。`,
                )}
              </p>
            );
          })()}
          {shown.axis === "step" && (() => {
            const base = shown.summary.find((x) => x.variant === "h-labels");
            const vs = (["step-search-4-astar", "step-search-4-astar-2", "step-search-4-shared"] as const).map((v) => shown.summary.find((x) => x.variant === v));
            if (!base || base.meanExpanded === null || vs.some((x) => !x || x.meanExpanded === null)) return null;
            const lines = vs.map((x) => {
              const rs = shown.rows.filter((r) => r.variant === x!.variant);
              const work = rs.reduce((a, r) => a + r.sampleSearch, 0) / Math.max(1, rs.length);
              const saved = base.meanExpanded! - x!.meanExpanded!;
              return { variant: x!.variant, expanded: x!.meanExpanded!, work, saved, breakEven: saved > 0 ? Math.ceil(work / saved) : null };
            });
            const fmt = (b: number | null) => (b === null ? t("never", "永不") : b.toLocaleString());
            return (
              <div className="max-w-3xl space-y-1" data-mas-breakeven={lines.map((l) => fmt(l.breakEven)).join("|")}>
                <p className="text-[11px] text-muted">
                  {t(
                    `Is A* scoring worth its cost? The scoring expansions are paid once per abstraction; the expansions it saves (against goal-distance shrinking with labels reduced, as the searched abstractions do on every shrinking step, so label reduction is not counted as a gain) are saved on every search that uses it. Break-even is the number of searches after which the saving has paid back the scoring: scoring per instance ÷ expansions saved per search. Two cheaper versions: two sub-problems capped at 500 expansions instead of five capped at 2,000, and a shared choice that scores only on the first instance and reuses its goal-distance/bisimulation plan on the other nine (the scoring is spread over all ten). It counts expansions only, not the states built for the 16 abstractions. On the instances we tried the two-problem version keeps most of the gain (towers N = 4: 86.9 against 85.8) at about 40% of the scoring, and the shared plan brings break-even down to tens of searches on the towers and the robot at N = 4 (12 and 45), because one choice transfers across instances of a domain. Where nothing is saved (road at N = 9 and 64, towers at N = 9) no amount of reuse pays.`,
                    `A* 打分值得它的代价吗？打分扩展对每个抽象只付一次；它省下的扩展（相对约简标签的目标距离收缩，搜索的抽象在每个收缩步也约简标签，所以标签约简不算作收益）在每次使用该抽象的搜索中都会省下。盈亏平衡点是节省收回打分成本所需的搜索次数：每实例打分扩展 ÷ 每次搜索省下的扩展。两个更便宜的版本：2 个上限 500 的子问题代替 5 个上限 2,000 的子问题；以及共享选择，只在第一个实例上打分，在其余九个实例上重复使用它的目标距离/双模拟计划（打分成本分摊到十个实例）。这里只计扩展，不计为 16 个抽象构建的状态。在我们试过的实例上，两个子问题的版本以约 40% 的打分成本保留了大部分收益（N = 4 的积木塔：86.9 对 85.8），而共享计划把积木塔和机器人在 N = 4 的盈亏平衡点降到几十次搜索（12 和 45），因为一个选择能在同一领域的实例间迁移。在没有任何节省的地方（N = 9 和 64 的道路、N = 9 的积木塔），再多的重复使用也不划算。`,
                  )}
                </p>
                <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Break-even of A* scoring", "A* 打分的盈亏平衡")}>
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">{t("rule", "规则")}</th>
                      <th className="px-2 py-1 font-normal">{t("expanded", "扩展")}</th>
                      <th className="px-2 py-1 font-normal">{t("saved / search", "每次搜索节省")}</th>
                      <th className="px-2 py-1 font-normal">{t("scoring / instance", "每实例打分")}</th>
                      <th className="px-2 py-1 font-normal">{t("break-even searches", "盈亏平衡搜索次数")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.variant} className="border-b border-line/40" data-mas-breakeven-row={l.variant}>
                        <td className="px-2 py-0.5">{variantName(l.variant)}</td>
                        <td className="px-2 py-0.5">{round(l.expanded, 1)}</td>
                        <td className="px-2 py-0.5">{round(l.saved, 1)}</td>
                        <td className="px-2 py-0.5">{Math.round(l.work).toLocaleString()}</td>
                        <td className="px-2 py-0.5">{fmt(l.breakEven)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
          {shown.axis === "shrink" && (
            <p className="max-w-3xl text-[11px] text-muted" data-mas-shrink-note>
              {t(
                "Shrinking decides which abstract states become one when a product would exceed N. Grouping by goal distance keeps exactly the numbers A* needs; bisimulation alone keeps the structure but, once N stops it, mixes states that are near the goal with states that are far; random groups almost always put a goal state with everything else, so h collapses towards 0. Every one of them is admissible: an abstraction can never overestimate, it can only know less.",
                "收缩决定当乘积超过 N 时哪些抽象状态合为一个。按目标距离分组恰好保留了 A* 需要的数值；仅用双模拟能保留结构，但一旦被 N 截停，就会把离目标近的状态和远的状态混在一起；随机分组几乎总会把一个目标状态和其他所有状态放在一起，于是 h 塌缩到接近 0。它们都是可采纳的：抽象永远不会高估，只会知道得更少。",
              )}
            </p>
          )}
          <p className="max-w-3xl text-[11px] text-muted">
            {t(
              `Means of expansions and h(start)/h* are over the ${shown.common} instances every strategy solved; building is averaged over all ten. The look-ahead strategies pay for their trial merges: if they build several times as many abstract states to save a few expansions, a fixed order is the better buy at this size. Whether that changes on larger instances, where an expansion costs more, is an open question this sandbox cannot settle.`,
              `扩展数和 h(start)/h* 的平均只在全部策略都解出的 ${shown.common} 个实例上计算；构建量在全部十个实例上平均。前瞻策略要为试合并付费：如果它们构建了数倍的抽象状态才省下几次扩展，在这个规模上固定顺序更划算。在扩展代价更高的更大实例上是否会改变，是这个沙盒无法定论的开放问题。`,
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className={buttonClass} onClick={() => download(`mas-league-${shown.axis}-${shown.domain}-N${shown.bound}.csv`, toCSV(shown.rows.map((r) => ({ seed: r.seed, variant: r.variant, merge: r.strategy, shrink: r.shrink, labelReduction: r.labelReduction, rule: r.rule, threshold: r.threshold ?? "", bisimShrinks: r.bisimShrinks, shrinks: r.shrinks, labelWork: r.labelWork, hStart: r.error ? "" : r.hInit, cost: r.cost ?? "", expanded: r.expanded, built: r.built, trials: r.trials, buildMs: Math.round(r.buildMs), error: r.error ?? "" }))), "text/csv")}>
              {t("Export CSV", "导出 CSV")}
            </button>
            <button
              className={buttonClass}
              onClick={() =>
                lab.save(
                  `Planning · ${shown.axis} strategies on 10 instances · ${shown.domain} N=${shown.bound}`,
                  { experiment: "mas-league", axis: shown.axis, domain: shown.domain, bound: shown.bound },
                  shown.summary.map((s) => `${s.variant}: ${s.meanExpanded === null ? "—" : round(s.meanExpanded, 1)} expansions, ${Math.round(s.meanBuilt)} states built`).join("; "),
                  shown.summary.map((s) => ({ variant: s.variant, solved: s.solved, meanExpanded: s.meanExpanded === null ? "" : round(s.meanExpanded, 2), meanRatio: s.meanRatio === null ? "" : round(s.meanRatio, 3), meanBuilt: Math.round(s.meanBuilt) })),
                )
              }
            >
              {t("Save to notebook", "保存到笔记本")}
            </button>
          </div>
        </div>
      )}
      {axis === "step" && (
        <div className="space-y-2 border border-line bg-surface/70 p-3" data-mas-vote>
          <p className="max-w-3xl text-[11px] text-muted">
            {t(
              "The shared plan above was scored on the first instance and then also tested on it. An honest version: run the A*-scored search on instances 1–3 only, take the majority choice (goal distance or bisimulation) at each of the first four shrinks, and test that one plan on the held-out instances 4–10 and on ten instances one size larger (one more block, ball or place). No test instance takes part in the choice.",
              "上面的共享计划在第一个实例上打分，随后也在它上面测试。诚实的版本：只在实例 1–3 上运行按 A* 打分的搜索，在前四次收缩的每一次取多数选择（目标距离或双模拟），然后在留出的实例 4–10 以及十个大一号的实例（多一块积木、一个球或一个地点）上测试这一个计划。没有测试实例参与选择。",
            )}
          </p>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
            <span>{t("On the held-out instances, against goal-distance shrinking, the voted plan will need…", "在留出实例上，与目标距离收缩相比，投票计划需要的扩展……")}</span>
            <select className={`${selectClass} max-w-full`} value={votePrediction} onChange={(e) => setVotePrediction(e.target.value as VoteOutcome | "")} aria-label={t("Shared plan prediction", "共享计划预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="fewer">{t("fewer expansions", "更少")}</option>
              <option value="same">{t("the same", "相同")}</option>
              <option value="more">{t("more expansions", "更多")}</option>
            </select>
          </label>
          <button className={buttonClass} onClick={runVote} disabled={running || jobs.busy === "masvote" || votePrediction === ""}>
            {jobs.busy === "masvote" ? t("Running…", "运行中…") : t("▶ Vote on 3, test on 7 held-out and 10 larger", "▶ 在 3 个上投票，在 7 个留出和 10 个更大实例上测试")}
          </button>
          {voteShown && (() => {
            const mean = (rows: MasVoteRow[], k: "h" | "shared" | "own") => {
              const ok = rows.filter((r) => r.h !== null && r.shared !== null && (k !== "own" || (r.own ?? null) !== null));
              return ok.length ? ok.reduce((a, r) => a + (r[k] as number), 0) / ok.length : null;
            };
            const hH = mean(voteShown.heldOut, "h"),
              hS = mean(voteShown.heldOut, "shared"),
              hO = mean(voteShown.heldOut, "own"),
              lH = mean(voteShown.larger, "h"),
              lS = mean(voteShown.larger, "shared");
            const ownScoring = voteShown.heldOut.reduce((a, r) => a + (r.ownScoring ?? 0), 0) / Math.max(1, voteShown.heldOut.length);
            const outcome: VoteOutcome = hH === null || hS === null || Math.abs(hS - hH) < 0.05 ? "same" : hS < hH ? "fewer" : "more";
            const savedPerSearch = hH !== null && hS !== null ? hH - hS : 0;
            const planText = voteShown.vote.length ? voteShown.vote.map((x) => (x === "bisim" ? t("bisimulation", "双模拟") : t("goal distance", "目标距离"))).join(", ") : t("goal distance everywhere (no shrink was worth changing)", "处处目标距离（没有值得改变的收缩）");
            const larger = domain === "blocks" ? t("6 blocks", "6 块积木") : domain === "gripper" ? t("5 balls", "5 个球") : t("7 places", "7 个地点");
            return (
              <div className="space-y-1" data-mas-vote-result data-mas-vote-plan={voteShown.vote.join(",")}>
                <p className={outcome === voteShown.prediction ? "text-solution text-xs" : "text-warn text-xs"} data-mas-vote-verdict={outcome} data-held-out={`${hH === null ? "" : round(hH, 1)}|${hS === null ? "" : round(hS, 1)}|${hO === null ? "" : round(hO, 1)}`} data-larger={`${lH === null ? "" : round(lH, 1)}|${lS === null ? "" : round(lS, 1)}`}>
                  {t(
                    `Voted plan: ${planText}. Held-out instances 4–10: ${hS === null ? "—" : round(hS, 1)} expansions against ${hH === null ? "—" : round(hH, 1)} with goal distance and ${hO === null ? "—" : round(hO, 1)} with each instance's own A*-scored search (${Math.round(ownScoring).toLocaleString()} scoring expansions each)${outcome === voteShown.prediction ? " — as you predicted." : " — not what you predicted."} One size larger (${larger}): ${lS === null ? "—" : round(lS, 1)} against ${lH === null ? "—" : round(lH, 1)}. The vote cost ${voteShown.trainScoring.toLocaleString()} scoring expansions once${savedPerSearch > 0 ? `, repaid after ${Math.ceil(voteShown.trainScoring / savedPerSearch)} held-out searches` : ""}. On the instances we tried the voted plan matched the per-instance search on the towers at N = 4 and came close on the robot, and it kept a gain on the larger instances, so what transfers is the shape of the choice (which merges to shrink by bisimulation), not anything about one instance.`,
                    `投票计划：${planText}。留出实例 4–10：扩展 ${hS === null ? "—" : round(hS, 1)}，目标距离为 ${hH === null ? "—" : round(hH, 1)}，各实例自己按 A* 打分的搜索为 ${hO === null ? "—" : round(hO, 1)}（每个打分扩展 ${Math.round(ownScoring).toLocaleString()} 次）${outcome === voteShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}大一号（${larger}）：${lS === null ? "—" : round(lS, 1)} 对 ${lH === null ? "—" : round(lH, 1)}。投票一次性花费打分扩展 ${voteShown.trainScoring.toLocaleString()} 次${savedPerSearch > 0 ? `，在 ${Math.ceil(voteShown.trainScoring / savedPerSearch)} 次留出搜索后收回` : ""}。在我们试过的实例上，投票计划在 N = 4 的积木塔上与逐实例搜索持平，在机器人上接近，并在更大的实例上保持了收益，所以能迁移的是选择的形状（哪些合并用双模拟收缩），而不是关于某一个实例的任何东西。`,
                  )}
                </p>
                <p className="font-mono text-[11px] text-muted">
                  {t("training plans", "训练计划")}: {voteShown.plans.map((p) => `[${p.join(", ")}]`).join(" ")}
                </p>
              </div>
            );
          })()}
          <div className="space-y-2 border-t border-line pt-2" data-mas-vote-size>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("How many training instances should vote? The first 1, 3 or 5 of instances 1–5 vote, and every vote is tested on held-out instances 6–10. Fewest held-out expansions with…", "需要几个训练实例投票？实例 1–5 中的前 1、3 或 5 个投票，每次投票都在留出实例 6–10 上测试。留出扩展最少的是……")}</span>
              <select className={`${selectClass} max-w-full`} value={sizePrediction} onChange={(e) => setSizePrediction(e.target.value as SizeOutcome | "")} aria-label={t("Vote size prediction", "投票规模预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="1">{t("1 instance", "1 个实例")}</option>
                <option value="3">{t("3 instances", "3 个实例")}</option>
                <option value="5">{t("5 instances", "5 个实例")}</option>
                <option value="tie">{t("all the same", "都一样")}</option>
              </select>
            </label>
            <button className={buttonClass} onClick={runSizes} disabled={running || jobs.busy === "masvotesize" || sizePrediction === ""}>
              {jobs.busy === "masvotesize" ? t("Running…", "运行中…") : t("▶ Vote with 1, 3 and 5 training instances", "▶ 用 1、3、5 个训练实例投票")}
            </button>
            {sizesShown && (() => {
              const rs = sizesShown.rows.filter((r) => r.kind === "count");
              const wr = sizesShown.rows.find((r) => r.kind === "weighted");
              const tr = sizesShown.rows.find((r) => r.kind === "transfer");
              const fr = sizesShown.rows.find((r) => r.kind === "fact");
              const ftr = sizesShown.rows.find((r) => r.kind === "fact-transfer");
              const sr = sizesShown.rows.find((r) => r.kind === "set");
              const str = sizesShown.rows.find((r) => r.kind === "set-transfer");
              const dr = sizesShown.rows.find((r) => r.kind === "depth");
              const dtr = sizesShown.rows.find((r) => r.kind === "depth-transfer");
              const sk = sizesShown.rows.find((r) => r.kind === "stump");
              const skt = sizesShown.rows.find((r) => r.kind === "stump-transfer");
              const se = sizesShown.rows.find((r) => r.kind === "stump-exp");
              const set_ = sizesShown.rows.find((r) => r.kind === "stump-exp-transfer");
              const featName: Record<string, string> = { forced: t("share of states forced together", "被迫合并的状态比例"), logProduct: t("log₂ of the refused product", "被拒绝乘积的 log₂"), ratio: t("size ratio of the two systems", "两个系统的规模比"), excess: t("log₂ of the refused product over the bound", "被拒绝乘积超出界限的 log₂"), logBound: t("log₂ of the bound", "界限的 log₂") };
              const ruleText = (s: NonNullable<typeof sk>["stump"]) =>
                !s || !Number.isFinite(s.threshold) ? t("goal distance everywhere (no split beat the constant rule)", "处处目标距离（没有切分胜过常数规则）") : t(`${s.below === "bisim" ? "bisimulation" : "goal distance"} when the ${featName[s.feature]} is at most ${round(s.threshold, 3)}, otherwise ${s.above === "bisim" ? "bisimulation" : "goal distance"}`, `${featName[s.feature]}不超过 ${round(s.threshold, 3)} 时用${s.below === "bisim" ? "双模拟" : "目标距离"}，否则用${s.above === "bisim" ? "双模拟" : "目标距离"}`);
              const ruleExpText = (s: NonNullable<typeof sk>["stump"]) =>
                !s ? "—" : !Number.isFinite(s.threshold) ? (s.below === "bisim" ? t("bisimulation everywhere", "处处双模拟") : t("goal distance everywhere", "处处目标距离")) : ruleText(s);
              const ruleKey = (s: NonNullable<typeof sk>["stump"]) => (!s ? "" : Number.isFinite(s.threshold) ? `${s.feature}|${s.below}|${s.above}` : `all-${s.below}`);
              const pct = (x: number | undefined) => (x === undefined ? "—" : `${Math.round(100 * x)}%`);
              const factText = (m: Record<string, string> | undefined) => {
                const fs = Object.entries(m ?? {}).filter(([, v]) => v === "bisim").map(([f]) => f);
                return fs.length ? t(`bisimulation when merging ${fs.join(", ")}`, `合并 ${fs.join("、")} 时用双模拟`) : t("goal distance everywhere", "处处目标距离");
              };
              const fmt = (x: number | null | undefined) => (x === null || x === undefined ? "—" : round(x, 1));
              const vals = rs.map((r) => r.meanShared ?? Infinity);
              const lo = Math.min(...vals);
              const outcome: SizeOutcome = vals.every((v) => Math.abs(v - vals[0]) < 0.05) ? "tie" : (String(rs[vals.findIndex((v) => Math.abs(v - lo) < 0.05)].n) as SizeOutcome);
              const planText = (plan: string[]) => (plan.length ? plan.map((x) => (x === "bisim" ? "B" : "h")).join("") : "h…");
              return (
                <div className="space-y-1" data-mas-vote-size-result>
                  <p className={outcome === sizesShown.prediction ? "text-solution text-xs" : "text-warn text-xs"} data-mas-vote-size-verdict={outcome} data-shared={rs.map((r) => (r.meanShared === null ? "" : round(r.meanShared, 1))).join("|")} data-weighted={wr ? fmt(wr.meanShared) : ""} data-transfer={tr ? fmt(tr.meanShared) : ""} data-fact={fr ? fmt(fr.meanShared) : ""} data-fact-transfer={ftr ? fmt(ftr.meanShared) : ""}>
                    {t(
                      `Held-out expansions with the voted plan: ${rs.map((r) => `${r.n} voting ${r.meanShared === null ? "—" : round(r.meanShared, 1)} (plan ${planText(r.vote)}, ${r.scoring.toLocaleString()} scoring expansions)`).join("; ")}; goal distance ${rs[0].meanH === null ? "—" : round(rs[0].meanH, 1)}${outcome === sizesShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried one instance already votes the same plan as three or five on the towers and the robot at N = 4 and 9, so the extra scoring buys nothing there. On the robot at N = 64 five voters tip one shrink to bisimulation and the held-out expansions rise from 29.6 to 46.2: more votes are not safer when the instances disagree, because a majority of a few can still pick a choice that is bad on average.`,
                      `投票计划的留出扩展：${rs.map((r) => `${r.n} 个投票 ${r.meanShared === null ? "—" : round(r.meanShared, 1)}（计划 ${planText(r.vote)}，打分扩展 ${r.scoring.toLocaleString()} 次）`).join("；")}；目标距离 ${rs[0].meanH === null ? "—" : round(rs[0].meanH, 1)}${outcome === sizesShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，在 N = 4 和 9 的积木塔与机器人上，一个实例投出的计划已与三个或五个相同，所以额外的打分在那里什么也买不到。在 N = 64 的机器人上，五个投票者把一次收缩翻成了双模拟，留出扩展从 29.6 升到 46.2：当实例之间意见不一时，票数多并不更安全，因为少数几个的多数仍可能选出平均而言不好的选择。`,
                    )}
                  </p>
                  {(wr || tr || fr) && (
                    <p className="text-xs text-muted" data-mas-vote-variants>
                      {t(
                        `${wr ? `Weighting the five voters by how much their own scored plan beat all goal distances: ${fmt(wr.meanShared)} (plan ${planText(wr.vote)}). A voter that found nothing better than goal distance weighs 0, so its evidence for goal distance is thrown away, and one voter with a large gain can outvote the rest: on the instances we tried this never fixed the robot at N = 64 and made road at N = 4 worse (85.4 against 76.2). ` : ""}${tr ? `The plan voted at N = ${tr.from} by instances 1–3, used at N = ${sizesShown.bound}: ${fmt(tr.meanShared)} (plan ${planText(tr.vote)}). The k-th shrink at one bound is a different merge from the k-th shrink at another, so the plan does not carry over: on the instances we tried a transferred plan was worse than goal distance in most cases (towers N = 4 to 9: 52.8 against 7.8).` : ""}${fr ? ` Keying the choices by the fact being merged in instead of by position (instances 1–3): ${fmt(fr.meanShared)} at this bound (${factText(fr.byFact)})${ftr ? `, and ${fmt(ftr.meanShared)} when the N = ${ftr.from} choices are used here` : ""}. On the instances we tried fact keys transferred less badly than positions (towers N = 4 to 9: 27.4 instead of 52.8) but still worse than goal distance, so the right shrink for a fact depends on the bound, not only on the fact.` : ""}`,
                        `${wr ? `按各投票者自己打分的计划胜过全目标距离的幅度加权五个投票者：${fmt(wr.meanShared)}（计划 ${planText(wr.vote)}）。没有找到比目标距离更好的投票者权重为 0，所以它支持目标距离的证据被丢掉了，而一个收益大的投票者可能压过其余所有人：在我们试过的实例上，这从未修好 N = 64 的机器人，还让 N = 4 的道路变差（85.4 对 76.2）。` : ""}${tr ? `实例 1–3 在 N = ${tr.from} 投出的计划用于 N = ${sizesShown.bound}：${fmt(tr.meanShared)}（计划 ${planText(tr.vote)}）。一个界限下的第 k 次收缩与另一个界限下的第 k 次收缩是不同的合并，所以计划不能沿用：在我们试过的实例上，迁移的计划在大多数情况下比目标距离更差（积木塔 N = 4 到 9：52.8 对 7.8）。` : ""}${fr ? `把选择按合并进来的事实而不是按位置记录（实例 1–3）：本界限下 ${fmt(fr.meanShared)}（${factText(fr.byFact)}）${ftr ? `，用 N = ${ftr.from} 的选择时为 ${fmt(ftr.meanShared)}` : ""}。在我们试过的实例上，按事实记录的迁移比按位置的损失小（积木塔 N = 4 到 9：27.4 而不是 52.8），但仍比目标距离差，所以一个事实合适的收缩取决于界限，而不只是事实本身。` : ""}`,
                      )}
                    </p>
                  )}
                  {sr && (
                    <p className="text-xs text-muted" data-mas-vote-set data-set={fmt(sr.meanShared)} data-set-transfer={str ? fmt(str.meanShared) : ""} data-set-matched={pct(sr.matched)} data-fact-matched={pct(fr?.matched)} data-set-voted={Object.keys(sr.bySet ?? {}).length}>
                      {t(
                        `Keying the choices by the whole set of facts already merged (instances 1–3), so a choice is reused only when exactly the same system is built: ${fmt(sr.meanShared)} at this bound${str ? `, ${fmt(str.meanShared)} with the N = ${str.from} choices` : ""}, against goal distance ${fmt(sr.meanH)}. A set key is much more specific than a fact key: ${pct(sr.matched)} of the held-out shrinking steps build a set that some voter also built (fact keys: ${pct(fr?.matched)}), and the voters' bisimulation choices ${Object.keys(sr.bySet ?? {}).length ? `agree on ${Object.keys(sr.bySet ?? {}).length} set${Object.keys(sr.bySet ?? {}).length === 1 ? "" : "s"}` : "never fall on a set that a majority of them built"}. ${Object.keys(sr.bySet ?? {}).length ? "" : "So the voted plan is goal distance everywhere: it can never transfer badly, but it also keeps none of the gains that fact keys found at the same bound."} Between a key that always applies and is often wrong (the fact) and a key that is right when it applies and almost never applies (the set), these instances offer no middle that pays.`,
                        `把选择按已合并的全部事实集合记录（实例 1–3），这样只有在构建出完全相同的系统时才沿用一个选择：本界限下 ${fmt(sr.meanShared)}${str ? `，用 N = ${str.from} 的选择时为 ${fmt(str.meanShared)}` : ""}，目标距离为 ${fmt(sr.meanH)}。集合键比事实键具体得多：留出实例中 ${pct(sr.matched)} 的收缩步骤构建出某个投票者也构建过的集合（事实键：${pct(fr?.matched)}），而投票者的双模拟选择${Object.keys(sr.bySet ?? {}).length ? `在 ${Object.keys(sr.bySet ?? {}).length} 个集合上一致` : "从未落在多数投票者都构建过的集合上"}。${Object.keys(sr.bySet ?? {}).length ? "" : "所以投票得出的计划处处是目标距离：它永远不会迁移得很差，但也保留不了事实键在同一界限下找到的任何收益。"}在一个总能用上却常常错的键（事实）和一个用上时对、却几乎用不上的键（集合）之间，这些实例没有提供一个划算的中间方案。`,
                      )}
                  {dr && (
                    <p className="text-xs text-muted" data-mas-vote-depth data-depth={fmt(dr.meanShared)} data-depth-transfer={dtr ? fmt(dtr.meanShared) : ""} data-depth-matched={pct(dr.matched)}>
                      {t(
                        `A key in between: the fact merged in together with how many facts are already merged ("fact@n"). It reaches ${pct(dr.matched)} of the held-out shrinking steps here and gives ${fmt(dr.meanShared)} at this bound${dtr ? ` and ${fmt(dtr.meanShared)} with the N = ${dtr.from} choices` : ""}, against goal distance ${fmt(dr.meanH)}. On the instances we tried it was the best key on the robot at N = 9 (48.4 against 49.6 for facts and 52.4 for goal distance), kept part of the fact keys' gain at N = 4 (89.8 against 83.0 and 107.8), and stopped the bad transfers of fact keys from N = 4 to 9 on the towers and from 4 to 64 on the robot (both back to goal distance). It did not fix the robot from N = 4 to 9 (70.8 against 52.4): there the same fact at the same depth still wants a different shrink at the larger bound. Better, but not safe.`,
                        `一个介于两者之间的键：合并进来的事实，加上已经合并了多少个事实（"fact@n"）。它在这里覆盖留出实例 ${pct(dr.matched)} 的收缩步骤，本界限下得到 ${fmt(dr.meanShared)}${dtr ? `，用 N = ${dtr.from} 的选择时为 ${fmt(dtr.meanShared)}` : ""}，目标距离为 ${fmt(dr.meanH)}。在我们试过的实例上，它是 N = 9 机器人上最好的键（48.4，事实键 49.6，目标距离 52.4），在 N = 4 保留了事实键的一部分收益（89.8，对 83.0 和 107.8），并且阻止了事实键在积木塔 N = 4 到 9、机器人 N = 4 到 64 的糟糕迁移（两者都回到目标距离）。它没有修好机器人从 N = 4 到 9 的迁移（70.8 对 52.4）：在那里，同一深度的同一事实在更大的界限下仍然需要不同的收缩。更好，但不安全。`,
                      )}
                  {sk && (
                    <p className="text-xs text-muted" data-mas-vote-stump data-stump={fmt(sk.meanShared)} data-stump-transfer={skt ? fmt(skt.meanShared) : ""} data-stump-rule={sk.stump && Number.isFinite(sk.stump.threshold) ? `${sk.stump.feature}|${sk.stump.below}|${sk.stump.above}` : "constant"} data-stump-balanced={sk.stumpFit ? round(sk.stumpFit.balanced, 2) : ""}>
                      {t(
                        `Choosing from what a step looks like instead of what it is called: a one-split rule on three features of the step (the share of states forced together, the size of the refused product, the size ratio of the two systems), trained on the voters' steps. Bisimulation is rare among their choices, so the rule is scored by balanced accuracy, or it would always say goal distance. Trained here: ${ruleText(sk.stump)}${sk.stumpFit ? ` (balanced accuracy ${round(sk.stumpFit.balanced, 2)} on ${sk.stumpFit.total} steps)` : ""}; held-out ${fmt(sk.meanShared)}${skt ? `, and ${fmt(skt.meanShared)} with the rule trained at N = ${skt.from} (${ruleText(skt.stump)})` : ""}, against goal distance ${fmt(sk.meanH)}. On the instances we tried the rule either found no split at all (the towers and road) or a nearly useless one that calls bisimulation on most steps to catch the few the voters chose; that made the robot worse at N = 9 (85.4 against 52.4) and N = 64 (46.2 against 29.6) and, once, better by luck (from N = 9 to 4: 85.4 against 107.8). These three features do not say when bisimulation pays.`,
                        `按步骤的样子而不是名字来选择：在步骤的三个特征（被迫合并的状态比例、被拒绝乘积的大小、两个系统的规模比）上用一次切分的规则，在投票者的步骤上训练。投票者的选择中双模拟很少，所以规则用平衡准确率打分，否则它总会说目标距离。这里训练出的是：${ruleText(sk.stump)}${sk.stumpFit ? `（在 ${sk.stumpFit.total} 个步骤上平衡准确率 ${round(sk.stumpFit.balanced, 2)}）` : ""}；留出 ${fmt(sk.meanShared)}${skt ? `，用在 N = ${skt.from} 训练的规则时为 ${fmt(skt.meanShared)}（${ruleText(skt.stump)}）` : ""}，目标距离为 ${fmt(sk.meanH)}。在我们试过的实例上，规则要么根本找不到切分（积木塔和道路），要么找到一个几乎无用的切分：为了抓住投票者选的那几步，它在大多数步骤上都说双模拟；这让机器人在 N = 9（85.4 对 52.4）和 N = 64（46.2 对 29.6）变差，只有一次靠运气变好（从 N = 9 到 4：85.4 对 107.8）。这三个特征说明不了双模拟何时划算。`,
                      )}
                    </p>
                  )}
                  {se && (
                    <p className="text-xs text-muted" data-mas-vote-stump-exp data-stump-exp={fmt(se.meanShared)} data-stump-exp-transfer={set_ ? fmt(set_.meanShared) : ""} data-stump-exp-rule={ruleKey(se.stump)} data-stump-exp-transfer-rule={set_ ? ruleKey(set_.stump) : ""}>
                      {t(
                        `The same kind of rule chosen by what it is for: every candidate (bisimulation or goal distance everywhere, and up to four thresholds per feature in both directions${se.stumpExp ? `, ${se.stumpExp.tried} here` : ""}) builds its abstraction on the voters' own three instances, and the one with the fewest A* expansions wins; ties keep goal distance. Chosen here: ${ruleExpText(se.stump)}${se.stumpExp ? ` (${se.stumpExp.total.toLocaleString()} training expansions against ${se.stumpExp.constant.toLocaleString()} for goal distance)` : ""}; held-out ${fmt(se.meanShared)}${set_ ? `, and ${fmt(set_.meanShared)} with the rule chosen at N = ${set_.from} (${ruleExpText(set_.stump)})` : ""}, against goal distance ${fmt(se.meanH)}. On the instances we tried this never lost at the bound it was chosen for: it kept goal distance where the voters' labels had misled the label-trained rule (robot N = 9 and 64), and found that bisimulation everywhere pays at N = 4 (robot 85.4 against 107.8, towers 41.0 against 43.6), which the label-trained rule could not say because bisimulation was a minority label. Moved to another bound it failed badly: bisimulation everywhere chosen at N = 4 cost the robot 85.4 against 52.4 at N = 9 and 76.2 against 29.6 at N = 64, and the towers 41.0 against 7.8 at N = 9. Scoring by outcome fixes the target; it does not make the choice carry over between bounds.`,
                        `同一种规则，按它的用途来选：每个候选（处处双模拟或处处目标距离，以及每个特征最多四个阈值、两个方向${se.stumpExp ? `，这里共 ${se.stumpExp.tried} 个` : ""}）都在投票者自己的三个实例上构建抽象，A* 扩展最少的获胜；平局时保留目标距离。这里选出的是：${ruleExpText(se.stump)}${se.stumpExp ? `（训练扩展 ${se.stumpExp.total.toLocaleString()} 次，目标距离为 ${se.stumpExp.constant.toLocaleString()} 次）` : ""}；留出 ${fmt(se.meanShared)}${set_ ? `，用在 N = ${set_.from} 选出的规则时为 ${fmt(set_.meanShared)}（${ruleExpText(set_.stump)}）` : ""}，目标距离为 ${fmt(se.meanH)}。在我们试过的实例上，它在被选出的那个界限下从未输过：在投票者的标签误导了按标签训练的规则的地方（机器人 N = 9 和 64），它保留了目标距离；并且发现 N = 4 时处处双模拟划算（机器人 85.4 对 107.8，积木塔 41.0 对 43.6），而按标签训练的规则说不出这一点，因为双模拟是少数标签。换到另一个界限它就失败得很厉害：在 N = 4 选出的处处双模拟让机器人在 N = 9 为 85.4 对 52.4，在 N = 64 为 76.2 对 29.6，让积木塔在 N = 9 为 41.0 对 7.8。按结果打分修正了目标，却没有让选择在界限之间沿用。`,
                      )}
                    </p>
                  )}
                    </p>
                  )}
                    </p>
                  )}
                </div>
              );
            })()}
          </div>
          <div className="space-y-2 border-t border-line pt-2" data-mas-bounds>
            <p className="text-xs text-muted">
              {t(
                "Can a shrink rule be chosen so that it carries to a bound it has not seen? Here the rule (the same one-split candidates as above) is chosen at two of the bounds 4, 9 and 64 together, by the training instances' own A* expansions with each bound's total divided by goal distance's so neither bound dominates, and tested at the third bound on held-out instances 6–10. Rules chosen at each single other bound are tested there too.",
                "能否选出一个可以带到没见过的界限的收缩规则？这里在界限 4、9、64 中的两个上一起选择规则（与上面相同的一次切分候选），依据训练实例自己的 A* 扩展，每个界限的总数除以目标距离的总数，以免某个界限占主导；然后在第三个界限上用留出实例 6–10 测试。只在另一个单独界限上选出的规则也在那里测试。",
              )}
            </p>
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</span>
              <span>{t("At the left-out bound, the rule chosen at the other two will…", "在留出的界限上，在另外两个界限选出的规则会……")}</span>
              <select className={`${selectClass} max-w-full`} value={boundsPrediction} onChange={(e) => setBoundsPrediction(e.target.value as BoundsOutcome | "")} aria-label={t("Across-bounds prediction", "跨界限预测")}>
                <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
                <option value="gains">{t("beat goal distance somewhere and lose nowhere", "在某处胜过目标距离且处处不输")}</option>
                <option value="safe">{t("never differ from goal distance", "从不与目标距离不同")}</option>
                <option value="hurts">{t("lose to goal distance somewhere", "在某处输给目标距离")}</option>
              </select>
            </label>
            <button className={buttonClass} onClick={runBounds} disabled={running || jobs.busy === "masbounds" || boundsPrediction === ""}>
              {jobs.busy === "masbounds" ? t("Running…", "运行中…") : t("▶ Choose at two bounds, test at the third", "▶ 在两个界限选择，在第三个测试")}
            </button>
            {boundsShown && (() => {
              const joint = boundsShown.rows.filter((r) => r.trainBounds.length > 1 && (r.featureSet ?? "step") === "step");
              const jointBound = boundsShown.rows.filter((r) => r.trainBounds.length > 1 && r.featureSet === "bound");
              const boundSame = jointBound.length > 0 && jointBound.every((r) => { const s0 = joint.find((x) => x.testBound === r.testBound); return !!s0 && s0.meanShared === r.meanShared; });
              const worse = (r: MasBoundRow) => r.meanShared !== null && r.meanH !== null && r.meanShared > r.meanH + 0.05;
              const better = (r: MasBoundRow) => r.meanShared !== null && r.meanH !== null && r.meanShared < r.meanH - 0.05;
              const outcome: BoundsOutcome = joint.some(worse) ? "hurts" : joint.some(better) ? "gains" : "safe";
              const featName: Record<string, string> = { forced: t("share forced together", "被迫合并比例"), logProduct: t("log₂ refused product", "被拒乘积 log₂"), ratio: t("size ratio", "规模比"), excess: t("log₂ product / bound", "log₂ 乘积 / 界限"), logBound: t("log₂ bound", "log₂ 界限") };
              const rule = (s: MasBoundRow["stump"]) => (!Number.isFinite(s.threshold) ? (s.below === "bisim" ? t("bisimulation everywhere", "处处双模拟") : t("goal distance everywhere", "处处目标距离")) : `${s.below === "bisim" ? t("bisimulation", "双模拟") : t("goal distance", "目标距离")} ${t("when", "当")} ${featName[s.feature]} ≤ ${round(s.threshold, 2)}${t(", else ", "，否则")}${s.above === "bisim" ? t("bisimulation", "双模拟") : t("goal distance", "目标距离")}`);
              const fmt = (x: number | null) => (x === null ? "—" : round(x, 1));
              return (
                <div className="space-y-1" data-mas-bounds-result>
                  <p className={outcome === boundsShown.prediction ? "text-solution text-xs" : "text-warn text-xs"} data-mas-bounds-verdict={outcome} data-joint={joint.map((r) => `${r.testBound}:${fmt(r.meanShared)}/${fmt(r.meanH)}`).join(",")} data-bound-same={boundSame ? "1" : "0"}>
                    {t(
                      `Chosen at two bounds and tested at the third: ${joint.map((r) => `N = ${r.testBound} ${fmt(r.meanShared)} against goal distance ${fmt(r.meanH)} (${rule(r.stump)})`).join("; ")}${outcome === boundsShown.prediction ? " — as you predicted." : " — not what you predicted."} On the instances we tried the two-bound rule on the robot and the towers was "bisimulation when the refused product is small, otherwise goal distance". Left out at N = 64 it was harmless, because no product there is that small, which beats the rule chosen at N = 4 alone (robot 76.2, towers 41.0, against 29.6 and 5.4). Left out at N = 9 it hurt as much as the N = 4 rule (robot 85.4 against 52.4, towers 41.0 against 7.8), and left out at N = 4 it never learned that bisimulation pays there. Two bounds make the rule safer only when the new bound is larger than both; between them, a threshold on these features cannot tell a small bound from a large one. ${jointBound.length ? (boundSame ? "Adding two features that know the bound (the refused product over the bound, and log N) changes nothing here: the rules they allow tie the step-feature rules on the training bounds, so the same rule is chosen at every left-out bound. From two bounds a threshold can only be placed somewhere between them, and nothing in the training data says where." : `With two features that know the bound (the refused product over the bound, and log N): ${jointBound.map((r) => `N = ${r.testBound} ${fmt(r.meanShared)}`).join("; ")}.`) : ""}`,
                      `在两个界限选择、在第三个测试：${joint.map((r) => `N = ${r.testBound} 为 ${fmt(r.meanShared)}，目标距离 ${fmt(r.meanH)}（${rule(r.stump)}）`).join("；")}${outcome === boundsShown.prediction ? "——与你的预测一致。" : "——与你的预测不同。"}在我们试过的实例上，机器人和积木塔的两界限规则是"被拒绝的乘积小时用双模拟，否则用目标距离"。留出 N = 64 时它无害，因为那里没有那么小的乘积，这胜过只在 N = 4 选出的规则（机器人 76.2、积木塔 41.0，对 29.6 和 5.4）。留出 N = 9 时它和 N = 4 的规则伤害一样大（机器人 85.4 对 52.4，积木塔 41.0 对 7.8）；留出 N = 4 时它从未学到双模拟在那里划算。两个界限只在新界限比两者都大时让规则更安全；在两者之间，这些特征上的阈值分不清小界限和大界限。${jointBound.length ? (boundSame ? "加入两个知道界限的特征（被拒绝乘积除以界限，以及 log N）在这里什么也没改变：它们允许的规则在训练界限上与步骤特征的规则打平，所以在每个留出界限上选出的都是同一条规则。从两个界限出发，阈值只能放在两者之间的某处，而训练数据说不出具体在哪里。" : `用两个知道界限的特征（被拒绝乘积除以界限，以及 log N）：${jointBound.map((r) => `N = ${r.testBound} 为 ${fmt(r.meanShared)}`).join("；")}。`) : ""}`,
                    )}
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Shrink rules chosen at other bounds", "在其他界限选出的收缩规则")}>
                      <thead>
                        <tr className="border-b border-line text-left text-muted">
                          <th className="px-2 py-1 font-normal">{t("features", "特征")}</th>
                          <th className="px-2 py-1 font-normal">{t("tested at", "测试界限")}</th>
                          <th className="px-2 py-1 font-normal">{t("chosen at", "选择界限")}</th>
                          <th className="px-2 py-1 font-normal">{t("rule", "规则")}</th>
                          <th className="px-2 py-1 font-normal">{t("held-out: rule · goal distance", "留出：规则 · 目标距离")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {boundsShown.rows.map((r) => (
                          <tr key={`${r.featureSet ?? "step"}-${r.testBound}-${r.trainBounds.join("+")}`} className={`border-b border-line/40 ${worse(r) ? "text-warn" : better(r) ? "text-solution" : ""}`} data-mas-bounds-row={`${r.featureSet === "bound" ? "bound-" : ""}${r.testBound}-${r.trainBounds.join("+")}`} data-shared={fmt(r.meanShared)}>
                            <td className="px-2 py-0.5">{r.featureSet === "bound" ? t("+ bound", "+ 界限") : t("step", "步骤")}</td>
                            <td className="px-2 py-0.5">N = {r.testBound}</td>
                            <td className="px-2 py-0.5">{r.trainBounds.join(" + ")}</td>
                            <td className="px-2 py-0.5">{rule(r.stump)}</td>
                            <td className="px-2 py-0.5">
                              {fmt(r.meanShared)} · {fmt(r.meanH)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
