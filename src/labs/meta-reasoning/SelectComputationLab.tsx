"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { postMean, scProblem, scRun, SC_ARMS, SC_BUDGETS, SC_RULES, SC_SEEDS, VOI_LOOKAHEAD, type ScRow, type ScRule } from "@/lib/algorithms/selectComputation";

/** scRows() (recomputed by a unit test). */
export const SC_RECORDED: ScRow[] = [
  { arms: 3, budget: 30, rule: "uniform", simple: 0.024, perPull: 0.248, best: 0.79, fallback: 0 },
  { arms: 3, budget: 30, rule: "ucb1", simple: 0.02, perPull: 0.144, best: 0.803, fallback: 0 },
  { arms: 3, budget: 30, rule: "myopic", simple: 0.021, perPull: 0.245, best: 0.807, fallback: 0.789 },
  { arms: 3, budget: 30, rule: "lookahead", simple: 0.018, perPull: 0.207, best: 0.817, fallback: 0.219 },
  { arms: 3, budget: 100, rule: "uniform", simple: 0.008, perPull: 0.248, best: 0.876, fallback: 0 },
  { arms: 3, budget: 100, rule: "ucb1", simple: 0.007, perPull: 0.103, best: 0.89, fallback: 0 },
  { arms: 3, budget: 100, rule: "myopic", simple: 0.008, perPull: 0.247, best: 0.88, fallback: 0.902 },
  { arms: 3, budget: 100, rule: "lookahead", simple: 0.006, perPull: 0.22, best: 0.896, fallback: 0.432 },
  { arms: 3, budget: 300, rule: "uniform", simple: 0.003, perPull: 0.248, best: 0.929, fallback: 0 },
  { arms: 3, budget: 300, rule: "ucb1", simple: 0.002, perPull: 0.067, best: 0.936, fallback: 0 },
  { arms: 3, budget: 300, rule: "myopic", simple: 0.002, perPull: 0.248, best: 0.933, fallback: 0.957 },
  { arms: 3, budget: 300, rule: "lookahead", simple: 0.002, perPull: 0.238, best: 0.932, fallback: 0.683 },
  { arms: 10, budget: 30, rule: "uniform", simple: 0.122, perPull: 0.409, best: 0.356, fallback: 0 },
  { arms: 10, budget: 30, rule: "ucb1", simple: 0.09, perPull: 0.346, best: 0.434, fallback: 0 },
  { arms: 10, budget: 30, rule: "myopic", simple: 0.072, perPull: 0.377, best: 0.486, fallback: 0.71 },
  { arms: 10, budget: 30, rule: "lookahead", simple: 0.048, perPull: 0.233, best: 0.562, fallback: 0.065 },
  { arms: 10, budget: 100, rule: "uniform", simple: 0.042, perPull: 0.409, best: 0.583, fallback: 0 },
  { arms: 10, budget: 100, rule: "ucb1", simple: 0.024, perPull: 0.274, best: 0.679, fallback: 0 },
  { arms: 10, budget: 100, rule: "myopic", simple: 0.03, perPull: 0.395, best: 0.649, fallback: 0.831 },
  { arms: 10, budget: 100, rule: "lookahead", simple: 0.014, perPull: 0.21, best: 0.744, fallback: 0.199 },
  { arms: 10, budget: 300, rule: "uniform", simple: 0.015, perPull: 0.409, best: 0.733, fallback: 0 },
  { arms: 10, budget: 300, rule: "ucb1", simple: 0.007, perPull: 0.207, best: 0.822, fallback: 0 },
  { arms: 10, budget: 300, rule: "myopic", simple: 0.013, perPull: 0.405, best: 0.757, fallback: 0.911 },
  { arms: 10, budget: 300, rule: "lookahead", simple: 0.006, perPull: 0.299, best: 0.819, fallback: 0.506 },
];

const EXPLORER_SEEDS = 30;
const armName = (i: number) => String.fromCharCode(65 + i);
const ruleLabel = (t: (en: string, zh: string) => string, r: ScRule) =>
  r === "uniform" ? t("uniform", "均匀（uniform）") : r === "ucb1" ? "UCB1" : r === "myopic" ? t("myopic value of information", "短视（myopic）的信息价值") : t("value of information with look-ahead", "带前瞻（look-ahead）的信息价值");
