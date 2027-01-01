"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { violatedList } from "@/lib/algorithms/breakout";
import { abt, abtInstance, abtStart, ABT_BUDGET, ABT_SEEDS, type AbtFamily, type AbtMessage, type AbtMethodStats, type AbtRow, type NogoodKind } from "@/lib/algorithms/abt";
import { GraphView } from "./BreakoutLab";

/** abtRows() (recomputed by a unit test). */
export const ABT_RECORDED: AbtRow[] = [
  { family: "planted", n: 10, seeds: 30, solvable: 30, view: { solved: 30, refuted: 0, budget: 0, medianCycles: 6, medianMessages: 75, largestNogood: 9 }, resolvent: { solved: 30, refuted: 0, budget: 0, medianCycles: 5, medianMessages: 61, largestNogood: 4 }, db: { solved: 30, refuted: 0, budget: 0, medianCycles: 5, medianMessages: 460, largestNogood: 0 } },
  { family: "planted", n: 15, seeds: 30, solvable: 30, view: { solved: 30, refuted: 0, budget: 0, medianCycles: 11, medianMessages: 248, largestNogood: 10 }, resolvent: { solved: 30, refuted: 0, budget: 0, medianCycles: 9, medianMessages: 117, largestNogood: 5 }, db: { solved: 30, refuted: 0, budget: 0, medianCycles: 10, medianMessages: 1400, largestNogood: 0 } },
  { family: "planted", n: 20, seeds: 30, solvable: 30, view: { solved: 30, refuted: 0, budget: 0, medianCycles: 30, medianMessages: 528, largestNogood: 13 }, resolvent: { solved: 30, refuted: 0, budget: 0, medianCycles: 12, medianMessages: 227, largestNogood: 6 }, db: { solved: 30, refuted: 0, budget: 0, medianCycles: 11, medianMessages: 2024, largestNogood: 0 } },
  { family: "random", n: 10, seeds: 30, solvable: 0, view: { solved: 0, refuted: 30, budget: 0, medianCycles: 69, medianMessages: 850, largestNogood: 8 }, resolvent: { solved: 0, refuted: 30, budget: 0, medianCycles: 36, medianMessages: 380, largestNogood: 5 }, db: { solved: 0, refuted: 0, budget: 30, medianCycles: null, medianMessages: null, largestNogood: 0 } },
  { family: "random", n: 15, seeds: 30, solvable: 3, view: { solved: 3, refuted: 27, budget: 0, medianCycles: 212, medianMessages: 3868, largestNogood: 10 }, resolvent: { solved: 3, refuted: 27, budget: 0, medianCycles: 65, medianMessages: 896, largestNogood: 7 }, db: { solved: 3, refuted: 0, budget: 27, medianCycles: 20, medianMessages: 2800, largestNogood: 0 } },
  { family: "random", n: 20, seeds: 30, solvable: 2, view: { solved: 2, refuted: 28, budget: 0, medianCycles: 488, medianMessages: 11325, largestNogood: 13 }, resolvent: { solved: 2, refuted: 28, budget: 0, medianCycles: 92, medianMessages: 1758, largestNogood: 7 }, db: { solved: 2, refuted: 0, budget: 28, medianCycles: 7, medianMessages: 1316, largestNogood: 0 } },
];

const kindLabel = (t: (en: string, zh: string) => string, k: NogoodKind) => (k === "view" ? t("nogood = whole agent view", "无解组合 = 整个智能体视图") : t("nogood = reasons only", "无解组合 = 只含理由"));
const familyLabel = (t: (en: string, zh: string) => string, f: AbtFamily, n: number) => (f === "planted" ? t(`planted, ${n} vertices`, `植入解，${n} 个顶点`) : t(`random, ${n} vertices`, `随机，${n} 个顶点`));

