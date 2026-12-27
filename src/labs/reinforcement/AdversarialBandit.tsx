"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { BANDIT_SEED, BANDIT_SEEDS, BANDIT_T, ENVS, exp3Gamma, K, LEARNERS, play, type Env, type Learner } from "@/lib/algorithms/exp3";

/** [sequence, learner, mean regret, worst regret, mean reward] over 20 seeded runs of 1,000 rounds; recomputed by a unit test. */
export const ADV_RECORDED: [Env, Learner, number, number, number][] = [
  ["stationary", "greedy", 33, 235, 568.3],
  ["stationary", "epsilon", 10.9, 22, 590.4],
  ["stationary", "ucb", 28.9, 39, 572.4],
  ["stationary", "thompson", 7.4, 15, 593.9],
  ["stationary", "exp3", 47.3, 67, 554],
  ["stationary", "exp3-0.1", 25.5, 46, 575.8],
  ["switching", "greedy", 113.9, 246, 486.1],
  ["switching", "epsilon", 71.7, 225, 528.3],
  ["switching", "ucb", -61.9, -38, 661.9],
  ["switching", "thompson", -7.5, 75, 607.4],
  ["switching", "exp3", 57.3, 123, 542.6],
  ["switching", "exp3-0.1", 32, 112, 567.9],
  ["adversary", "greedy", 999, 999, 0],
  ["adversary", "epsilon", 467.2, 490, 48.2],
  ["adversary", "ucb", 500, 500, 0],
  ["adversary", "thompson", 11.7, 50, 488.7],
  ["adversary", "exp3", 16, 52, 495.2],
  ["adversary", "exp3-0.1", 25.3, 53, 485.8],
];

/** Auer et al.'s bound for EXP3 with its tuned γ against any reward sequence fixed in advance: 2√(e − 1) · √(T K ln K). */
export const EXP3_BOUND = 2 * Math.sqrt(Math.E - 1) * Math.sqrt(BANDIT_T * K * Math.log(K));

export function useNames() {
  const { t } = useT();
  const learner: Record<Learner, string> = {
    greedy: t("greedy", "贪心（greedy）"),
    epsilon: t("ε-greedy, ε = 0.1", "ε-贪心（ε-greedy），ε = 0.1"),
    ucb: "UCB1",
    thompson: t("Thompson sampling", "汤普森采样（Thompson sampling）"),
    exp3: t(`EXP3, tuned γ = ${exp3Gamma(K, BANDIT_T).toFixed(3)}`, `EXP3，调好的 γ = ${exp3Gamma(K, BANDIT_T).toFixed(3)}`),
    "exp3-0.1": t("EXP3, γ = 0.1", "EXP3，γ = 0.1"),
  };
  const env: Record<Env, string> = {
    stationary: t("stationary: arm 1 pays with probability 0.6, arm 2 with 0.4", "平稳：臂 1 以概率 0.6 给奖励，臂 2 以 0.4"),
    switching: t("switching: 0.3 and 0.7 for the first 250 rounds, then 0.7 and 0.3", "切换：前 250 轮为 0.3 和 0.7，之后为 0.7 和 0.3"),
    adversary: t("adversary: after seeing the learner's probabilities, pays 1 on the arm it is less likely to pull", "对手：看到学习者的概率后，给它较不可能拉的那只臂 1"),
  };
  return { learner, env };
}

const f3 = (x: number) => x.toFixed(3);

