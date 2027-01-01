"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { BANDIT_POLICIES, calibrationAt, index, type BanditPolicy, type GittinsRow } from "@/lib/algorithms/gittins";

/** gittinsRows() (recomputed by a unit test). */
export const GITTINS_RECORDED: GittinsRow[] = [
  { arms: 2, gamma: 0.9, runs: 500, steps: 500, cells: { gittins: { discounted: 6.02, regret: 7.3, bestShare: 88.1, dDiscounted: [0,0], dRegret: [0,0] }, greedy: { discounted: 6.018, regret: 11.2, bestShare: 85.5, dDiscounted: [-0.002,0.013], dRegret: [3.864,1.034] }, ucb: { discounted: 5.614, regret: 14.2, bestShare: 83.3, dDiscounted: [-0.406,0.026], dRegret: [6.918,1.039] }, thompson: { discounted: 5.768, regret: 5, bestShare: 91.4, dDiscounted: [-0.252,0.026], dRegret: [-2.346,0.987] } } },
  { arms: 2, gamma: 0.95, runs: 500, steps: 500, cells: { gittins: { discounted: 12.343, regret: 4.9, bestShare: 90.6, dDiscounted: [0,0], dRegret: [0,0] }, greedy: { discounted: 12.289, regret: 11.2, bestShare: 85.5, dDiscounted: [-0.054,0.035], dRegret: [6.324,1.257] }, ucb: { discounted: 11.534, regret: 14.2, bestShare: 83.3, dDiscounted: [-0.809,0.044], dRegret: [9.378,0.729] }, thompson: { discounted: 11.97, regret: 5, bestShare: 91.4, dDiscounted: [-0.373,0.033], dRegret: [0.114,0.654] } } },
  { arms: 5, gamma: 0.9, runs: 500, steps: 500, cells: { gittins: { discounted: 6.919, regret: 14.7, bestShare: 71.7, dDiscounted: [0,0], dRegret: [0,0] }, greedy: { discounted: 6.822, regret: 32, bestShare: 60.3, dDiscounted: [-0.098,0.028], dRegret: [17.272,1.943] }, ucb: { discounted: 5.722, regret: 48.5, bestShare: 58.5, dDiscounted: [-1.198,0.045], dRegret: [33.76,1.254] }, thompson: { discounted: 6.196, regret: 13.8, bestShare: 79.9, dDiscounted: [-0.723,0.048], dRegret: [-0.912,1.198] } } },
  { arms: 5, gamma: 0.95, runs: 500, steps: 500, cells: { gittins: { discounted: 14.685, regret: 11.6, bestShare: 74.6, dDiscounted: [0,0], dRegret: [0,0] }, greedy: { discounted: 14.299, regret: 32, bestShare: 60.3, dDiscounted: [-0.386,0.073], dRegret: [20.431,2.084] }, ucb: { discounted: 12.078, regret: 48.5, bestShare: 58.5, dDiscounted: [-2.607,0.076], dRegret: [36.919,0.998] }, thompson: { discounted: 13.439, regret: 13.8, bestShare: 79.9, dDiscounted: [-1.246,0.062], dRegret: [2.247,0.89] } } },
];

const GAMMAS = [0.5, 0.7, 0.9, 0.95, 0.99];
const GRID = [0, 1, 2, 3, 4, 5];
type T = (en: string, zh: string) => string;
const f3 = (x: number) => x.toFixed(3);
const signed = (x: number, d = 3) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d);

export function policyName(p: BanditPolicy, t: T): string {
  return p === "gittins" ? t("Gittins index", "Gittins 指数") : p === "greedy" ? t("greedy (posterior mean)", "贪婪（后验均值）") : p === "ucb" ? "UCB1" : t("Thompson sampling", "汤普森采样（Thompson sampling）");
}

