"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { SldLab } from "./SldLab";
import { TablingLab } from "./TablingLab";
import { MagicLab } from "./MagicLab";
import { FAMILY_KBS, FAMILY_QUERY, forwardChainVars, parseAtom, parseProgram, parseTerm, showAtom, showTerm, unify, UNIFY_PRESETS, type AncestorRule, type LineRow, type Term, type UnifyRule } from "@/lib/algorithms/fol";

/**
 * lineTable(), recorded because the naive runs on a line of 32 people try millions of matches (seconds in a
 * browser). The unit tests recompute it and compare.
 */
export const LINE_RECORDED: LineRow[] = [
  { n: 4, facts: 9, linear: { rounds: 4, naive: 20, semi: 6 }, doubling: { rounds: 4, naive: 22, semi: 7 } },
  { n: 8, facts: 35, linear: { rounds: 8, naive: 168, semi: 28 }, doubling: { rounds: 5, naive: 165, semi: 63 } },
  { n: 16, facts: 135, linear: { rounds: 16, naive: 1360, semi: 120 }, doubling: { rounds: 6, naive: 1340, semi: 575 } },
  { n: 32, facts: 527, linear: { rounds: 32, naive: 10912, semi: 496 }, doubling: { rounds: 7, naive: 11067, semi: 4991 } },
];

const eq = ([a, b]: [Term, Term]) => `${showTerm(a)} = ${showTerm(b)}`;

function useRuleNames() {
  const { t } = useT();
  return (r: UnifyRule) =>
    ({
      delete: t("delete: both sides are identical", "删除（delete）：两边完全相同"),
      decompose: t("decompose: same function symbol and arity, so match the arguments pairwise", "分解（decompose）：函数符号与元数相同，于是逐个配对参数"),
      swap: t("swap: put the variable on the left", "交换（swap）：把变量放到左边"),
      eliminate: t("eliminate: bind the variable and substitute it everywhere", "消去（eliminate）：绑定该变量并在各处代入"),
      clash: t("clash: different function symbols, so no unifier exists", "冲突（clash）：函数符号不同，所以不存在合一子"),
      occurs: t("occurs check: the variable appears inside the term it would be bound to, so no finite unifier exists", "出现检查（occurs check）：变量出现在要绑定给它的项里，所以不存在有限的合一子"),
    })[r];
}

