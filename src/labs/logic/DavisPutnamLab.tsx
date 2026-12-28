"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { davisPutnam, DP_CAP, DP_RANDOM, parseCnf, type DpOrder } from "@/lib/algorithms/dp";
import type { Clause } from "@/lib/algorithms/sat";

export const DP_PRESETS: { key: string; en: string; zh: string; text: string }[] = [
  { key: "mixed", en: "five clauses, satisfiable", zh: "五个子句，可满足", text: "a ∨ b\n¬a ∨ c\n¬b ∨ c\n¬c ∨ d\n¬d ∨ ¬a" },
  { key: "unsat", en: "four clauses on a, b, c (unsatisfiable)", zh: "a、b、c 上的四个子句（不可满足）", text: "a ∨ b\na ∨ ¬b\n¬a ∨ c\n¬a ∨ ¬c" },
  { key: "pigeon", en: "three pigeons, two holes", zh: "三只鸽子，两个洞", text: "p1h1 ∨ p1h2\np2h1 ∨ p2h2\np3h1 ∨ p3h2\n¬p1h1 ∨ ¬p2h1\n¬p1h1 ∨ ¬p3h1\n¬p2h1 ∨ ¬p3h1\n¬p1h2 ∨ ¬p2h2\n¬p1h2 ∨ ¬p3h2\n¬p2h2 ∨ ¬p3h2" },
  { key: "wide", en: "three-literal clauses on six variables", zh: "六个变量上的三文字子句", text: "a ∨ b ∨ c\n¬a ∨ d ∨ e\n¬b ∨ ¬d ∨ f\n¬c ∨ ¬e ∨ ¬f\na ∨ ¬d ∨ ¬f\n¬a ∨ ¬b ∨ e\nb ∨ c ∨ ¬e\n¬c ∨ d ∨ f" },
];

/** [formulas, satisfiable, of, given order: resolvents (mean), largest clause set, stopped; fewest-resolvents order: the same three; DPLL decisions (mean), agree]; recomputed by a unit test. */
export const DP_RECORDED: [string, number, number, number, number, number, number, number, number, number, number][] = [
  ["random-2", 10, 10, 311.3, 77, 0, 30.1, 40, 0, 7.3, 10],
  ["random-4.26", 6, 10, 9287.6, 478, 0, 1782.4, 227, 0, 10.8, 10],
  ["random-6", 0, 10, 21991.7, 732, 2, 8165.3, 590, 0, 10.2, 10],
  ["php-4-3", 0, 1, 177, 39, 0, 55, 22, 0, 10, 1],
  ["php-5-4", 0, 1, 7338, 284, 0, 510, 72, 0, 70, 1],
  ["php-6-5", 0, 1, 71765, 3180, 1, 6885, 421, 0, 518, 1],
  ["chain-30", 1, 1, 29, 30, 0, 29, 30, 0, 0, 1],
];

const showClause = (names: string[], c: Clause) => (c.length ? c.map((l) => (l > 0 ? names[l - 1] : `¬${names[-l - 1]}`)).join(" ∨ ") : "□");

