"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/hooks/useT";
import type { NotebookEntry } from "@/store/notebook";
import { buttonClass } from "@/components/simulation/Controls";
import { outcomeFromRows, preregComplete, preregStatus } from "@/lib/persistence/prereg";

export type TourStep = "start" | "pilot" | "plan" | "lock" | "run" | "fill" | "write";
export const TOUR_STEPS: TourStep[] = ["start", "pilot", "plan", "lock", "run", "fill", "write"];

/**
 * Which tour steps the notebook already shows as done, judged on the newest pre-registered entry. The pilot itself
 * leaves no trace in the notebook, so it counts as done once a plan exists; a test result counts only if it was saved
 * after that entry was locked.
 */
export function tourProgress(entries: readonly NotebookEntry[]): { done: Set<TourStep>; focus: NotebookEntry | null } {
  const done = new Set<TourStep>();
  const focus = entries.filter((e) => e.prereg).reduce<NotebookEntry | null>((b, e) => (!b || e.createdAt > b.createdAt ? e : b), null);
  if (!focus?.prereg) return { done, focus: null };
  const p = focus.prereg;
  done.add("start");
  if (p.plan && preregComplete(p)) done.add("plan").add("pilot");
  if (p.lockedAt && preregStatus(p) === "locked") done.add("lock");
  if (p.lockedAt && entries.some((e) => e.id !== focus.id && e.createdAt >= p.lockedAt! && outcomeFromRows(e.resultRows, "ratio"))) done.add("run");
  if (p.lockedAt && p.outcome) done.add("fill");
  if (p.lockedAt && p.outcome && focus.results.trim()) done.add("write");
  return { done, focus };
}

/**
 * A guided registered report on the planning lab's powered test: plan from a pilot, lock, run, fill, report. Each step
 * is ticked from what the notebook holds, so the tour cannot be ticked by reading it.
 */
