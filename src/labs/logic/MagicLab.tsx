"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { FAMILY_KBS, parseAtom, parseProgram, type AncestorRule } from "@/lib/algorithms/fol";
import { magicEval, showRule } from "@/lib/algorithms/magic";
import { middleOf, type MagicCell, type MagicRow } from "@/lib/algorithms/magicRow";
import { SLD_QUERIES } from "./SldLab";

/** magicRow for every line length and rule; recomputed by a unit test. */
export const MAGIC_RECORDED: MagicRow[] = [
  { n: 4, rule: "linear", forwardFacts: 6, forward: 33, start: { facts: 9, magic: 164, tabled: 58, sld: 32, sldFinished: true, answers: 3 }, middle: { facts: 2, magic: 32, tabled: 24, sld: 16, sldFinished: true, answers: 1 }, refute: { facts: 0, magic: 12, tabled: 8, sld: 8, sldFinished: true, answers: 0 } },
  { n: 8, rule: "linear", forwardFacts: 28, forward: 259, start: { facts: 35, magic: 1224, tabled: 214, sld: 128, sldFinished: true, answers: 7 }, middle: { facts: 9, magic: 268, tabled: 90, sld: 64, sldFinished: true, answers: 3 }, refute: { facts: 0, magic: 24, tabled: 16, sld: 16, sldFinished: true, answers: 0 } },
  { n: 16, rule: "linear", forwardFacts: 120, forward: 2055, start: { facts: 135, magic: 9104, tabled: 814, sld: 512, sldFinished: true, answers: 15 }, middle: { facts: 35, magic: 2024, tabled: 342, sld: 256, sldFinished: true, answers: 7 }, refute: { facts: 0, magic: 48, tabled: 32, sld: 32, sldFinished: true, answers: 0 } },
  { n: 32, rule: "linear", forwardFacts: 496, forward: 16399, start: { facts: 527, magic: 69408, tabled: 3166, sld: 2048, sldFinished: true, answers: 31 }, middle: { facts: 135, magic: 15376, tabled: 1326, sld: 1024, sldFinished: true, answers: 15 }, refute: { facts: 0, magic: 96, tabled: 64, sld: 64, sldFinished: true, answers: 0 } },
  { n: 4, rule: "doubling", forwardFacts: 6, forward: 53, start: { facts: 9, magic: 184, tabled: 62, sld: 4980, sldFinished: false, answers: 3 }, middle: { facts: 2, magic: 26, tabled: 24, sld: 4995, sldFinished: false, answers: 1 }, refute: { facts: 1, magic: 17, tabled: 10, sld: 5001, sldFinished: false, answers: 0 } },
  { n: 8, rule: "doubling", forwardFacts: 28, forward: 861, start: { facts: 35, magic: 2208, tabled: 270, sld: 8910, sldFinished: false, answers: 7 }, middle: { facts: 9, magic: 200, tabled: 94, sld: 8968, sldFinished: false, answers: 3 }, refute: { facts: 1, magic: 25, tabled: 18, sld: 9001, sldFinished: false, answers: 0 } },
  { n: 16, rule: "doubling", forwardFacts: 120, forward: 14725, start: { facts: 135, magic: 32768, tabled: 1374, sld: 16626, sldFinished: false, answers: 15 }, middle: { facts: 35, magic: 2272, tabled: 398, sld: 16854, sldFinished: false, answers: 7 }, refute: { facts: 1, magic: 41, tabled: 34, sld: 17001, sldFinished: false, answers: 0 } },
  { n: 32, rule: "doubling", forwardFacts: 496, forward: 247349, start: { facts: 527, magic: 518912, tabled: 8126, sld: 31482, sldFinished: false, answers: 31 }, middle: { facts: 135, magic: 33024, tabled: 1886, sld: 32386, sldFinished: false, answers: 15 }, refute: { facts: 1, magic: 73, tabled: 66, sld: 33001, sldFinished: false, answers: 0 } },
];