/** Unification step by step, on presets or two atoms the user types. */
export function UnifyExplorer({ initial = "mother" }: { initial?: string }) {
  const { t } = useT();
  const ruleName = useRuleNames();
  const start = UNIFY_PRESETS.find((p) => p.id === initial) ?? UNIFY_PRESETS[0];
  const [preset, setPreset] = useState(start.id);
  const [a, setA] = useState(start.a);
  const [b, setB] = useState(start.b);
  const [step, setStep] = useState(99);
  const parsed = useMemo(() => {
    try {
      return { res: unify(parseTerm(a), parseTerm(b)), error: null };
    } catch (e) {
      return { res: null, error: (e as Error).message };
    }
  }, [a, b]);
  const res = parsed.res;
  const at = res ? Math.min(step, res.steps.length) : 0;
  const outcome = !res ? "error" : res.mgu ? [...res.mgu].map(([v, x]) => `${v}/${showTerm(x)}`).join(", ") : `fail:${res.failure}`;
  return (
    <div className="space-y-2 border border-line p-3" data-unify={`${outcome}|${res?.steps.length ?? 0}|${at}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("example", "示例")}</span>
          <select
            className={selectClass}
            value={preset}
            onChange={(e) => {
              const p = UNIFY_PRESETS.find((x) => x.id === e.target.value)!;
              setPreset(p.id);
              setA(p.a);
              setB(p.b);
              setStep(99);
            }}
          >
            {UNIFY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.a} ≐ {p.b}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-muted">{t("first atom", "第一个原子")}</span>
          <input className={`${selectClass} w-44`} value={a} onChange={(e) => (setA(e.target.value), setStep(99))} spellCheck={false} />
        </label>
        <label className="flex min-w-0 flex-col gap-0.5">
          <span className="font-mono text-muted">{t("second atom", "第二个原子")}</span>
          <input className={`${selectClass} w-44`} value={b} onChange={(e) => (setB(e.target.value), setStep(99))} spellCheck={false} />
        </label>
        {res && (
          <div className="w-40">
            <Slider label={t("steps shown", "显示的步数")} value={at} min={0} max={res.steps.length} onChange={setStep} />
          </div>
        )}
      </div>
      <p className="font-mono text-[11px] text-muted">{t("names starting with a capital letter are variables; other names are constants or function symbols", "以大写字母开头的名字是变量；其他名字是常量或函数符号")}</p>
      {parsed.error && <p className="font-mono text-xs text-err">{t(`Cannot read the atoms: ${parsed.error}`, `无法读取原子：${parsed.error}`)}</p>}
      {res && (
        <>
          <ol className="space-y-1.5 font-mono text-xs">
            {res.steps.slice(0, at).map((s, i) => (
              <li key={i} className={i === at - 1 ? "text-fg" : "text-muted"}>
                <div>
                  {eq(s.equations[0])}
                  {s.equations.length > 1 && <span className="text-muted"> {t(`(+${s.equations.length - 1} more)`, `（另有 ${s.equations.length - 1} 个）`)}</span>}
                </div>
                <div className={`pl-4 ${s.rule === "clash" || s.rule === "occurs" ? "text-err" : "text-accent"}`}>{ruleName(s.rule)}</div>
              </li>
            ))}
          </ol>
          <div className="space-y-0.5 font-mono text-xs">
            {at < res.steps.length ? (
              <>
                <div>
                  {t("equations to solve", "待解方程")}: {res.steps[at].equations.map(eq).join(";  ")}
                </div>
                <div>σ = {`{${res.steps[at].subst.map(([v, x]) => `${v}/${showTerm(x)}`).join(", ")}}`}</div>
              </>
            ) : res.mgu ? (
              <div className="text-solution">
                {t("most general unifier", "最一般合一子（most general unifier）")}: σ = {`{${outcome}}`}
                {"  "}→ {showTermWith(parseTerm(a), res.mgu)}
              </div>
            ) : (
              <div className="text-err">{t("The atoms do not unify.", "这两个原子不能合一。")}</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function showTermWith(x: Term, s: Map<string, Term>): string {
  const sub = (u: Term): Term => (u.kind === "var" ? (s.has(u.name) ? s.get(u.name)! : u) : { ...u, args: u.args.map(sub) });
  return showTerm(sub(x));
}

const ruleText = (src: string) => src.replace(/:-/g, "←");

/** Forward chaining with variables, round by round, on an editable knowledge base. */
export function ChainExplorer({ initialRule = "linear", initialRound = 99 }: { initialRule?: AncestorRule | "custom"; initialRound?: number }) {
  const { t } = useT();
  const [kind, setKind] = useState<AncestorRule | "custom">(initialRule);
  const [text, setText] = useState<string>(initialRule === "custom" ? FAMILY_KBS.linear : FAMILY_KBS[initialRule]);
  const [mode, setMode] = useState<"naive" | "semi-naive">("naive");
  const [query, setQuery] = useState(FAMILY_QUERY);
  const [round, setRound] = useState(initialRound);
  const parsed = useMemo(() => {
    try {
      const p = parseProgram(text);
      return { p, res: forwardChainVars(p, mode, 50), error: null };
    } catch (e) {
      return { p: null, res: null, error: (e as Error).message };
    }
  }, [text, mode]);
  const res = parsed.res;
  const at = res ? Math.min(round, res.rounds.length) : 0;
  let q: string | null = null;
  try {
    q = showAtom(parseAtom(query));
  } catch {
    q = null;
  }
  const qRound = q && res ? res.derivedIn.get(q) : undefined;
  const given = res ? res.facts.filter((f) => res.derivedIn.get(f) === 0) : [];
  return (
    <div className="space-y-2 border border-line p-3" data-fol-chain={res ? `${kind}|${mode}|${res.rounds.map((r) => `${r.added.length}/${r.matches}`).join(",")}|${qRound ?? "-"}|${at}` : "error"}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("knowledge base", "知识库")}</span>
          <select
            className={selectClass}
            value={kind}
            onChange={(e) => {
              const k = e.target.value as AncestorRule | "custom";
              setKind(k);
              if (k !== "custom") setText(FAMILY_KBS[k]);
              setRound(99);
            }}
          >
            <option value="linear">{t("family, ancestor via parent", "家族，经由 parent 的 ancestor")}</option>
            <option value="doubling">{t("family, ancestor via ancestor", "家族，经由 ancestor 的 ancestor")}</option>
            <option value="custom">{t("edited", "已编辑")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("evaluation", "求值方式")}</span>
          <select className={selectClass} value={mode} onChange={(e) => setMode(e.target.value as "naive" | "semi-naive")}>
            <option value="naive">{t("naive", "朴素（naive）")}</option>
            <option value="semi-naive">{t("semi-naive", "半朴素（semi-naive）")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("query", "查询")}</span>
          <input className={`${selectClass} w-40`} value={query} onChange={(e) => setQuery(e.target.value)} spellCheck={false} />
        </label>
        {res && (
          <div className="w-40">
            <Slider label={t("after round", "第几轮后")} value={at} min={0} max={res.rounds.length} onChange={setRound} />
          </div>
        )}
      </div>
      <textarea
        aria-label={t("knowledge base", "知识库")}
        className="h-40 w-full border border-line bg-surface p-2 font-mono text-xs"
        wrap="off"
        value={text}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          setKind("custom");
          setRound(99);
        }}
      />
      {parsed.error && <p className="font-mono text-xs text-err">{t(`Cannot read the knowledge base: ${parsed.error}`, `无法读取知识库：${parsed.error}`)}</p>}
      {res && parsed.p && (
        <>
          <div className="font-mono text-xs">
            <div className="text-muted">{t(`given (${given.length})`, `已知事实（${given.length} 个）`)}</div>
            <div className="break-words">{given.join("  ")}</div>
          </div>
          <ol className="space-y-2 font-mono text-xs">
            {res.rounds.slice(0, at).map((r) => (
              <li key={r.round}>
                <div className={r.round === at ? "text-fg" : "text-muted"}>
                  {t(`round ${r.round}: ${r.added.length} new, ${r.matches} rule-body match${r.matches === 1 ? "" : "es"}`, `第 ${r.round} 轮：新增 ${r.added.length} 个，规则体匹配 ${r.matches} 次`)}
                  {r.added.length === 0 ? t(" — nothing new: fixpoint", " —— 没有新事实：不动点（fixpoint）") : ""}
                </div>
                {r.round === at && (
                  <ul className="mt-1 space-y-0.5 pl-4">
                    {r.added.map((d) => (
                      <li key={d.fact} className={d.fact === q ? "text-solution" : ""}>
                        {d.fact} ← {d.from.join(" ∧ ")} <span className="text-muted">{d.subst}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {r.round !== at && r.added.length > 0 && <div className="break-words pl-4 text-muted">{r.added.map((d) => d.fact).join("  ")}</div>}
              </li>
            ))}
          </ol>
          <p className="text-sm">
            {q === null
              ? t("The query is not an atom.", "查询不是一个原子。")
              : qRound === undefined
                ? t(`${q} is never derived${res.fixpoint ? ": it is not a logical consequence of the knowledge base" : ""}.`, `${q} 始终没有被推出${res.fixpoint ? "：它不是该知识库的逻辑后承" : ""}。`)
                : qRound === 0
                  ? t(`${q} is a given fact.`, `${q} 是已知事实。`)
                  : t(`${q} is first derived in round ${qRound}${qRound > at ? " (move the slider on to see it)" : ""}.`, `${q} 在第 ${qRound} 轮首次被推出${qRound > at ? "（把滑块往后移就能看到）" : ""}。`)}{" "}
            {res.fixpoint
              ? t(`Forward chaining stops after round ${res.rounds.length}, the first round that adds nothing; ${res.facts.length} facts in all.`, `前向链接在第 ${res.rounds.length} 轮后停止，那是第一个什么都没新增的轮次；共 ${res.facts.length} 个事实。`)
              : t("Stopped after 50 rounds without reaching a fixpoint.", "50 轮后仍未到达不动点，已停止。")}
          </p>
          <p className="font-mono text-[11px] text-muted">{t("Rules", "规则")}: {parsed.p.rules.map((r) => ruleText(`${showAtom(r.head)} :- ${r.body.map(showAtom).join(" ∧ ")}`)).join(";  ")}</p>
        </>
      )}
    </div>
  );
}

/** Rounds and matching work for a single line of descent of n people, with the ancestor rule written two ways. */
export function LineTable({ rows = LINE_RECORDED }: { rows?: LineRow[] }) {
  const { t } = useT();
  const last = rows[rows.length - 1];
  return (
    <div className="space-y-2" data-fol-table={rows.map((r) => `${r.n}:${r.linear.rounds}/${r.linear.naive}/${r.linear.semi}/${r.doubling.rounds}/${r.doubling.naive}/${r.doubling.semi}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">n</th>
              <th className="pr-3 font-normal">{t("facts", "事实")}</th>
              <th className="pr-3 font-normal">{t("rounds", "轮数")}</th>
              <th className="pr-3 font-normal">{t("naive matches", "朴素匹配")}</th>
              <th className="font-normal">{t("semi-naive matches", "半朴素匹配")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.n} className="border-t border-line">
                <td className="pr-3">{r.n}</td>
                <td className="pr-3">{r.facts}</td>
                <td className="pr-3">
                  {r.linear.rounds} / {r.doubling.rounds}
                </td>
                <td className="pr-3">
                  {r.linear.naive.toLocaleString("en-US")} / {r.doubling.naive.toLocaleString("en-US")}
                </td>
                <td>
                  {r.linear.semi.toLocaleString("en-US")} / {r.doubling.semi.toLocaleString("en-US")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "a single line of descent p0 → p1 → … of n people; each pair is: via parent / via ancestor; rounds include the last one, which adds nothing; matches = satisfying substitutions of rule bodies, summed over all rounds",
          "n 个人构成的单条血缘链 p0 → p1 → …；每格为：经由 parent / 经由 ancestor；轮数包括最后那个什么都不新增的轮次；匹配 = 规则体的满足代换数，对所有轮次求和",
        )}
      </p>
      <p className="text-sm">
        {t(
          `Written via parent, the ancestor rule extends every known line of descent by one generation per round, so a line of n people needs n rounds. Written via ancestor, it joins two known lines, so the longest line known doubles each round: ${last.doubling.rounds} rounds instead of ${last.linear.rounds} for n = ${last.n}. Both reach the same ${last.facts} facts. Naive evaluation re-derives every old fact in every round, so both pay about the same (${last.linear.naive.toLocaleString("en-US")} and ${last.doubling.naive.toLocaleString("en-US")} matches). Semi-naive evaluation only uses matches that involve a fact new in the previous round. The rule via parent then finds each fact exactly once (${last.linear.semi} matches for ${last.facts - (last.n - 1)} ancestor facts), while the rule via ancestor still finds most facts many times, once for every way of splitting a line into two known pieces (${last.linear.semi} against ${last.doubling.semi.toLocaleString("en-US")}). Fewer rounds is not less work.`,
          `经由 parent 写出时，ancestor 规则每轮把每条已知血缘链延长一代，所以 n 个人的链需要 n 轮。经由 ancestor 写出时，它把两条已知的链接起来，于是已知的最长链每轮翻倍：n = ${last.n} 时只需 ${last.doubling.rounds} 轮而不是 ${last.linear.rounds} 轮。两者得到相同的 ${last.facts} 个事实。朴素求值每轮都重新推出所有旧事实，所以两者代价差不多（${last.linear.naive.toLocaleString("en-US")} 与 ${last.doubling.naive.toLocaleString("en-US")} 次匹配）。半朴素求值只使用涉及上一轮新事实的匹配。这时经由 parent 的规则恰好把每个事实找到一次（${last.facts - (last.n - 1)} 个 ancestor 事实，${last.linear.semi} 次匹配），而经由 ancestor 的规则仍会把多数事实找到很多次，每种把链分成两段已知链的方式各一次（${last.linear.semi} 对 ${last.doubling.semi.toLocaleString("en-US")}）。轮数更少并不等于工作更少。`,
        )}
      </p>
    </div>
  );
}

