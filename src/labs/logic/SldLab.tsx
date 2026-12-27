"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { FAMILY_KBS, parseAtom, parseProgram, type AncestorRule } from "@/lib/algorithms/fol";
import { answerSubst, SLD_BUDGET, SLD_DEPTH_CAP, SLD_LENGTHS, sld, type SldCell, type SldRow } from "@/lib/algorithms/sld";

/** sldRow for every line length and rule; recomputed by a unit test. */
export const SLD_RECORDED: SldRow[] = [
  { n: 4, rule: "linear", forward: 33, prove: { unifications: 17, finished: true, answers: 1 }, all: { unifications: 32, finished: true, answers: 3 }, refute: { unifications: 8, finished: true, answers: 0 } },
  { n: 8, rule: "linear", forward: 259, prove: { unifications: 83, finished: true, answers: 1 }, all: { unifications: 128, finished: true, answers: 7 }, refute: { unifications: 16, finished: true, answers: 0 } },
  { n: 16, rule: "linear", forward: 2055, prove: { unifications: 359, finished: true, answers: 1 }, all: { unifications: 512, finished: true, answers: 15 }, refute: { unifications: 32, finished: true, answers: 0 } },
  { n: 32, rule: "linear", forward: 16399, prove: { unifications: 1487, finished: true, answers: 1 }, all: { unifications: 2048, finished: true, answers: 31 }, refute: { unifications: 64, finished: true, answers: 0 } },
  { n: 4, rule: "doubling", forward: 53, prove: { unifications: 19, finished: true, answers: 1 }, all: { unifications: 4980, finished: false, answers: 3 }, refute: { unifications: 5001, finished: false, answers: 0 } },
  { n: 8, rule: "doubling", forward: 861, prove: { unifications: 89, finished: true, answers: 1 }, all: { unifications: 8910, finished: false, answers: 7 }, refute: { unifications: 9001, finished: false, answers: 0 } },
  { n: 16, rule: "doubling", forward: 14725, prove: { unifications: 373, finished: true, answers: 1 }, all: { unifications: 16626, finished: false, answers: 15 }, refute: { unifications: 17001, finished: false, answers: 0 } },
  { n: 32, rule: "doubling", forward: 247349, prove: { unifications: 1517, finished: true, answers: 1 }, all: { unifications: 31482, finished: false, answers: 31 }, refute: { unifications: 33001, finished: false, answers: 0 } },
];

export const SLD_QUERIES = ["ancestor(ann, W)", "ancestor(ann, eve)", "ancestor(eve, ann)", "grandparent(G, dee)", "ancestor(A, eve)"];
const SHOWN = 400;