/** Round by round: EXP3's weights and probabilities, and every learner's running totals on the same sequence. */
export function AdvExplorer({ initialEnv = "adversary", initialRound = 10, initialSeed = 1 }: { initialEnv?: Env; initialRound?: number; initialSeed?: number }) {
  const { t } = useT();
  const names = useNames();
  const [env, setEnv] = useState<Env>(initialEnv);
  const [seed, setSeed] = useState(initialSeed);
  const [round, setRound] = useState(initialRound);
  const runs = useMemo(() => Object.fromEntries(LEARNERS.map((l) => [l, play(l, env, BANDIT_T, BANDIT_SEED + 100 * ENVS.indexOf(env) + seed, true)])) as Record<Learner, ReturnType<typeof play>>, [env, seed]);
  const ex = runs.exp3.rounds;
  const shown = ex.slice(Math.max(0, round - 6), round);
  const totals = (l: Learner) => {
    let got = 0;
    const arms = Array(K).fill(0);
    for (const r of runs[l].rounds.slice(0, round)) {
      got += r.rewards[r.arm];
      r.rewards.forEach((x, i) => (arms[i] += x));
    }
    return { got, regret: Math.max(...arms) - got };
  };
  const cur = ex[round - 1];
  return (
    <div className="space-y-3 border border-line p-3" data-adv={`${env}|${seed}|${round}|${cur.probs.map(f3).join(",")}|${LEARNERS.map((l) => totals(l).regret).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("reward sequence", "奖励序列")}</span>
          <select className={`${selectClass} max-w-full`} value={env} onChange={(e) => setEnv(e.target.value as Env)}>
            {ENVS.map((e) => (
              <option key={e} value={e}>
                {names.env[e]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-muted">{t("run (seed)", "运行（种子）")}</span>
          <select className={selectClass} value={seed} onChange={(e) => setSeed(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after round", "第几轮之后")} value={round} min={1} max={BANDIT_T} onChange={setRound} />
        </div>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <div className="min-w-0 max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("EXP3 rounds", "EXP3 各轮")}>
          <div className="mb-1 text-sm font-medium">{t(`EXP3 (γ = ${f3(exp3Gamma(K, BANDIT_T))}), the last ${shown.length} rounds`, `EXP3（γ = ${f3(exp3Gamma(K, BANDIT_T))}），最近 ${shown.length} 轮`)}</div>
          <table className="font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("round", "轮")}</th>
                <th className="pr-3 font-normal">{t("p(arm 1), p(arm 2)", "p(臂 1)，p(臂 2)")}</th>
                <th className="pr-3 font-normal">{t("rewards", "奖励")}</th>
                <th className="pr-3 font-normal">{t("pulled", "拉的臂")}</th>
                <th className="pr-3 font-normal">x̂ = x / p</th>
                <th className="font-normal">{t("log-weights after", "之后的对数权重")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.t} className="whitespace-nowrap border-t border-line">
                  <td className="pr-3">{r.t}</td>
                  <td className="pr-3">{r.probs.map(f3).join(", ")}</td>
                  <td className="pr-3">{r.rewards.join(" ")}</td>
                  <td className="pr-3">{r.arm + 1}</td>
                  <td className="pr-3">{r.estimate.toFixed(2)}</td>
                  <td>{r.logW.map((w) => w.toFixed(3)).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="min-w-0 max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("running totals", "累计")}>
          <div className="mb-1 text-sm font-medium">{t(`Every learner after ${round} rounds of this sequence`, `每个学习者在这个序列上 ${round} 轮之后`)}</div>
          <table className="font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="min-w-36 pr-3 font-normal">{t("learner", "学习者")}</th>
                <th className="pr-3 font-normal">{t("reward", "奖励")}</th>
                <th className="font-normal">{t("regret against the best arm so far", "相对目前最好臂的遗憾")}</th>
              </tr>
            </thead>
            <tbody>
              {LEARNERS.map((l) => {
                const x = totals(l);
                return (
                  <tr key={l} className={`border-t border-line ${l === "exp3" ? "text-accent" : ""}`}>
                    <td className="pr-3">{names.learner[l]}</td>
                    <td className="pr-3">{x.got}</td>
                    <td>{x.regret}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Round ${round}: EXP3 pulled arm ${cur.arm + 1} with probability ${f3(cur.probs[cur.arm])} and got ${cur.rewards[cur.arm]}. ${cur.rewards[cur.arm] ? `Dividing by that probability gives the estimate ${cur.estimate.toFixed(2)}, so the arm's log-weight rises by γ · ${cur.estimate.toFixed(2)} / ${K}: an arm pulled rarely gets a large boost when it pays, which makes the estimate unbiased.` : "A zero reward leaves every weight unchanged."}`,
          `第 ${round} 轮：EXP3 以概率 ${f3(cur.probs[cur.arm])} 拉了臂 ${cur.arm + 1}，得到 ${cur.rewards[cur.arm]}。${cur.rewards[cur.arm] ? `除以这个概率得到估计 ${cur.estimate.toFixed(2)}，所以这只臂的对数权重增加 γ · ${cur.estimate.toFixed(2)} / ${K}：很少被拉的臂一旦给奖励就得到很大的提升，这使估计无偏。` : "奖励为零时所有权重都不变。"}`,
        )}
      </p>
    </div>
  );
}

