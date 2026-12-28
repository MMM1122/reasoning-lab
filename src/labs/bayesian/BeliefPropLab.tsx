"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { posteriorMarginals } from "@/lib/algorithms/bayes";
import { BP_CASES, BP_LOOPY_KEYS, BP_TREE_KEYS, bpTable, factorGraph, loopyBp, treeBp } from "@/lib/algorithms/bp";

const CASE_NAMES: Record<string, [string, string]> = {
  burglary: ["Burglary alarm, John and Mary call", "盗窃警报，John 和 Mary 都打来电话"],
  medical: ["Medical test, first test positive", "医学检测，第一次检测阳性"],
  chain: ["Chain X → Y → Z, Z observed true", "链 X → Y → Z，观察到 Z 为真"],
  credit: ["Credit risk, risk alert raised (one loop)", "信用风险，风险警报响起（一个环）"],
  diamond: ["Diamond A → B, C → D, D observed (one tight loop)", "菱形 A → B、C → D，观察到 D（一个紧的环）"],
};

const f3 = (x: number) => x.toFixed(3);
const fname = (id: string) => `f(${id.slice(1)})`;

/** Step through exact belief propagation on a polytree, message by message. */
export function BpExplorer({ initialCase = "burglary", initialStep }: { initialCase?: string; initialStep?: number }) {
  const { t } = useT();
  const [key, setKey] = useState(initialCase);
  const c = useMemo(() => BP_CASES[key](), [key]);
  const g = useMemo(() => factorGraph(c.net, c.evidence), [c]);
  const run = useMemo(() => treeBp(g), [g]);
  const exact = useMemo(() => posteriorMarginals(c.net, c.evidence), [c]);
  const [step, setStep] = useState(initialStep ?? 1);
  const at = Math.min(step, run.messages.length);
  const sent = run.messages.slice(0, at);
  // a variable's belief is known once every factor it belongs to has sent it a message
  const belief = (v: string) => {
    const fs = g.edges.filter(([, w]) => w === v).map(([fi]) => g.factors[fi].id);
    const got = sent.filter((m) => m.kind === "fv" && m.to === v);
    if (got.length < fs.length) return null;
    if (v in c.evidence) return c.evidence[v] ? 1 : 0;
    let a = 1,
      b = 1;
    for (const m of got) {
      a *= m.value[0];
      b *= m.value[1];
    }
    return a / (a + b);
  };
  const beliefs = g.vars.map(belief);
  const cur = at > 0 ? run.messages[at - 1] : null;
  const name = (x: string) => (x.startsWith("f") && g.factors.some((f) => f.id === x) ? fname(x) : x);
  return (
    <div className="space-y-2 border border-line p-3" data-bp={`${key}|${at}/${run.messages.length}|${beliefs.map((b) => (b === null ? "-" : f3(b))).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("network", "网络")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => (setKey(e.target.value), setStep(1))}>
            {BP_TREE_KEYS.map((k) => (
              <option key={k} value={k}>
                {t(...CASE_NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after message", "执行到第几条消息后")} value={at} min={0} max={run.messages.length} onChange={setStep} />
        </div>
      </div>
      <p className="text-sm">
        {!cur
          ? t(
              `One factor per conditional probability table: ${g.factors.map((f) => `${fname(f.id)} over ${f.scope.join(", ")}`).join("; ")}. Evidence: ${Object.entries(c.evidence)
                .map(([v, x]) => `${v} = ${x}`)
                .join(", ")}. A message can be sent once its sender has heard from all its other neighbours, so the leaves go first.`,
              `每个条件概率表一个因子：${g.factors.map((f) => `${fname(f.id)} 作用于 ${f.scope.join("、")}`).join("；")}。证据：${Object.entries(c.evidence)
                .map(([v, x]) => `${v} = ${x ? "真" : "假"}`)
                .join("，")}。发送者从其他所有邻居那里收到消息后才能发出消息，所以叶子先发。`,
            )
          : cur.kind === "vf"
            ? t(
                `${cur.from} → ${name(cur.to)}: the product of the messages ${cur.from} has from its other factors${cur.from in c.evidence ? ", times its evidence" : ""}, normalised: (${f3(cur.value[0])}, ${f3(cur.value[1])}) for (true, false).`,
                `${cur.from} → ${name(cur.to)}：${cur.from} 从其他因子收到的消息之积${cur.from in c.evidence ? "，再乘以它的证据" : ""}，归一化后：(${f3(cur.value[0])}, ${f3(cur.value[1])})，依次对应（真，假）。`,
              )
            : t(
                `${name(cur.from)} → ${cur.to}: multiply the table by the messages from its other variables and sum them out, normalised: (${f3(cur.value[0])}, ${f3(cur.value[1])}) for (true, false).`,
                `${name(cur.from)} → ${cur.to}：把表乘以来自其他变量的消息，再把那些变量求和消去，归一化后：(${f3(cur.value[0])}, ${f3(cur.value[1])})，依次对应（真，假）。`,
              )}
      </p>
      <ol className="list-none font-mono text-[11px]">
        {run.messages.map((m, k) => (
          <li key={k} className={k === at - 1 ? "bg-accent/10" : k >= at ? "text-muted opacity-50" : ""}>
            {k + 1}. {name(m.from)} → {name(m.to)} {k < at ? `(${f3(m.value[0])}, ${f3(m.value[1])})` : ""}
          </li>
        ))}
      </ol>
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap font-mono text-[11.5px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("variable", "变量")}</th>
              <th className="pr-3 font-normal">{t("belief P(true)", "信念 P(真)")}</th>
              <th className="font-normal">{t("enumeration", "枚举")}</th>
            </tr>
          </thead>
          <tbody>
            {g.vars.map((v, i) => (
              <tr key={v} className="border-t border-line">
                <td className="pr-3">{v}</td>
                <td className="pr-3">{beliefs[i] === null ? t("waiting", "等待中") : f3(beliefs[i]!)}</td>
                <td>{f3(exact[v])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {at === run.messages.length && (
        <p className="text-sm">
          {t(
            `All ${run.messages.length} messages sent, two per edge of the factor graph. Every belief matches enumeration exactly, at a cost that grows linearly with the size of the network rather than exponentially.`,
            `全部 ${run.messages.length} 条消息已发出，因子图的每条边两条。每个信念都与枚举完全一致，而代价随网络规模线性增长，而不是指数增长。`,
          )}
        </p>
      )}
    </div>
  );
}

/** Loopy belief propagation: beliefs over iterations against the exact posterior. */
export function LoopyChart({ initialCase = "credit" }: { initialCase?: string }) {
  const { t } = useT();
  const [key, setKey] = useState(initialCase);
  const c = BP_CASES[key]();
  const hidden = c.net.nodes.map((n) => n.id).filter((v) => !(v in c.evidence));
  const [pick, setPick] = useState<string | null>(null);
  const v = pick && hidden.includes(pick) ? pick : key === "credit" ? "Default" : hidden[0];
  const run = loopyBp(factorGraph(c.net, c.evidence));
  const exact = posteriorMarginals(c.net, c.evidence)[v];
  const data = run.history.slice(0, 41).map((h, it) => ({ it, belief: h[v] }));
  const last = run.history.at(-1)![v];
  return (
    <div className="space-y-2 border border-line p-3" data-loopy={`${key}|${v}|${run.iterations}|${last.toFixed(4)}|${exact.toFixed(4)}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("network", "网络")}</span>
          <select className={`${selectClass} max-w-full`} value={key} onChange={(e) => (setKey(e.target.value), setPick(null))}>
            {BP_LOOPY_KEYS.map((k) => (
              <option key={k} value={k}>
                {t(...CASE_NAMES[k])}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("variable", "变量")}</span>
          <select className={`${selectClass} max-w-full`} value={v} onChange={(e) => setPick(e.target.value)}>
            {hidden.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </label>
      </div>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t(`P(${v} = true) after each round of updates; dashed: the exact posterior`, `每轮更新后的 P(${v} = 真)；虚线：精确后验`)}</figcaption>
        <div className="h-48 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Loopy belief over iterations", "环状信念随迭代变化")} desc={t(`The belief that ${v} is true after each round of loopy belief propagation, with a dashed line at the exact posterior.` + CHART_KEYS.en, `每轮环状信念传播后 ${v} 为真的信念，虚线为精确后验。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="it" type="number" domain={[0, data.length - 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("iteration", "迭代"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <ReferenceLine y={exact} stroke="var(--muted)" strokeDasharray="3 3" />
              <Line type="linear" dataKey="belief" name={t("belief", "信念")} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm">
        {t(
          `After ${run.iterations} rounds the messages stop changing: P(${v}) = ${last.toFixed(4)}, against ${exact.toFixed(4)} exactly, an error of ${Math.abs(last - exact).toFixed(4)}.`,
          `${run.iterations} 轮后消息不再变化：P(${v}) = ${last.toFixed(4)}，精确值为 ${exact.toFixed(4)}，误差 ${Math.abs(last - exact).toFixed(4)}。`,
        )}
      </p>
    </div>
  );
}

/** Loopy belief propagation on five networks: how far its fixed point is from the exact posteriors. */
export function BpTable() {
  const { t } = useT();
  const rows = bpTable();
  return (
    <div className="space-y-2" data-bp-table={rows.map((r) => `${r.key}:${r.loop ? 1 : 0}/${r.iterations}/${r.maxError.toFixed(4)}/${r.worst}`).join(";")}>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("network and evidence", "网络与证据")}</th>
              <th className="pr-3 font-normal">{t("loop", "环")}</th>
              <th className="pr-3 font-normal">{t("rounds", "轮数")}</th>
              <th className="font-normal">{t("largest error (variable)", "最大误差（变量）")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="min-w-36 pr-3">{t(...CASE_NAMES[r.key])}</td>
                <td className="pr-3">{r.loop ? t("yes", "有") : t("no", "无")}</td>
                <td className="pr-3">{r.iterations}</td>
                <td className="whitespace-nowrap">{r.maxError < 1e-12 ? t("0 (exact)", "0（精确）") : `${r.maxError.toFixed(4)} (${r.worst})`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "flooding schedule: every message recomputed each round from the previous round's, starting from uniform messages, until no message changes by 10⁻¹⁰; error = largest |belief − exact posterior| over the unobserved variables",
          "泛洪调度：从均匀消息开始，每轮都用上一轮的消息重算所有消息，直到没有消息的变化超过 10⁻¹⁰；误差 = 未观察变量上 |信念 − 精确后验| 的最大值",
        )}
      </p>
      <p className="text-sm">
        {t(
          "On the three polytrees the flooding schedule reaches the exact posteriors once messages have crossed the network, in a few rounds. On the credit network, whose one loop runs Economy → IncomeStable → Default ← DebtBurden ← Economy, the fixed point is close but not exact (Default is off by 0.0039). In the diamond, where B and C are both strong copies of A, the error is 0.0908: each message treats its senders' information as independent, but around a loop the same evidence comes back by two routes and is mis-counted. Loopy belief propagation has no general guarantee to converge or to be accurate; it is still widely used because each round is cheap and, on many networks with long loops, the answer is good. When exactness matters, the loops can be removed by clustering variables into a junction tree, at a cost exponential in the cluster size.",
          "在三个多树上，泛洪调度在消息穿过整个网络之后（几轮之内）就得到精确后验。在信用网络上，它唯一的环是 Economy → IncomeStable → Default ← DebtBurden ← Economy，不动点很接近但不精确（Default 偏差 0.0039）。在菱形网络中，B 和 C 都是 A 的强复制，误差为 0.0908：每条消息都把发送者的信息当作相互独立，但在环上同一证据会沿两条路线回来，被错误地计数。环状信念传播一般既不保证收敛也不保证准确；它仍被广泛使用，因为每轮代价很低，而且在许多环很长的网络上结果不错。需要精确时，可以把变量聚成联结树（junction tree）来消除环，代价随簇的大小指数增长。",
        )}
      </p>
    </div>
  );
}

/** Belief propagation: exact on polytrees, approximate with loops. */
export function BeliefPropLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-bp-lab>
      <h3 className="font-medium">{t("Belief propagation: passing messages instead of summing the joint", "信念传播：传递消息而不是对联合分布求和")}</h3>
      <p className="text-sm">
        {t(
          "Enumeration sums over every assignment of the hidden variables, which doubles with each one. Belief propagation (the sum-product algorithm) works locally on the factor graph, where each conditional probability table is a factor joined to its variables. A variable tells a factor what the rest of the network says about it: the product of the messages from its other factors. A factor tells a variable what it implies about it: its table, multiplied by the messages from its other variables and summed over them. A belief is the normalised product of everything a variable hears. On a polytree, where there is at most one path between any two nodes, nothing is counted twice and the beliefs are the exact posteriors.",
          "枚举对隐藏变量的每个赋值求和，每多一个变量就翻倍。信念传播（belief propagation，即和积算法 sum-product）在因子图上局部地工作：每个条件概率表是一个因子，与它的变量相连。变量告诉因子网络其余部分对它说了什么：来自它其他因子的消息之积。因子告诉变量它对该变量意味着什么：它的表乘以来自其他变量的消息，再对那些变量求和。信念是变量听到的一切的归一化乘积。在多树（polytree）上，任意两个节点之间至多一条路径，没有什么被计数两次，信念就是精确后验。",
        )}
      </p>
      <BpExplorer />
      <p className="text-sm">
        {t(
          "With a loop, the messages around it are never ready, because each sender waits for a message that depends on its own. Loopy belief propagation starts every message uniform and recomputes them all, round after round, hoping they settle.",
          "有环时，环上的消息永远准备不好，因为每个发送者都在等一条依赖于它自己的消息。环状信念传播（loopy belief propagation）把每条消息初始化为均匀分布，一轮又一轮地全部重算，希望它们稳定下来。",
        )}
      </p>
      <LoopyChart />
      <Predict
        question={{
          en: "The credit-risk network has one loop: Economy affects both IncomeStable and DebtBurden, which both affect Default. With the risk alert raised, how close does loopy belief propagation get to the exact posteriors?",
          zh: "信用风险网络有一个环：Economy 同时影响 IncomeStable 和 DebtBurden，二者又都影响 Default。风险警报响起时，环状信念传播离精确后验有多近？",
        }}
        options={[
          { en: "Exact, as on a polytree", zh: "精确，和多树上一样" },
          { en: "Within 0.01, but not exact", zh: "误差在 0.01 以内，但不精确" },
          { en: "Off by more than 0.05", zh: "误差超过 0.05" },
          { en: "It never settles", zh: "它永远不会稳定" },
        ]}
        answer={1}
        explanation={{
          en: "Within 0.01: it settles after 20 rounds, and the worst belief, P(Default), is 0.5899 against 0.5859 exactly, an error of 0.0039. The loop makes some evidence arrive twice, but here the links are weak enough that the double counting barely matters. With stronger links, as in the diamond, the error grows to 0.09.",
          zh: "误差在 0.01 以内：它在 20 轮后稳定，最差的信念 P(Default) 为 0.5899，精确值 0.5859，误差 0.0039。环使部分证据到达两次，但这里的联系足够弱，重复计数几乎没有影响。联系更强时（如菱形网络），误差增大到 0.09。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <BpTable />}
    </div>
  );
}