/** Step through an SLD derivation on the family knowledge base. */
export function SldExplorer({ initialRule = "linear" as AncestorRule, initialQuery = "ancestor(ann, W)", initialStep = 1 }: { initialRule?: AncestorRule; initialQuery?: string; initialStep?: number }) {
  const { t } = useT();
  const [rule, setRule] = useState<AncestorRule>(initialRule);
  const [query, setQuery] = useState(initialQuery);
  const [step, setStep] = useState(initialStep);
  const q = parseAtom(query);
  const res = useMemo(() => sld(parseProgram(FAMILY_KBS[rule]), parseAtom(query), "all", 2000, SHOWN, 60), [rule, query]);
  const n = res.events.length;
  const at = Math.min(step, n);
  const ev = res.events[at - 1];
  const answersSoFar = res.events.slice(0, at).filter((e) => e.kind === "answer");
  const ruleName: Record<AncestorRule, string> = { linear: t("ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z)", "ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z)"), doubling: t("ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z) (left-recursive)", "ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z)（左递归）") };
  return (
    <div className="space-y-3 border border-line p-3" data-sld={`${rule}|${query}|${at}/${n}|${res.finished ? "done" : "cut"}|${res.answers.length}|${ev ? ev.kind : "-"}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("recursive rule", "递归规则")}</span>
          <select className={`${selectClass} max-w-full`} value={rule} onChange={(e) => (setRule(e.target.value as AncestorRule), setStep(1))}>
            {(["linear", "doubling"] as AncestorRule[]).map((r) => (
              <option key={r} value={r}>
                {ruleName[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("query", "查询")}</span>
          <select className={`${selectClass} max-w-full`} value={query} onChange={(e) => (setQuery(e.target.value), setStep(1))}>
            {SLD_QUERIES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "the family facts: parent(ann, bob), parent(bob, cal), parent(bob, fay), parent(cal, dee), parent(dee, eve), plus grandparent and the two ancestor clauses; clauses are tried facts first, then rules, in order; each clause's variables get a fresh suffix",
          "家族事实：parent(ann, bob)、parent(bob, cal)、parent(bob, fay)、parent(cal, dee)、parent(dee, eve)，加上 grandparent 和两条 ancestor 子句；子句按先事实后规则的顺序尝试；每个子句的变量都加上新的后缀",
        )}
      </p>
      <div className="max-w-md">
        <Slider label={t("step", "步骤")} value={at} min={1} max={Math.max(1, n)} onChange={setStep} format={(v) => `${v} / ${n}${res.finished ? "" : "+"}`} />
      </div>
      {ev && (
        <div className="space-y-1 font-mono text-xs">
          {ev.kind === "try" ? (
            <>
              <div>
                <span className="text-muted">{t("goals: ", "目标：")}</span>
                {ev.goals.map((g, i) => (
                  <span key={i} className={i === 0 ? "text-warn" : ""}>
                    {i ? ", " : ""}
                    {g}
                  </span>
                ))}
              </div>
              <div>
                <span className="text-muted">{t("clause: ", "子句：")}</span>
                {ev.clauseText}
              </div>
              <div className={ev.unifier ? "text-accent" : "text-err"}>
                {ev.unifier ? t(`unifier: ${ev.unifier}`, `合一子：${ev.unifier}`) : t("does not unify: try the next clause", "不能合一：尝试下一个子句")}
              </div>
              <div className="text-muted">{t(`depth ${ev.depth}`, `深度 ${ev.depth}`)}</div>
            </>
          ) : ev.kind === "answer" ? (
            <div className="text-accent">{t(`goal list empty: answer ${ev.answer}, substitution ${answerSubst(q, parseAtom(ev.answer))}; backtrack for more`, `目标列表为空：答案 ${ev.answer}，代换 ${answerSubst(q, parseAtom(ev.answer))}；回溯寻找更多答案`)}</div>
          ) : (
            <div className="text-err">{t(`no clause left for ${ev.goal}: backtrack to the previous choice`, `${ev.goal} 已没有可用子句：回溯到上一个选择点`)}</div>
          )}
        </div>
      )}
      <p className="text-sm">
        {res.finished
          ? t(
              `The whole search tree has ${res.unifications} unification attempts and gives ${res.answers.length} answer${res.answers.length === 1 ? "" : "s"}${res.answers.length ? `: ${res.answers.map((a) => answerSubst(q, parseAtom(a))).join(", ")}` : ", so the query fails"}. Answers so far at this step: ${answersSoFar.length}.`,
              `整棵搜索树共有 ${res.unifications} 次合一尝试，给出 ${res.answers.length} 个答案${res.answers.length ? `：${res.answers.map((a) => answerSubst(q, parseAtom(a))).join("，")}` : "，所以查询失败"}。到这一步为止的答案：${answersSoFar.length} 个。`,
            )
          : t(
              `The search was cut off at depth 60 after ${res.unifications} unification attempts with ${res.answers.length} answer${res.answers.length === 1 ? "" : "s"} found: the left-recursive rule keeps replacing ancestor(…) by a longer goal list that starts with ancestor(…) again, an infinite branch that depth-first search never leaves.`,
              `搜索在 ${res.unifications} 次合一尝试后于深度 60 处被截断，已找到 ${res.answers.length} 个答案：左递归规则不断把 ancestor(…) 换成一个更长的、又以 ancestor(…) 开头的目标列表，这是深度优先搜索永远走不出来的无限分支。`,
            )}
      </p>
    </div>
  );
}

const cellText = (c: SldCell, t: (en: string, zh: string) => string) => (c.finished ? `${c.unifications.toLocaleString("en")}` : t(`never ends (cut at ${c.unifications.toLocaleString("en")})`, `不终止（截断于 ${c.unifications.toLocaleString("en")}）`));

/** Top-down against bottom-up on lines of descent. */
export function SldTable({ rows = SLD_RECORDED }: { rows?: SldRow[] }) {
  const { t } = useT();
  const lin32 = rows.find((r) => r.rule === "linear" && r.n === 32)!;
  const dbl32 = rows.find((r) => r.rule === "doubling" && r.n === 32)!;
  return (
    <div className="space-y-2" data-sld-table={rows.map((r) => `${r.rule[0]}${r.n}:${r.forward}/${r.prove.unifications}/${r.all.finished ? r.all.unifications : "x"}/${r.refute.finished ? r.refute.unifications : "x"}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("top-down against bottom-up", "自顶向下与自底向上对比")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("rule", "规则")}</th>
              <th className="pr-3 font-normal">{t("people", "人数")}</th>
              <th className="pr-3 font-normal">{t("forward chaining: every consequence", "前向链接：所有结论")}</th>
              <th className="pr-3 font-normal">{t("SLD: is p0 an ancestor of the last?", "SLD：p0 是最后一人的祖先吗？")}</th>
              <th className="pr-3 font-normal">{t("SLD: all descendants of p0", "SLD：p0 的所有后代")}</th>
              <th className="font-normal">{t("SLD: is the last an ancestor of p0? (false)", "SLD：最后一人是 p0 的祖先吗？（假）")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.rule}-${r.n}`} className="border-t border-line">
                <td className="whitespace-nowrap pr-3">{r.rule === "linear" ? t("right-recursive", "右递归") : t("left-recursive", "左递归")}</td>
                <td className="pr-3">{r.n}</td>
                <td className="pr-3">{r.forward.toLocaleString("en")}</td>
                <td className="pr-3">{cellText(r.prove, t)}</td>
                <td className={`pr-3 ${r.all.finished ? "" : "text-err"}`}>{cellText(r.all, t)}</td>
                <td className={r.refute.finished ? "" : "text-err"}>{cellText(r.refute, t)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `unification attempts between an atom and a fact or clause head with the same predicate; a line of descent p0 → p1 → …; forward chaining is semi-naive and runs to its fixpoint; SLD search is cut off at depth ${SLD_DEPTH_CAP.toLocaleString("en")} or ${SLD_BUDGET.toLocaleString("en")} attempts`,
          `合一尝试指一个原子与同谓词的事实或子句头之间的尝试；一条血统链 p0 → p1 → …；前向链接为半朴素（semi-naive）并运行到不动点；SLD 搜索在深度 ${SLD_DEPTH_CAP.toLocaleString("en")} 或 ${SLD_BUDGET.toLocaleString("en")} 次尝试处截断`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Top-down search works only on what the query needs: on a line of ${lin32.n} people it proves one ancestor fact in ${lin32.prove.unifications.toLocaleString("en")} attempts and refutes a false one in ${lin32.refute.unifications}, where forward chaining spends ${lin32.forward.toLocaleString("en")} deriving all ${((lin32.n * (lin32.n - 1)) / 2).toLocaleString("en")} ancestor facts whether or not anyone asks. The price is completeness. With the left-recursive rule the first proof still succeeds (${dbl32.prove.unifications.toLocaleString("en")} attempts), because the parent clause is tried first and happens to lead to it, but asking for every descendant or asking a false question sends depth-first search down an infinite branch. Forward chaining reaches its fixpoint either way (${dbl32.forward.toLocaleString("en")} attempts), because a Datalog program has finitely many ground facts. Prolog programmers order clauses and avoid left recursion for this reason; tabling, which remembers subgoals, is the systematic fix.`,
          `自顶向下搜索只处理查询需要的部分：在 ${lin32.n} 人的血统链上，它用 ${lin32.prove.unifications.toLocaleString("en")} 次尝试证明一个祖先事实，用 ${lin32.refute.unifications} 次否定一个假查询，而前向链接不管有没有人问，都要花 ${lin32.forward.toLocaleString("en")} 次推出全部 ${((lin32.n * (lin32.n - 1)) / 2).toLocaleString("en")} 个祖先事实。代价是完备性。用左递归规则时，第一个证明仍然成功（${dbl32.prove.unifications.toLocaleString("en")} 次尝试），因为 parent 子句先被尝试并恰好通向证明；但询问所有后代或者问一个假问题，会让深度优先搜索走进无限分支。前向链接两种情况下都能到达不动点（${dbl32.forward.toLocaleString("en")} 次尝试），因为 Datalog 程序只有有限多个基事实。Prolog 程序员正因为如此才安排子句顺序并避免左递归；记住子目标的表格化（tabling）是系统性的解决办法。`,
        )}
      </p>
    </div>
  );
}

