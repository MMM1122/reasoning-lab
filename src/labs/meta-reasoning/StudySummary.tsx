"use client";
import Link from "next/link";
import { useT } from "@/hooks/useT";
import { Callout, ModuleHeader } from "@/components/learning/Section";
import { buttonClass } from "@/components/simulation/Controls";
import { download } from "@/lib/persistence/download";
import { signTestP } from "@/lib/algorithms/portfolio";
import { round } from "@/lib/statistics/stats";
import { runsTest } from "@/lib/statistics/runs";
import { gapBound, pearsonChi2 } from "@/lib/statistics/heterogeneity";
import { SEED_LEDGER, ledgerClashes } from "@/data/seedLedger";
import { RUNS_ROWS, preregRows } from "@/data/findings";
import { GLOSSARY, HABITS, VERDICT, rowVerdict, studyDecisions } from "./StudyPage";
import { STUDY_PATH } from "@/data/questions/sources";
import { agreeInputs, plannedAgreement, sizeSummary } from "./ReplicationViews";

const fmtP = (p: number) => (p < 0.001 ? "< 0.001" : `${round(p, p < 0.1 ? 3 : 2)}`);

/** The numbers the one-page summary reports, all read from the same records as the walkthrough page. */
export function studySummary() {
  const planned = studyDecisions()
    .flatMap((d) => d.rows)
    .filter((r) => r.kind === "preregistered" || r.kind === "sequential");
  const passed = planned.filter((r) => rowVerdict(r) === "passes" || rowVerdict(r) === "stopped").length;
  const record = preregRows().filter((x) => x.id !== "domains");
  const spent = record.reduce((a, x) => a + x.alpha, 0);
  const holmPass = record.filter((x) => x.holm < 0.05 && x.rescued > x.lost).length;
  const runsMin = Math.min(...RUNS_ROWS.map((r) => runsTest(r.order).pFew));
  const agree = plannedAgreement(RUNS_ROWS);
  const { sizes, base } = agreeInputs(RUNS_ROWS);
  const bound = gapBound(sizes, base, pearsonChi2(RUNS_ROWS.map((r) => [r.won, r.lost]))).bound;
  return { planned, passed, spent, holmPass, records: record.length, ledger: SEED_LEDGER.length, clashes: ledgerClashes().length, runsMin, agree, bound, sizes: sizeSummary() };
}

type Tr = (en: string, zh: string) => string;
const cell = (x: string) => x.replace(/\|/g, "\\|");

/** The one-page summary as Markdown, from the same numbers as the page. */
export function summaryMarkdown(t: Tr = (en) => en): string {
  const tb = (b: { en: string; zh: string }) => t(b.en, b.zh);
  const s = studySummary();
  const out = [
    t("# The selection study on one page", "# 一页纸看选择研究"),
    "",
    t("Exploratory research sandbox: results from the lab's own simulated towers and planners, pinned by unit tests. They describe this sandbox, not planning in general, and they are not course content.", "探索性研究沙盒：实验室自己模拟的积木塔和规划器上的结果，由单元测试固定。它们描述的是这个沙盒，而不是一般的规划，也不是课程内容。"),
    "",
    t("## Planned tests", "## 计划检验"),
    "",
    `| ${t("Test", "检验")} | ${t("Rescued / lost", "挽救 / 损失")} | p | α | ${t("Verdict", "结论")} |`,
    "|---|---|---|---|---|",
    ...s.planned.map((r) => `| ${cell(tb(r.label))} | ${r.rescued} / ${r.lost} | ${r.kind === "sequential" ? "—" : fmtP(signTestP(r.rescued, r.lost))} | ${r.alpha === undefined ? "—" : `${round(100 * r.alpha, 2)}%`} | ${tb(VERDICT[rowVerdict(r)])} |`),
    "",
    t(`${s.passed} of ${s.planned.length} passed their own rule; together they spent ${round(100 * s.spent, 2)}% of α, and with Holm's correction over all ${s.records}, ${s.holmPass} still pass.`, `${s.planned.length} 次中有 ${s.passed} 次通过了自己的规则；它们一共花费了 ${round(100 * s.spent, 2)}% 的 α，对全部 ${s.records} 次做 Holm 校正后，仍有 ${s.holmPass} 次通过。`),
    "",
    t("## Across tower sizes", "## 跨积木塔尺寸"),
    "",
    ...s.sizes.map((r) => `- ${r.blocks} ${t("blocks", "块")}: ${r.tests.map((x) => `${x.budget}: ${x.won}/${x.lost}${x.pass ? " ✓" : " ✗"}`).join(", ")}`),
    "",
    t("## Checks on the record", "## 对记录的检查"),
    "",
    `- ${s.clashes === 0 ? t(`Seeds: ${s.ledger} ranges in the ledger, and no planned test reused a seed used earlier on its tower size.`, `种子：台账中有 ${s.ledger} 个种子段，没有任何计划检验重复使用其尺寸上早先用过的种子。`) : t(`Seeds: ${s.clashes} planned tests reused earlier seeds on their tower size.`, `种子：有 ${s.clashes} 次计划检验重复使用了其尺寸上早先的种子。`)}`,
    `- ${t(`Independence: the smallest runs-test p over the six replayed tests is ${round(s.runsMin, 2)}.`, `独立性：六次重演检验中游程检验最小的 p 为 ${round(s.runsMin, 2)}。`)}`,
    `- ${t(`Agreement: exact p = ${fmtP(s.agree.pExact)}; pooled share ${round(s.agree.share, 2)} (${round(s.agree.lo, 2)}–${round(s.agree.hi, 2)}); three-and-three gaps ruled out from ${s.bound ?? "—"}.`, `一致性：精确 p = ${fmtP(s.agree.pExact)}；合并比例 ${round(s.agree.share, 2)}（${round(s.agree.lo, 2)}–${round(s.agree.hi, 2)}）；三对三的差距从 ${s.bound ?? "—"} 起被排除。`)}`,
    "",
    t("## Habits worth keeping", "## 值得保留的习惯"),
    "",
    ...HABITS.map((h) => `- ${tb(h)}`),
    "",
    t("## Statistics used here", "## 这里用到的统计方法"),
    "",
    ...GLOSSARY.map((g) => `- **${tb(g.term)}**: ${tb(g.def)}`),
    "",
  ];
  return out.join("\n");
}

