"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { lockPrereg, preregComplete, preregStatus, ratioTestPlan, signTestPlan, PREREG_FIELDS, type Prereg } from "@/lib/persistence/prereg";
import { round } from "@/lib/statistics/stats";

const LABELS: Record<(typeof PREREG_FIELDS)[number], { en: string; zh: string; hint: { en: string; zh: string } }> = {
  hypothesis: { en: "Hypothesis to test", zh: "要检验的假设", hint: { en: "One sentence that the test can show to be false, e.g. 'the selection rule solves more instances than the prior'.", zh: "一句检验可以证伪的话，例如“选择规则比先验解出更多实例”。" } },
  test: { en: "Test and outcome measure", zh: "检验与结果指标", hint: { en: "Which instances (seeds), which comparison, which statistic, e.g. 'paired sign test on seeds 361–780, two-sided, α = 0.05'.", zh: "哪些实例（种子）、什么比较、什么统计量，例如“种子 361–780 上的配对符号检验，双侧，α = 0.05”。" } },
  sampleSize: { en: "Sample size and how it was chosen", zh: "样本量及其来由", hint: { en: "Use the calculator below on pilot numbers, then copy its line here.", zh: "用下面的计算器处理预实验数字，再把结果那一行复制到这里。" } },
  decisionRule: { en: "Decision rule", zh: "决策规则", hint: { en: "What result counts as support, what counts against, and what you will do in each case. No peeking before the planned size.", zh: "什么结果算支持、什么算反对，以及每种情况下你会怎么做。在计划样本量之前不偷看。" } },
};

/** The pre-registration template of a notebook entry: four fields, a power calculator, and a one-way lock. */
export function PreregPanel({ prereg, results, onChange }: { prereg: Prereg; results: string; onChange: (p: Prereg) => void }) {
  const { t, tb, lang } = useT();
  const status = preregStatus(prereg);
  const locked = !!prereg.lockedAt;
  const [kind, setKind] = useState<"sign" | "ratio">("sign");
  const [wins, setWins] = useState(6);
  const [losses, setLosses] = useState(1);
  const [pilotN, setPilotN] = useState(180);
  const [meanLog, setMeanLog] = useState(-0.1);
  const [sdLog, setSdLog] = useState(0.2);
  const [plan, setPlan] = useState<string | null>(null);
  const compute = () => {
    if (kind === "sign") {
      const p = signTestPlan(wins, losses, pilotN);
      setPlan(
        t(
          `Pilot ${wins} wins / ${losses} losses in ${pilotN}: a test of ${pilotN} instances has ${Math.round(100 * p.powerAtPilot)}% power; 80% power needs ${p.need === null ? "more than 4,000 instances (or the pilot shows no edge)" : `${p.need} instances`} (exact paired sign test, two-sided, α = 0.05).`,
          `预实验 ${pilotN} 个中胜 ${wins} 负 ${losses}：${pilotN} 个实例的检验功效为 ${Math.round(100 * p.powerAtPilot)}%；80% 功效需要${p.need === null ? "超过 4,000 个实例（或预实验没有优势）" : ` ${p.need} 个实例`}（精确配对符号检验，双侧，α = 0.05）。`,
        ),
      );
    } else {
      const n = ratioTestPlan(meanLog, sdLog);
      setPlan(
        t(
          `Pilot mean log ratio ${meanLog}, SD ${sdLog}: 80% power needs ${n} instances (normal approximation, two-sided, α = 0.05${n >= 400 ? "; capped at 400" : ""}).`,
          `预实验对数比率均值 ${meanLog}，标准差 ${sdLog}：80% 功效需要 ${n} 个实例（正态近似，双侧，α = 0.05${n >= 400 ? "；上限 400" : ""}）。`,
        ),
      );
    }
  };
  const numClass = "w-20 border border-line bg-bg px-1 py-0.5 font-mono text-[12px] text-fg";
  return (
    <section className="space-y-2 border border-line p-3" data-prereg={status}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-accent-2">{t("Pre-registration", "预注册 (Pre-registration)")}</span>
        <span className={`font-mono text-[11px] ${status === "locked" ? "text-solution" : status === "draft" ? "text-muted" : "text-warn"}`} data-prereg-status={status}>
          {status === "draft"
            ? t("draft: lock it before you add results", "草稿：添加结果之前先锁定")
            : status === "locked"
              ? t(`locked ${new Date(prereg.lockedAt!).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA")} before any result · fingerprint ${prereg.fingerprint}`, `在任何结果之前锁定于 ${new Date(prereg.lockedAt!).toLocaleString("zh-CN")} · 指纹 ${prereg.fingerprint}`)
              : status === "late"
                ? t("locked after results were already recorded: this is a plan written in hindsight, not a pre-registration", "锁定时结果已经记录：这是事后写下的计划，不是预注册")
                : t("the text no longer matches the fingerprint taken when it was locked: it was changed afterwards", "文本与锁定时的指纹不符：它在之后被改过")}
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
            <select className={`${selectClass} max-w-full`} value={kind} onChange={(e) => setKind(e.target.value as "sign" | "ratio")} aria-label={t("Power calculation", "功效计算")}>
              <option value="sign">{t("sign test from pilot wins and losses", "由预实验胜负做符号检验")}</option>
              <option value="ratio">{t("mean log ratio from pilot mean and SD", "由预实验均值和标准差做对数比率检验")}</option>
            </select>
            {kind === "sign" ? (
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
              <span className="font-mono text-muted" data-prereg-plan>{plan}</span>
              <button className={buttonClass} onClick={() => onChange({ ...prereg, sampleSize: prereg.sampleSize ? `${prereg.sampleSize}\n${plan}` : plan })}>
                {t("↓ Use this size", "↓ 使用这个样本量")}
              </button>
            </div>
          )}
          <p className="text-xs text-muted">{t(`Defaults: the meta lab's pre-registered selection test (6 wins, 1 loss in 180), which had ${round(100 * signTestPlan(6, 1, 180).powerAtPilot, 0)}% power.`, `默认值：元推理实验室的预注册选择检验（180 个中胜 6 负 1），其功效为 ${round(100 * signTestPlan(6, 1, 180).powerAtPilot, 0)}%。`)}</p>
        </div>
      )}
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
