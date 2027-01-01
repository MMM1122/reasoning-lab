"use client";
import { CorrelatedLab } from "./CorrelatedLab";
import { MatchingLab } from "./MatchingLab";
import { StackelbergLab } from "./StackelbergLab";
import { ShapleyLab } from "./ShapleyLab";
import { VotingLab } from "./VotingLab";
import { useEffect, useMemo, useState } from "react";
import { Fade } from "@/components/layout/Fade";
import { takeReopen } from "@/store/notebook";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { usePlayer } from "@/hooks/usePlayer";
import { GAMES, alphaBeta, buildTree, colBestResponses, dominantStrategy, minimax, mixedNash, paretoEfficient, pureNash, repeatedPD, rowBestResponses, tournament, type GameTreeNode, type MixedEquilibrium, type NormalFormGame, type PDStrategy } from "@/lib/algorithms/games";
import { TeX } from "@/components/mathematics/TeX";
import { DominanceLab } from "./DominanceLab";
import { ReplicatorLab } from "./ReplicatorLab";
import { Auctions } from "./Auctions";
import { VcgLab } from "./VcgLab";
import { StochasticGameLab } from "./StochasticGameLab";
import { CfrLab } from "./CfrLab";
import { MinimaxQLab } from "./MinimaxQLab";
import { Expectimax } from "./Expectimax";
import { MctsLab } from "./MctsLab";
import { DepthLimitedLab } from "./DepthLimitedLab";
import { QuiescenceLab } from "./QuiescenceLab";
import { MoveOrderLab } from "./MoveOrderLab";
import { SimControls, buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";


export function NormalFormLab({ init }: { init?: NormalFormGame } = {}) {
  const { t } = useT();
  const lab = useLab("multi-agent");
  const [gid, setGid] = useState(init ? "custom" : "prisoners");
  const [g, setG] = useState<NormalFormGame>(init ?? GAMES.prisoners);
  const nash = pureNash(g);
  const mixed = mixedNash(g);
  const pareto = paretoEfficient(g);
  const domR = dominantStrategy(g, "row");
  const domC = dominantStrategy(g, "col");
  const setPay = (i: number, j: number, k: 0 | 1, v: number) => setG({ ...g, payoffs: g.payoffs.map((row, a) => row.map((cell, b) => (a === i && b === j ? (k === 0 ? [v, cell[1]] : [cell[0], v]) : cell))) as [number, number][][] });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {Object.entries(GAMES).map(([k, v]) => (
          <button key={k} className={gid === k ? btnActive : buttonClass} onClick={() => (setGid(k), setG(v))}>
            {v.name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <table className="border border-line font-mono text-[12px]">
          <thead>
            <tr className="bg-surface text-muted">
              <th className="px-2 py-1 font-normal">{t("Row \\ Column", "行 \\ 列")}</th>
              {g.colActions.map((c) => (
                <th key={c} className="px-2 py-1 font-normal">
                  {c}
                  {domC !== null && g.colActions[domC] === c ? " (dom.)" : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {g.rowActions.map((r, i) => (
              <tr key={r} className="border-t border-line">
                <td className="px-2 py-1 text-muted">
                  {r}
                  {domR === i ? " (dom.)" : ""}
                </td>
                {g.colActions.map((_, j) => {
                  const isN = nash.some(([a, b]) => a === i && b === j);
                  const isP = pareto.some(([a, b]) => a === i && b === j);
                  const rowBR = rowBestResponses(g, j).includes(i);
                  const colBR = colBestResponses(g, i).includes(j);
                  return (
                    <td key={j} className={`px-2 py-2 text-center ${isN ? "outline outline-2 -outline-offset-4 outline-[var(--accent)]" : ""}`}>
                      <input type="number" value={g.payoffs[i][j][0]} onChange={(e) => setPay(i, j, 0, Number(e.target.value))} className={`w-12 rounded border bg-bg px-1 text-right ${rowBR ? "border-frontier text-frontier underline" : "border-line"}`} aria-label={`row payoff ${i},${j}`} />
                      ,{" "}
                      <input type="number" value={g.payoffs[i][j][1]} onChange={(e) => setPay(i, j, 1, Number(e.target.value))} className={`w-12 rounded border bg-bg px-1 text-right ${colBR ? "border-[var(--current)] text-warn underline" : "border-line"}`} aria-label={`column payoff ${i},${j}`} />
                      <div className="mt-0.5 text-[10px] text-muted">
                        {isN ? "Nash " : ""}
                        {isP ? "★Pareto" : ""}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="space-y-2 text-sm">
          <p className="font-mono text-[11px] text-muted">
            {t("Blue underline: row player's best response to that column. Amber underline: column player's best response to that row. Green box: both are best responses = pure Nash equilibrium.", "蓝色下划线：行玩家对该列的最佳回应。琥珀色下划线：列玩家对该行的最佳回应。绿框：双方都是最佳回应 = 纯策略纳什均衡。")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Metric label={t("pure Nash equilibria", "纯纳什均衡")} value={nash.length ? nash.map(([a, b]) => `(${g.rowActions[a]}, ${g.colActions[b]})`).join(" ") : t("none", "无")} tone={nash.length ? "accent" : "warn"} />
            <Metric label={t("dominant (row)", "占优（行）")} value={domR === null ? "—" : g.rowActions[domR]} />
            <Metric label={t("dominant (col)", "占优（列）")} value={domC === null ? "—" : g.colActions[domC]} />
          </div>
          {nash.length === 0 && (
            <p className="border-l-2 border-warn pl-3">
              {t(
                "No pure-strategy equilibrium: in every cell at least one player wants to switch (follow the underlines around the cycle). Nash's theorem still guarantees an equilibrium in mixed strategies — here each player randomises so the other is indifferent.",
                "没有纯策略均衡：每个格子里至少有一方想换（沿下划线绕一圈即可看到）。纳什定理仍保证存在混合策略均衡——这里每个玩家随机化，使对方无差别。",
              )}
            </p>
          )}
          {nash.some(([a, b]) => !pareto.some(([c, d]) => c === a && d === b)) && (
            <p className="border-l-2 border-err pl-3">{t("An equilibrium here is not Pareto efficient: individually rational choices lead to an outcome both players would prefer to change together.", "此处的均衡不是帕累托有效的：个体理性的选择导致双方都愿意共同改变的结果。")}</p>
          )}
          <MixedPanel g={g} eqs={mixed} />
          <button className={buttonClass} onClick={() => lab.save(`game: ${g.name}`, g, `Nash: ${JSON.stringify(nash)}; Pareto: ${JSON.stringify(pareto)}`)}>
            ✎ {t("Save experiment", "保存实验")}
          </button>
        </div>
      </div>
    </div>
  );
}

function MixedPanel({ g, eqs }: { g: NormalFormGame; eqs: MixedEquilibrium[] }) {
  const { t } = useT();
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const two = g.rowActions.length === 2 && g.colActions.length === 2;
  const A = (i: number, j: number) => g.payoffs[i][j][0];
  const B = (i: number, j: number) => g.payoffs[i][j][1];
  const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(3));
  const par = (x: number) => (x < 0 ? `(${x})` : String(x));
  const fully = eqs.find((e) => !e.pure && e.p.every((x) => x > 1e-9) && e.q.every((x) => x > 1e-9));
  return (
    <div className="border border-line bg-surface p-3">
      <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-muted">{t("All Nash equilibria (support enumeration)", "所有纳什均衡（支撑集枚举）")}</div>
      <table className="w-full font-mono text-[12px]">
        <thead>
          <tr className="text-left text-muted">
            <th className="pr-2">{t("row mix", "行混合")}</th>
            <th className="pr-2">{t("column mix", "列混合")}</th>
            <th className="pr-2">{t("payoffs", "收益")}</th>
            <th>{t("type", "类型")}</th>
          </tr>
        </thead>
        <tbody>
          {eqs.map((e, k) => (
            <tr key={k} className="border-t border-line">
              <td className="pr-2">{e.p.map((x, i) => `${g.rowActions[i]} ${pct(x)}`).join(", ")}</td>
              <td className="pr-2">{e.q.map((x, j) => `${g.colActions[j]} ${pct(x)}`).join(", ")}</td>
              <td className="pr-2">
                ({fmt(e.rowValue)}, {fmt(e.colValue)})
              </td>
              <td className={e.pure ? "text-accent" : "text-frontier"}>{e.pure ? t("pure", "纯") : t("mixed", "混合")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {two && fully && (
        <div className="mt-2 text-[12.5px]">
          <div className="font-mono text-[11px] text-muted">{t("Derivation (indifference principle)", "推导（无差别原则）")}</div>
          <TeX block>{`q\\cdot ${par(A(0, 0))} + (1-q)\\cdot ${par(A(0, 1))} = q\\cdot ${par(A(1, 0))} + (1-q)\\cdot ${par(A(1, 1))} \\;\\Rightarrow\\; q = ${fully.q[0].toFixed(3)}`}</TeX>
          <TeX block>{`p\\cdot ${par(B(0, 0))} + (1-p)\\cdot ${par(B(1, 0))} = p\\cdot ${par(B(0, 1))} + (1-p)\\cdot ${par(B(1, 1))} \\;\\Rightarrow\\; p = ${fully.p[0].toFixed(3)}`}</TeX>
          <p className="text-muted">
            {t(
              `q is the column player's probability of ${g.colActions[0]}: it is chosen so that the ROW player gets the same expected payoff from both rows, so the row player is willing to randomise. Likewise p (probability of ${g.rowActions[0]}) makes the column player indifferent. Each player's mix is determined by the opponent's payoffs, not their own.`,
              `q 是列玩家选择 ${g.colActions[0]} 的概率：它使行玩家从两行获得相同的期望收益，因此行玩家愿意随机化。同样，p（选择 ${g.rowActions[0]} 的概率）使列玩家无差别。每个玩家的混合由对手的收益决定，而非自己的收益。`,
            )}
          </p>
        </div>
      )}
      <p className="mt-1 text-[11px] text-muted">{t("Support enumeration is exact for nondegenerate games; in degenerate games (ties in payoffs) there can be infinitely many equilibria and only some are listed.", "支撑集枚举对非退化博弈是精确的；在退化博弈（收益有并列）中可能有无穷多个均衡，这里只列出部分。")}</p>
    </div>
  );
}

interface Laid {
  node: GameTreeNode;
  x: number;
  y: number;
  depth: number;
  parent: string | null;
}
function layout(root: GameTreeNode): Laid[] {
  const out: Laid[] = [];
  let leaf = 0;
  const leaves: GameTreeNode[] = [];
  const countLeaves = (n: GameTreeNode) => (n.children?.length ? n.children.forEach(countLeaves) : leaves.push(n));
  countLeaves(root);
  const L = leaves.length;
  const rec = (n: GameTreeNode, depth: number, parent: string | null): number => {
    let x: number;
    if (!n.children?.length) x = 4 + (92 * leaf++) / Math.max(1, L - 1);
    else {
      const xs = n.children.map((c) => rec(c, depth + 1, n.id));
      x = (xs[0] + xs[xs.length - 1]) / 2;
    }
    out.push({ node: n, x, y: 6 + depth * 16, depth, parent });
    return x;
  };
  rec(root, 0, null);
  return out;
}

export function GameTreeLab() {
  const { t } = useT();
  const [leavesText, setLeavesText] = useState("3 12 8 2 4 6 14 5 2");
  const [branching, setBranching] = useState(3);
  const [algo, setAlgo] = useState<"minimax" | "alphabeta">("alphabeta");
  const leaves = leavesText
    .split(/[\s,]+/)
    .map(Number)
    .filter((x) => Number.isFinite(x));
  const valid = leaves.length >= branching && Math.round(Math.log(leaves.length) / Math.log(branching)) === Math.log(leaves.length) / Math.log(branching);
  const tree = useMemo(() => (valid ? buildTree(leaves, branching) : buildTree([3, 12, 8, 2, 4, 6, 14, 5, 2], 3)), [leavesText, branching, valid]); // eslint-disable-line react-hooks/exhaustive-deps
  const res = useMemo(() => (algo === "minimax" ? minimax(tree, true) : alphaBeta(tree, true)), [tree, algo]);
  const nodes = useMemo(() => layout(tree), [tree]);
  const player = usePlayer(res.trace.visited.length + 1, { initialSpeed: 3, resetKey: `${algo}-${leavesText}` });
  const visitedNow = new Set(res.trace.visited.slice(0, player.index));
  const current = res.trace.visited[player.index - 1];
  const pruned = new Set(res.trace.pruned);
  const done = player.atEnd;
  const pos = Object.fromEntries(nodes.map((n) => [n.node.id, n]));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("leaf values (left to right)", "叶子值（从左到右）")}
          <input value={leavesText} onChange={(e) => setLeavesText(e.target.value)} className="w-72 rounded border border-line bg-bg px-2 py-1 font-mono text-xs" />
        </label>
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("branching", "分支数")}
          <select className={selectClass} value={branching} onChange={(e) => setBranching(Number(e.target.value))}>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
        </label>
        <button className={algo === "minimax" ? btnActive : buttonClass} onClick={() => setAlgo("minimax")}>
          Minimax
        </button>
        <button className={algo === "alphabeta" ? btnActive : buttonClass} onClick={() => setAlgo("alphabeta")}>
          Alpha-Beta
        </button>
        {!valid && <span className="font-mono text-[11px] text-err">{t("Leaf count must be a power of the branching factor.", "叶子数必须是分支数的幂。")}</span>}
      </div>
      <SimControls player={player} />
      <svg viewBox="0 0 100 60" className="w-full border border-line bg-bg/60" role="img" aria-label="Game tree">
        {nodes.map((n) =>
          n.parent ? <line key={n.node.id + "e"} x1={pos[n.parent].x} y1={pos[n.parent].y} x2={n.x} y2={n.y} stroke={done && pruned.has(n.node.id) ? "var(--error)" : "var(--border)"} strokeWidth={0.3} strokeDasharray={done && pruned.has(n.node.id) ? "1 1" : undefined} /> : null,
        )}
        {nodes.map((n) => {
          const isMax = n.depth % 2 === 0;
          const v = res.trace.values[n.node.id];
          const seen = visitedNow.has(n.node.id);
          const fill = n.node.id === current ? "var(--current)" : done && pruned.has(n.node.id) ? "var(--surface)" : seen ? "var(--explored)" : "var(--unvisited)";
          const ab = res.trace.alphaBeta[n.node.id];
          return (
            <g key={n.node.id}>
              {n.node.children?.length ? (
                <polygon points={isMax ? `${n.x},${n.y - 2.6} ${n.x - 2.8},${n.y + 2} ${n.x + 2.8},${n.y + 2}` : `${n.x},${n.y + 2.6} ${n.x - 2.8},${n.y - 2} ${n.x + 2.8},${n.y - 2}`} fill={fill} stroke="var(--accent-2)" strokeWidth={0.2} />
              ) : (
                <rect x={n.x - 2} y={n.y - 2} width={4} height={4} fill={fill} stroke="var(--accent-2)" strokeWidth={0.2} />
              )}
              <text x={n.x} y={n.y + (n.node.children?.length ? 5.6 : 5.4)} fontSize={2.3} textAnchor="middle" fill={done && pruned.has(n.node.id) ? "var(--error)" : "var(--text)"} fontFamily="var(--font-mono)">
                {!n.node.children?.length ? n.node.value : seen && done ? v : ""}
              </text>
              {algo === "alphabeta" && ab && seen && n.node.children?.length && (
                <text x={n.x + 3.4} y={n.y + 0.8} fontSize={1.7} fill="var(--muted)" fontFamily="var(--font-mono)">
                  α={Number.isFinite(ab.alpha) ? ab.alpha : "−∞"} β={Number.isFinite(ab.beta) ? ab.beta : "∞"}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-2">
        <Metric label={t("root value", "根值")} value={res.value} tone="accent" />
        <Metric label={t("nodes visited", "访问节点")} value={res.trace.visited.length} />
        <Metric label={t("nodes pruned", "剪枝节点")} value={res.trace.pruned.length} tone={res.trace.pruned.length ? "warn" : undefined} />
      </div>
      <p className="font-mono text-[11px] text-muted">{t("▲ MAX node, ▼ MIN node, □ leaf. Dashed red edges: subtrees alpha-beta never visits (shown at the end of the run). Prune when α ≥ β.", "▲ MAX 节点，▼ MIN 节点，□ 叶子。红色虚线：alpha-beta 从未访问的子树（运行结束时显示）。当 α ≥ β 时剪枝。")}</p>
    </div>
  );
}

const STRAT_NAMES: Record<PDStrategy, { en: string; zh: string }> = {
  alwaysC: { en: "Always Cooperate", zh: "总是合作" },
  alwaysD: { en: "Always Defect", zh: "总是背叛" },
  titForTat: { en: "Tit for Tat", zh: "以牙还牙" },
  random: { en: "Random", zh: "随机" },
};

export function RepeatedPDLab() {
  const { t, tb } = useT();
  const [a, setA] = useState<PDStrategy>("titForTat");
  const [b, setB] = useState<PDStrategy>("alwaysD");
  const [rounds, setRounds] = useState(50);
  const [seed, setSeed] = useState(1);
  const r = useMemo(() => repeatedPD(a, b, rounds, seed), [a, b, rounds, seed]);
  const all = Object.keys(STRAT_NAMES) as PDStrategy[];
  const tour = useMemo(() => tournament(all, rounds, seed), [rounds, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        {[
          [a, setA, "A"],
          [b, setB, "B"],
        ].map(([v, s, l]) => (
          <label key={l as string} className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("player", "玩家")} {l as string}
            <select className={selectClass} value={v as string} onChange={(e) => (s as (x: PDStrategy) => void)(e.target.value as PDStrategy)}>
              {all.map((k) => (
                <option key={k} value={k}>
                  {tb(STRAT_NAMES[k])}
                </option>
              ))}
            </select>
          </label>
        ))}
        <div className="w-40"><Slider label={t("rounds", "轮数")} value={rounds} min={5} max={200} onChange={setRounds} /></div>
        <div className="w-28"><Slider label="seed" value={seed} min={1} max={50} onChange={setSeed} /></div>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel title={t("Cumulative payoffs", "累计收益")}>
          <div className="h-52">
            <ResponsiveContainer>
              <LineChart data={r.history} title={t("Cumulative payoffs", "累计收益")} desc={t("Cumulative payoff of each player after every round of the repeated game." + CHART_KEYS.en, "重复博弈每一轮后两位玩家的累计收益。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
                <XAxis dataKey="round" stroke="var(--muted)" fontSize={10} />
                <YAxis stroke="var(--muted)" fontSize={10} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line dataKey="scoreA" name={`A: ${tb(STRAT_NAMES[a])}`} stroke="var(--accent)" dot={false} isAnimationActive={false} />
                <Line dataKey="scoreB" name={`B: ${tb(STRAT_NAMES[b])}`} stroke="var(--current)" dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted">
            {r.history.slice(0, 30).map((h) => `${h.a}${h.b}`).join(" ")}
            {r.history.length > 30 ? " …" : ""}
          </div>
        </Panel>
        <Panel title={t(`Round-robin tournament (${rounds} rounds per match, includes self-play)`, `循环赛（每场 ${rounds} 轮，含自我对局）`)}>
          <table className="w-full font-mono text-[12px]">
            <tbody>
              {Object.entries(tour)
                .sort((x, y) => y[1] - x[1])
                .map(([k, v]) => (
                  <tr key={k} className="border-t border-line/50">
                    <td className="py-1">{tb(STRAT_NAMES[k as PDStrategy])}</td>
                    <td className="py-1 text-right">{v}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="mt-2 text-[12px] text-muted">{t("Always Defect never loses a single match, yet Tit for Tat can score more in total because it earns mutual cooperation with cooperative partners. Results depend on the population — this tiny tournament is an illustration, not a general verdict.", "总是背叛从不输掉单场比赛，但以牙还牙总分可能更高，因为它能与合作者达成互惠合作。结果依赖于参赛群体——这个小型循环赛只是示例，不是普遍结论。")}</p>
        </Panel>
      </div>
    </div>
  );
}

export function GamesTabs() {
  const { t } = useT();
  const [tab, setTab] = useState<"nf" | "tree" | "pd" | "dyn" | "ce" | "auction" | "vote" | "match" | "commit" | "coop" | "stoch" | "poker">("nf");
  const [init, setInit] = useState<{ k: number; g?: NormalFormGame }>({ k: 0 });
  useEffect(() => {
    const re = takeReopen<NormalFormGame>("multi-agent");
    if (re && "payoffs" in re) {
      setTab("nf");
      setInit({ k: 1, g: re });
    }
  }, []);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className={tab === "nf" ? btnActive : buttonClass} onClick={() => setTab("nf")}>
          {t("Payoff matrices", "收益矩阵")}
        </button>
        <button className={tab === "tree" ? btnActive : buttonClass} onClick={() => setTab("tree")}>
          {t("Game tree: minimax & alpha-beta", "博弈树：极小极大与 alpha-beta")}
        </button>
        <button className={tab === "pd" ? btnActive : buttonClass} onClick={() => setTab("pd")}>
          {t("Repeated Prisoner's Dilemma", "重复囚徒困境")}
        </button>
        <button className={tab === "dyn" ? btnActive : buttonClass} onClick={() => setTab("dyn")}>
          {t("Dominance & fictitious play", "占优与虚拟博弈")}
        </button>
        <button className={tab === "ce" ? btnActive : buttonClass} onClick={() => setTab("ce")}>
          {t("Correlated equilibria", "相关均衡")}
        </button>
        <button className={tab === "auction" ? btnActive : buttonClass} onClick={() => setTab("auction")}>
          {t("Auctions", "拍卖")}
        </button>
        <button className={tab === "vote" ? btnActive : buttonClass} onClick={() => setTab("vote")}>
          {t("Voting", "投票")}
        </button>
        <button className={tab === "match" ? btnActive : buttonClass} onClick={() => setTab("match")}>
          {t("Stable matching", "稳定匹配")}
        </button>
        <button className={tab === "commit" ? btnActive : buttonClass} onClick={() => setTab("commit")}>
          {t("Commitment", "承诺")}
        </button>
        <button className={tab === "coop" ? btnActive : buttonClass} onClick={() => setTab("coop")}>
          {t("Cooperative games", "合作博弈")}
        </button>
        <button className={tab === "stoch" ? btnActive : buttonClass} onClick={() => setTab("stoch")}>
          {t("Stochastic games", "随机博弈")}
        </button>
        <button className={tab === "poker" ? btnActive : buttonClass} onClick={() => setTab("poker")}>
          {t("Hidden information", "隐藏信息")}
        </button>
      </div>
      <Fade k={tab}>{tab === "nf" ? <NormalFormLab key={init.k} init={init.g} /> : tab === "tree" ? (
          <div className="space-y-6">
            <GameTreeLab />
            <DepthLimitedLab />
            <QuiescenceLab />
            <MoveOrderLab />
            <Expectimax />
            <MctsLab />
          </div>
        ) : tab === "pd" ? (
          <div className="space-y-4">
            <RepeatedPDLab />
            <ReplicatorLab />
          </div>
        ) : tab === "ce" ? <CorrelatedLab /> : tab === "auction" ? (
          <div className="space-y-8">
            <Auctions />
            <VcgLab />
          </div>
        ) : tab === "vote" ? <VotingLab /> : tab === "match" ? <MatchingLab /> : tab === "commit" ? <StackelbergLab /> : tab === "coop" ? <ShapleyLab /> : tab === "stoch" ? (
          <div className="space-y-8">
            <StochasticGameLab />
            <MinimaxQLab />
          </div>
        ) : tab === "poker" ? <CfrLab /> : <DominanceLab />}</Fade>
    </div>
  );
}