export function StudySummaryPage() {
  const { t, tb, lang } = useT();
  const s = studySummary();
  return (
    <article className="space-y-4 text-[13px]" data-study-summary={`${s.planned.length}|${s.passed}|${s.ledger}|${s.clashes}`}>
      <ModuleHeader
        kicker={t("IV · Research · Exploratory sandbox", "IV · 研究 · 探索性沙盒")}
        title={t("The selection study on one page", "一页纸看选择研究")}
        subtitle={t("On larger towers with a tight budget, can a one-split rule pick a better first planner than the portfolio's prior? The planned tests, what they spent and the checks on them, from the same records as the walkthrough page.", "在预算紧张的较大积木塔上，一条单切分规则能否比组合的先验选出更好的第一个规划器？计划检验、它们花费的 α 以及对它们的检查，取自与演练页相同的记录。")}
      />
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button className={buttonClass} onClick={() => window.print()} data-summary-print>
          ⎙ {t("Print this page", "打印本页")}
        </button>
        <button className={buttonClass} onClick={() => download(`selection-study-summary${lang === "zh" ? ".zh" : ""}.md`, summaryMarkdown(t), "text/markdown")} data-summary-md={lang}>
          ⤓ {t("Download as Markdown", "下载 (Markdown)")}
        </button>
        <Link href="/meta-reasoning/study" className="font-mono text-[11.5px] text-accent underline">
          {t("The full walkthrough →", "完整演练页 →")}
        </Link>
      </div>
      <Callout kind="speculative" title={t("Exploratory research sandbox", "探索性研究沙盒")}>
        {t("These are results from the lab's own simulated towers and planners, pinned by unit tests. They describe this sandbox, not planning in general, and they are not course content.", "这些是实验室自己模拟的积木塔和规划器上的结果，由单元测试固定。它们描述的是这个沙盒，而不是一般的规划，也不是课程内容。")}
      </Callout>
      <section className="space-y-1">
        <h2 className="font-serif text-lg text-fg">{t("Planned tests", "计划检验")}</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-line text-left font-mono text-[10px] uppercase tracking-widest text-muted">
                <th className="py-0.5 pr-2 font-normal">{t("Test", "检验")}</th>
                <th className="py-0.5 pr-2 text-right font-normal">{t("Rescued / lost", "挽救 / 损失")}</th>
                <th className="py-0.5 pr-2 text-right font-normal">p</th>
                <th className="py-0.5 pr-2 text-right font-normal">α</th>
                <th className="py-0.5 pr-2 font-normal">{t("Verdict", "结论")}</th>
              </tr>
            </thead>
            <tbody>
              {s.planned.map((r) => (
                <tr key={r.id} className="border-b border-line/50" data-summary-row={r.id}>
                  <td className="py-0.5 pr-2">{tb(r.label)}</td>
                  <td className="whitespace-nowrap py-0.5 pr-2 text-right font-mono">
                    {r.rescued} / {r.lost}
                  </td>
                  <td className="py-0.5 pr-2 text-right font-mono">{r.kind === "sequential" ? "—" : fmtP(signTestP(r.rescued, r.lost))}</td>
                  <td className="py-0.5 pr-2 text-right font-mono">{r.alpha === undefined ? "—" : `${round(100 * r.alpha, 2)}%`}</td>
                  <td className={`py-0.5 pr-2 ${rowVerdict(r) === "fails" ? "text-warn" : "text-solution"}`}>{tb(VERDICT[rowVerdict(r)])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p data-summary-alpha={`${round(100 * s.spent, 2)}|${s.holmPass}|${s.records}`}>
          {t(
            `${s.passed} of ${s.planned.length} passed their own rule. Together the planned tests on this question spent ${round(100 * s.spent, 2)}% of α, so each pass is read against the whole record too: with Holm's correction over all ${s.records} of them, ${s.holmPass} still pass.`,
            `${s.planned.length} 次中有 ${s.passed} 次通过了自己的规则。这个问题上的计划检验一共花费了 ${round(100 * s.spent, 2)}% 的 α，所以每次通过也要对照整个记录来读：对全部 ${s.records} 次做 Holm 校正后，仍有 ${s.holmPass} 次通过。`,
          )}
        </p>
      </section>
      <section className="space-y-1">
        <h2 className="font-serif text-lg text-fg">{t("Across tower sizes", "跨积木塔尺寸")}</h2>
        <ul className="space-y-0.5">
          {s.sizes.map((r) => (
            <li key={r.blocks} data-summary-size={r.blocks}>
              <span className="font-mono">{r.blocks}</span> {t("blocks", "块")}: {r.tests.map((x) => `${x.budget}: ${x.won}/${x.lost}${x.pass ? " ✓" : " ✗"}`).join(", ")}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-1">
        <h2 className="font-serif text-lg text-fg">{t("Checks on the record", "对记录的检查")}</h2>
        <ul className="list-disc space-y-0.5 pl-5" data-summary-checks={`${round(s.runsMin, 2)}|${round(s.agree.pExact, 2)}|${s.bound ?? "—"}`}>
          <li>
            {s.clashes === 0
              ? t(`Seeds: ${s.ledger} ranges in the ledger, and no planned test reused a seed used earlier on its tower size.`, `种子：台账中有 ${s.ledger} 个种子段，没有任何计划检验重复使用其尺寸上早先用过的种子。`)
              : t(`Seeds: ${s.clashes} planned tests reused earlier seeds on their tower size.`, `种子：有 ${s.clashes} 次计划检验重复使用了其尺寸上早先的种子。`)}
          </li>
          <li>{t(`Independence: replayed in seed order, the six three-way and size tests show no streaks (the smallest runs-test p is ${round(s.runsMin, 2)}).`, `独立性：按种子顺序重演，六次三向和尺寸检验没有成串现象（游程检验最小的 p 为 ${round(s.runsMin, 2)}）。`)}</li>
          <li>
            {t(
              `Agreement: their shares won do not differ detectably (exact p = ${fmtP(s.agree.pExact)}); pooled ${round(s.agree.share, 2)} (${round(s.agree.lo, 2)}–${round(s.agree.hi, 2)}). ${s.bound === null ? "No gap up to 0.4 can be ruled out." : `Under three-and-three gaps, gaps of ${s.bound} or more are ruled out at 95%; smaller ones are not.`}`,
              `一致性：它们的获胜比例没有可察觉的差异（精确 p = ${fmtP(s.agree.pExact)}）；合并为 ${round(s.agree.share, 2)}（${round(s.agree.lo, 2)}–${round(s.agree.hi, 2)}）。${s.bound === null ? "直到 0.4 的差距都无法排除。" : `在三对三的差距模式下，${s.bound} 及以上的差距在 95% 水平上被排除；更小的则不能。`}`,
            )}
          </li>
        </ul>
      </section>
      <section className="space-y-1">
        <h2 className="font-serif text-lg text-fg">{t("Habits worth keeping", "值得保留的习惯")}</h2>
        <ul className="list-disc space-y-0.5 pl-5">
          {HABITS.map((h, i) => (
            <li key={i}>{tb(h)}</li>
          ))}
        </ul>
      </section>
      <section className="space-y-1" data-summary-glossary={GLOSSARY.length}>
        <h2 className="font-serif text-lg text-fg">{t("Statistics used here", "这里用到的统计方法")}</h2>
        <dl className="space-y-1">
          {GLOSSARY.map((g) => (
            <div key={g.id} data-summary-term={g.id}>
              <dt className="inline font-medium text-fg">
                <Link href={`${STUDY_PATH}#term-${g.id}`} className="hover:text-accent hover:underline print:no-underline">
                  {tb(g.term)}
                </Link>
                {lang === "zh" ? "：" : ": "}
              </dt>
              <dd className="inline">{tb(g.def)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </article>
  );
}