/** Regret over seeded runs. */
export function AdvTable() {
  const { t } = useT();
  const names = useNames();
  return (
    <div className="space-y-2" data-adv-table={ADV_RECORDED.filter((r) => r[0] === "adversary").map((r) => `${r[1]}:${r[2]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("regret table", "遗憾表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("sequence", "序列")}</th>
              <th className="min-w-36 pr-3 font-normal">{t("learner", "学习者")}</th>
              <th className="pr-3 font-normal">{t("mean regret", "平均遗憾")}</th>
              <th className="pr-3 font-normal">{t("worst run", "最差一次")}</th>
              <th className="font-normal">{t("mean reward", "平均奖励")}</th>
            </tr>
          </thead>
          <tbody>
            {ADV_RECORDED.map((r) => (
              <tr key={r[0] + r[1]} className={`border-t border-line ${r[1] === "exp3" ? "text-accent" : ""}`}>
                <td className="whitespace-nowrap pr-3">{{ stationary: t("stationary", "平稳"), switching: t("switching", "切换"), adversary: t("adversary", "对手") }[r[0]]}</td>
                <td className="pr-3">{names.learner[r[1]]}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td>{r[4]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${BANDIT_SEEDS} seeded runs of ${BANDIT_T.toLocaleString("en-US")} rounds per sequence, two arms, rewards 0 or 1; regret = the best single arm's total in hindsight minus the learner's total, so it can be negative when a learner follows a switch; the stationary and switching tables are drawn before play and are the same for every learner`,
          `每个序列 ${BANDIT_SEEDS} 次带种子的运行，每次 ${BANDIT_T.toLocaleString("en-US")} 轮，两只臂，奖励为 0 或 1；遗憾 = 事后最好的单只臂的总奖励减去学习者的总奖励，所以学习者跟上切换时它可以为负；平稳和切换序列的奖励表在开始前抽好，对每个学习者都相同`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Against the adversary, every learner whose choice is predictable loses almost everything: greedy and UCB1 pull a known arm, so the adversary pays the other one and they score 0, and ε-greedy scores only when it explores. The two randomised learners keep the adversary guessing; EXP3's mean regret of 16 is well within Auer and colleagues' guarantee of ${EXP3_BOUND.toFixed(1)} for its tuned γ, a guarantee that holds for every reward sequence fixed in advance, not just random ones. Thompson sampling also survived this adversary, but it carries no such guarantee. The price shows on easy problems: on the stationary sequence EXP3 keeps exploring and has the largest mean regret, more even than greedy's, and on the switching sequence UCB1 does better than any single arm. Robustness to the worst case costs something in the typical case.`,
          `面对对手时，每个选择可预测的学习者几乎全输：贪心和 UCB1 拉的是已知的臂，对手就给另一只臂奖励，它们得 0 分；ε-贪心只有在探索时才得分。两个随机化的学习者让对手无从猜测；EXP3 的平均遗憾 16 远在 Auer 等人对调好 γ 给出的保证 ${EXP3_BOUND.toFixed(1)} 之内，这一保证对任何事先固定的奖励序列都成立，而不仅仅是随机序列。汤普森采样也挺过了这个对手，但它没有这样的保证。代价体现在简单问题上：在平稳序列上 EXP3 一直在探索，平均遗憾最大，甚至超过贪心；在切换序列上 UCB1 比任何单只臂都好。对最坏情况的稳健要在典型情况下付出代价。`,
        )}
      </p>
    </div>
  );
}