export function ReportTour({ entries, onStart, onOpen }: { entries: NotebookEntry[]; onStart: () => void; onOpen: (id: string) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => window.location.hash === "#tour" && setOpen(true);
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  const { done, focus } = tourProgress(entries);
  const next = TOUR_STEPS.find((s) => !done.has(s)) ?? null;
  const openFocus = focus && (
    <button className={buttonClass} onClick={() => onOpen(focus.id)}>
      {t("Open the entry", "打开条目")}
    </button>
  );
  const planning = (
    <Link href="/planning" className="text-accent underline">
      {t("Planning lab → CDCL panel → powered test", "规划实验室 → CDCL 面板 → 功效检验")}
    </Link>
  );
  const steps: Record<TourStep, { title: string; body: React.ReactNode; action?: React.ReactNode }> = {
    start: {
      title: t("Start a pre-registered entry", "新建预注册条目"),
      body: t("The entry holds the plan; its Results field stays closed until the plan is locked.", "条目保存计划；在计划锁定之前，结果栏保持关闭。"),
      action: (
        <button className={buttonClass} onClick={onStart}>
          + {t("Start", "开始")}
        </button>
      ),
    },
    pilot: {
      title: t("Run the pilot alone", "单独运行预实验"),
      body: (
        <>
          {planning}
          {t(": press “Pilot only”. It fixes the pick on instances 1–30 and measures it on 31–60, without solving a single test instance. Note the mean log ratio and the SD.", "：按“只做预实验”。它在实例 1–30 上固定选择，在 31–60 上测量，不求解任何测试实例。记下对数比率均值和标准差。")}
        </>
      ),
    },
    plan: {
      title: t("Write the plan and size it", "写下计划并确定样本量"),
      body: t(
        "Hypothesis, e.g. “on fresh instances the pick reads fewer literals than the default”. Test: “95% interval of the geometric-mean read ratio (pick / default) on instances from 61 on”. Decision rule: “support if the whole interval lies below 1”. In the calculator choose the mean log ratio, enter the pilot's mean and SD, press Compute, then “Use this size”: the lab's test uses the same formula, so its size should match. (An equivalence margin asks a different question and needs its own size: try ±10% on the robot with 4 balls to see why.)",
        "假设，例如“在新实例上，这个选择读取的文字比默认少”。检验：“从 61 起的实例上几何平均读取比率（选择 / 默认）的 95% 区间”。决策规则：“整个区间低于 1 即为支持”。在计算器里选对数比率，填入预实验的均值和标准差，按“计算”，再按“使用这个样本量”：实验室的检验用同一公式，所以样本量应当一致。（等效界值问的是另一个问题，需要自己的样本量：在 4 个球的机器人上试试 ±10%，看看为什么。）",
      ),
      action: openFocus,
    },
    lock: {
      title: t("Lock it", "锁定"),
      body: t("Locking stamps the time and a fingerprint of the text and the structured plan. It cannot be undone.", "锁定会记下时间以及文本和结构化计划的指纹。不可撤销。"),
      action: openFocus,
    },
    run: {
      title: t("Run the test and save it", "运行检验并保存"),
      body: (
        <>
          {planning}
          {t(": make both predictions, run the full test, then press “Save the outcome to the notebook”. Only a save made after the lock counts here.", "：做出两个预测，运行完整检验，再按“把结果保存到笔记本”。这里只计锁定之后的保存。")}
        </>
      ),
    },
    fill: {
      title: t("Fill the outcome", "填入结果"),
      body: t("In the entry's registered report, keep “ratio and 95% interval”, choose the saved test and press “Fill”. The report checks the size, the test, the planned power and the verdict.", "在条目的注册报告中，保持“比率及 95% 区间”，选择保存的检验并按“填入”。报告会检查样本量、检验、计划功效和结论。"),
      action: openFocus,
    },
    write: {
      title: t("Write the report into Results", "把报告写入结果"),
      body: t("Then write the Interpretation yourself: what the interval says, what it does not (the sign counts ask a different question), and what would change your mind.", "然后自己写“解释”：区间说明了什么、没说明什么（符号计数问的是另一个问题），以及什么会改变你的看法。"),
      action: openFocus,
    },
  };
  return (
    <details id="tour" className="mb-4 border border-line" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-tour={`${done.size}|${next ?? "done"}`}>
      <summary className="cursor-pointer px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-accent-2">
        {t(`Guided tour: a registered report in ${TOUR_STEPS.length} steps (${done.size} done)`, `导览：${TOUR_STEPS.length} 步完成一份注册报告（已完成 ${done.size} 步）`)}
      </summary>
      <ol className="list-none space-y-2 px-3 pb-3 pl-3">
        {TOUR_STEPS.map((s, i) => {
          const st = done.has(s) ? "done" : s === next ? "next" : "todo";
          return (
            <li key={s} className={`flex gap-2 text-[13px] ${st === "todo" ? "opacity-60" : ""}`} data-tour-step={s} data-state={st}>
              <span className={`font-mono ${st === "done" ? "text-solution" : st === "next" ? "text-accent" : "text-muted"}`} aria-hidden>
                {st === "done" ? "✓" : st === "next" ? "→" : "○"}
              </span>
              <div className="min-w-0 space-y-1">
                <p>
                  <span className="font-mono text-[11px] text-muted">{i + 1}. </span>
                  <span className="font-medium">{steps[s].title}</span>
                  <span className="sr-only">{st === "done" ? t(" (done)", "（已完成）") : st === "next" ? t(" (next)", "（下一步）") : ""}</span>
                </p>
                {st === "next" && (
                  <>
                    <p className="text-xs text-muted">{steps[s].body}</p>
                    {steps[s].action}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!next && <p className="px-3 pb-3 text-xs text-solution">{t("Done: a plan written before its data, a test of the planned size, and a report checked against the plan. Start another entry to try a margin or a sequential plan.", "完成：在数据之前写下的计划、计划大小的检验、以及对照计划检查过的报告。新建一个条目，试试界值或序贯计划。")}</p>}
    </details>
  );
}
