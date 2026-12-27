"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { FAMILY_KBS, parseAtom, parseProgram, type AncestorRule } from "@/lib/algorithms/fol";
import { tabled, type TabRow } from "@/lib/algorithms/tabling";
import { SLD_QUERIES, SLD_RECORDED } from "./SldLab";

/** tabRow for every line length and rule; recomputed by a unit test. */
export const TAB_RECORDED: TabRow[] = [
  { n: 4, rule: "linear", prove: { unifications: 76, tables: 12, answers: 1, passes: 2 }, all: { unifications: 58, tables: 8, answers: 3, passes: 2 }, refute: { unifications: 8, tables: 3, answers: 0, passes: 1 } },
  { n: 8, rule: "linear", prove: { unifications: 284, tables: 24, answers: 1, passes: 2 }, all: { unifications: 214, tables: 16, answers: 7, passes: 2 }, refute: { unifications: 16, tables: 3, answers: 0, passes: 1 } },
  { n: 16, rule: "linear", prove: { unifications: 1084, tables: 48, answers: 1, passes: 2 }, all: { unifications: 814, tables: 32, answers: 15, passes: 2 }, refute: { unifications: 32, tables: 3, answers: 0, passes: 1 } },
  { n: 32, rule: "linear", prove: { unifications: 4220, tables: 96, answers: 1, passes: 2 }, all: { unifications: 3166, tables: 64, answers: 31, passes: 2 }, refute: { unifications: 64, tables: 3, answers: 0, passes: 1 } },
  { n: 4, rule: "doubling", prove: { unifications: 122, tables: 16, answers: 1, passes: 2 }, all: { unifications: 62, tables: 8, answers: 3, passes: 2 }, refute: { unifications: 10, tables: 4, answers: 0, passes: 1 } },
  { n: 8, rule: "doubling", prove: { unifications: 514, tables: 32, answers: 1, passes: 2 }, all: { unifications: 270, tables: 16, answers: 7, passes: 2 }, refute: { unifications: 18, tables: 4, answers: 0, passes: 1 } },
  { n: 16, rule: "doubling", prove: { unifications: 2370, tables: 64, answers: 1, passes: 2 }, all: { unifications: 1374, tables: 32, answers: 15, passes: 2 }, refute: { unifications: 34, tables: 4, answers: 0, passes: 1 } },
  { n: 32, rule: "doubling", prove: { unifications: 12162, tables: 128, answers: 1, passes: 2 }, all: { unifications: 8126, tables: 64, answers: 31, passes: 2 }, refute: { unifications: 66, tables: 4, answers: 0, passes: 1 } },
];

/** Watch the answer tables fill, pass by pass. */
export function TablingExplorer({ initialRule = "doubling" as AncestorRule, initialQuery = "ancestor(ann, W)", initialPass = 1 }: { initialRule?: AncestorRule; initialQuery?: string; initialPass?: number }) {
  const { t } = useT();
  const [rule, setRule] = useState<AncestorRule>(initialRule);
  const [query, setQuery] = useState(initialQuery);
  const [pass, setPass] = useState(initialPass);
  const res = useMemo(() => tabled(parseProgram(FAMILY_KBS[rule]), parseAtom(query)), [rule, query]);
  const k = Math.min(pass, res.passes.length);
  const cur = res.passes[k - 1];
  const fresh = new Set(cur.added.map(([key, a]) => `${key}|${a}`));
  const ruleName: Record<AncestorRule, string> = { linear: t("right-recursive: ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z)", "右递归：ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z)"), doubling: t("left-recursive: ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z)", "左递归：ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z)") };
  return (
    <div className="space-y-3 border border-line p-3" data-tab={`${rule}|${query}|${k}/${res.passes.length}|${res.tables}|${res.answers.length}|${res.unifications}|${cur.added.length}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("recursive rule", "递归规则")}</span>
          <select className={`${selectClass} max-w-full`} value={rule} onChange={(e) => (setRule(e.target.value as AncestorRule), setPass(1))}>
            {(["doubling", "linear"] as AncestorRule[]).map((r) => (
              <option key={r} value={r}>
                {ruleName[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("tabled query", "表格化查询")}</span>
          <select className={`${selectClass} max-w-full`} value={query} onChange={(e) => (setQuery(e.target.value), setPass(1))}>
            {SLD_QUERIES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-40">
          <Slider label={t("pass", "轮次")} value={k} min={1} max={res.passes.length} onChange={setPass} format={(v) => `${v} / ${res.passes.length}`} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("answer tables", "答案表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="whitespace-nowrap text-left text-muted">
              <th className="pr-3 font-normal">{t("call (variables renumbered)", "调用（变量重新编号）")}</th>
              <th className="font-normal">{t("answers in its table", "表中的答案")}</th>
            </tr>
          </thead>
          <tbody>
            {cur.tables.map(([key, answers]) => (
              <tr key={key} className="border-t border-line align-top">
                <td className="whitespace-nowrap pr-3">{key}</td>
                <td>
                  {answers.length === 0 ? (
                    <span className="text-muted">{t("none", "无")}</span>
                  ) : (
                    answers.map((a, i) => (
                      <span key={a} className={fresh.has(`${key}|${a}`) ? "text-accent" : ""}>
                        {i ? ", " : ""}
                        {a}
                      </span>
                    ))
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Pass ${k} made ${cur.unifications} unification attempts and added ${cur.added.length} answer${cur.added.length === 1 ? "" : "s"} (highlighted). ${cur.added.length === 0 ? `Nothing new, so the tables are complete: ${res.answers.length} answer${res.answers.length === 1 ? "" : "s"} to the query, ${res.tables} tables, ${res.unifications} attempts in all.` : "Another pass follows, reusing every table."} A call that is already in progress in this pass returns the answers its table holds so far instead of being entered again, which is what stops the left-recursive rule from looping.`,
          `第 ${k} 轮做了 ${cur.unifications} 次合一尝试，新增 ${cur.added.length} 个答案（已高亮）。${cur.added.length === 0 ? `没有新内容，所以各表已完整：查询有 ${res.answers.length} 个答案，共 ${res.tables} 张表，总计 ${res.unifications} 次尝试。` : "接下来还有一轮，复用每一张表。"}本轮中已经在求值的调用不会被再次进入，而是返回其表中目前已有的答案，这正是阻止左递归规则陷入循环的原因。`,
        )}
      </p>
    </div>
  );
}

