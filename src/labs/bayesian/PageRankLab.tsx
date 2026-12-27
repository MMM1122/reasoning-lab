"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { directRank, parseLinks, powerIteration, PR_CAP, PR_DAMPINGS, PR_GRAPHS, PR_TOL, type Dangling, type PrRow } from "@/lib/algorithms/pagerank";

/** prRow for every graph (and the dangling graph with mass dropped); recomputed by a unit test. */
export const PR_RECORDED: PrRow[] = [
  { graph: "web", dangling: "spread", cells: [{ d: 0.5, converged: 15, ratio: 0.25, gap: 0, total: 1 }, { d: 0.85, converged: 30, ratio: 0.425, gap: 0, total: 1 }, { d: 0.95, converged: 38, ratio: 0.475, gap: 0, total: 1 }, { d: 0.99, converged: 42, ratio: 0.495, gap: 0, total: 1 }, { d: 1, converged: 42, ratio: 0.5, gap: null, total: 1 }] },
  { graph: "dangling", dangling: "spread", cells: [{ d: 0.5, converged: 13, ratio: 0.3018, gap: 0, total: 1 }, { d: 0.85, converged: 21, ratio: 0.4198, gap: 0, total: 1 }, { d: 0.95, converged: 24, ratio: 0.5803, gap: 0, total: 1 }, { d: 0.99, converged: 26, ratio: 0.5496, gap: 0, total: 1 }, { d: 1, converged: 26, ratio: 0.5552, gap: null, total: 1 }] },
  { graph: "dangling", dangling: "drop", cells: [{ d: 0.5, converged: 99, ratio: 0.8861, gap: null, total: 0 }, { d: 0.85, converged: 82, ratio: 0.8601, gap: null, total: 0 }, { d: 0.95, converged: 90, ratio: 0.874, gap: null, total: 0 }, { d: 0.99, converged: 96, ratio: 0.8823, gap: null, total: 0 }, { d: 1, converged: 98, ratio: 0.8846, gap: null, total: 0 }] },
  { graph: "traps", dangling: "spread", cells: [{ d: 0.5, converged: 22, ratio: 0.5, gap: 0, total: 1 }, { d: 0.85, converged: 91, ratio: 0.85, gap: 0, total: 1 }, { d: 0.95, converged: 284, ratio: 0.95, gap: 0, total: 1 }, { d: 0.99, converged: 1445, ratio: 0.99, gap: 0, total: 1 }, { d: 1, converged: null, ratio: 1, gap: null, total: 1 }] },
  { graph: "cycle", dangling: "spread", cells: [{ d: 0.5, converged: 22, ratio: 0.5, gap: 0, total: 1 }, { d: 0.85, converged: 91, ratio: 0.85, gap: 0, total: 1 }, { d: 0.95, converged: 284, ratio: 0.95, gap: 0, total: 1 }, { d: 0.99, converged: 1445, ratio: 0.99, gap: 0, total: 1 }, { d: 1, converged: null, ratio: 1, gap: null, total: 1 }] },
];

const f4 = (x: number) => x.toFixed(4);