/** SLD resolution: top-down proof with variables. */
export function SldLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const dbl = SLD_RECORDED.find((r) => r.rule === "doubling" && r.n === 4)!;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-sld-lab>
      <h3 className="font-medium">{t("Top-down proof with variables: SLD resolution", "带变量的自顶向下证明：SLD 归结（SLD resolution）")}</h3>
      <p className="text-sm">
        {t(
          "Forward chaining derives everything that follows and then looks for the query. Top-down proof starts from the query instead. SLD resolution keeps a list of goals, initially the query. At each step it takes the leftmost goal, picks the next clause whose head unifies with it (after renaming the clause's variables apart), and replaces the goal by that clause's body, applying the unifier to everything that remains. An empty goal list is a proof, and the unifier composed along the way, restricted to the query's variables, is the answer. When no clause is left for a goal, the search backtracks to its most recent choice, which is depth-first search over a tree of derivations.",
          "前向链接先推出所有能推出的东西，再去找查询。自顶向下证明则从查询出发。SLD 归结维护一个目标列表，最初就是查询。每一步取最左边的目标，选出下一个头部能与之合一的子句（先把子句变量重命名），用该子句的体替换这个目标，并把合一子应用到剩下的所有东西上。目标列表为空就是一个证明，沿途复合起来的合一子限制到查询变量上就是答案。当某个目标没有子句可用时，搜索回溯到最近的选择点，这就是在推导树上的深度优先搜索。",
        )}
      </p>
      <SldExplorer />
      <Predict
        question={{
          en: "With the left-recursive rule ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z), you ask whether the last person on a line of four is an ancestor of the first, which is false. What does depth-first SLD resolution do?",
          zh: "使用左递归规则 ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z)，你询问四人血统链上的最后一人是否为第一人的祖先，这是假的。深度优先的 SLD 归结会怎样？",
        }}
        options={[
          { en: "Answers no after a few failed tries", zh: "几次尝试失败后回答否" },
          { en: "Answers no after searching the whole finite tree", zh: "搜索完整棵有限树后回答否" },
          { en: "Never finishes", zh: "永远不会结束" },
        ]}
        answer={dbl.refute.finished ? 1 : 2}
        explanation={{
          en: "It never finishes. To prove ancestor(p3, p0) it tries ancestor(p3, Y), ancestor(Y, p0); the parent clause gives no Y, so it uses the rule again on ancestor(p3, Y), producing ancestor(p3, Y′), ancestor(Y′, Y), ancestor(Y, p0), and so on without end. Forward chaining on the same program stops after a few rounds and simply never derives the fact.",
          zh: "永远不会结束。为了证明 ancestor(p3, p0)，它尝试 ancestor(p3, Y), ancestor(Y, p0)；parent 子句给不出 Y，于是它再次对 ancestor(p3, Y) 使用该规则，产生 ancestor(p3, Y′), ancestor(Y′, Y), ancestor(Y, p0)，如此无休止。同一程序上的前向链接几轮后就停止，只是永远推不出这个事实。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SldTable />}
    </div>
  );
}