/** Tabled evaluation against SLD resolution and forward chaining. */
export function TablingTable({ rows = TAB_RECORDED }: { rows?: TabRow[] }) {
  const { t } = useT();
  const sldOf = (r: TabRow) => SLD_RECORDED.find((x) => x.rule === r.rule && x.n === r.n)!;
  const pair = (s: { unifications: number; finished: boolean }, tab: number) => (
    <>
      <span className={s.finished ? "" : "text-err"}>{s.finished ? s.unifications.toLocaleString("en") : t("never", "不终止")}</span>
      {" / "}
      {tab.toLocaleString("en")}
    </>
  );
  const d32 = rows.find((r) => r.rule === "doubling" && r.n === 32)!;
  const l32 = rows.find((r) => r.rule === "linear" && r.n === 32)!;
  const s32 = sldOf(l32);
  return (
    <div className="space-y-2" data-tab-table={rows.map((r) => `${r.rule[0]}${r.n}:${r.prove.unifications}/${r.all.unifications}/${r.refute.unifications}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("tabling against SLD and forward chaining", "表格化与 SLD 和前向链接对比")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("rule", "规则")}</th>
              <th className="whitespace-nowrap pr-3 font-normal">{t("people", "人数")}</th>
              <th className="pr-3 font-normal">{t("forward chaining", "前向链接")}</th>
              <th className="min-w-36 pr-3 font-normal">{t("prove p0 → last: SLD / tabled", "证明 p0 → 最后一人：SLD / 表格化")}</th>
              <th className="min-w-36 pr-3 font-normal">{t("all descendants: SLD / tabled", "所有后代：SLD / 表格化")}</th>
              <th className="min-w-36 font-normal">{t("false query: SLD / tabled", "假查询：SLD / 表格化")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const s = sldOf(r);
              return (
                <tr key={`${r.rule}-${r.n}`} className="border-t border-line">
                  <td className="whitespace-nowrap pr-3">{r.rule === "linear" ? t("right-recursive", "右递归") : t("left-recursive", "左递归")}</td>
                  <td className="pr-3">{r.n}</td>
                  <td className="pr-3">{s.forward.toLocaleString("en")}</td>
                  <td className="whitespace-nowrap pr-3">{pair(s.prove, r.prove.unifications)}</td>
                  <td className="whitespace-nowrap pr-3">{pair(s.all, r.all.unifications)}</td>
                  <td className="whitespace-nowrap">{pair(s.refute, r.refute.unifications)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("unification attempts; tabled counts include the final pass that confirms nothing changed; every tabled run terminated", "合一尝试次数；表格化的计数包括最后一轮确认没有变化的那一轮；每次表格化运行都终止了")}</p>
      <p className="text-sm">
        {t(
          `Tabling terminates on every query with either rule, including the two left-recursive cases where SLD resolution never ends, and on the line of ${d32.n} it answers the false query in ${d32.refute.unifications} attempts and finds all ${d32.all.answers} descendants in ${d32.all.unifications.toLocaleString("en")}, against ${sldOf(d32).forward.toLocaleString("en")} for forward chaining, because it only evaluates calls the query reaches. It is not free: where plain SLD resolution already works it costs more (${l32.prove.unifications.toLocaleString("en")} against ${s32.prove.unifications.toLocaleString("en")} to prove one fact on the right-recursive line), because every call keeps a table, this simple scheme runs a confirming pass, and a ground query tables many ground subgoals that SLD would only pass through once.`,
          `表格化在两种规则下对每个查询都终止，包括 SLD 归结永不结束的两种左递归情形；在 ${d32.n} 人的链上，它用 ${d32.refute.unifications} 次尝试回答假查询，用 ${d32.all.unifications.toLocaleString("en")} 次找到全部 ${d32.all.answers} 个后代，而前向链接要 ${sldOf(d32).forward.toLocaleString("en")} 次，因为它只对查询能到达的调用求值。它并非没有代价：在普通 SLD 归结已经可行的地方它花费更多（在右递归链上证明一个事实需 ${l32.prove.unifications.toLocaleString("en")} 次，而 SLD 只要 ${s32.prove.unifications.toLocaleString("en")} 次），因为每个调用都要维护一张表，这个简单方案还要多跑一轮确认，而且基查询会把许多 SLD 只会经过一次的基子目标都表格化。`,
        )}
      </p>
    </div>
  );
}

/** Tabled top-down evaluation. */
export function TablingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const r4 = TAB_RECORDED.find((r) => r.rule === "doubling" && r.n === 4)!;
  const s4 = SLD_RECORDED.find((r) => r.rule === "doubling" && r.n === 4)!;
  const cheap = r4.refute.unifications < s4.forward;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-tab-lab>
      <h3 className="font-medium">{t("Tabling: top-down proof that remembers its subgoals", "表格化（tabling）：记住子目标的自顶向下证明")}</h3>
      <p className="text-sm">
        {t(
          "SLD resolution loops on a left-recursive rule because it keeps solving the same subgoal, ancestor(X, Y) with the same X, inside itself. Tabling gives each call, identified up to renaming of its variables, a table of the answers found for it. The first time a call is met it is evaluated through its clauses, and every answer is added to its table; a call met again, even while it is still being evaluated, just reads its table. Passes are repeated until one adds no answer anywhere. Because a Datalog program has only finitely many possible answers, the tables stop growing, and they then hold exactly the consequences each call asks for.",
          "SLD 归结在左递归规则上陷入循环，因为它在自身内部不断求解同一个子目标，即 X 相同的 ancestor(X, Y)。表格化给每个调用（在变量重命名意义下区分）一张记录其已找到答案的表。第一次遇到某个调用时，通过它的子句求值，每个答案都加入它的表；再次遇到同一个调用时，即使它仍在求值中，也只读取它的表。不断重复各轮，直到某一轮哪里都没有新增答案。由于 Datalog 程序可能的答案只有有限多个，各表会停止增长，此时它们恰好包含每个调用所要求的结论。",
        )}
      </p>
      <TablingExplorer />
      <Predict
        question={{
          en: "Back to the left-recursive rule and the false query: is the last person on a line of four an ancestor of the first? SLD resolution never finished. What does tabled evaluation do?",
          zh: "回到左递归规则和那个假查询：四人链上的最后一人是第一人的祖先吗？SLD 归结永远不会结束。表格化求值会怎样？",
        }}
        options={[
          { en: "Still never finishes: the rule is still left-recursive", zh: "仍然不会结束：规则仍然是左递归的" },
          { en: "Answers no, with less work than forward chaining", zh: "回答否，且工作量少于前向链接" },
          { en: "Answers no, but only after deriving everything forward chaining does", zh: "回答否，但要先推出前向链接推出的全部内容" },
        ]}
        answer={r4.refute.passes > 0 && cheap ? 1 : 2}
        explanation={{
          en: `It answers no after ${r4.refute.unifications} unification attempts with ${r4.refute.tables} tables, where forward chaining spends ${s4.forward}. The left-recursive goal ancestor(p3, Y) gets a table of its own, and when its evaluation reaches ancestor(p3, Y) again, that call is already in progress, so it reads its (empty) table instead of looping; p3 has no children, so nothing is ever added and the first pass already changes nothing.`,
          zh: `它在 ${r4.refute.unifications} 次合一尝试、${r4.refute.tables} 张表之后回答否，而前向链接要花 ${s4.forward} 次。左递归目标 ancestor(p3, Y) 有自己的一张表；当它的求值再次遇到 ancestor(p3, Y) 时，这个调用已在进行中，所以它读取自己（空的）表而不是陷入循环；p3 没有孩子，所以什么都不会被加入，第一轮就已经没有变化。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <TablingTable />}
    </div>
  );
}