/** Eliminate the variables of a CNF formula one at a time. */
export function DavisPutnamExplorer({ initialText = DP_PRESETS[0].text, initialStep }: { initialText?: string; initialStep?: number }) {
  const { t, tb } = useT();
  const [text, setText] = useState(initialText);
  const [order, setOrder] = useState<DpOrder>("given");
  const [step, setStep] = useState(initialStep ?? 1);
  const parsed = useMemo(() => parseCnf(text), [text]);
  const run = useMemo(() => ("error" in parsed || !parsed.names.length ? null : davisPutnam(parsed.names.length, parsed.clauses, order)), [parsed, order]);
  const preset = DP_PRESETS.find((p) => p.text === text);
  const area = (
    <textarea className="h-32 w-full border border-line bg-bg p-2 font-mono text-xs" value={text} onChange={(e) => (setText(e.target.value), setStep(1))} aria-label={t("CNF formula, one clause per line", "CNF 公式，每行一个子句")} />
  );
  if ("error" in parsed || !run)
    return (
      <div className="space-y-2 border border-line p-3" data-dp="error">
        {area}
        <p className="text-err text-sm">{"error" in parsed ? t(`Could not read “${parsed.error}”: write literals like a or ¬b separated by ∨.`, `无法读取“${parsed.error}”：用 ∨ 分隔 a 或 ¬b 这样的文字。`) : t("Type at least one clause.", "请至少输入一个子句。")}</p>
      </div>
    );
  const { names } = parsed;
  const at = Math.min(step, run.steps.length);
  const cur = at > 0 ? run.steps[at - 1] : null;
  const sizes = [run.initialClauses, ...run.steps.filter((s) => !s.stopped).map((s) => s.after.length)];
  const now = cur ? cur.after : null;
  const done = at === run.steps.length;
  const lit = (l: number) => (l > 0 ? names[l - 1] : `¬${names[-l - 1]}`);
  return (
    <div className="space-y-2 border border-line p-3" data-dp={`${order}|${at}/${run.steps.length}|${now ? now.length : "-"}|${run.resolvents}|${run.sat === null ? "stopped" : run.sat ? "sat" : "unsat"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("example", "示例")}</span>
          <select className={`${selectClass} max-w-full`} value={preset?.key ?? ""} onChange={(e) => (setText(DP_PRESETS.find((p) => p.key === e.target.value)!.text), setStep(1))}>
            {!preset && <option value="">{t("your formula", "你的公式")}</option>}
            {DP_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {tb(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("elimination order", "消元顺序")}</span>
          <select className={`${selectClass} max-w-full`} value={order} onChange={(e) => (setOrder(e.target.value as DpOrder), setStep(1))}>
            <option value="given">{t("first appearance", "按出现先后")}</option>
            <option value="fewest">{t("smallest growth first", "增长最小的先消")}</option>
          </select>
        </label>
        <div className="w-56">
          <Slider label={t("after elimination", "执行到第几次消元后")} value={at} min={0} max={run.steps.length} onChange={setStep} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0">{area}</div>
        <div className="min-w-0 space-y-1 font-mono text-[11.5px]">
          {cur?.stopped ? (
            <p className="font-sans text-sm">
              {t(`Eliminating ${names[cur.v - 1]} would pair ${cur.pos.length} clauses with ${cur.neg.length}, more than ${DP_CAP.toLocaleString("en-US")} clauses in all, so the run stops here.`, `消去 ${names[cur.v - 1]} 要把 ${cur.pos.length} 个子句与 ${cur.neg.length} 个子句配对，总数超过 ${DP_CAP.toLocaleString("en-US")} 个，所以运行到此停止。`)}
            </p>
          ) : !cur ? (
            <p className="font-sans text-sm">
              {t(
                `${names.length} variables and ${parsed.clauses.length} clauses. Each elimination removes one variable for good and replaces the clauses that mention it by their resolvents on it.`,
                `${names.length} 个变量、${parsed.clauses.length} 个子句。每次消元永久去掉一个变量，并用在它上面的消解式替换提到它的子句。`,
              )}
            </p>
          ) : (
            <>
              <div>
                {t(`eliminate ${names[cur.v - 1]}: ${cur.pos.length} clauses with ${names[cur.v - 1]}, ${cur.neg.length} with ¬${names[cur.v - 1]}, ${cur.pairs.length} pairs`, `消去 ${names[cur.v - 1]}：含 ${names[cur.v - 1]} 的子句 ${cur.pos.length} 个，含 ¬${names[cur.v - 1]} 的 ${cur.neg.length} 个，共 ${cur.pairs.length} 对`)}
              </div>
              <ul className="max-h-48 overflow-y-auto" tabIndex={0} aria-label={t("resolvents of this step", "这一步的消解式")}>
                {cur.pairs.map((p, k) => (
                  <li key={k} className={p.r ? "" : "text-muted"}>
                    ({showClause(names, p.p)}) , ({showClause(names, p.n)}) ⇒ {p.r ? `(${showClause(names, p.r)})` : t("tautology, dropped", "重言式，丢弃")}
                  </li>
                ))}
                {!cur.pairs.length && <li className="text-muted">{cur.pos.length + cur.neg.length ? t("only one sign occurs: its clauses simply go", "只出现一种符号：它的子句直接去掉") : ""}</li>}
              </ul>
              <div className="text-muted">{t(`clause set now (${now!.length}, duplicates and subsumed clauses removed):`, `当前子句集（${now!.length} 个，已去掉重复和被包含的子句）：`)}</div>
              <div className="max-h-32 overflow-y-auto" tabIndex={0} aria-label={t("clause set after this step", "这一步后的子句集")}>
                {now!.length ? now!.map((c) => `(${showClause(names, c)})`).join(" ") : t("empty", "空")}
              </div>
            </>
          )}
        </div>
      </div>
      <p className="font-mono text-xs">
        {t(`clauses after each elimination: ${sizes.join(" → ")}; ${run.resolvents} resolvent${run.resolvents === 1 ? "" : "s"} and ${run.tautologies} tautolog${run.tautologies === 1 ? "y" : "ies"} in all`, `每次消元后的子句数：${sizes.join(" → ")}；共 ${run.resolvents} 个消解式、${run.tautologies} 个重言式`)}
      </p>
      {done && (
        <p className="text-sm">
          {run.sat === null
            ? t(`Stopped: the next elimination would hold more than ${DP_CAP.toLocaleString("en-US")} clauses.`, `已停止：下一次消元会产生超过 ${DP_CAP.toLocaleString("en-US")} 个子句。`)
            : run.sat
              ? t(
                  `Satisfiable: every clause is gone. Putting the variables back in reverse order, each set so that its own clauses hold, gives the model ${names.map((nm, i) => `${nm} = ${run.model![i + 1] ? "1" : "0"}`).join(", ")}.`,
                  `可满足：所有子句都消失了。按相反顺序放回变量，每个变量取使它自己的子句成立的值，得到模型 ${names.map((nm, i) => `${nm} = ${run.model![i + 1] ? "1" : "0"}`).join("、")}。`,
                )
              : t(`Unsatisfiable: the empty clause □ appeared, from resolving ${lit(run.steps.at(-1)!.v)} against ${lit(-run.steps.at(-1)!.v)}.`, `不可满足：出现了空子句 □，它来自 ${lit(run.steps.at(-1)!.v)} 与 ${lit(-run.steps.at(-1)!.v)} 的消解。`)}
        </p>
      )}
    </div>
  );
}

/** Davis–Putnam against DPLL. */
export function DpTable() {
  const { t } = useT();
  const name = (l: string) => {
    if (l.startsWith("random-")) return t(`random 3-SAT, ${DP_RANDOM.n} variables, ${l.slice(7)} clauses per variable`, `随机 3-SAT，${DP_RANDOM.n} 个变量，每个变量 ${l.slice(7)} 个子句`);
    if (l.startsWith("php-")) {
      const [, p, h] = l.split("-");
      return t(`${p} pigeons, ${h} holes`, `${p} 只鸽子，${h} 个洞`);
    }
    return t("implication chain, 30 variables", "蕴涵链，30 个变量");
  };
  return (
    <div className="space-y-2" data-dp-table={DP_RECORDED.map((r) => `${r[0]}:${r[3]}/${r[6]}/${r[9]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("formulas", "公式")}</th>
              <th className="pr-3 font-normal">{t("satisfiable", "可满足")}</th>
              <th className="pr-3 font-normal">{t("first appearance: resolvents / largest set / stopped", "按出现先后：消解式 / 最大子句集 / 停止")}</th>
              <th className="pr-3 font-normal">{t("smallest growth first: resolvents / largest set / stopped", "增长最小的先消：消解式 / 最大子句集 / 停止")}</th>
              <th className="pr-3 font-normal">{t("DPLL decisions", "DPLL 决策")}</th>
              <th className="font-normal">{t("same answer", "答案一致")}</th>
            </tr>
          </thead>
          <tbody>
            {DP_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{name(r[0])}</td>
                <td className="pr-3">
                  {r[1]} / {r[2]}
                </td>
                <td className="pr-3">
                  {r[3]} / {r[4]} / {r[5]}
                </td>
                <td className="pr-3">
                  {r[6]} / {r[7]} / {r[8]}
                </td>
                <td className="pr-3">{r[9]}</td>
                <td>
                  {r[10]} / {r[2]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `random rows: ${DP_RANDOM.seeds} seeded formulas each, resolvents and decisions are means, the largest set is the maximum; a run is stopped when one elimination would hold more than ${DP_CAP.toLocaleString("en-US")} clauses; "same answer" counts formulas where every finished run agrees with DPLL and its model satisfies every clause`,
          `随机行：各 ${DP_RANDOM.seeds} 个带种子的公式，消解式和决策取平均，最大子句集取最大值；某次消元会产生超过 ${DP_CAP.toLocaleString("en-US")} 个子句时停止；“答案一致”统计每个完成的运行都与 DPLL 一致且模型满足每个子句的公式个数`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "Both procedures are complete and agree on every formula they finish, but they spend different resources. DPLL keeps one partial assignment and trades space for time: at most 518 decisions here, on 6 pigeons in 5 holes. Davis–Putnam keeps no assignment and trades time for space: each elimination can multiply the clauses, and the order matters enormously, 71,765 resolvents for 6 pigeons in 5 holes when variables are taken as they come, against 6,885 when the variable with the smallest growth goes first. Where it works it is very cheap: on an implication chain it never holds more clauses than it started with. Modern SAT solvers use bounded variable elimination as preprocessing, eliminating a variable only when that does not increase the number of clauses, and then search with DPLL's descendants.",
          "两个过程都是完备的，在它们完成的每个公式上答案一致，但耗费的资源不同。DPLL 保持一个部分赋值，用空间换时间：这里最多 518 次决策（6 只鸽子 5 个洞）。Davis–Putnam 不保持赋值，用时间换空间：每次消元都可能使子句成倍增加，而且顺序影响极大：6 只鸽子 5 个洞时，按出现先后消元要 71,765 个消解式，而先消增长最小的变量只要 6,885 个。在它适用的地方非常便宜：在蕴涵链上，它的子句数从不超过开始时。现代 SAT 求解器把有界变量消元（bounded variable elimination）用作预处理，只在不增加子句数时才消去一个变量，然后用 DPLL 的后继者搜索。",
        )}
      </p>
    </div>
  );
}

/** Davis–Putnam variable elimination. */
export function DavisPutnamLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const php = DP_RECORDED.find((r) => r[0] === "php-6-5")!;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-dp-lab>
      <h3 className="font-medium">{t("Davis–Putnam: eliminating variables by resolution", "Davis–Putnam：用消解消去变量")}</h3>
      <p className="text-sm">
        {t(
          "Before DPLL there was the Davis–Putnam procedure, which never guesses. To get rid of a variable v, it resolves every clause containing v with every clause containing ¬v and keeps the resolvents in place of all of them. The new set mentions one variable fewer and is satisfiable exactly when the old one was: any model of the old set satisfies the resolvents, and any model of the resolvents can be extended with a value for v. Repeat until either the empty clause appears (unsatisfiable) or no clauses are left (satisfiable).",
          "在 DPLL 之前有 Davis–Putnam 过程，它从不猜测。要去掉变量 v，它把每个含 v 的子句与每个含 ¬v 的子句消解，用这些消解式代替它们全部。新的子句集少了一个变量，并且恰好在旧子句集可满足时可满足：旧子句集的任何模型都满足这些消解式，而消解式的任何模型都能补上 v 的一个值。重复下去，直到出现空子句（不可满足）或者不剩子句（可满足）。",
        )}
      </p>
      <DavisPutnamExplorer />
      <Predict
        question={{
          en: `6 pigeons in 5 holes: 30 variables and 81 clauses, unsatisfiable. DPLL refutes it with ${php[9]} decisions. Eliminating the variables in order of first appearance, how large does Davis–Putnam's clause set get?`,
          zh: `6 只鸽子放进 5 个洞：30 个变量、81 个子句，不可满足。DPLL 用 ${php[9]} 次决策驳倒它。按出现先后消去变量时，Davis–Putnam 的子句集会变得多大？`,
        }}
        options={[
          { en: "Never more than the 81 clauses it starts with", zh: "从不超过开始时的 81 个子句" },
          { en: "A few hundred clauses at most", zh: "最多几百个子句" },
          { en: `So large that an elimination would hold more than ${DP_CAP.toLocaleString("en-US")} clauses`, zh: `大到某次消元会产生超过 ${DP_CAP.toLocaleString("en-US")} 个子句` },
        ]}
        answer={php[5] ? 2 : php[4] > 81 ? 1 : 0}
        explanation={{
          en: `It blows up: after ${php[3].toLocaleString("en-US")} resolvents the set has reached ${php[4].toLocaleString("en-US")} clauses, and the next elimination would hold more than ${DP_CAP.toLocaleString("en-US")}, so the run is stopped. Taking the variable with the smallest growth first keeps it to ${php[7]} clauses at most, still far more than DPLL needs in memory.`,
          zh: `它会爆炸：产生 ${php[3].toLocaleString("en-US")} 个消解式后，子句集已达 ${php[4].toLocaleString("en-US")} 个，下一次消元会超过 ${DP_CAP.toLocaleString("en-US")} 个，于是停止。先消增长最小的变量可以把它控制在最多 ${php[7]} 个子句，仍远多于 DPLL 需要的内存。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <DpTable />}
    </div>
  );
}
