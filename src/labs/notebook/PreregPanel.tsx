"use client";
import { useState } from "react";
import { useNotebook } from "@/store/notebook";
import { useT } from "@/hooks/useT";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { lockPrereg, outcomeFromRows, parseLooks, preregComplete, preregStatus, ratioTestPlan, registeredReport, signTestPlan, sprtBounds, PREREG_FIELDS, type Prereg, type PreregOutcome, type PreregPlan, type PreregStatus } from "@/lib/persistence/prereg";
import { round } from "@/lib/statistics/stats";

const LABELS: Record<(typeof PREREG_FIELDS)[number], { en: string; zh: string; hint: { en: string; zh: string } }> = {
  hypothesis: { en: "Hypothesis to test", zh: "要检验的假设", hint: { en: "One sentence that the test can show to be false, e.g. 'the selection rule solves more instances than the prior'.", zh: "一句检验可以证伪的话，例如“选择规则比先验解出更多实例”。" } },
  test: { en: "Test and outcome measure", zh: "检验与结果指标", hint: { en: "Which instances (seeds), which comparison, which statistic, e.g. 'paired sign test on seeds 361–780, two-sided, α = 0.05'.", zh: "哪些实例（种子）、什么比较、什么统计量，例如“种子 361–780 上的配对符号检验，双侧，α = 0.05”。" } },
  sampleSize: { en: "Sample size and how it was chosen", zh: "样本量及其来由", hint: { en: "Use the calculator below on pilot numbers, then copy its line here.", zh: "用下面的计算器处理预实验数字，再把结果那一行复制到这里。" } },
  decisionRule: { en: "Decision rule", zh: "决策规则", hint: { en: "What result counts as support, what counts against, and what you will do in each case. No peeking before the planned size.", zh: "什么结果算支持、什么算反对，以及每种情况下你会怎么做。在计划样本量之前不偷看。" } },
};

type T = ReturnType<typeof useT>["t"];

function statusLine(status: PreregStatus, prereg: Prereg, t: T, lang: string) {
  return status === "draft"
    ? t("draft: lock it before you add results", "草稿：添加结果之前先锁定")
    : status === "locked"
      ? t(`locked ${new Date(prereg.lockedAt!).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA")} before any result · fingerprint ${prereg.fingerprint}`, `在任何结果之前锁定于 ${new Date(prereg.lockedAt!).toLocaleString("zh-CN")} · 指纹 ${prereg.fingerprint}`)
      : status === "late"
        ? t("locked after results were already recorded: this is a plan written in hindsight, not a pre-registration", "锁定时结果已经记录：这是事后写下的计划，不是预注册")
        : t("the text no longer matches the fingerprint taken when it was locked: it was changed afterwards", "文本与锁定时的指纹不符：它在之后被改过");
}

const planLine = (plan: PreregPlan, t: T) =>
  plan.kind === "sign"
    ? t(`Planned: paired sign test on ${plan.n} instances, two-sided, α = ${plan.alpha}.`, `计划：${plan.n} 个实例上的配对符号检验，双侧，α = ${plan.alpha}。`)
    : plan.kind === "ratio"
      ? t(`Planned: 95% interval of the geometric-mean ratio on ${plan.n} instances (support if it lies below 1).`, `计划：${plan.n} 个实例上几何平均比率的 95% 区间（低于 1 即为支持）。`)
      : t(`Planned: sequential sign test (SPRT) for a win share of ${plan.p1} against 1/2, α = ${plan.alpha}, β = ${plan.beta}, at most ${plan.n} instances.`, `计划：序贯符号检验（SPRT），胜率 ${plan.p1} 对 1/2，α = ${plan.alpha}，β = ${plan.beta}，至多 ${plan.n} 个实例。`);