/** The rewritten program and the facts it derives, round by round. */
export function MagicExplorer({ initialRule = "linear" as AncestorRule, initialQuery = "ancestor(ann, W)", initialRound = 1 }: { initialRule?: AncestorRule; initialQuery?: string; initialRound?: number }) {
  const { t } = useT();
  const [rule, setRule] = useState<AncestorRule>(initialRule);
  const [query, setQuery] = useState(initialQuery);
  const [round, setRound] = useState(initialRound);
  const res = useMemo(() => magicEval(parseProgram(FAMILY_KBS[rule]), parseAtom(query)), [rule, query]);
  const k = Math.min(round, res.perRound.length);
  const shown = res.perRound.slice(0, k);
  const fresh = new Set([...shown[k - 1].magic, ...shown[k - 1].other]);
  const magicSoFar = [res.magicFacts[0], ...shown.flatMap((r) => r.magic)];
  const otherSoFar = shown.flatMap((r) => r.other);
  const freeMagic = res.magicFacts.some((f) => !f.includes("(") || /_f+(\(|$)/.test(f.split("(")[0]));
  const ruleName: Record<AncestorRule, string> = { linear: t("right-recursive: ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z)", "右递归：ancestor(X, Z) :- parent(X, Y), ancestor(Y, Z)"), doubling: t("left-recursive: ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z)", "左递归：ancestor(X, Z) :- ancestor(X, Y), ancestor(Y, Z)") };
  const list = (xs: string[]) =>
    xs.length === 0 ? (
      <span className="text-muted">{t("none yet", "暂无")}</span>
    ) : (
      xs.map((f, i) => (
        <span key={f} className={fresh.has(f) ? "text-accent" : ""}>
          {i ? ", " : ""}
          {f}
        </span>
      ))
    );
  return (
    <div className="space-y-3 border border-line p-3" data-magic={`${rule}|${query}|${k}/${res.perRound.length}|${res.magicFacts.length}|${res.derived.length}|${res.answers.length}|${res.unifications}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("recursive rule", "递归规则")}</span>
          <select className={`${selectClass} max-w-full`} value={rule} onChange={(e) => (setRule(e.target.value as AncestorRule), setRound(1))}>
            {(["linear", "doubling"] as AncestorRule[]).map((r) => (
              <option key={r} value={r}>
                {ruleName[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("query to rewrite for", "按此查询改写")}</span>
          <select className={`${selectClass} max-w-full`} value={query} onChange={(e) => (setQuery(e.target.value), setRound(1))}>
            {SLD_QUERIES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-40">
          <Slider label={t("round", "轮次")} value={k} min={1} max={res.perRound.length} onChange={setRound} format={(v) => `${v} / ${res.perRound.length}`} />
        </div>
      </div>
      <div className="space-y-1">
        <p className="font-mono text-xs text-muted">{t("rewritten program (the parent facts are unchanged)", "改写后的程序（parent 事实不变）")}</p>
        <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("rewritten program", "改写后的程序")}>
          <ul className="font-mono text-xs">
            <li className="whitespace-nowrap">
              {`${res.magicFacts[0]}.`} <span className="text-muted">{t("% seed: the query's constants", "% 种子：查询中的常量")}</span>
            </li>
            {res.rewrite.rules.map(({ kind, rule: r }, i) => (
              <li key={i} className="whitespace-nowrap">
                {showRule(r)} <span className="text-muted">{kind === "magic" ? t("% magic rule: which subgoals are asked", "% magic 规则：哪些子目标被询问") : t("% guarded rule", "% 带守卫的规则")}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="grid gap-2 text-xs sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-muted">{t(`magic facts so far (${magicSoFar.length})`, `目前的 magic 事实（${magicSoFar.length}）`)}</p>
          <p className="break-words font-mono">{list(magicSoFar)}</p>
        </div>
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-muted">{t(`other facts derived so far (${otherSoFar.length})`, `目前推出的其他事实（${otherSoFar.length}）`)}</p>
          <p className="break-words font-mono">{list(otherSoFar)}</p>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `Round ${k} of semi-naive forward chaining on the rewritten program (new facts highlighted). At the fixpoint: ${res.answers.length} answer${res.answers.length === 1 ? "" : "s"}, ${res.magicFacts.length} magic fact${res.magicFacts.length === 1 ? "" : "s"} and ${res.derived.length} other derived fact${res.derived.length === 1 ? "" : "s"}, after ${res.unifications.toLocaleString("en")} unification attempts.`,
          `改写后程序上半朴素前向链接的第 ${k} 轮（新事实已高亮）。到达不动点时：${res.answers.length} 个答案、${res.magicFacts.length} 个 magic 事实和 ${res.derived.length} 个其他推出的事实，共 ${res.unifications.toLocaleString("en")} 次合一尝试。`,
        )}
        {freeMagic &&
          t(
            " Here a body atom comes first with no bound argument, so a magic fact asks for everything and the rewriting saves little: the binding of the query only flows to later atoms. Putting the atom whose argument is bound first would keep the restriction.",
            " 这里有一个没有任何受约束参数的体原子排在最前面，于是某个 magic 事实询问的是全部内容，改写几乎没有节省：查询的绑定只会流向后面的原子。把带有受约束参数的原子放在前面就能保留这种限制。",
          )}
      </p>
    </div>
  );
}

/** Magic sets against forward chaining, tabling and SLD resolution. */
export function MagicTable({ rows = MAGIC_RECORDED }: { rows?: MagicRow[] }) {
  const { t } = useT();
  const cell = (c: MagicCell) => (
    <>
      {c.facts.toLocaleString("en")} · {c.magic.toLocaleString("en")} / {c.tabled.toLocaleString("en")} / <span className={c.sldFinished ? "" : "text-err"}>{c.sldFinished ? c.sld.toLocaleString("en") : t("never", "不终止")}</span>
    </>
  );
  const l32 = rows.find((r) => r.rule === "linear" && r.n === 32)!;
  const d32 = rows.find((r) => r.rule === "doubling" && r.n === 32)!;
  return (
    <div className="space-y-2" data-magic-table={rows.map((r) => `${r.rule[0]}${r.n}:${r.start.facts}/${r.middle.facts}/${r.refute.facts}/${r.middle.magic}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("magic sets against other strategies", "magic 集与其他策略对比")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("rule", "规则")}</th>
              <th className="whitespace-nowrap pr-3 font-normal">{t("people", "人数")}</th>
              <th className="min-w-28 pr-3 font-normal">{t("forward chaining: facts · attempts", "前向链接：事实 · 尝试")}</th>
              <th className="min-w-44 pr-3 font-normal">{t("ancestor(p0, W)", "ancestor(p0, W)")}</th>
              <th className="min-w-44 pr-3 font-normal">{t("from the middle person", "从中间那个人开始")}</th>
              <th className="min-w-36 font-normal">{t("false query", "假查询")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.rule}-${r.n}`} className="border-t border-line">
                <td className="whitespace-nowrap pr-3">{r.rule === "linear" ? t("right-recursive", "右递归") : t("left-recursive", "左递归")}</td>
                <td className="pr-3">{r.n}</td>
                <td className="whitespace-nowrap pr-3">
                  {r.forwardFacts.toLocaleString("en")} · {r.forward.toLocaleString("en")}
                </td>
                <td className="whitespace-nowrap pr-3">{cell(r.start)}</td>
                <td className="whitespace-nowrap pr-3">{cell(r.middle)}</td>
                <td className="whitespace-nowrap">{cell(r.refute)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "each query cell: facts derived by magic sets (magic facts included) · unification attempts by magic sets / tabling / SLD resolution; the middle person is p(n/2); the false query asks whether the last person is an ancestor of p0; attempts are counted as nested loops with no index, which penalizes the guard atom magic sets add to every rule",
          "每个查询格：magic 集推出的事实数（含 magic 事实）· 合一尝试次数：magic 集 / 表格化 / SLD 归结；中间那个人是 p(n/2)；假查询问最后一人是否为 p0 的祖先；尝试按无索引的嵌套循环计数，这对 magic 集给每条规则加上的守卫原子不利",
        )}
      </p>
      <p className="text-sm">
        {t(
          `Magic sets keep bottom-up evaluation but make it relevant to the query: on the left-recursive line of ${d32.n}, a query from the middle derives ${d32.middle.facts} facts in ${d32.middle.magic.toLocaleString("en")} attempts instead of ${d32.forwardFacts} in ${d32.forward.toLocaleString("en")}, and the false query derives ${d32.refute.facts}. When the query's constant reaches everything, as p0 does, nothing is pruned and the magic facts are pure overhead (${l32.start.facts} facts against ${l32.forwardFacts}). By these counts tabling is cheaper still: it computes the same relevant answers, and the extra attempts of magic sets come from joining every rule with its guard by brute force, which an indexed join would mostly avoid. The two are known to correspond closely; this table only shows how they compare under this simple cost model.`,
          `magic 集保留自底向上的求值，但使其只与查询相关：在 ${d32.n} 人的左递归链上，从中间那个人开始的查询只推出 ${d32.middle.facts} 个事实、用 ${d32.middle.magic.toLocaleString("en")} 次尝试，而不是 ${d32.forwardFacts} 个事实、${d32.forward.toLocaleString("en")} 次；假查询只推出 ${d32.refute.facts} 个。当查询中的常量能到达所有人时（如 p0），什么也剪不掉，magic 事实纯属额外开销（${l32.start.facts} 个事实，而前向链接为 ${l32.forwardFacts} 个）。按这些计数，表格化还要更省：它计算的是同样的相关答案，而 magic 集多出的尝试来自把每条规则与其守卫原子用蛮力连接，带索引的连接大多可以避免这一点。已知两者之间有密切的对应关系；这张表只显示在这个简单代价模型下它们如何比较。`,
        )}
      </p>
    </div>
  );
}