/** Variables in the Logic Lab: unification, then forward chaining with rules that contain variables. */
export function FolLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const fam = useMemo(() => forwardChainVars(parseProgram(FAMILY_KBS.linear)), []);
  const famDbl = useMemo(() => forwardChainVars(parseProgram(FAMILY_KBS.doubling)), []);
  const r = fam.derivedIn.get(FAMILY_QUERY)!;
  return (
    <div className="space-y-4" data-fol-lab>
      <div className="space-y-3">
        <h3 className="font-medium">{t("Unification: matching atoms that contain variables", "合一（unification）：匹配含变量的原子")}</h3>
        <p className="text-sm">
          {t(
            "A propositional atom matches only itself. With variables, a rule such as grandparent(X, Z) ← parent(X, Y) ∧ parent(Y, Z) stands for all its instances, and using it needs a substitution that makes two atoms identical: a unifier. The most general unifier commits to as little as possible; every other unifier is an instance of it. The algorithm below solves the equation between the two atoms by repeatedly applying one of six rules to the first equation, keeping the substitution σ found so far.",
            "命题原子只与自身匹配。有了变量，像 grandparent(X, Z) ← parent(X, Y) ∧ parent(Y, Z) 这样的规则就代表它的所有实例，而使用它需要一个让两个原子变得相同的代换：合一子（unifier）。最一般合一子（most general unifier）承诺得尽可能少，其他每个合一子都是它的实例。下面的算法求解两个原子之间的方程：反复对第一个方程应用六条规则之一，同时保存目前得到的代换 σ。",
          )}
        </p>
        <UnifyExplorer />
      </div>
      <div className="space-y-3 border-t border-line pt-4">
        <h3 className="font-medium">{t("Forward chaining with variables", "带变量的前向链接（forward chaining）")}</h3>
        <p className="text-sm">
          {t(
            "Forward chaining works as with propositions, except that a rule fires once for every substitution that matches all of its body atoms against known facts, adding the matching instance of its head. Each round matches every rule against the facts known at its start; chaining stops at the first round that adds nothing. Rules must be safe (every head variable appears in the body), so only ground facts are ever derived, and with no function symbols the number of facts is finite, so a fixpoint is always reached.",
            "前向链接与命题情形一样，只是规则对每一个让其全部体原子与已知事实相匹配的代换各触发一次，加入其头部的相应实例。每一轮把每条规则与该轮开始时已知的事实相匹配；到第一个什么都不新增的轮次时停止。规则必须是安全的（每个头部变量都出现在体中），所以只会推出基事实（ground fact）；没有函数符号时事实数量有限，所以总会到达不动点（fixpoint）。",
          )}
        </p>
        <Predict
          question={{
            en: "In the family knowledge base, ann is bob's parent, bob is cal's, cal is dee's and dee is eve's. With ancestor(X, Z) ← parent(X, Y) ∧ ancestor(Y, Z), in which round of forward chaining is ancestor(ann, eve) first derived?",
            zh: "在家族知识库中，ann 是 bob 的父母，bob 是 cal 的，cal 是 dee 的，dee 是 eve 的。用 ancestor(X, Z) ← parent(X, Y) ∧ ancestor(Y, Z) 时，前向链接在第几轮首次推出 ancestor(ann, eve)？",
          }}
          options={[
            { en: "Round 1: the rules already say everything", zh: "第 1 轮：规则已经说明了一切" },
            { en: "Round 2", zh: "第 2 轮" },
            { en: "Round 3", zh: "第 3 轮" },
            { en: "Round 4", zh: "第 4 轮" },
          ]}
          answer={r - 1}
          explanation={{
            en: `Round ${r}. Round 1 can only use the parent facts, so it gives the ancestors one generation apart; each later round extends known ancestors by one more generation, and eve is ${r} generations below ann. Written as ancestor(X, Z) ← ancestor(X, Y) ∧ ancestor(Y, Z), the rule joins two known lines and needs only ${famDbl.derivedIn.get(FAMILY_QUERY)} rounds. The table below shows what that costs.`,
            zh: `第 ${r} 轮。第 1 轮只能用 parent 事实，所以得到相隔一代的祖先；之后每一轮把已知祖先再延长一代，而 eve 比 ann 低 ${r} 代。若写成 ancestor(X, Z) ← ancestor(X, Y) ∧ ancestor(Y, Z)，规则把两条已知的链接起来，只需 ${famDbl.derivedIn.get(FAMILY_QUERY)} 轮。下表显示这样做的代价。`,
          }}
          onReveal={() => setRevealed(true)}
        />
        {revealed && (
          <>
            <ChainExplorer />
            <LineTable />
          </>
        )}
      </div>
      <SldLab />
      <TablingLab />
      <MagicLab />
    </div>
  );
}