/** The Gittins index: the exploration bonus that is exactly right for a discounted Bayesian bandit. */
export function GittinsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = (k: number, g: number) => GITTINS_RECORDED.find((r) => r.arms === k && r.gamma === g)!;
  const two = row(2, 0.9).cells.thompson.dRegret;
  const five = row(5, 0.9).cells.thompson.dRegret;
  const answer = two[0] + 2 * two[1] < 0 && Math.abs(five[0]) < 2 * five[1] ? 1 : two[0] > 0 && five[0] > 0 ? 0 : 2;
  return (
    <div className="space-y-3 border border-line p-3" data-gittins-lab>
      <h3 className="font-medium">{t("The Gittins index: an exploration bonus that is exactly right", "Gittins 指数（Gittins index）：恰到好处的探索奖励")}</h3>
      <p className="text-sm">
        {t(
          "UCB adds a bonus to each arm's estimate and Thompson sampling draws from the posterior; both are good rules of thumb. For one precise problem there is an exact answer. If rewards are discounted by γ per pull, each arm's mean has a prior, and only the pulled arm's belief changes, then the best policy pulls the arm with the highest index, and each arm's index depends only on that arm's own belief. For a Bernoulli arm with a Beta(a, b) belief, the index is found by calibration: imagine you may retire at any time for a fixed pay λ per step forever. The index is the λ at which pulling once more and retiring now are worth the same; an arm you are unsure about is worth more than its mean, because a lucky streak can still show it to be good.",
          "UCB 给每个臂的估计加一个奖励，汤普森采样从后验中抽样；两者都是好用的经验法则。对于一个精确定义的问题，存在精确答案。如果奖励每拉一次按 γ 折扣，每个臂的均值都有先验，并且只有被拉的臂的信念会改变，那么最优策略就是拉指数最高的臂，而且每个臂的指数只取决于它自己的信念。对于信念为 Beta(a, b) 的伯努利臂，指数通过校准（calibration）求得：设想你可以随时退休，之后每步永远拿固定报酬 λ。指数就是使“再拉一次”和“现在退休”价值相同的 λ；你没把握的臂价值高于它的均值，因为一连串好运仍可能证明它是好臂。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Index theorem: Gittins, "Bandit processes and dynamic allocation indices" (Journal of the Royal Statistical Society Series B, 1979). Here V(a, b) = max(λ/(1−γ), p(1 + γV(a+1, b)) + (1−p)γV(a, b+1)) with p = a/(a+b), computed over the next 50 pulls (80 for γ = 0.95, 300 for γ = 0.99), below which the belief is frozen and the arm valued as a known arm; bisection on λ then finds the index. A unit test checks that deeper trees move it by less than 0.0005.`,
          `指数定理：Gittins，《Bandit processes and dynamic allocation indices》（Journal of the Royal Statistical Society Series B，1979）。这里 V(a, b) = max(λ/(1−γ), p(1 + γV(a+1, b)) + (1−p)γV(a, b+1))，其中 p = a/(a+b)，在接下来 50 次拉动上计算（γ = 0.95 时 80 次，γ = 0.99 时 300 次），再往下信念被冻结，把臂当作已知臂估值；然后对 λ 二分查找得到指数。一个单元测试检查更深的树使指数变化小于 0.0005。`,
        )}
      </p>
      <GittinsExplorer />
      <Predict
        question={{
          en: "With γ = 0.9, pulling the arm with the highest Gittins index maximises expected discounted reward when the arms' means are uniform on [0, 1]. Over 500 pulls, without discounting, does it also have the lowest regret?",
          zh: "γ = 0.9 时，当各臂均值在 [0, 1] 上均匀分布，拉 Gittins 指数最高的臂能最大化期望折扣奖励。在不折扣的 500 次拉动中，它的遗憾是否也最低？",
        }}
        options={[
          { en: "Yes: being optimal for discounted reward makes it best on regret too", zh: "是：对折扣奖励最优，也就使它在遗憾上最好" },
          { en: "Not reliably: with 2 arms Thompson sampling has lower regret, and with 5 arms the two are within noise", zh: "不一定：2 个臂时汤普森采样的遗憾更低，5 个臂时两者差距在噪声之内" },
          { en: "No: it has the highest regret of the four policies", zh: "否：它的遗憾是四种策略中最高的" },
        ]}
        answer={answer}
        explanation={{
          en: `With γ = 0.9 a reward ten pulls away counts for about a third of one now, so the index stops paying for information soon; over 500 undiscounted pulls that shows. With 2 arms Thompson sampling's regret is ${signed(two[0], 1)} ± ${two[1].toFixed(1)} against the Gittins policy's (paired, same arms and outcomes); with 5 arms the difference is ${signed(five[0], 1)} ± ${five[1].toFixed(1)}. The index answers the discounted question it was built for: on discounted reward it is ahead in every setting of the table.`,
          zh: `γ = 0.9 时，十步之后的奖励只相当于现在的大约三分之一，所以指数很快就不再为信息付费；在不折扣的 500 次拉动中这一点就显现出来。2 个臂时，汤普森采样的遗憾比 Gittins 策略 ${signed(two[0], 1)} ± ${two[1].toFixed(1)}（配对比较，相同的臂和结果）；5 个臂时差为 ${signed(five[0], 1)} ± ${five[1].toFixed(1)}。指数回答的是它为之设计的折扣问题：在表中每种设置下，它的折扣奖励都领先。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <GittinsTable />}
    </div>
  );
}

export function GittinsExplorer({ initialGamma = 0.9, initialS = 0, initialF = 0 }) {
  const { t } = useT();
  const [gamma, setGamma] = useState(initialGamma);
  const [s, setS] = useState(initialS);
  const [f, setF] = useState(initialF);
  const grid = useMemo(() => GRID.map((fs) => GRID.map((ss) => index(1 + ss, 1 + fs, gamma))), [gamma]);
  const idx = grid[f][s];
  const mean = (1 + s) / (2 + s + f);
  const below = calibrationAt(1 + s, 1 + f, gamma, Math.max(mean, idx - 0.02));
  const above = calibrationAt(1 + s, 1 + f, gamma, Math.min(1, idx + 0.02));
  return (
    <div className="space-y-2 border border-line p-3" data-gittins={`${gamma}|${s}|${f}|${idx.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("Gittins discount γ", "Gittins 折扣 γ")}</span>
          <select className={`${selectClass} max-w-full`} value={gamma} onChange={(e) => setGamma(Number(e.target.value))}>
            {GAMMAS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        <div className="w-40">
          <Slider label={t("successes seen", "已见成功次数")} value={s} min={0} max={GRID.length - 1} onChange={setS} />
        </div>
        <div className="w-40">
          <Slider label={t("failures seen", "已见失败次数")} value={f} min={0} max={GRID.length - 1} onChange={setF} />
        </div>
      </div>
      <div className="space-y-3">
        <div className="min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label={t("Gittins index by successes and failures seen", "按已见成功与失败次数列出的 Gittins 指数")}>
          <table className="min-w-max font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-2 font-normal">{t("failures ↓ successes →", "失败 ↓ 成功 →")}</th>
                {GRID.map((x) => (
                  <th key={x} className="px-1.5 text-right font-normal">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {GRID.map((fs) => (
                <tr key={fs} className="border-t border-line">
                  <td className="pr-2 text-muted">{fs}</td>
                  {GRID.map((ss) => (
                    <td key={ss} className={`px-1.5 text-right ${ss === s && fs === f ? "outline outline-1 -outline-offset-1 outline-[var(--accent)]" : ""}`}>
                      {f3(grid[fs][ss])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="min-w-0 space-y-1 font-mono text-xs">
          <p>
            Beta({1 + s}, {1 + f}) · {t("posterior mean", "后验均值")} {f3(mean)} · {t("index", "指数")} {f3(idx)} · {t("bonus", "奖励")} {signed(idx - mean)}
          </p>
          <p className="text-muted">{t(`calibration at γ = ${gamma}:`, `γ = ${gamma} 时的校准：`)}</p>
          <p>
            λ = {f3(Math.max(mean, idx - 0.02))}: {t("pull", "拉")} {below.pull.toFixed(3)} {below.pull > below.retire ? ">" : "≤"} {t("retire", "退休")} {below.retire.toFixed(3)}
          </p>
          <p>
            λ = {f3(Math.min(1, idx + 0.02))}: {t("pull", "拉")} {above.pull.toFixed(3)} {above.pull > above.retire ? ">" : "≤"} {t("retire", "退休")} {above.retire.toFixed(3)}
          </p>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `After ${s} success${s === 1 ? "" : "es"} and ${f} failure${f === 1 ? "" : "s"} from a uniform prior the belief is Beta(${1 + s}, ${1 + f}), with mean ${f3(mean)}. Its index is ${f3(idx)}: a known arm paying less than that per pull should wait, one paying more should be pulled instead. The bonus of ${f3(idx - mean)} is the value of what the next pulls may reveal; it shrinks as evidence piles up and grows with γ, because a patient player has longer to use what it learns.`,
          `从均匀先验出发，经过 ${s} 次成功和 ${f} 次失败后，信念为 Beta(${1 + s}, ${1 + f})，均值 ${f3(mean)}。它的指数是 ${f3(idx)}：每次报酬低于这个值的已知臂应该等待，高于这个值的已知臂应该改拉。${f3(idx - mean)} 的奖励是接下来几次拉动可能揭示的信息的价值；证据越多它越小，γ 越大它越大，因为有耐心的玩家有更长时间利用学到的东西。`,
        )}
      </p>
    </div>
  );
}

export function GittinsTable() {
  const { t } = useT();
  const rows = GITTINS_RECORDED;
  const bestDisc = rows.every((r) => BANDIT_POLICIES.every((p) => r.cells[p].discounted <= r.cells.gittins.discounted));
  const g = rows.find((r) => r.arms === 2 && r.gamma === 0.9)!.cells.greedy.dDiscounted;
  const k5 = rows.find((r) => r.arms === 5 && r.gamma === 0.95)!.cells.thompson.dRegret;
  return (
    <div className="space-y-2" data-gittins-table>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("Gittins index policy against greedy, UCB1 and Thompson sampling", "Gittins 指数策略与贪婪、UCB1 和汤普森采样的比较")}>
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("policy", "策略")}</th>
              {rows.map((r) => (
                <th key={`${r.arms}-${r.gamma}`} colSpan={3} className="border-l border-line px-2 font-normal">
                  {t(`${r.arms} arms, γ = ${r.gamma}`, `${r.arms} 个臂，γ = ${r.gamma}`)}
                </th>
              ))}
            </tr>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal" />
              {rows.map((r) => [
                <th key={`${r.arms}-${r.gamma}d`} className="border-l border-line px-2 font-normal">{t("discounted", "折扣")}</th>,
                <th key={`${r.arms}-${r.gamma}r`} className="px-2 font-normal">{t("regret", "遗憾")}</th>,
                <th key={`${r.arms}-${r.gamma}b`} className="px-2 font-normal">{t("best %", "最优 %")}</th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {BANDIT_POLICIES.map((p) => (
              <tr key={p} className="border-t border-line">
                <td className="pr-3">{policyName(p, t)}</td>
                {rows.map((r) => {
                  const c = r.cells[p];
                  const topD = Math.max(...BANDIT_POLICIES.map((q) => r.cells[q].discounted));
                  const lowR = Math.min(...BANDIT_POLICIES.map((q) => r.cells[q].regret));
                  return [
                    <td key={`${r.arms}-${r.gamma}d`} className={`border-l border-line px-2 text-right ${c.discounted === topD ? "font-bold" : ""}`}>{f3(c.discounted)}</td>,
                    <td key={`${r.arms}-${r.gamma}r`} className={`px-2 text-right ${c.regret === lowR ? "font-bold" : ""}`}>{c.regret.toFixed(1)}</td>,
                    <td key={`${r.arms}-${r.gamma}b`} className="px-2 text-right">{c.bestShare.toFixed(1)}</td>,
                  ];
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "500 bandits per column, arm means drawn uniformly on [0, 1] (seeds 40001 to 40500), 500 pulls each, every belief starting at Beta(1, 1); all four policies see the same arms and the same outcome of each arm's k-th pull. Discounted: mean of Σ γ^t μ(a_t); regret: mean of Σ (μ* − μ(a_t)) over the 500 pulls, undiscounted; best %: share of pulls on the best arm. Bold: best in the column. UCB1 is the rule √(2 ln t / n) with no tuning.",
          "每列 500 个老虎机，各臂均值在 [0, 1] 上均匀抽取（种子 40001 到 40500），每个拉 500 次，所有信念从 Beta(1, 1) 开始；四种策略看到相同的臂，以及每个臂第 k 次拉动的相同结果。折扣：Σ γ^t μ(a_t) 的均值；遗憾：500 次拉动上不折扣的 Σ (μ* − μ(a_t)) 的均值；最优 %：拉最优臂的比例。加粗：该列最佳。UCB1 是不调参的 √(2 ln t / n) 规则。",
        )}
      </p>
      <p className="text-sm">
        {t(
          `${bestDisc ? "The Gittins policy has the highest discounted reward in every column" : "The Gittins policy does not have the highest discounted reward in every column"}, as the theorem says it should on average; against greedy with 2 arms at γ = 0.9 the gap (${signed(g[0])} ± ${f3(g[1])}) is too small to see in 500 runs, because with two arms and a short horizon there is little to explore. On undiscounted regret it is not the best rule everywhere: at γ = 0.9 it explores for too short a time. Raising γ to 0.95 makes it explore longer, and with 5 arms its regret then beats Thompson sampling's (Thompson ${signed(k5[0], 1)} ± ${k5[1].toFixed(1)}). Greedy and untuned UCB1 trail both: greedy locks on early, and UCB1's bonus is far too large for rewards between 0 and 1.`,
          `${bestDisc ? "Gittins 策略在每一列的折扣奖励都最高" : "Gittins 策略并非在每一列的折扣奖励都最高"}，正如定理所说的平均意义上应当如此；在 2 个臂、γ = 0.9 时，它与贪婪的差距（${signed(g[0])} ± ${f3(g[1])}）太小，500 次运行看不出来，因为两个臂加上短视界没什么可探索的。在不折扣的遗憾上它并非处处最好：γ = 0.9 时它探索的时间太短。把 γ 提高到 0.95 会让它探索更久，5 个臂时它的遗憾就胜过汤普森采样（汤普森 ${signed(k5[0], 1)} ± ${k5[1].toFixed(1)}）。贪婪和不调参的 UCB1 都落后于两者：贪婪过早锁定，而 UCB1 的奖励对 0 到 1 之间的回报来说太大了。`,
        )}
      </p>
    </div>
  );
}