/** Adversarial bandits and EXP3. */
export function AdversarialBandit() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const ucb = ADV_RECORDED.find((r) => r[0] === "adversary" && r[1] === "ucb")!;
  const ex = ADV_RECORDED.find((r) => r[0] === "adversary" && r[1] === "exp3")!;
  return (
    <div className="space-y-3 border border-line p-3" data-adv-lab>
      <h3 className="font-medium">{t("Adversarial bandits: EXP3 against rewards chosen to hurt", "对抗性多臂老虎机（adversarial bandit）：EXP3 对抗故意设定的奖励")}</h3>
      <p className="text-sm">
        {t(
          "UCB1 and Thompson sampling assume each arm pays from a fixed distribution. Drop that assumption: the rewards may switch, or be set by an adversary, and the learner still wants to do nearly as well as the best single arm in hindsight. EXP3 keeps a weight per arm and pulls arm i with probability p_i = (1 − γ) w_i / Σ w + γ / K, always leaving some chance γ/K for every arm. After pulling arm i and seeing reward x it updates only that arm: w_i ← w_i · exp(γ x̂ / K) with x̂ = x / p_i. Dividing by p_i makes x̂ an unbiased estimate of the arm's reward, even though the learner never sees the arms it did not pull.",
          "UCB1 和汤普森采样假设每只臂按固定分布给奖励。去掉这个假设：奖励可能切换，也可能由对手设定，而学习者仍然希望做得几乎和事后最好的单只臂一样好。EXP3 为每只臂保留一个权重，以概率 p_i = (1 − γ) w_i / Σ w + γ / K 拉臂 i，始终给每只臂留下 γ/K 的机会。拉了臂 i 并看到奖励 x 后，它只更新这只臂：w_i ← w_i · exp(γ x̂ / K)，其中 x̂ = x / p_i。除以 p_i 使 x̂ 成为这只臂奖励的无偏估计，即使学习者从来看不到没拉的臂。",
        )}
      </p>
      <AdvExplorer />
      <Predict
        question={{
          en: "Over 1,000 rounds, an adversary looks at the learner's probabilities each round and pays 1 on the arm it is less likely to pull. What happens to UCB1?",
          zh: "在 1,000 轮中，对手每轮查看学习者的概率，并给它较不可能拉的那只臂 1。UCB1 会怎样？",
        }}
        options={[
          { en: "It adapts and keeps its regret small, like EXP3", zh: "它会适应并保持很小的遗憾，像 EXP3 一样" },
          { en: "It scores nothing: regret about half the rounds", zh: "它一分不得：遗憾约为轮数的一半" },
          { en: "It does better than EXP3, since its confidence bounds track the rewards", zh: "它比 EXP3 好，因为它的置信界会跟踪奖励" },
        ]}
        answer={ucb[4] === 0 ? 1 : 0}
        explanation={{
          en: `UCB1 picks its arm deterministically, so the adversary always knows it and pays the other arm: reward ${ucb[4]}, regret ${ucb[2]}, while the arms split the 1,000 points evenly. EXP3's choice is a coin flip the adversary cannot see: regret ${ex[2]}.`,
          zh: `UCB1 的选择是确定的，所以对手总是知道它会拉哪只臂，就给另一只臂奖励：奖励 ${ucb[4]}，遗憾 ${ucb[2]}，而两只臂平分了 1,000 分。EXP3 的选择是一次对手看不到的抛硬币：遗憾 ${ex[2]}。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AdvTable />}
    </div>
  );
}