const shortRule = (t: (en: string, zh: string) => string, r: ScRule) => (r === "uniform" ? t("uniform", "均匀") : r === "ucb1" ? "UCB1" : r === "myopic" ? t("myopic", "短视") : t("look-ahead", "前瞻"));
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

/** Selecting computations when only the final choice counts: simple regret against cumulative regret. */
export function SelectComputationLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at = (k: number, n: number, r: ScRule) => SC_RECORDED.find((x) => x.arms === k && x.budget === n && x.rule === r)!;
  const u = at(10, 30, "ucb1");
  const la = at(10, 30, "lookahead");
  const my = at(10, 30, "myopic");
  const diff = la.best - u.best;
  const answer = diff > 0.03 ? 2 : diff < -0.03 ? 0 : 1;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-sc-lab>
      <h3 className="font-medium">{t("Which computation next, when only the final choice counts", "只有最终选择算数时，下一步算什么")}</h3>
      <p className="text-sm">
        {t(
          "The value of computation above ranks computations by how much they might improve the final decision. Here the same question is asked of a bandit. Each pull of an arm is a computation: what it pays does not count, only which arm the agent picks at the end. The loss is the simple regret, the gap between the best arm and the one picked. UCB1, the standard bandit rule, was built for a different goal: to keep the cumulative regret of the pulls themselves small, as when every pull pays out. Is it still the right rule when the pulls are only thinking?",
          "上面的计算价值按一次计算可能给最终决策带来多少改进来排序。这里对一个多臂老虎机（bandit）问同样的问题。每拉一次臂就是一次计算：它的收益不算数，只看智能体最后选哪个臂。损失是简单遗憾（simple regret），即最好的臂与所选臂之间的差距。标准的老虎机规则 UCB1 是为另一个目标设计的：让拉臂本身的累计遗憾（cumulative regret）尽量小，就像每次拉臂都有收益那样。当拉臂只是在思考时，它还是正确的规则吗？",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Hay, Russell, Tolpin and Shimony, "Selecting Computations: Theory and Applications" (UAI 2012), in a simple setting of our own. Each arm pays 1 with a probability θ drawn from Uniform(0, 1), which is also the agent's prior, Beta(1, 1). After s successes in p pulls the posterior mean is (s + 1)/(p + 2); at the end the agent picks the highest. UCB1 pulls each arm once, then the largest s/p + √(2 ln t / p). The myopic value of information of a pull is the expected rise in the posterior mean of the final choice, computed exactly from the Beta posterior. Our look-ahead variant also values up to ${VOI_LOOKAHEAD} pulls in a row on one arm, per pull. When no pull has any value, the information rules pull the least-pulled arm. All rules see the same outcomes.`,
          `参照 Hay、Russell、Tolpin 和 Shimony 的《Selecting Computations: Theory and Applications》（UAI 2012），放在我们自己设定的简单情形中。每个臂以概率 θ 付 1，θ 取自 Uniform(0, 1)，这也是智能体的先验 Beta(1, 1)。拉 p 次成功 s 次后，后验均值为 (s + 1)/(p + 2)；最后智能体选最高的。UCB1 先把每个臂拉一次，然后拉 s/p + √(2 ln t / p) 最大的臂。一次拉臂的短视信息价值是最终选择的后验均值的期望增量，由 Beta 后验精确算出。我们的前瞻变体还估计对同一臂连续拉至多 ${VOI_LOOKAHEAD} 次的每次价值。没有哪次拉臂有价值时，信息规则拉被拉得最少的臂。所有规则看到相同的结果。`,
        )}
      </p>
      <SelectExplorer />
      <Predict
        question={{
          en: `With 10 arms and 30 pulls, which rule picks the best arm more often over ${SC_SEEDS.toLocaleString("en-US")} seeded problems: UCB1, or the value of information with look-ahead?`,
          zh: `10 个臂、30 次拉臂时，在 ${SC_SEEDS.toLocaleString("en-US")} 个带种子的问题上，哪个规则更常选中最好的臂：UCB1，还是带前瞻的信息价值？`,
        }}
        options={[
          { en: "UCB1, clearly", zh: "UCB1，明显更常" },
          { en: "About the same (within 3 points)", zh: "差不多（相差 3 个百分点以内）" },
          { en: "The look-ahead rule, clearly", zh: "前瞻规则，明显更常" },
        ]}
        answer={answer}
        explanation={{
          en: `The look-ahead rule: ${pct(la.best)} against ${pct(u.best)}, with simple regret ${la.simple.toFixed(3)} against ${u.simple.toFixed(3)}. With 30 pulls for 10 arms, UCB1's exploration bonus keeps it spreading pulls almost evenly, while the look-ahead rule spends them on the arms whose results could still change the choice. The myopic rule does better than UCB1 here (${pct(my.best)}) but finds no value in any single pull on ${pct(my.fallback)} of its pulls: one success or failure rarely moves a posterior mean past the leader.`,
          zh: `前瞻规则：${pct(la.best)}，而 UCB1 为 ${pct(u.best)}；简单遗憾 ${la.simple.toFixed(3)} 对 ${u.simple.toFixed(3)}。10 个臂只有 30 次拉臂时，UCB1 的探索奖励让它几乎平均地分配拉臂，而前瞻规则把拉臂花在结果仍可能改变选择的臂上。短视规则在这里比 UCB1 好（${pct(my.best)}），但在 ${pct(my.fallback)} 的拉臂中找不到任何单次拉臂的价值：一次成功或失败很少能让一个后验均值超过领先者。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SelectTable />}
    </div>
  );
}

export function SelectExplorer({ initialArms = 10, initialBudget = 30, initialRule = "lookahead" as ScRule, initialSeed = 1 }: { initialArms?: number; initialBudget?: number; initialRule?: ScRule; initialSeed?: number }) {
  const { t } = useT();
  const [k, setK] = useState(initialArms);
  const [n, setN] = useState(initialBudget);
  const [rule, setRule] = useState<ScRule>(initialRule);
  const [s, setS] = useState(initialSeed);
  const [stepRaw, setStepRaw] = useState(Infinity);
  const pb = scProblem(k, s, Math.max(...SC_BUDGETS));
  const run = scRun(pb, rule, n, true);
  const step = Math.min(stepRaw, n);
  const st = run.steps[step];
  const top = pb.theta.indexOf(Math.max(...pb.theta));
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setStepRaw(Infinity);
  };
  const W = 300;
  const x = (v: number) => 14 + (W - 24) * v;
  const rowH = 14;
  return (
    <div className="space-y-2 border border-line p-3" data-sc={`${k}|${n}|${rule}|${s + 1}|${armName(run.choice)},${run.simpleRegret.toFixed(3)},${run.fallbacks}|${step}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("number of arms", "臂的数量")}</span>
          <select className={`${selectClass} max-w-full`} value={k} onChange={(e) => reset(setK)(Number(e.target.value))}>
            {SC_ARMS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("pulls allowed", "允许的拉臂次数")}</span>
          <select className={`${selectClass} max-w-full`} value={n} onChange={(e) => reset(setN)(Number(e.target.value))}>
            {SC_BUDGETS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("pull rule", "拉臂规则")}</span>
          <select className={`${selectClass} max-w-full`} value={rule} onChange={(e) => reset(setRule)(e.target.value as ScRule)}>
            {SC_RULES.map((r) => (
              <option key={r} value={r}>
                {ruleLabel(t, r)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Slider label={t("bandit problem", "老虎机问题")} value={s} min={0} max={EXPLORER_SEEDS - 1} onChange={reset(setS)} format={(v) => t(`${v + 1} of ${EXPLORER_SEEDS}`, `第 ${v + 1} 个，共 ${EXPLORER_SEEDS} 个`)} />
        <Slider label={t("pulls made", "已拉次数")} value={step} min={0} max={n} onChange={setStepRaw} format={(v) => t(`${v} of ${n}`, `${v} 次，共 ${n} 次`)} />
      </div>
      <figure className="space-y-1">
        <svg viewBox={`0 0 ${W} ${16 + rowH * k}`} className="w-full max-w-[26rem] border border-line" role="img" aria-label={t("posterior beliefs about each arm at this point", "此时对每个臂的后验信念")}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={3} y2={5 + rowH * k} stroke="var(--border)" />
              <text x={x(v)} y={13 + rowH * k} fontSize={7} textAnchor="middle" fill="var(--muted)">
                {v}
              </text>
            </g>
          ))}
          {pb.theta.map((th, i) => {
            const a = st.state.s[i] + 1;
            const b = st.state.p[i] - st.state.s[i] + 1;
            const m = postMean(st.state, i);
            const sd = Math.sqrt((a * b) / ((a + b) * (a + b) * (a + b + 1)));
            const yy = 9 + rowH * i;
            const chosen = step === n && i === run.choice;
            return (
              <g key={i}>
                <text x={2} y={yy + 3} fontSize={7} fill="var(--text)">
                  {armName(i)}
                </text>
                <line x1={x(Math.max(0, m - 2 * sd))} x2={x(Math.min(1, m + 2 * sd))} y1={yy} y2={yy} stroke={st.arm === i ? "var(--current)" : "var(--frontier)"} strokeWidth={3} strokeOpacity={0.6} />
                <circle cx={x(m)} cy={yy} r={2.6} fill={chosen ? "var(--solution)" : "var(--frontier)"} />
                <path d={`M ${x(th)} ${yy - 4.5} l 4 4.5 l -4 4.5 l -4 -4.5 z`} fill="none" stroke="var(--text)" strokeWidth={1} />
              </g>
            );
          })}
        </svg>
        <figcaption className="max-w-[26rem] font-mono text-[11px] text-muted">
          {t(
            "Dot and bar: the posterior mean and a band of two standard deviations; outlined diamond: the true payout probability θ, which the agent never sees. The arm pulled next is drawn in amber.",
            "点和条：后验均值和两个标准差的范围；空心菱形：真实的付出概率 θ，智能体看不到。下一次要拉的臂画成琥珀色。",
          )}
        </figcaption>
      </figure>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Arm statistics at this point", "此时各臂的统计")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-12 pr-3 font-normal">{t("arm", "臂")}</th>
              <th className="pr-3 font-normal">{t("pulls", "拉臂")}</th>
              <th className="pr-3 font-normal">{t("successes", "成功")}</th>
              <th className="pr-3 font-normal">{t("posterior mean", "后验均值")}</th>
              <th className="pr-3 font-normal">{t("UCB1 index", "UCB1 指数")}</th>
              <th className="pr-3 font-normal">{t("value of one pull", "一次拉臂的价值")}</th>
            </tr>
          </thead>
          <tbody>
            {pb.theta.map((_, i) => (
              <tr key={i} className={`border-t border-line ${st.arm === i ? "text-warn" : ""}`}>
                <td className="pr-3">{armName(i)}</td>
                <td className="pr-3">{st.state.p[i]}</td>
                <td className="pr-3">{st.state.s[i]}</td>
                <td className="pr-3">{postMean(st.state, i).toFixed(3)}</td>
                <td className="pr-3">{Number.isFinite(st.ucb[i]) ? st.ucb[i].toFixed(3) : "∞"}</td>
                <td className="pr-3">{st.voi[i].toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {st.arm === null
          ? t(
              `After ${n} pulls the agent picks ${armName(run.choice)} (θ = ${pb.theta[run.choice].toFixed(3)}); the best arm was ${armName(top)} (θ = ${pb.theta[top].toFixed(3)}). Simple regret ${run.simpleRegret.toFixed(3)}; had the pulls paid out, their cumulative regret would be ${run.cumulativeRegret.toFixed(2)}.${rule === "myopic" || rule === "lookahead" ? ` On ${run.fallbacks} of the ${n} pulls no pull had any value.` : ""}`,
              `拉 ${n} 次后智能体选择 ${armName(run.choice)}（θ = ${pb.theta[run.choice].toFixed(3)}）；最好的臂是 ${armName(top)}（θ = ${pb.theta[top].toFixed(3)}）。简单遗憾 ${run.simpleRegret.toFixed(3)}；如果这些拉臂有收益，累计遗憾为 ${run.cumulativeRegret.toFixed(2)}。${rule === "myopic" || rule === "lookahead" ? `${n} 次中有 ${run.fallbacks} 次没有哪次拉臂有价值。` : ""}`,
            )
          : t(
              `Pull ${step + 1}: ${rule === "uniform" ? `round-robin pulls ${armName(st.arm)}.` : rule === "ucb1" ? `UCB1 pulls ${armName(st.arm)}, the largest index.` : st.fallback ? `no pull has any value, so the rule pulls the least-pulled arm, ${armName(st.arm)}.` : `the rule pulls ${armName(st.arm)}, where the value of information per pull is highest.`}`,
              `第 ${step + 1} 次拉臂：${rule === "uniform" ? `轮流拉 ${armName(st.arm)}。` : rule === "ucb1" ? `UCB1 拉指数最大的 ${armName(st.arm)}。` : st.fallback ? `没有哪次拉臂有价值，所以规则拉被拉得最少的臂 ${armName(st.arm)}。` : `规则拉每次信息价值最高的 ${armName(st.arm)}。`}`,
            )}
      </p>
    </div>
  );
}

export function SelectTable({ rows = SC_RECORDED }: { rows?: ScRow[] }) {
  const { t } = useT();
  const groups = SC_ARMS.flatMap((k) => SC_BUDGETS.map((n) => ({ k, n, cells: SC_RULES.map((r) => rows.find((x) => x.arms === k && x.budget === n && x.rule === r)!) })));
  const minBy = (cells: ScRow[], f: (r: ScRow) => number) => cells.reduce((a, b) => (f(b) < f(a) ? b : a));
  const table = (label: string, f: (r: ScRow) => number, cell: (r: ScRow) => string) => (
    <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="font-mono text-xs">
        <caption className="pb-1 text-left text-muted">{label}</caption>
        <thead>
          <tr className="text-left text-muted">
            <th className="min-w-28 pr-3 font-normal">{t("arms, pulls", "臂数，拉臂数")}</th>
            {SC_RULES.map((r) => (
              <th key={r} className="whitespace-nowrap pr-3 font-normal">
                {shortRule(t, r)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const best = minBy(g.cells, f);
            return (
              <tr key={`${g.k}-${g.n}`} className="border-t border-line">
                <td className="whitespace-nowrap pr-3">{t(`${g.k} arms, ${g.n}`, `${g.k} 个臂，${g.n} 次`)}</td>
                {g.cells.map((c) => (
                  <td key={c.rule} className={`whitespace-nowrap pr-3 ${c === best ? "font-semibold text-[var(--frontier)]" : ""}`}>
                    {cell(c)}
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
    <div className="space-y-2" data-sc-table={groups.map((g) => `${g.k}/${g.n}:${minBy(g.cells, (r) => r.simple).rule}/${minBy(g.cells, (r) => r.perPull).rule}`).join(" ")}>
      {table(t("Simple regret of the final choice (share of problems where the best arm was picked)", "最终选择的简单遗憾（选中最好臂的问题比例）"), (r) => r.simple, (r) => `${r.simple.toFixed(3)} (${pct(r.best)})`)}
      {table(t("Cumulative regret per pull, had the pulls paid out", "如果拉臂有收益，每次拉臂的累计遗憾"), (r) => r.perPull, (r) => r.perPull.toFixed(3))}
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Means over ${SC_SEEDS.toLocaleString("en-US")} seeded problems for each number of arms; the lowest in each row is highlighted (the first on ties at three decimals). Uniform: round-robin; myopic and look-ahead: the value-of-information rules.`,
          `每种臂数 ${SC_SEEDS.toLocaleString("en-US")} 个带种子问题上的均值；每行最低的一项高亮显示（三位小数相同时取第一个）。均匀：轮流拉；短视与前瞻：信息价值规则。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "With three arms every rule ends within 0.006 of the others, and UCB1 keeps the pulls' own regret far lower. With ten arms the look-ahead rule cuts UCB1's simple regret by about half at 30 and 100 pulls (0.048 against 0.090, 0.014 against 0.024) and draws level at 300 (0.006 against 0.007). Its pulls are also cheaper than UCB1's at the two smaller budgets, so the trade between the two goals is not forced here. The rule has a blind spot of its own: it can settle on a few promising arms and never pull the rest; on problem 4 of the explorer with 10 arms and 30 pulls it never tries seven arms, one of them the best. The myopic rule finds no single pull worth anything on 71% to 96% of its pulls, the same trap as in the lab above, so it spends most of its budget round-robin.",
          "三个臂时，各规则的结果相差都在 0.006 以内，而 UCB1 让拉臂本身的遗憾低得多。十个臂时，前瞻规则在 30 和 100 次拉臂下把 UCB1 的简单遗憾大约减半（0.048 对 0.090，0.014 对 0.024），在 300 次时持平（0.006 对 0.007）。在两个较小的预算下，它的拉臂也比 UCB1 的代价更低，所以这里两个目标之间并不一定要取舍。这个规则也有自己的盲点：它可能只盯住几个有希望的臂而从不拉其余的；在探索器的第 4 个问题（10 个臂、30 次拉臂）中，它从未尝试七个臂，其中一个正是最好的。短视规则在 71% 到 96% 的拉臂中找不到任何有价值的单次拉臂，与上面实验中的陷阱相同，所以它的大部分预算都在轮流拉。",
        )}
      </p>
    </div>
  );
}