/** An editable link graph and the surfer's distribution, iteration by iteration. */
export function PageRankExplorer({ initialGraph = "web", initialD = 0.85, initialIter = 0, initialDangling = "spread" as Dangling }: { initialGraph?: string; initialD?: number; initialIter?: number; initialDangling?: Dangling }) {
  const { t } = useT();
  const [preset, setPreset] = useState(initialGraph);
  const [src, setSrc] = useState(PR_GRAPHS.find((g) => g.id === initialGraph)!.src);
  const [d, setD] = useState(initialD);
  const [dangling, setDangling] = useState<Dangling>(initialDangling);
  const [iter, setIter] = useState(initialIter);
  const parsed = useMemo(() => parseLinks(src), [src]);
  const g = "error" in parsed ? null : parsed;
  const res = useMemo(() => (g ? powerIteration(g, d, dangling, 0, PR_TOL, PR_CAP) : null), [g, d, dangling]);
  const direct = useMemo(() => (g && dangling === "spread" ? directRank(g, d) : null), [g, d, dangling]);
  const presetName: Record<string, string> = { web: t("small web: one strongly linked core", "小型网络：一个紧密链接的核心"), dangling: t("a page with no out-links", "一个没有外链的页面"), traps: t("two closed groups", "两个封闭的组"), cycle: t("a four-page cycle", "四页循环") };
  const last = res ? res.history.length - 1 : 0;
  const k = Math.min(iter, last);
  const r = res ? res.history[k] : [];
  const max = Math.max(...r, ...(direct ?? []), 1e-9);
  return (
    <div className="space-y-3 border border-line p-3" data-pr={res && g ? `${g.pages.join("")}|${d.toFixed(2)}|${dangling}|${k}/${last}|${res.converged ?? "none"}|${res.ratio === null ? "none" : res.ratio.toFixed(4)}|${res.rank.map(f4).join(",")}` : "error"}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("link graph", "链接图")}</span>
          <select
            className={`${selectClass} max-w-full`}
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value);
              setSrc(PR_GRAPHS.find((x) => x.id === e.target.value)!.src);
              setIter(0);
            }}
          >
            {PR_GRAPHS.map((x) => (
              <option key={x.id} value={x.id}>
                {presetName[x.id]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("dangling pages", "悬空页面")}</span>
          <select className={`${selectClass} max-w-full`} value={dangling} onChange={(e) => setDangling(e.target.value as Dangling)}>
            <option value="spread">{t("jump to a random page", "跳到随机页面")}</option>
            <option value="drop">{t("lose the probability", "丢掉这部分概率")}</option>
          </select>
        </label>
        <div className="min-w-40">
          <Slider label={t("damping d", "阻尼 d")} value={d} min={0.5} max={1} step={0.01} onChange={setD} format={(v) => v.toFixed(2)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("iteration", "迭代")} value={k} min={0} max={Math.max(1, last)} onChange={setIter} format={(v) => `${v} / ${last}`} />
        </div>
      </div>
      <label className="flex flex-col gap-0.5 text-xs">
        <span className="font-mono text-muted">{t('links, one page per line ("A: B C" means A links to B and C)', "链接，每行一个页面（“A: B C”表示 A 链接到 B 和 C）")}</span>
        <textarea className="h-28 w-full max-w-md border border-line bg-surface p-2 font-mono text-xs" value={src} onChange={(e) => (setSrc(e.target.value), setIter(0))} spellCheck={false} />
      </label>
      {"error" in parsed ? (
        <p className="text-sm text-err" role="alert">
          {t(parsed.error, `无法读取：${parsed.error}`)}
        </p>
      ) : (
        g &&
        res && (
          <>
            <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("rank of each page", "每个页面的排名值")}>
              <table className="font-mono text-xs">
                <thead>
                  <tr className="whitespace-nowrap text-left text-muted">
                    <th className="pr-3 font-normal">{t("page", "页面")}</th>
                    <th className="pr-3 font-normal">{t("links to", "链接到")}</th>
                    <th className="pr-3 font-normal">{t(`surfer's distribution at iteration ${k}`, `第 ${k} 次迭代时冲浪者的分布`)}</th>
                    <th className="font-normal">{t("direct solve", "直接求解")}</th>
                  </tr>
                </thead>
                <tbody>
                  {g.pages.map((p, i) => (
                    <tr key={p} className="border-t border-line">
                      <td className="pr-3">{p}</td>
                      <td className="whitespace-nowrap pr-3">{g.out[i].length ? g.out[i].map((j) => g.pages[j]).join(" ") : <span className="text-warn">{t("none (dangling)", "无（悬空）")}</span>}</td>
                      <td className="pr-3">
                        <div className="flex items-center gap-2">
                          <span className="w-12">{f4(r[i])}</span>
                          <span className="inline-block h-2 bg-[var(--series-1)]" style={{ width: `${(80 * r[i]) / max}px` }} aria-hidden />
                        </div>
                      </td>
                      <td>{direct ? f4(direct[i]) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm">
              {t(
                `The surfer starts on page ${g.pages[0]}. ${res.converged !== null ? `The distribution stops changing (L1 change below ${PR_TOL}) after ${res.converged} iterations, and the late changes shrink by a factor of about ${res.ratio?.toFixed(3)} per step.` : `After ${PR_CAP} iterations it is still changing: the changes shrink by a factor of ${res.ratio?.toFixed(3)} per step, so it never settles.`} The ranks sum to ${f4(res.rank.reduce((a, b) => a + b, 0))}.${dangling === "drop" && g.out.some((o) => o.length === 0) ? " Every visit to a dangling page loses that probability, so all of the rank drains away and the 'converged' vector is all zeros." : direct ? " The direct solve of the linear system gives the same stationary distribution." : d === 1 ? " With d = 1 there is no teleport, so the linear system has no unique solution to compare with." : ""}`,
                `冲浪者从页面 ${g.pages[0]} 出发。${res.converged !== null ? `分布在 ${res.converged} 次迭代后不再变化（L1 变化小于 ${PR_TOL}），后期的变化每步大约缩小为原来的 ${res.ratio?.toFixed(3)} 倍。` : `${PR_CAP} 次迭代后仍在变化：变化每步缩小为原来的 ${res.ratio?.toFixed(3)} 倍，所以永远不会稳定。`}各排名值之和为 ${f4(res.rank.reduce((a, b) => a + b, 0))}。${dangling === "drop" && g.out.some((o) => o.length === 0) ? "每次访问悬空页面都会丢掉那部分概率，于是全部排名值都流失了，“收敛”的向量全是零。" : direct ? "直接求解线性方程组得到同样的平稳分布。" : d === 1 ? "d = 1 时没有随机跳转，线性方程组没有唯一解可供比较。" : ""}`,
              )}
            </p>
          </>
        )
      )}
    </div>
  );
}

/** Iterations to converge across graphs and damping factors. */
export function PageRankTable({ rows = PR_RECORDED }: { rows?: PrRow[] }) {
  const { t } = useT();
  const name = (r: PrRow) =>
    r.graph === "web" ? t("small web", "小型网络") : r.graph === "traps" ? t("two closed groups", "两个封闭的组") : r.graph === "cycle" ? t("four-page cycle", "四页循环") : r.dangling === "spread" ? t("dangling page, jump", "悬空页面，跳转") : t("dangling page, lose it", "悬空页面，丢弃");
  const traps = rows.find((r) => r.graph === "traps")!;
  const c85 = traps.cells.find((c) => c.d === 0.85)!,
    c99 = traps.cells.find((c) => c.d === 0.99)!;
  const web = rows.find((r) => r.graph === "web")!;
  return (
    <div className="space-y-2" data-pr-table={rows.map((r) => `${r.graph}-${r.dangling}:${r.cells.map((c) => c.converged ?? "x").join("/")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("PageRank convergence table", "PageRank 收敛表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("graph", "图")}</th>
              {PR_DAMPINGS.map((d) => (
                <th key={d} className="whitespace-nowrap pr-3 font-normal">
                  d = {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.graph}-${r.dangling}`} className="border-t border-line">
                <td className="pr-3">{name(r)}</td>
                {r.cells.map((c) => (
                  <td key={c.d} className={`whitespace-nowrap pr-3 ${c.converged === null || c.total < 0.5 ? "text-err" : ""}`}>
                    {c.converged === null ? t("never", "不收敛") : c.converged} ({c.ratio})
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `iterations until the L1 change falls below ${PR_TOL}, starting with the surfer on page A, capped at ${PR_CAP} (the late ratio of successive changes in parentheses); every converged run with the jump rule agrees with the direct linear solve to 0.00001; the "lose it" rows converge to all zeros`,
          `L1 变化降到 ${PR_TOL} 以下所需的迭代次数，冲浪者从页面 A 出发，上限 ${PR_CAP}（括号内为后期相邻变化之比）；采用跳转规则且收敛的每次运行都与直接线性求解相差不到 0.00001；“丢弃”各行收敛到全零`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `The error of power iteration shrinks each step by the size of the chain's second-largest eigenvalue, and the ratios in parentheses measure it. It is a known result that damping caps that size at d, and a graph with two closed groups or a cycle reaches the cap: there, going from d = 0.85 to 0.99 takes ${c85.converged} to ${c99.converged!.toLocaleString("en")} iterations, and with d = 1 the surfer's distribution never settles (here it cycles inside the group it starts in). On the small web the structure itself mixes fast (ratio ${web.cells[4].ratio} even at d = 1), so damping barely matters. Damping also makes the answer unique: without it, which closed group the surfer starts in decides the ranks. A dangling page needs a rule as well, or its rank simply leaks out of the chain until nothing is left.`,
          `幂迭代的误差每步按链的第二大特征值的大小缩小，括号里的比值测量的就是它。已知阻尼把这个大小限制在 d 以内，而有两个封闭组或一个循环的图会达到这个上限：在那里，从 d = 0.85 到 0.99 所需迭代从 ${c85.converged} 次增加到 ${c99.converged!.toLocaleString("en")} 次；d = 1 时冲浪者的分布永不稳定（这里它在出发所在的组内循环）。在小型网络上，结构本身混合得很快（即使 d = 1 比值也只有 ${web.cells[4].ratio}），所以阻尼几乎无关紧要。阻尼还使答案唯一：没有它，冲浪者从哪个封闭组出发会决定排名。悬空页面也需要一条规则，否则它的排名值会从链中漏光。`,
        )}
      </p>
    </div>
  );
}

/** PageRank as a Markov chain. */
export function PageRankLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const traps = PR_RECORDED.find((r) => r.graph === "traps")!;
  const a = traps.cells.find((c) => c.d === 0.85)!.converged!,
    b = traps.cells.find((c) => c.d === 0.99)!.converged!;
  const factor = Math.round(b / a);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-pr-lab>
      <h3 className="font-medium">{t("PageRank: the stationary distribution of a random surfer", "PageRank：随机冲浪者的平稳分布")}</h3>
      <p className="text-sm">
        {t(
          "A Markov chain's stationary distribution is the long-run share of time it spends in each state. PageRank applies this to links: a surfer follows a random link from the current page with probability d and jumps to a random page otherwise, and a page's rank is the long-run probability of finding the surfer there. Power iteration simply moves the surfer's distribution forward one step at a time until it stops changing.",
          "马尔可夫链的平稳分布是它长期停留在每个状态的时间比例。PageRank 把这一思想用于链接：冲浪者以概率 d 从当前页面随机点一个链接，否则随机跳到某个页面；一个页面的排名值就是长期来看在那里找到冲浪者的概率。幂迭代只是把冲浪者的分布一步一步向前推进，直到它不再变化。",
        )}
      </p>
      <TeX block>{"r_{k+1}(j) = \\frac{1-d}{n} + d \\sum_{i \\to j} \\frac{r_k(i)}{\\mathrm{out}(i)} + d\\,\\frac{1}{n}\\sum_{i\\ \\text{dangling}} r_k(i)"}</TeX>
      <p className="text-sm">
        {t(
          "r_k(i) is the probability that the surfer is on page i after k steps, n is the number of pages, out(i) is how many links page i has, and the sum over i → j runs over the pages linking to j. The last term sends the surfer from a page with no links to a random page. A fixed point, where one more step leaves r unchanged, satisfies a linear system that can also be solved directly.",
          "r_k(i) 是 k 步之后冲浪者在页面 i 的概率，n 是页面数，out(i) 是页面 i 的链接数，对 i → j 的求和遍历所有链接到 j 的页面。最后一项把冲浪者从没有链接的页面送到随机页面。不动点（再走一步 r 也不变）满足一个线性方程组，它也可以直接求解。",
        )}
      </p>
      <PageRankExplorer />
      <Predict
        question={{
          en: `On the graph with two closed groups (A ↔ B, C ↔ D, and E linking into both), power iteration needs ${a} iterations to converge at d = 0.85. How many does it need at d = 0.99?`,
          zh: `在有两个封闭组的图上（A ↔ B、C ↔ D，E 链接到两组），d = 0.85 时幂迭代需要 ${a} 次迭代才收敛。d = 0.99 时需要多少次？`,
        }}
        options={[
          { en: "About the same: the graph has not changed", zh: "差不多：图没有变" },
          { en: `About ${factor} times as many`, zh: `大约 ${factor} 倍` },
          { en: "It never converges", zh: "永不收敛" },
        ]}
        answer={b !== null && factor > 3 ? 1 : 0}
        explanation={{
          en: `${b.toLocaleString("en")} iterations, about ${factor} times as many. Each step shrinks the error by about d here, because the cycles inside the closed groups give the undamped chain eigenvalues of size 1, so reaching ${PR_TOL} takes about ln(${PR_TOL}) / ln(d) steps: roughly 85 at 0.85 and 1,375 at 0.99. It does still converge, because any d below 1 keeps the factor below 1.`,
          zh: `${b.toLocaleString("en")} 次迭代，大约 ${factor} 倍。这里每步误差大约缩小为原来的 d 倍，因为封闭组内的循环使未加阻尼的链有大小为 1 的特征值，所以达到 ${PR_TOL} 大约需要 ln(${PR_TOL}) / ln(d) 步：0.85 时约 85 步，0.99 时约 1,375 步。它仍然会收敛，因为任何小于 1 的 d 都使缩小因子小于 1。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <PageRankTable />}
    </div>
  );
}