/** Asynchronous backtracking: ok? and nogood messages between prioritised agents. */
export function AbtLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = ABT_RECORDED.find((r) => r.family === "random" && r.n === 20)!;
  const ratio = (row.resolvent.medianMessages ?? 0) / (row.view.medianMessages ?? 1);
  const answer = ratio > 1.2 ? 3 : ratio >= 0.8 ? 0 : ratio < 0.2 ? 2 : 1;
  const unsat = row.seeds - row.solvable;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-abt-lab>
      <h3 className="font-medium">{t("Proving there is no answer, without a centre: asynchronous backtracking", "没有中心也能证明无解：异步回溯")}</h3>
      <p className="text-sm">
        {t(
          "Distributed breakout can find a colouring, but when none exists it never says so: it just keeps raising weights. Asynchronous backtracking is complete. The agents take a fixed priority order, and each sends its value to the lower-priority agents it shares a constraint with. An agent that finds no value compatible with what it has heard does not give up: it sends a nogood (a combination of higher-priority values that cannot all stand) to the lowest-priority agent in that combination, which must then change. The nogoods pile up as learned constraints, and if an agent ever derives the empty nogood, the problem has no solution.",
          "分布式突围法能找到着色，但当着色不存在时它从不说明：它只会不停地加权。异步回溯（asynchronous backtracking）是完备的。智能体按固定的优先级排序，每个智能体把自己的值发给与它有约束的低优先级智能体。一个智能体如果找不到与它听到的值相容的值，并不放弃：它把一个无解组合（nogood，一组不能同时成立的高优先级取值）发给该组合中优先级最低的智能体，那个智能体就得改值。无解组合作为学到的约束不断积累；一旦某个智能体推出空的无解组合，问题就无解。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Yokoo, Durfee, Ishida and Kuwabara, "The distributed constraint satisfaction problem: formalization and algorithms" (IEEE Transactions on Knowledge and Data Engineering, 1998). Vertex 1 has the highest priority. Messages: ok? (a value, sent down a link), nogood (sent up), and a link request when a nogood names an agent not yet linked. Cycles are synchronous: each agent reads everything sent in the previous cycle, updates its view, checks once and sends. A run ends at quiescence (a cycle with no messages, which is always a solution here) or with the empty nogood. Planted graphs hide a 3-colouring and have 2.3 edges per vertex; random graphs have 2.35 edges per vertex and no guarantee, and an exact search decides which have a colouring. Distributed breakout runs from the same starts for comparison, with the same budget of ${ABT_BUDGET} cycles or rounds.`,
          `参照 Yokoo、Durfee、Ishida 和 Kuwabara 的《The distributed constraint satisfaction problem: formalization and algorithms》（IEEE Transactions on Knowledge and Data Engineering，1998）。顶点 1 优先级最高。消息有三种：ok?（一个值，沿链接向下发）、nogood（向上发），以及当无解组合提到尚未连接的智能体时的连接请求。各周期同步：每个智能体读取上一周期发出的所有消息，更新视图，检查一次，然后发送。运行在静止（某周期没有任何消息，在这里总是一个解）或推出空的无解组合时结束。植入解的图藏有一个 3 着色，每个顶点 2.3 条边；随机图每个顶点 2.35 条边，不保证有解，由一次精确搜索判定哪些可着色。分布式突围法从相同起点运行作对比，预算同为 ${ABT_BUDGET} 个周期或轮。`,
        )}
      </p>
      <AbtExplorer />
      <Predict
        question={{
          en: `On the random 20-vertex graphs (${unsat} of ${row.seeds} have no 3-colouring), asynchronous backtracking that sends its whole agent view as the nogood needs a median of ${row.view.medianMessages} messages. What if each nogood holds only the reasons that rule out each value?`,
          zh: `在 20 个顶点的随机图上（${row.seeds} 个中有 ${unsat} 个没有 3 着色），把整个智能体视图作为无解组合发送的异步回溯，消息数中位数为 ${row.view.medianMessages}。如果每个无解组合只包含排除每个值的理由呢？`,
        }}
        options={[
          { en: "About the same, within 20%", zh: "差不多，相差 20% 以内" },
          { en: "Between a fifth and four fifths as many", zh: "五分之一到五分之四之间" },
          { en: "Fewer than a fifth as many", zh: "不到五分之一" },
          { en: "More than with the whole view", zh: "比整个视图时更多" },
        ]}
        answer={answer}
        explanation={{
          en: `${row.resolvent.medianMessages} messages against ${row.view.medianMessages}, and ${row.resolvent.medianCycles} cycles against ${row.view.medianCycles}. A nogood built from the whole view names every higher-priority agent the sender has heard from, most of which had nothing to do with the clash, so it applies only while all of them keep their values and is soon useless. The reasons-only nogood (at most ${row.resolvent.largestNogood} assignments here, against ${row.view.largestNogood}) stays true more often and is sent to an agent that can actually fix the clash. Both versions gave the right answer on every instance.`,
          zh: `${row.resolvent.medianMessages} 条消息对 ${row.view.medianMessages} 条，${row.resolvent.medianCycles} 个周期对 ${row.view.medianCycles} 个。由整个视图构成的无解组合会提到发送者听到过的每个高优先级智能体，其中大多数与冲突无关，所以只有它们都保持原值时才适用，很快就没用了。只含理由的无解组合（这里最多 ${row.resolvent.largestNogood} 个取值，对 ${row.view.largestNogood} 个）更常保持为真，而且发给真正能化解冲突的智能体。两种版本在每个实例上都给出了正确答案。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <AbtTable />}
    </div>
  );
}

const ABT_EXPLORER: [AbtFamily, number][] = [
  ["random", 10],
  ["planted", 10],
  ["planted", 15],
];

export function AbtExplorer({ initialProblem = "random10", initialKind = "resolvent" as NogoodKind, initialSeed = 0 }: { initialProblem?: string; initialKind?: NogoodKind; initialSeed?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [kind, setKind] = useState<NogoodKind>(initialKind);
  const [s, setS] = useState(initialSeed);
  const [family, n] = ABT_EXPLORER.find(([f, k]) => `${f}${k}` === problem)!;
  const csp = abtInstance(family, n, s);
  const run = abt(csp, abtStart(csp, s), kind, ABT_BUDGET);
  const T = run.cycles.length - 1;
  const key = `${problem}|${kind}|${s}`;
  const [cState, setCycle] = useState<{ key: string; v: number } | null>(null);
  const c = cState && cState.key === key ? Math.min(cState.v, T) : T;
  const cyc = run.cycles[c];
  const prev = c > 0 ? run.cycles[c - 1].values : cyc.values;
  const name = (v: number) => t(`vertex ${v + 1}`, `顶点 ${v + 1}`);
  const pairs = (p: [number, number][]) => (p.length ? `{${p.map(([a, v]) => `${a + 1}=${v + 1}`).join(", ")}}` : "{}");
  const describe = (m: AbtMessage) =>
    m.kind === "ok" ? t(`ok? ${m.from + 1}→${m.to + 1}: colour ${m.value! + 1}`, `ok? ${m.from + 1}→${m.to + 1}：颜色 ${m.value! + 1}`) : m.kind === "link" ? t(`link ${m.from + 1}→${m.to + 1}`, `连接请求 ${m.from + 1}→${m.to + 1}`) : t(`nogood ${m.from + 1}→${m.to + 1}: ${pairs(m.nogood!)}`, `无解组合 ${m.from + 1}→${m.to + 1}：${pairs(m.nogood!)}`);
  const counts = { ok: 0, nogood: 0, link: 0 };
  for (const m of cyc.sent) counts[m.kind]++;
  const stored = cyc.stored.reduce((x, y) => x + y, 0);
  const top = cyc.stored.map((k, i) => [k, i]).filter(([k]) => k > 0).sort((p, q) => q[0] - p[0] || p[1] - q[1]).slice(0, 5);
  const outcome =
    run.outcome === "solved"
      ? t(`quiescent in cycle ${run.endCycle}: a colouring`, `第 ${run.endCycle} 周期静止：得到一个着色`)
      : run.outcome === "no solution"
        ? t(`${name(run.emptyBy!)} derived the empty nogood in cycle ${run.endCycle}: no colouring exists`, `${name(run.emptyBy!)} 在第 ${run.endCycle} 周期推出空的无解组合：不存在着色`)
        : t(`still running after ${ABT_BUDGET} cycles`, `${ABT_BUDGET} 个周期后仍在运行`);
  const moved = new Set(cyc.values.map((v, i) => (v !== prev[i] ? i : -1)).filter((i) => i >= 0));
  const senders = new Set(cyc.sent.filter((m) => m.kind === "nogood").map((m) => m.from));
  const shown = cyc.sent.slice(0, 8).map(describe);
  return (
    <div className="space-y-2 border border-line p-3" data-abt={`${problem}|${kind}|${s + 1}|${run.outcome},${run.endCycle ?? "-"},${run.messages.ok + run.messages.nogood + run.messages.link}|${c}:${counts.ok},${counts.nogood},${counts.link}/${stored}/${violatedList(csp, cyc.values).length}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("backtracking problem", "回溯问题")}</span>
          <select className={`${selectClass} max-w-full`} value={problem} onChange={(e) => setProblem(e.target.value)}>
            {ABT_EXPLORER.map(([f, k]) => (
              <option key={`${f}${k}`} value={`${f}${k}`}>
                {familyLabel(t, f, k)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("nogood contents", "无解组合内容")}</span>
          <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => setKind(e.target.value as NogoodKind)}>
            {(["resolvent", "view"] as NogoodKind[]).map((k) => (
              <option key={k} value={k}>
                {kindLabel(t, k)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48 flex-1">
          <Slider label={t("backtracking seed", "回溯种子")} value={s} min={0} max={ABT_SEEDS - 1} onChange={setS} format={(v) => t(`${v + 1} of ${ABT_SEEDS}`, `第 ${v + 1} 个，共 ${ABT_SEEDS} 个`)} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider label={t("cycle shown", "显示的周期")} value={c} min={0} max={T} onChange={(v) => setCycle({ key, v })} />
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Asynchronous backtracking: ${outcome}; ${run.messages.ok + run.messages.nogood + run.messages.link} messages in all. Cycle ${c}: ${counts.ok} ok?, ${counts.nogood} nogood and ${counts.link} link message${counts.link === 1 ? "" : "s"} sent; ${stored} nogoods stored so far; ${violatedList(csp, cyc.values).length} constraints violated by the current values.`,
          `异步回溯：${outcome}；共 ${run.messages.ok + run.messages.nogood + run.messages.link} 条消息。第 ${c} 周期：发出 ${counts.ok} 条 ok?、${counts.nogood} 条无解组合和 ${counts.link} 条连接请求；到目前为止存储了 ${stored} 个无解组合；当前取值违反 ${violatedList(csp, cyc.values).length} 个约束。`,
        )}
      </p>
      {shown.length > 0 && (
        <ul className="font-mono text-[11px] text-muted">
          {shown.map((x, k) => (
            <li key={k}>{x}</li>
          ))}
          {cyc.sent.length > 8 && <li>{t(`… and ${cyc.sent.length - 8} more`, `……另有 ${cyc.sent.length - 8} 条`)}</li>}
        </ul>
      )}
      {top.length > 0 && (
        <p className="font-mono text-[11px] text-muted">
          {t("most nogoods stored: ", "存储无解组合最多的：")}
          {top.map(([k, i]) => `${name(i)} ${k}`).join(", ")}
        </p>
      )}
      <figure className="space-y-1">
        <GraphView csp={csp} a={cyc.values} w={csp.pairs.map(() => 1)} label={t(`the graph after cycle ${c}`, `第 ${c} 周期后的图`)} moved={moved} raised={senders} />
        <figcaption className="max-w-[20rem] font-mono text-[11px] text-muted">
          {t(
            "colours after the cycle shown, vertex 1 at the top and priority falling clockwise; a solid ring marks an agent that changed colour in that cycle, a dashed amber ring one that sent a nogood; dashed red edges are violated",
            "显示周期之后的颜色，顶点 1 在顶部，优先级顺时针递减；实线圈标出在该周期改色的智能体，琥珀色虚线圈标出发出无解组合的智能体；红色虚线边被违反",
          )}
        </figcaption>
      </figure>
    </div>
  );
}

const statCell = (m: AbtMethodStats) => `${m.solved}/${m.refuted}/${m.budget} · ${m.medianCycles ?? "–"} · ${m.medianMessages ?? "–"}`;

export function AbtTable({ rows = ABT_RECORDED }: { rows?: AbtRow[] }) {
  const { t } = useT();
  const planted = rows.filter((r) => r.family === "planted");
  const random = rows.filter((r) => r.family === "random");
  const unsat = random.reduce((x, r) => x + r.seeds - r.solvable, 0);
  const refuted = random.reduce((x, r) => x + Math.min(r.view.refuted, r.resolvent.refuted), 0);
  const dbOut = random.reduce((x, r) => x + r.db.budget, 0);
  const range = (xs: (number | null)[]) => `${Math.min(...xs.map((x) => x ?? Infinity))}–${Math.max(...xs.map((x) => x ?? 0))}`;
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-abt-table={rows.map((r) => `${r.family}${r.n}/${r.solvable}/${r.view.refuted},${r.resolvent.refuted},${r.db.budget}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Asynchronous backtracking table", "异步回溯表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("graphs", "图")}</th>
              <th className={head}>{t("with a colouring", "可着色")}</th>
              <th className={head}>{t("backtracking, whole view: solved/no solution/out of budget · cycles · messages", "回溯，整个视图：解出/无解/超预算 · 周期 · 消息")}</th>
              <th className={head}>{t("backtracking, reasons only", "回溯，只含理由")}</th>
              <th className={head}>{t("distributed breakout: solved/no solution/out of budget · rounds · messages", "分布式突围法：解出/无解/超预算 · 轮 · 消息")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.family}${r.n}`} className="border-t border-line">
                <td className={cell}>{familyLabel(t, r.family, r.n)}</td>
                <td className={cell}>{`${r.solvable}/${r.seeds}`}</td>
                <td className={cell}>{statCell(r.view)}</td>
                <td className={cell}>{statCell(r.resolvent)}</td>
                <td className={cell}>{statCell(r.db)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${ABT_SEEDS} graphs per row, ${ABT_BUDGET} cycles or rounds per run. Cycles, rounds and messages are medians over the runs that ended (for backtracking that includes the runs that proved no solution). Distributed breakout's messages are its rounds times two messages along each direction of every edge.`,
          `每行 ${ABT_SEEDS} 张图，每次运行 ${ABT_BUDGET} 个周期或轮。周期、轮和消息是结束了的运行上的中位数（对回溯来说包括证明无解的运行）。分布式突围法的消息数是它的轮数乘以每条边每个方向两条消息。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `On the planted graphs backtracking with reasons-only nogoods finishes in a median of ${range(planted.map((r) => r.resolvent.medianCycles))} cycles with ${range(planted.map((r) => r.resolvent.medianMessages))} messages, while distributed breakout needs a similar number of rounds but ${range(planted.map((r) => r.db.medianMessages))} messages, because every agent talks to every neighbour in every round. The random graphs are the real difference: backtracking proved ${refuted} of the ${unsat} uncolourable ones uncolourable, and distributed breakout ran out of budget on ${dbOut}, unable to tell an impossible instance from a hard one. Backtracking pays in memory instead: it stores every nogood it receives, and in the worst case that store grows exponentially with the number of agents. These are small graphs; the comparison says nothing about how either method scales.`,
          `在植入解的图上，只含理由的回溯的周期数中位数为 ${range(planted.map((r) => r.resolvent.medianCycles))}，消息数 ${range(planted.map((r) => r.resolvent.medianMessages))}；分布式突围法需要的轮数相近，但消息数为 ${range(planted.map((r) => r.db.medianMessages))}，因为每一轮每个智能体都要和每个邻居通信。真正的区别在随机图上：对 ${unsat} 个不可着色的图，回溯证明了其中 ${refuted} 个不可着色，而分布式突围法在 ${dbOut} 个上耗尽了预算，分不清不可能的实例和困难的实例。回溯付出的代价是内存：它存储收到的每个无解组合，在最坏情况下这个存储随智能体数量指数增长。这些都是小图；这个对比不能说明两种方法如何扩展。`,
        )}
      </p>
    </div>
  );
}