function reportLines(prereg: Prereg, t: T): { size: string | null; test: string | null; verdict: string } | null {
  const r = registeredReport(prereg);
  const o = prereg.outcome;
  if (!r || !o) return null;
  const plan = prereg.plan;
  let observed: string;
  if (o.kind === "sign") observed = t(`${o.wins} wins, ${o.losses} losses in ${o.n} instances, sign test p = ${round(r.p!, 4)}`, `${o.n} 个实例中胜 ${o.wins} 负 ${o.losses}，符号检验 p = ${round(r.p!, 4)}`);
  else if (o.kind === "ratio") observed = t(`ratio ×${o.ratio} (${o.lo}–${o.hi}) on ${o.n} instances`, `${o.n} 个实例上比率 ×${o.ratio}（${o.lo}–${o.hi}）`);
  else {
    const outs = parseLooks(o.looks)!;
    const w = outs.filter((x) => x === 1).length,
      l = outs.filter((x) => x === -1).length;
    observed = t(`${outs.length} looks recorded, ${w} wins and ${l} losses`, `记录了 ${outs.length} 次查看，胜 ${w} 负 ${l}`);
  }
  const used = o.kind === "sprt" ? parseLooks(o.looks)!.length : o.n;
  return {
    size: plan && r.stopAt !== undefined
      ? r.sizeReached
        ? t(`✓ Stopping: at look ${used}, where the plan said.`, `✓ 停止：在第 ${used} 次查看，与计划一致。`)
        : t(`✗ Stopping: at look ${used}, but the plan said ${r.stopAt}; stopping anywhere else changes the error rates the bounds were set for.`, `✗ 停止：在第 ${used} 次查看，但计划规定第 ${r.stopAt} 次；在别处停止会改变边界所保证的错误率。`)
      : plan && r.sizeReached !== null ? (r.sizeReached ? t(`✓ Sample: ${o.n} of the planned ${plan.n} instances.`, `✓ 样本：计划 ${plan.n} 个，实际 ${o.n} 个。`) : t(`✗ Sample: only ${o.n} of the planned ${plan.n} instances; the test has less power than planned, and stopping early is a form of peeking.`, `✗ 样本：计划 ${plan.n} 个，实际只有 ${o.n} 个；检验功效低于计划，提前停止也是一种偷看。`)) : null,
    test: plan ? (r.testAsPlanned ? t("✓ Test: the one planned.", "✓ 检验：与计划一致。") : t("✗ Test: not the one planned; a switched test is an exploratory result, not a confirmatory one.", "✗ 检验：与计划不同；换了检验就是探索性结果，而非验证性结果。")) : null,
    verdict:
      (r.verdict === "support"
        ? t("Outcome: supports the hypothesis", "结果：支持假设")
        : r.verdict === "against"
          ? t("Outcome: significant in the opposite direction", "结果：在相反方向上显著")
          : r.verdict === "no-effect"
            ? t("Outcome: the sequential test accepts no effect of the planned size", "结果：序贯检验接受“没有计划大小的效果”")
            : t("Outcome: inconclusive (not evidence that there is no effect; see the power)", "结果：不确定（不是没有效果的证据；看功效）")) + ` — ${observed}.`,
  };
}

/** A read-only view of a pre-registration and its report, for shared links. */
export function PreregSummary({ prereg }: { prereg: Prereg }) {
  const { t, lang } = useT();
  const status = preregStatus(prereg);
  const rep = reportLines(prereg, t);
  return (
    <div className="mt-2 space-y-1 border border-line p-2 text-[12.5px]" data-shared-prereg={status}>
      <div className="flex flex-wrap gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-accent-2">{t("Pre-registration", "预注册 (Pre-registration)")}</span>
        <span className={`font-mono text-[11px] ${status === "locked" ? "text-solution" : status === "draft" ? "text-muted" : "text-warn"}`}>{statusLine(status, prereg, t, lang)}</span>
      </div>
      {PREREG_FIELDS.filter((k) => prereg[k].trim()).map((k) => (
        <p key={k} className="whitespace-pre-wrap">
          <span className="text-muted">{lang === "zh" ? LABELS[k].zh : LABELS[k].en}: </span>
          {prereg[k]}
        </p>
      ))}
      {prereg.plan && <p className="font-mono text-[11.5px] text-muted">{planLine(prereg.plan, t)}</p>}
      {rep && <p className="font-mono text-[11.5px]">{[rep.size, rep.test, rep.verdict].filter(Boolean).join(" ")}</p>}
    </div>
  );
}