/** Magic-set rewriting. */
export function MagicLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d32 = MAGIC_RECORDED.find((r) => r.rule === "doubling" && r.n === 32)!;
  const share = d32.middle.facts / d32.forwardFacts;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-magic-lab>
      <h3 className="font-medium">{t("Magic sets: bottom-up evaluation that only derives what the query needs", "magic 集（magic sets）：只推出查询所需内容的自底向上求值")}</h3>
      <p className="text-sm">
        {t(
          "Forward chaining derives every consequence, even when you only want the descendants of one person. Tabling fixes this top-down. Magic sets fix it while staying bottom-up, by rewriting the program for the query. Each argument of a derived predicate is marked bound (b) or free (f), with the query's constants bound and bindings passed from left to right through each rule body. A magic fact such as magic_ancestor_bf(cal) records that the subgoal ancestor(cal, ?) is asked. Every rule gets a guard that only fires for asked subgoals, and magic rules derive the new subgoals each body asks, starting from a seed fact made of the query's constants. Plain semi-naive forward chaining on the rewritten program then derives only relevant facts.",
          "前向链接会推出所有结论，即使你只想要某一个人的后代。表格化用自顶向下的方式解决这个问题；magic 集则保持自底向上，通过针对查询改写程序来解决。被推出谓词的每个参数被标记为受约束（b）或自由（f）：查询中的常量是受约束的，绑定在每条规则体中从左到右传递。像 magic_ancestor_bf(cal) 这样的 magic 事实记录子目标 ancestor(cal, ?) 被询问了。每条规则都加上一个守卫，只对被询问的子目标触发；magic 规则则从由查询常量构成的种子事实出发，推出每个规则体所询问的新子目标。然后在改写后的程序上运行普通的半朴素前向链接，就只会推出相关的事实。",
        )}
      </p>
      <MagicExplorer />
      <Predict
        question={{
          en: `On the left-recursive line of ${d32.n} people, plain forward chaining derives all ${d32.forwardFacts} ancestor facts. Rewritten for the query ancestor(p${middleOf(d32.n)}, W), about the middle person, how many facts does magic-set evaluation derive, magic facts included?`,
          zh: `在 ${d32.n} 人的左递归链上，普通前向链接推出全部 ${d32.forwardFacts} 个 ancestor 事实。针对关于中间那个人的查询 ancestor(p${middleOf(d32.n)}, W) 改写后，magic 集求值推出多少个事实（含 magic 事实）？`,
        }}
        options={[
          { en: `All ${d32.forwardFacts} and more: bottom-up evaluation still derives everything, plus the magic facts`, zh: `全部 ${d32.forwardFacts} 个，还要更多：自底向上求值仍会推出一切，外加 magic 事实` },
          { en: "Roughly a quarter of them", zh: "大约四分之一" },
          { en: `Only the ${d32.middle.answers} answers`, zh: `只有那 ${d32.middle.answers} 个答案` },
        ]}
        answer={share > 0.15 && share < 0.35 ? 1 : share >= 1 ? 0 : 2}
        explanation={{
          en: `${d32.middle.facts} (${Math.round(share * 100)}%): ${d32.middle.answers} magic facts beyond the seed, one for each person below p${middleOf(d32.n)}, and ${((d32.middle.answers + 1) * d32.middle.answers) / 2} = ${d32.middle.answers + 1}·${d32.middle.answers}/2 ancestor facts among p${middleOf(d32.n)} and those below, because answering ancestor(p${middleOf(d32.n)}, W) with this rule needs the descendants of each descendant. Nothing above p${middleOf(d32.n)} is ever touched.`,
          zh: `${d32.middle.facts} 个（${Math.round(share * 100)}%）：种子之外的 ${d32.middle.answers} 个 magic 事实（p${middleOf(d32.n)} 以下每人一个），以及 p${middleOf(d32.n)} 和其下各人之间的 ${((d32.middle.answers + 1) * d32.middle.answers) / 2} = ${d32.middle.answers + 1}·${d32.middle.answers}/2 个 ancestor 事实，因为用这条规则回答 ancestor(p${middleOf(d32.n)}, W) 需要每个后代的后代。p${middleOf(d32.n)} 以上的人从不会被涉及。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MagicTable />}
    </div>
  );
}