/** The pre-registration template of a notebook entry: four fields, a power calculator, a one-way lock and, once locked, the registered report. */
export function PreregPanel({ prereg, results, onChange, onResults }: { prereg: Prereg; results: string; onChange: (p: Prereg) => void; onResults: (text: string) => void }) {
  const { t, tb, lang } = useT();
  const status = preregStatus(prereg);
  const locked = !!prereg.lockedAt;
  const [kind, setKind] = useState<"sign" | "ratio" | "sprt">("sign");
  const [p1, setP1] = useState(6 / 7);
  const [maxN, setMaxN] = useState(420);
  const [wins, setWins] = useState(6);
  const [losses, setLosses] = useState(1);
  const [pilotN, setPilotN] = useState(180);
  const [meanLog, setMeanLog] = useState(-0.1);
  const [sdLog, setSdLog] = useState(0.2);
  const [plan, setPlan] = useState<{ text: string; plan: PreregPlan | null } | null>(null);
  const compute = () => {
    if (kind === "sign") {
      const p = signTestPlan(wins, losses, pilotN);
      setPlan({
        plan: p.need === null ? null : { kind: "sign", n: p.need, alpha: 0.05 },
        text: t(
          `Pilot ${wins} wins / ${losses} losses in ${pilotN}: a test of ${pilotN} instances has ${Math.round(100 * p.powerAtPilot)}% power; 80% power needs ${p.need === null ? "more than 4,000 instances (or the pilot shows no edge)" : `${p.need} instances`} (exact paired sign test, two-sided, α = 0.05).`,
          `预实验 ${pilotN} 个中胜 ${wins} 负 ${losses}：${pilotN} 个实例的检验功效为 ${Math.round(100 * p.powerAtPilot)}%；80% 功效需要${p.need === null ? "超过 4,000 个实例（或预实验没有优势）" : ` ${p.need} 个实例`}（精确配对符号检验，双侧，α = 0.05）。`,
        ),
      });
    } else if (kind === "sprt") {
      const b = sprtBounds(p1, 0.05, 0.2);
      setPlan({
        plan: { kind: "sprt", n: maxN, alpha: 0.05, beta: 0.2, p1 },
        text: t(
          `SPRT for a win share of ${round(p1, 3)} against 1/2 (α = 0.05, β = 0.2), at most ${maxN} instances: each win adds ${round(b.win, 3)} to the log-likelihood ratio and each loss ${round(b.lose, 3)}; stop for an effect at ${round(b.up, 3)} and for no effect at ${round(b.down, 3)}. Record every look in order.`,
          `SPRT，胜率 ${round(p1, 3)} 对 1/2（α = 0.05，β = 0.2），至多 ${maxN} 个实例：每次胜使对数似然比加 ${round(b.win, 3)}，每次负加 ${round(b.lose, 3)}；达到 ${round(b.up, 3)} 时因有效果而停止，达到 ${round(b.down, 3)} 时因无效果而停止。按顺序记录每次查看。`,
        ),
      });
    } else {
      const n = ratioTestPlan(meanLog, sdLog);
      setPlan({
        plan: { kind: "ratio", n, alpha: 0.05 },
        text: t(
          `Pilot mean log ratio ${meanLog}, SD ${sdLog}: 80% power needs ${n} instances (normal approximation, two-sided, α = 0.05${n >= 400 ? "; capped at 400" : ""}).`,
          `预实验对数比率均值 ${meanLog}，标准差 ${sdLog}：80% 功效需要 ${n} 个实例（正态近似，双侧，α = 0.05${n >= 400 ? "；上限 400" : ""}）。`,
        ),
      });
    }
  };
  const numClass = "w-20 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg";
  return (
    <section className="space-y-2 border border-line p-3" data-prereg={status}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-accent-2">{t("Pre-registration", "预注册 (Pre-registration)")}</span>
        <span className={`font-mono text-[11px] ${status === "locked" ? "text-solution" : status === "draft" ? "text-muted" : "text-warn"}`} data-prereg-status={status}>
          {statusLine(status, prereg, t, lang)}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {PREREG_FIELDS.map((k) => (
          <label key={k} className="flex flex-col gap-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted">{lang === "zh" ? `${LABELS[k].zh} (${LABELS[k].en})` : LABELS[k].en}</span>
            <textarea className="min-h-16 border border-line bg-bg p-2 font-mono text-[12.5px] text-fg read-only:opacity-80" placeholder={tb(LABELS[k].hint)} value={prereg[k]} readOnly={locked} onChange={(e) => onChange({ ...prereg, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      {!locked && (
        <div className="space-y-1 border-t border-line pt-2" data-prereg-calc>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
            <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Sample size", "样本量")}</span>
            <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => setKind(e.target.value as "sign" | "ratio" | "sprt")} aria-label={t("Power calculation", "功效计算")}>
              <option value="sign">{t("sign test from pilot wins and losses", "由预实验胜负做符号检验")}</option>
              <option value="ratio">{t("mean log ratio from pilot mean and SD", "由预实验均值和标准差做对数比率检验")}</option>
              <option value="sprt">{t("sequential sign test (SPRT)", "序贯符号检验 (SPRT)")}</option>
            </select>
            {kind === "sprt" ? (
              <>
                <label className="flex items-center gap-1">p₁<input type="number" step={0.01} min={0.51} max={0.99} className={numClass} value={round(p1, 4)} onChange={(e) => setP1(Math.min(0.99, Math.max(0.51, Number(e.target.value))))} aria-label={t("Planned win share", "计划胜率")} /></label>
                <label className="flex items-center gap-1">{t("at most", "至多")}<input type="number" min={1} className={numClass} value={maxN} onChange={(e) => setMaxN(Math.max(1, Number(e.target.value)))} aria-label={t("Most instances", "最多实例数")} /></label>
              </>
            ) : kind === "sign" ? (
              <>
                <label className="flex items-center gap-1">{t("wins", "胜")}<input type="number" min={0} className={numClass} value={wins} onChange={(e) => setWins(Math.max(0, Number(e.target.value)))} aria-label={t("Pilot wins", "预实验胜")} /></label>
                <label className="flex items-center gap-1">{t("losses", "负")}<input type="number" min={0} className={numClass} value={losses} onChange={(e) => setLosses(Math.max(0, Number(e.target.value)))} aria-label={t("Pilot losses", "预实验负")} /></label>
                <label className="flex items-center gap-1">{t("of", "共")}<input type="number" min={1} className={numClass} value={pilotN} onChange={(e) => setPilotN(Math.max(1, Number(e.target.value)))} aria-label={t("Pilot instances", "预实验实例数")} /></label>
              </>
            ) : (
              <>
                <label className="flex items-center gap-1">{t("mean", "均值")}<input type="number" step={0.01} className={numClass} value={meanLog} onChange={(e) => setMeanLog(Number(e.target.value))} aria-label={t("Pilot mean log ratio", "预实验对数比率均值")} /></label>
                <label className="flex items-center gap-1">SD<input type="number" step={0.01} min={0} className={numClass} value={sdLog} onChange={(e) => setSdLog(Math.max(0, Number(e.target.value)))} aria-label={t("Pilot SD", "预实验标准差")} /></label>
              </>
            )}
            <button className={buttonClass} onClick={compute} disabled={kind === "sign" && wins + losses > pilotN}>
              {t("Compute", "计算")}
            </button>
          </div>
          {plan && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-muted" data-prereg-plan>{plan.text}</span>
              <button className={buttonClass} onClick={() => onChange({ ...prereg, sampleSize: prereg.sampleSize ? `${prereg.sampleSize}\n${plan.text}` : plan.text, plan: plan.plan ?? undefined })}>
                {t("↓ Use this size", "↓ 使用这个样本量")}
              </button>
            </div>
          )}
          <p className="text-xs text-muted">{t(`Defaults: the meta lab's pre-registered selection test (6 wins, 1 loss in 180), which had ${round(100 * signTestPlan(6, 1, 180).powerAtPilot, 0)}% power.`, `默认值：元推理实验室的预注册选择检验（180 个中胜 6 负 1），其功效为 ${round(100 * signTestPlan(6, 1, 180).powerAtPilot, 0)}%。`)}</p>
        </div>
      )}
      {prereg.plan && <p className="font-mono text-[11.5px] text-muted" data-prereg-structured={`${prereg.plan.kind}|${prereg.plan.n}`}>{planLine(prereg.plan, t)}</p>}
      {locked && <ReportEditor prereg={prereg} onChange={onChange} onResults={onResults} />}
      {!locked && (
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={() => onChange(lockPrereg(prereg, results))} disabled={!preregComplete(prereg)}>
            🔒 {t("Lock the pre-registration", "锁定预注册")}
          </button>
          <span className="text-xs text-muted">
            {!preregComplete(prereg)
              ? t("Fill all four fields to lock. Locking cannot be undone; to change the plan, start a new entry.", "填写全部四项后才能锁定。锁定不可撤销；要改计划，请新建条目。")
              : results.trim()
                ? t("This entry already has results, so locking will record it as written after the results.", "这个条目已经有结果，所以锁定会被记录为写于结果之后。")
                : t("Locking cannot be undone; to change the plan, start a new entry. The Results field opens once it is locked.", "锁定不可撤销；要改计划，请新建条目。锁定后结果栏才会开放。")}
          </span>
        </div>
      )}
    </section>
  );
}

/** The registered report: enter what happened (or fill it from a saved experiment), and the plan is checked against it. */
function ReportEditor({ prereg, onChange, onResults }: { prereg: Prereg; onChange: (p: Prereg) => void; onResults: (text: string) => void }) {
  const { t } = useT();
  const entries = useNotebook((s) => s.entries);
  const kind = prereg.outcome?.kind ?? prereg.plan?.kind ?? "sign";
  const blank = (k: PreregOutcome["kind"], n: number): PreregOutcome => (k === "sign" ? { kind: "sign", wins: 0, losses: 0, n } : k === "ratio" ? { kind: "ratio", ratio: 1, lo: 1, hi: 1, n } : { kind: "sprt", looks: "", n: 0 });
  const o: PreregOutcome = prereg.outcome ?? blank(kind, prereg.plan?.n ?? 0);
  const set = (patch: Partial<Record<string, number | string>>) => onChange({ ...prereg, outcome: { ...o, ...patch } as PreregOutcome });
  const sources = entries.filter((e) => outcomeFromRows(e.resultRows, kind) !== null);
  const [source, setSource] = useState("");
  const rep = reportLines(prereg, t);
  const r = registeredReport(prereg);
  const numClass = "w-20 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg";
  const num = (key: string, label: string, step = 1) => (
    <label className="flex items-center gap-1">
      {label}
      <input type="number" step={step} className={numClass} value={(o as unknown as Record<string, number>)[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} aria-label={t(`Outcome ${label}`, `结果 ${label}`)} />
    </label>
  );
  return (
    <div className="space-y-1 border-t border-line pt-2" data-prereg-report={r?.verdict ?? "empty"}>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]">
        <span className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Registered report", "注册报告 (registered report)")}</span>
        <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => onChange({ ...prereg, outcome: blank(e.target.value as PreregOutcome["kind"], o.n) })} aria-label={t("Outcome kind", "结果类型")}>
          <option value="sign">{t("sign test counts", "符号检验计数")}</option>
          <option value="ratio">{t("ratio and 95% interval", "比率及 95% 区间")}</option>
          <option value="sprt">{t("recorded looks (sequential)", "记录的查看（序贯）")}</option>
        </select>
        {o.kind === "sign" ? (
          <>
            {num("wins", "wins")}
            {num("losses", "losses")}
            {num("n", "n")}
          </>
        ) : o.kind === "ratio" ? (
          <>
            {num("ratio", "ratio", 0.001)}
            {num("lo", "lo", 0.001)}
            {num("hi", "hi", 0.001)}
            {num("n", "n")}
          </>
        ) : (
          <label className="flex min-w-0 max-w-full flex-1 items-center gap-1">
            {t("looks", "查看")}
            <input
              className="min-w-0 flex-1 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg"
              value={o.looks}
              placeholder="+ + - 0 + …"
              onChange={(e) => set({ looks: e.target.value, n: parseLooks(e.target.value)?.length ?? 0 })}
              aria-label={t("Outcome looks", "结果查看")}
            />
          </label>
        )}
      </div>
      {o.kind === "sprt" && o.looks && !parseLooks(o.looks) && <p className="text-xs text-warn">{t("Use only +, - and 0 (spaces and commas are ignored).", "只能用 +、- 和 0（空格和逗号会被忽略）。")}</p>}
      {sources.length > 0 && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[12.5px]" data-report-sources={sources.length}>
          <span className="text-muted">{t("or fill it from a saved experiment:", "或从保存的实验填入：")}</span>
          <select className={`${selectClass} min-w-0 max-w-full`} value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("Saved experiment for the outcome", "提供结果的已保存实验")}>
            <option value="">{t("— choose —", "— 选择 —")}</option>
            {sources.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <button
            className={buttonClass}
            disabled={!source}
            onClick={() => {
              const e = entries.find((x) => x.id === source);
              const filled = e && outcomeFromRows(e.resultRows, kind);
              if (filled) onChange({ ...prereg, outcome: filled });
            }}
          >
            {t("↓ Fill", "↓ 填入")}
          </button>
        </div>
      )}
      {!prereg.plan && <p className="text-xs text-muted">{t("No structured plan was locked (the calculator's line was not used), so the sample size and test cannot be checked automatically; compare them with the text above by hand.", "没有锁定结构化计划（没有使用计算器的那一行），所以无法自动检查样本量和检验；请与上面的文字逐一对照。")}</p>}
      {rep && (
        <div className="space-y-0.5 font-mono text-[11.5px]">
          {rep.size && <p className={r!.sizeReached ? "text-solution" : "text-warn"} data-report-size={String(r!.sizeReached)}>{rep.size}</p>}
          {rep.test && <p className={r!.testAsPlanned ? "text-solution" : "text-warn"} data-report-test={String(r!.testAsPlanned)}>{rep.test}</p>}
          <p data-report-verdict={r!.verdict}>{rep.verdict}</p>
          <button className={buttonClass} onClick={() => onResults([rep.size, rep.test, rep.verdict].filter(Boolean).join("\n"))}>
            {t("↓ Write the report into Results", "↓ 把报告写入结果")}
          </button>
        </div>
      )}
    </div>
  );
}
