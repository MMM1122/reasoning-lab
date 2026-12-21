"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { minFont, tickStride, useSvgScale } from "@/hooks/useSvgScale";
import { round } from "@/lib/statistics/stats";
import type { ReestimateCurvePoint, ReestimateSimResult } from "@/lib/statistics/reestimateSim";
import type { PlanInferiorReport, PlanPoweredReport, PlanReestimateReport, PlanSequentialReport, PlanSpreadReport } from "@/lib/simulation/planJobs";

/** Result text of the planning lab's statistical tests, kept apart from the panel so it can be rendered and checked on its own. */

export type NiPred = "better" | "non-inferior" | "not-shown" | "unreachable";
export type SpPred = "narrow" | "mid" | "wide";

const iv = (x: { ratio: number; lo: number; hi: number }) => `×${round(x.ratio, 3)} (${round(x.lo, 2)}–${round(x.hi, 2)})`;

/** The powered test: the pilot's power analysis, then the one test and its sign counts. */
export function PoweredResultText({ r, predictedSize, predictedOutcome }: { r: PlanPoweredReport; predictedSize: "few" | "mid" | "many"; predictedOutcome: "holds" | "fails" }) {
  const { t } = useT();
  const size = r.need < 50 ? "few" : r.need <= 200 ? "mid" : "many";
  const outcome = r.test.hi < 1 ? "holds" : "fails";
  const pct = (x: number) => `${Math.round(100 * (1 - x))}%`;
  const pp = { size: predictedSize, outcome: predictedOutcome };
  return (
    <>
      <p className="text-xs text-muted" data-planpowered-need={r.need} data-need-half={r.needHalf}>
        {t(
          `Pilot on 31–60: ${iv(r.pilot)}. Mean log ratio ${round(r.meanLog, 3)}, standard deviation ${round(r.sdLog, 3)}. Instances needed: n = ((1.96 + 0.84) × ${round(r.sdLog, 3)} / ${round(Math.abs(r.meanLog), 3)})² ≈ ${r.need}${size === pp.size ? " — as you predicted." : " — not what you predicted."} If the true saving were half the pilot's, the same formula would ask for ${r.needHalf}: halving the effect quadruples the sample.`,
          `在 31–60 上的预实验：${iv(r.pilot)}。对数比率均值 ${round(r.meanLog, 3)}，标准差 ${round(r.sdLog, 3)}。所需实例：n = ((1.96 + 0.84) × ${round(r.sdLog, 3)} / ${round(Math.abs(r.meanLog), 3)})² ≈ ${r.need}${size === pp.size ? "——与你的预测一致。" : "——与你的预测不同。"}如果真实的节省只有预实验的一半，同一公式会要求 ${r.needHalf} 个：效果减半，样本要翻两番。`,
        )}
      </p>
      <p className={outcome === pp.outcome ? "text-solution text-xs" : "text-warn text-xs"} data-planpowered-verdict={outcome} data-test={round(r.test.ratio, 3)} data-signs={`${r.cheaper}/${r.dearer}`} data-sign-p={round(r.signP, 2)}>
        {t(
          `On fresh instances ${r.testSeeds[0]}–${r.testSeeds[1]} the pick reads ${iv(r.test)} of the default's literals: ${outcome === "holds" ? "still reliably cheaper" : "no longer reliably cheaper"}${outcome === pp.outcome ? " — as you predicted." : " — not what you predicted."} The saving shrank from ${pct(r.pilot.ratio)} in the pilot to ${pct(r.test.ratio)}, inside the pilot's interval. Unlike the meta lab, where fresh seeds wiped out most of a tuned gain, this effect is large next to its noise, so a small pre-registered test is enough to confirm it. But read the counts too: the pick was cheaper on ${r.cheaper} instances and dearer on ${r.dearer} (sign test p = ${round(r.signP, 2)}). The test we fixed in advance asks about the average saving, and where the pick wins it saves a lot (×${round(r.winRatio, 2)} on those instances) while where it loses it costs little (×${round(r.lossRatio, 2)}); it does not say that the pick wins on most instances. Both are true at once, and which one matters depends on whether you pay for the total or for each instance.`,
          `在新实例 ${r.testSeeds[0]}–${r.testSeeds[1]} 上，这个选择读取的文字数是默认的 ${iv(r.test)}：${outcome === "holds" ? "仍然可靠地更便宜" : "不再可靠地更便宜"}${outcome === pp.outcome ? "——与你的预测一致。" : "——与你的预测不同。"}节省从预实验的 ${pct(r.pilot.ratio)} 缩小到 ${pct(r.test.ratio)}，仍在预实验的区间之内。与元推理实验室不同（那里新种子抹去了调出来的大部分收益），这个效果相对其噪声较大，所以一次小规模的预注册检验就足以确认它。但也要看计数：这个选择在 ${r.cheaper} 个实例上更便宜，在 ${r.dearer} 个上更贵（符号检验 (sign test) p = ${round(r.signP, 2)}）。我们事先固定的检验问的是平均节省，而这个选择赢的时候省得多（在那些实例上 ×${round(r.winRatio, 2)}），输的时候亏得少（×${round(r.lossRatio, 2)}）；它并没有说这个选择在多数实例上获胜。两者同时成立，哪一个重要，取决于你为总量付费还是为每个实例付费。`,
        )}
      </p>
    </>
  );
}

/** The sequential sign test on the same pick, read against the fixed-size test. */
export function SequentialResultText({ q, r, prediction }: { q: PlanSequentialReport; r: PlanPoweredReport; prediction: "effect" | "none" | "undecided" }) {
  const { t } = useT();
  const d = q.decision === "skipped" ? "undecided" : q.decision;
  return (
    <p className={d === prediction ? "text-solution text-xs" : "text-warn text-xs"} data-plansequential-verdict={q.decision} data-stopped={q.stoppedAt} data-signs={`${q.wins}/${q.losses}`} data-p1={round(q.p1, 3)} data-peek={q.peek ?? ""}>
      {q.decision === "skipped"
        ? t("The pilot gives the pick no majority, so there is no alternative to test.", "预实验中选择没有多数，所以没有可检验的备择假设。")
        : t(
            `Pilot win share p₁ = ${q.pilotWins}/${q.pilotWins + q.pilotLosses} = ${round(q.p1, 3)}. The SPRT ${q.decision === "effect" ? "stopped for a majority" : q.decision === "none" ? "stopped for no majority of that size" : "ran out of instances"} after ${q.stoppedAt} instances (61–${60 + q.stoppedAt}), with ${q.wins} wins and ${q.losses} losses${d === prediction ? " — as you predicted." : " — not what you predicted."} So the fixed sign test's p = ${round(r.signP, 2)} on ${r.need} instances was a test too small for its question, not evidence that the pick wins only half the time. The two tests answer different questions: ${r.need} instances settle the average saving, while ${q.stoppedAt} were needed to show that the pick wins on most instances. A fixed sign test recomputed after every instance would first have said p < 0.05 at instance ${q.peek ?? "—"}: close to the SPRT's stop here, but with no control of the error rate, as the meta lab's simulation showed.`,
            `预实验胜率 p₁ = ${q.pilotWins}/${q.pilotWins + q.pilotLosses} = ${round(q.p1, 3)}。SPRT ${q.decision === "effect" ? "因有多数而停止" : q.decision === "none" ? "因没有那么大的多数而停止" : "用完了实例"}，用了 ${q.stoppedAt} 个实例（61–${60 + q.stoppedAt}），胜 ${q.wins} 负 ${q.losses}${d === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}所以 ${r.need} 个实例上固定符号检验的 p = ${round(r.signP, 2)} 是一个对其问题来说太小的检验，而不是选择只赢一半的证据。两个检验回答不同的问题：${r.need} 个实例足以确定平均节省，而要表明选择在多数实例上获胜需要 ${q.stoppedAt} 个。每个实例后都重算的固定符号检验会在第 ${q.peek ?? "—"} 个实例首次给出 p < 0.05：这里与 SPRT 的停止点接近，但不控制错误率，正如元推理实验室的模拟所示。`,
          )}
    </p>
  );
}

/** The non-inferiority test: the pilot's plan, then the verdict on fresh instances (or why none was run). */
export function InferiorResultText({ r, prediction }: { r: PlanInferiorReport; prediction: NiPred }) {
  const { t } = useT();
  const got: NiPred = r.verdict === "better" ? "better" : r.verdict === "non-inferior" ? "non-inferior" : r.verdict === "unreachable" ? "unreachable" : "not-shown";
  const top = round(1 + r.margin, 1);
  const match = got === prediction ? t(" — as you predicted.", "——与你的预测一致。") : t(" — not what you predicted.", "——与你的预测不同。");
  return (
    <>
      <p className="text-xs text-muted" data-planinferior-need={r.need} data-power={round(r.power, 2)}>
        {t(
          `${r.cell}, margin ${Math.round(100 * r.margin)}%. Pilot on 31–60: ${iv(r.pilot)}, mean log ratio ${round(r.meanLog, 3)}, SD ${round(r.sdLog, 3)}. ${r.verdict === "unreachable" ? `Even 200 instances would give only ${Math.round(100 * r.power)}% power, because the pilot's ratio is already close to or beyond ×${top}.` : `A test of ${r.need} instances has ${Math.round(100 * r.power)}% power for the top of its interval to stay below ×${top}, if the pilot's ratio is the truth.`}`,
          `${r.cell}，界值 ${Math.round(100 * r.margin)}%。31–60 上的预实验：${iv(r.pilot)}，对数比率均值 ${round(r.meanLog, 3)}，标准差 ${round(r.sdLog, 3)}。${r.verdict === "unreachable" ? `即使 200 个实例也只有 ${Math.round(100 * r.power)}% 的功效，因为预实验的比率已经接近或超过 ×${top}。` : `若预实验的比率是真实值，${r.need} 个实例的检验让区间上端低于 ×${top} 的功效为 ${Math.round(100 * r.power)}%。`}`,
        )}
      </p>
      <p className={got === prediction ? "text-solution text-xs" : "text-warn text-xs"} data-planinferior-verdict={r.verdict} data-test={r.test ? round(r.test.ratio, 3) : ""} data-hi={r.test ? round(r.test.hi, 3) : ""}>
        {r.verdict === "unreachable"
          ? t(`No test was run${match.replace(" — ", ": ").replace(".", "")}. Running one anyway would most likely end “not shown”, which says nothing new; the honest options are a wider margin, chosen for a reason and not to make the test pass, or accepting that this setting does not travel to this problem.`, `没有做检验${match}硬做一次多半会以“未显示”告终，说明不了新东西；诚实的选择是一个更宽的界值（要有理由，而不是为了让检验通过），或者接受这个设置不能迁移到这个问题上。`)
          : t(
              `On fresh instances ${r.testSeeds![0]}–${r.testSeeds![1]} the setting reads ${iv(r.test!)} of the default's literals: ${r.verdict === "better" ? "the whole interval lies below 1, so it is better here, not just non-inferior" : r.verdict === "non-inferior" ? `the top stays below ×${top}, so it is at most ${Math.round(100 * r.margin)}% dearer here` : r.verdict === "inferior" ? `the whole interval lies above ×${top}, so it is more than ${Math.round(100 * r.margin)}% dearer here` : `the top reaches past ×${top}, so a cost above the margin is not ruled out`}${match} ${r.verdict === "unclear" ? "Planned power is a chance, not a promise: a test sized for 80% (or more) still misses sometimes, and a pilot can also understate the cost." : "Non-inferiority at a margin is a claim about this problem family and this margin only."}`,
              `在新实例 ${r.testSeeds![0]}–${r.testSeeds![1]} 上，这个设置读取的文字数是默认的 ${iv(r.test!)}：${r.verdict === "better" ? "整个区间低于 1，所以它在这里更好，而不只是非劣效" : r.verdict === "non-inferior" ? `上端低于 ×${top}，所以它在这里至多贵 ${Math.round(100 * r.margin)}%` : r.verdict === "inferior" ? `整个区间高于 ×${top}，所以它在这里贵出不止 ${Math.round(100 * r.margin)}%` : `上端超过 ×${top}，所以不能排除超过界值的代价`}${match}${r.verdict === "unclear" ? "计划功效是概率而不是承诺：按 80%（或更高）设计的检验仍会有时落空，预实验也可能低估代价。" : "某个界值下的非劣效只是关于这个问题族和这个界值的结论。"}`,
            )}
      </p>
    </>
  );
}

/** Six disjoint 30-instance pilots: how far apart they land, and the test sizes they would have planned. */
export function SpreadResultView({ r, prediction }: { r: PlanSpreadReport; prediction: SpPred }) {
  const { t } = useT();
  const range = r.maxRatio - r.minRatio;
  const got: SpPred = range < 0.05 ? "narrow" : range <= 0.15 ? "mid" : "wide";
  const reach = Math.round(r.reachableShare * r.windows.length);
  return (
    <div className="space-y-1" data-planspread-result data-range={round(range, 3)} data-reachable={reach} data-pooled={round(r.pooled.ratio, 3)}>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Pilot windows", "预实验窗口")}>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="px-2 py-1 font-normal">{t("instances", "实例")}</th>
              <th className="px-2 py-1 font-normal">{t("ratio", "比率")}</th>
              <th className="px-2 py-1 font-normal">{t("SD (log)", "标准差（对数）")}</th>
              <th className="px-2 py-1 font-normal">{t(`planned n at ${Math.round(100 * r.margin)}%`, `${Math.round(100 * r.margin)}% 时计划的 n`)}</th>
            </tr>
          </thead>
          <tbody>
            {r.windows.map((w) => (
              <tr key={w.seeds[0]} className="border-b border-line/40" data-spread-window={w.seeds[0]} data-ratio={round(w.ratio, 3)} data-need={w.reachable ? w.need : ""}>
                <td className="px-2 py-0.5">{w.seeds[0]}–{w.seeds[1]}</td>
                <td className="px-2 py-0.5">×{round(w.ratio, 3)}</td>
                <td className="px-2 py-0.5">{round(w.sdLog, 3)}</td>
                <td className={`px-2 py-0.5 ${w.reachable ? "" : "text-warn"}`}>{w.reachable ? w.need : t("out of reach", "不可达")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <SpreadChart r={r} />
      <p className={got === prediction ? "text-solution text-xs" : "text-warn text-xs"}>
        {t(
          `${r.cell}: the six pilots measured ×${round(r.minRatio, 3)} to ×${round(r.maxRatio, 3)}, a spread of ${round(range, 3)}${got === prediction ? " — as you predicted." : " — not what you predicted."} Pooled over all 180 instances: ×${round(r.pooled.ratio, 3)} (${round(r.pooled.lo, 2)}–${round(r.pooled.hi, 2)}). ${reach} of 6 windows would have planned a test within reach at the ${Math.round(100 * r.margin)}% margin. A power calculation treats the pilot's mean and SD as known; they are estimates from 30 instances, so the planned size inherits their noise, and a pilot that happens to look kind (here the lowest windows) plans a test that the truth can then fail.`,
          `${r.cell}：六个预实验测得 ×${round(r.minRatio, 3)} 到 ×${round(r.maxRatio, 3)}，相差 ${round(range, 3)}${got === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}合并全部 180 个实例：×${round(r.pooled.ratio, 3)}（${round(r.pooled.lo, 2)}–${round(r.pooled.hi, 2)}）。在 ${Math.round(100 * r.margin)}% 界值下，6 个窗口中有 ${reach} 个会计划一个可达的检验。功效计算把预实验的均值和标准差当作已知；它们其实是 30 个实例的估计，所以计划的规模继承了它们的噪声，而恰好看起来友好的预实验（这里是最低的那些窗口）会计划出一个真实情况可能通不过的检验。`,
        )}
      </p>
    </div>
  );
}

/** A dot plot of the pilot windows: one row per window, the pooled 95% interval as a band, and lines at ×1 and at the margin. */
export function SpreadChart({ r }: { r: PlanSpreadReport }) {
  const { t } = useT();
  // the window whose tooltip shows: set by hovering a dot or by moving keyboard focus to it
  const [active, setActive] = useState<number | null>(null);
  // on a phone the 480-unit viewBox shrinks to ~350 px: keep labels at 11 px or more, and grow the rows and margins with them
  const W = 480;
  const [svgRef, scale] = useSvgScale(W);
  const fs = minFont(10, 11, scale),
    left = Math.max(64, Math.round(fs * 4.9)),
    right = 16,
    rowH = Math.max(22, Math.round(fs * 2)),
    top = Math.max(18, Math.round(fs * 2)),
    H = top + rowH * r.windows.length + Math.max(30, Math.round(fs * 2.8));
  const top1 = 1 + r.margin;
  const lo = Math.min(1, r.minRatio, r.pooled.lo) - 0.03,
    hi = Math.max(top1, r.maxRatio, r.pooled.hi) + 0.03;
  const x = (v: number) => left + ((v - lo) / (hi - lo)) * (W - left - right);
  const step = hi - lo > 0.3 ? 0.1 : 0.05;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  const axisY = top + rowH * r.windows.length + 6;
  const stride = ticks.length > 1 ? tickStride(x(ticks[1]) - x(ticks[0]), fs, 5) : 1;
  const rowY = (i: number) => top + rowH * i + rowH / 2 - 4;
  const label = t(
    `Dot plot: six pilot windows on ${r.cell}, ratios from ×${round(r.minRatio, 3)} to ×${round(r.maxRatio, 3)}; pooled ×${round(r.pooled.ratio, 3)} (${round(r.pooled.lo, 2)}–${round(r.pooled.hi, 2)}); margin ×${round(top1, 2)}. Tab to a dot for its window.`,
    `点图：${r.cell} 上的六个预实验窗口，比率从 ×${round(r.minRatio, 3)} 到 ×${round(r.maxRatio, 3)}；合并 ×${round(r.pooled.ratio, 3)}（${round(r.pooled.lo, 2)}–${round(r.pooled.hi, 2)}）；界值 ×${round(top1, 2)}。用制表键 (Tab) 移到点上可查看该窗口。`,
  );
  const tip = (w: PlanSpreadReport["windows"][number]) =>
    t(
      `Seeds ${w.seeds[0]}–${w.seeds[1]}: ×${round(w.ratio, 3)}; ${w.reachable ? `a test planned from it needs ${w.need} instances` : "a test planned from it is out of reach"}`,
      `种子 ${w.seeds[0]}–${w.seeds[1]}：×${round(w.ratio, 3)}；${w.reachable ? `由它计划的检验需要 ${w.need} 个实例` : "由它计划的检验不可达"}`,
    );
  const aw = active === null ? null : r.windows[active];
  return (
    <div className="relative w-full max-w-xl" onMouseLeave={() => setActive(null)}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" role="group" aria-label={label} data-spread-chart>
        <rect x={x(r.pooled.lo)} y={top - 6} width={Math.max(1, x(r.pooled.hi) - x(r.pooled.lo))} height={rowH * r.windows.length + 4} fill="var(--accent)" opacity={0.14} />
        <text x={(x(r.pooled.lo) + x(r.pooled.hi)) / 2} y={top - 0.9 * fs} textAnchor="middle" fontSize={fs} fill="var(--muted)">
          {t(`pooled ×${round(r.pooled.ratio, 3)}`, `合并 ×${round(r.pooled.ratio, 3)}`)}
        </text>
        <line x1={x(1)} x2={x(1)} y1={top - 6} y2={axisY} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={1} />
        <line x1={x(top1)} x2={x(top1)} y1={top - 6} y2={axisY} stroke="var(--warning)" strokeWidth={1.5} />
        <text x={x(top1) + 3} y={axisY - 4} fontSize={fs} fill="var(--warning)">
          {t("margin", "界值")}
        </text>
        {r.windows.map((w, i) => {
          const cy = rowY(i);
          return (
            <g key={w.seeds[0]}>
              <text x={left - 8} y={cy + fs * 0.35} textAnchor="end" fontSize={fs} fill="var(--muted)">
                {w.seeds[0]}–{w.seeds[1]}
              </text>
              <line x1={left} x2={W - right} y1={cy} y2={cy} stroke="var(--border)" strokeWidth={0.5} />
              {i === 0 && (
                <text x={x(w.ratio) + 9} y={cy + fs * 0.35} fontSize={fs} fill="var(--text)">
                  {t("pilot used", "所用预实验")}
                </text>
              )}
            </g>
          );
        })}
        {/* the dots come last so a focus ring is never covered; each has a hit area larger than the mark */}
        {r.windows.map((w, i) => {
          const cx = x(w.ratio),
            cy = rowY(i);
          return (
            <g
              key={`dot-${w.seeds[0]}`}
              tabIndex={0}
              role="img"
              aria-label={tip(w)}
              className="cursor-default outline-none"
              data-spread-dot={i}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive((a) => (a === i ? null : a))}
            >
              <rect x={cx - 11} y={cy - 11} width={22} height={22} fill="transparent" />
              {active === i && <rect x={cx - 9} y={cy - 9} width={18} height={18} rx={9} fill="none" stroke="var(--accent)" strokeWidth={1.5} />}
              <circle cx={cx} cy={cy} r={5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          );
        })}
        <line x1={left} x2={W - right} y1={axisY} y2={axisY} stroke="var(--border)" />
        {ticks.map((v, k) =>
          k % stride === 0 ? (
            <text key={v} x={x(v)} y={axisY + fs + 4} textAnchor="middle" fontSize={fs} fill="var(--muted)" data-spread-tick>
              ×{v.toFixed(2)}
            </text>
          ) : null,
        )}
      </svg>
      {aw && active !== null && (
        <div
          role="tooltip"
          data-spread-tip={active}
          className="pointer-events-none absolute z-10 w-max max-w-[16rem] border border-line bg-surface px-2 py-1 font-mono text-[11px] text-fg shadow-sm"
          style={{
            left: `${(100 * x(aw.ratio)) / W}%`,
            top: `${(100 * (rowY(active) + 12)) / H}%`,
            // keep the box inside the chart: anchor it to its right edge for dots in the right half
            transform: x(aw.ratio) > W / 2 ? "translateX(-100%)" : undefined,
          }}
        >
          {tip(aw)}
        </div>
      )}
    </div>
  );
}

/** Sample-size re-estimation against the fixed plan, on the same fresh instances. */
export function ReestimateResultText({ r, prediction }: { r: PlanReestimateReport; prediction: "same" | "different" }) {
  const { t } = useT();
  const same = r.fixed.verdict === r.adjusted.verdict;
  const got = same ? "same" : "different";
  const top = round(1 + r.margin, 1);
  const name = (v: PlanInferiorReport["verdict"]) =>
    v === "better" ? t("better", "更好") : v === "non-inferior" ? t("non-inferior", "非劣效") : v === "inferior" ? t("inferior", "劣于界值") : t("not shown", "未显示");
  const ivs = (x: { ratio: number; lo: number; hi: number }) => `×${round(x.ratio, 3)} (${round(x.lo, 2)}–${round(x.hi, 2)})`;
  return (
    <div className="space-y-1" data-planreestimate-result data-final={r.final} data-fixed={r.fixed.verdict} data-adjusted={r.adjusted.verdict}>
      <p className="text-xs text-muted">
        {t(
          `${r.cell}, margin ${Math.round(100 * r.margin)}%. The pilot (SD ${round(r.pilotSdLog, 3)}) planned ${r.planned} instances. After the first ${r.interim} of them the spread measured ${round(r.interimSdLog, 3)}; keeping the pilot's effect, that asks for ${r.reestimated}${r.reestimatedReachable ? "" : " (the cap: even that falls short of 80% power)"}, so the adjusted test runs to ${r.final}.`,
          `${r.cell}，界值 ${Math.round(100 * r.margin)}%。预实验（标准差 ${round(r.pilotSdLog, 3)}）计划了 ${r.planned} 个实例。在其中前 ${r.interim} 个之后，测得的离散为 ${round(r.interimSdLog, 3)}；保持预实验的效果不变，这要求 ${r.reestimated} 个${r.reestimatedReachable ? "" : "（上限：即便如此功效也不到 80%）"}，所以调整后的检验运行到 ${r.final} 个。`,
        )}
      </p>
      <p className={got === prediction ? "text-solution text-xs" : "text-warn text-xs"}>
        {t(
          `Fixed plan on ${r.planned} instances: ${ivs(r.fixed)}, ${name(r.fixed.verdict)}. Re-estimated plan on ${r.final}: ${ivs(r.adjusted)}, ${name(r.adjusted.verdict)}${got === prediction ? " — as you predicted." : " — not what you predicted."} ${r.final > r.planned ? `The pilot understated the spread, so the fixed test was smaller than its own plan needed; re-estimating it bought the instances back.` : r.final < r.planned ? "The pilot overstated the spread, so the re-estimate stopped sooner." : "The re-estimate kept the planned size."} Over the final instances the ratio is ×${round(Math.exp(r.finalMeanLog), 3)} against the pilot's ×${round(Math.exp(r.pilotMeanLog), 3)}: re-estimation repairs a wrong spread, never a wrong effect${Math.exp(r.finalMeanLog) > top - 0.05 ? `, and here the effect itself sits close to the margin ×${top}` : ""}.`,
          `固定计划（${r.planned} 个实例）：${ivs(r.fixed)}，${name(r.fixed.verdict)}。重估计划（${r.final} 个）：${ivs(r.adjusted)}，${name(r.adjusted.verdict)}${got === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}${r.final > r.planned ? "预实验低估了离散，所以固定检验比它自己的计划所需的还小；重估把实例补了回来。" : r.final < r.planned ? "预实验高估了离散，所以重估更早停止。" : "重估保持了计划的规模。"}在最终的实例上比率为 ×${round(Math.exp(r.finalMeanLog), 3)}，而预实验为 ×${round(Math.exp(r.pilotMeanLog), 3)}：重估能修正错误的离散，却修正不了错误的效果${Math.exp(r.finalMeanLog) > top - 0.05 ? `，而这里效果本身就靠近界值 ×${top}` : ""}。`,
        )}
      </p>
    </div>
  );
}

/** The re-estimation simulation: false passes with the truth at the margin, and passes with no true difference. */
export function ReestimateSimText({ atMargin, noDiff, prediction }: { atMargin: ReestimateSimResult; noDiff: ReestimateSimResult; prediction: "same" | "higher" }) {
  const { t } = useT();
  const rate = (k: number, n: number) => (n ? `${round((100 * k) / n, 1)}%` : "—");
  const fixedRate = atMargin.tested ? atMargin.fixedPasses / atMargin.tested : 0;
  const adjRate = atMargin.tested ? atMargin.adjustedPasses / atMargin.tested : 0;
  const got = adjRate > fixedRate + 0.01 ? "higher" : "same";
  return (
    <div className="space-y-1" data-reestimate-sim data-fixed-rate={round(100 * fixedRate, 1)} data-adjusted-rate={round(100 * adjRate, 1)}>
      <p className={got === prediction ? "text-solution text-xs" : "text-warn text-xs"}>
        {t(
          `Truth exactly at the margin (×1.1, SD 0.25): of ${atMargin.studies} studies, ${atMargin.tested} had a pilot that planned a test within reach. Among those, the fixed plan wrongly passed ${atMargin.fixedPasses} times (${rate(atMargin.fixedPasses, atMargin.tested)}) and the re-estimated plan ${atMargin.adjustedPasses} times (${rate(atMargin.adjustedPasses, atMargin.tested)}); a one-sided 2.5% test should stay near 2.5%${got === prediction ? " — as you predicted." : " — not what you predicted."} Because only the spread is re-estimated, the interim look does not inflate the error.`,
          `真实值恰在界值上（×1.1，标准差 0.25）：${atMargin.studies} 次研究中，有 ${atMargin.tested} 次的预实验计划出了可达的检验。其中固定计划错误通过 (false pass) ${atMargin.fixedPasses} 次（${rate(atMargin.fixedPasses, atMargin.tested)}），重估计划 ${atMargin.adjustedPasses} 次（${rate(atMargin.adjustedPasses, atMargin.tested)}）；单侧 2.5% 的检验应当接近 2.5%${got === prediction ? "——与你的预测一致。" : "——与你的预测不同。"}因为只重估离散，中期查看不会抬高错误率。`,
        )}
      </p>
      <p className="text-xs text-muted">
        {t(
          `No true difference (×1, SD 0.25): the fixed plan passed ${rate(noDiff.fixedPasses, noDiff.tested)} of the tested studies with ${round(noDiff.fixedMeanN, 0)} instances on average, the re-estimated plan ${rate(noDiff.adjustedPasses, noDiff.tested)} with ${round(noDiff.adjustedMeanN, 0)}. Both fall short of the planned 80%, because each plan was made from a noisy 30-instance pilot; re-estimating the spread recovers a little of it.`,
          `没有真实差异（×1，标准差 (SD) 0.25）：固定计划在被检验的研究中通过 ${rate(noDiff.fixedPasses, noDiff.tested)}，平均 ${round(noDiff.fixedMeanN, 0)} 个实例；重估计划通过 ${rate(noDiff.adjustedPasses, noDiff.tested)}，平均 ${round(noDiff.adjustedMeanN, 0)} 个。两者都达不到计划的 80%，因为每个计划都来自一个有噪声的 30 实例预实验；重估离散能找回一点。`,
        )}
      </p>
    </div>
  );
}

export type CurvePred = "higher" | "same" | "lower";

/** Which way the re-estimated plan moved the pass rate, on average over the true ratios below the margin (1 point either way counts as the same). */
export function curveShift(points: ReestimateCurvePoint[], margin: number): { diff: number; got: CurvePred } {
  const below = points.filter((p) => p.ratio < 1 + margin - 1e-9);
  const diff = below.length ? below.reduce((a, p) => a + p.adjustedRate - p.fixedRate, 0) / below.length : 0;
  return { diff, got: diff > 0.01 ? "higher" : diff < -0.01 ? "lower" : "same" };
}

/** The re-estimation power curve: the result sentence, the chart and a table view. */
export function ReestimateCurveView({ points, margin, prediction }: { points: ReestimateCurvePoint[]; margin: number; prediction: CurvePred }) {
  const { t } = useT();
  const { diff, got } = curveShift(points, margin);
  const at = points[points.length - 1];
  const pc = (x: number) => `${round(100 * x, 1)}%`;
  const [basis, setBasis] = useState<Basis>("tested");
  return (
    <div className="space-y-1" data-reestimate-curve data-shift={round(100 * diff, 1)} data-at-margin={`${round(100 * at.fixedRate, 1)}|${round(100 * at.adjustedRate, 1)}`}>
      <p className={got === prediction ? "text-solution text-xs" : "text-warn text-xs"}>
        {t(
          `Below the margin the re-estimated plan passed ${round(100 * diff, 1)} points ${diff >= 0 ? "more" : "less"} often on average${got === prediction ? " — as you predicted" : " — not what you predicted"}, at the price of a few more instances; at the margin (×${round(at.ratio, 2)}) both passed about ${pc(at.adjustedRate)}, near the one-sided 2.5%. Neither curve reaches the planned 80% except at a clear saving, because each plan was sized from a noisy 30-instance pilot, and a pilot that happened to look good planned a test too small for the truth.`,
          `在界值以下，重估计划平均多通过 ${round(100 * diff, 1)} 个百分点${got === prediction ? "——与你的预测一致" : "——与你的预测不同"}，代价是多用几个实例；在界值处（×${round(at.ratio, 2)}）两者都通过约 ${pc(at.adjustedRate)}，接近单侧 2.5%。除了明显节省的情形，两条曲线都达不到计划的 80%，因为每个计划都来自有噪声的 30 实例预实验，而碰巧看起来好的预实验计划出的检验对真实情况来说太小。`,
        )}
      </p>
      <BasisSwitch basis={basis} setBasis={setBasis} />
      <CurveChart points={points} margin={margin} basis={basis} />
      <details className="text-xs">
        <summary className="cursor-pointer text-muted">{t("Table view", "表格视图")}</summary>
        <table className="mt-1 font-mono text-[11px]" data-curve-table>
          <thead>
            <tr className="text-muted">
              <th className="px-2 text-left">{t("true ratio", "真实比率")}</th>
              <th className="px-2 text-right">{t("tested", "已检验")}</th>
              <th className="px-2 text-right">{t("fixed passes", "固定计划通过")}</th>
              <th className="px-2 text-right">{t("re-estimated passes", "重估计划通过")}</th>
              <th className="px-2 text-right">{t("mean n (fixed / re-est.)", "平均 n（固定 / 重估）")}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.ratio} data-curve-row={p.ratio}>
                <td className="px-2">×{p.ratio.toFixed(3)}</td>
                <td className="px-2 text-right">
                  {p.tested}/{p.studies}
                </td>
                <td className="px-2 text-right">{pc(p.fixedRate)}</td>
                <td className="px-2 text-right">{pc(p.adjustedRate)}</td>
                <td className="px-2 text-right">
                  {round(p.fixedMeanN, 0)} / {round(p.adjustedMeanN, 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** Which studies a pass rate is counted over: those whose pilot planned a test within reach, or every study. */
export type Basis = "tested" | "all";

/** A tested-only pass rate restated over every study (a study that ran no test counts as no pass). */
export const basisRate = (p: { tested: number; studies: number }, rate: number, basis: Basis) => (basis === "tested" ? rate : (p.tested * rate) / p.studies);

/** Two pressed-state buttons that choose the basis of the curve charts. */
export function BasisSwitch({ basis, setBasis }: { basis: Basis; setBasis: (b: Basis) => void }) {
  const { t } = useT();
  const opt = (b: Basis, en: string, zh: string) => (
    <button type="button" aria-pressed={basis === b} onClick={() => setBasis(b)} className={`border px-2 py-0.5 ${basis === b ? "border-accent text-fg" : "border-line text-muted"}`} data-basis={b}>
      {t(en, zh)}
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11.5px]" role="group" aria-label={t("Count passes among", "通过率的计算范围")}>
      <span className="text-muted">{t("Count passes among:", "通过率计算范围：")}</span>
      {opt("tested", "studies that ran a test", "进行了检验的研究")}
      {opt("all", "every study", "全部研究")}
    </div>
  );
}

/** Dash patterns by series, so lines stay apart where colour cannot separate them (forced colours, print, colour vision). */
export const DASHES = [undefined, "6 3", "2 3"];

/** A point marker: circle, square or triangle by series, with a 2px surface ring. */
function Marker({ shape, cx, cy, color }: { shape: number; cx: number; cy: number; color: string }) {
  if (shape === 1) return <rect x={cx - 3.5} y={cy - 3.5} width={7} height={7} fill={color} stroke="var(--surface)" strokeWidth={1.5} />;
  if (shape === 2) return <path d={`M${cx},${cy - 4.5} L${cx + 4.5},${cy + 3.5} L${cx - 4.5},${cy + 3.5} Z`} fill={color} stroke="var(--surface)" strokeWidth={1.5} />;
  return <circle cx={cx} cy={cy} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />;
}

/** One line of a rate chart: its name, colour token and one rate per true ratio. */
export interface RateSeries {
  name: string;
  color: string;
  rates: number[];
  /** which dash pattern and marker shape to use (defaults to the series' position), so one series can look the same across charts */
  style?: number;
}

/** Pass rate of both plans against the true ratio; each ratio is a focusable column with a crosshair tooltip. */
export function CurveChart({ points, margin, basis = "tested" }: { points: ReestimateCurvePoint[]; margin: number; basis?: Basis }) {
  const { t } = useT();
  const on = (p: ReestimateCurvePoint, rate: number) => basisRate(p, rate, basis);
  const tip = (i: number) => {
    const p = points[i];
    return t(
      basis === "tested"
        ? `True ×${p.ratio.toFixed(3)}: fixed ${round(100 * p.fixedRate, 1)}%, re-estimated ${round(100 * p.adjustedRate, 1)}% of ${p.tested} tested studies (of ${p.studies}); mean n ${round(p.fixedMeanN, 0)} and ${round(p.adjustedMeanN, 0)}`
        : `True ×${p.ratio.toFixed(3)}: fixed ${round(100 * on(p, p.fixedRate), 1)}%, re-estimated ${round(100 * on(p, p.adjustedRate), 1)}% of all ${p.studies} studies (${p.studies - p.tested} never ran a test)`,
      basis === "tested"
        ? `真实 ×${p.ratio.toFixed(3)}：在 ${p.tested} 次被检验的研究中（共 ${p.studies} 次），固定计划通过 ${round(100 * p.fixedRate, 1)}%，重估计划 ${round(100 * p.adjustedRate, 1)}%；平均 n 为 ${round(p.fixedMeanN, 0)} 和 ${round(p.adjustedMeanN, 0)}`
        : `真实 ×${p.ratio.toFixed(3)}：在全部 ${p.studies} 次研究中（${p.studies - p.tested} 次没有进行检验），固定计划通过 ${round(100 * on(p, p.fixedRate), 1)}%，重估计划 ${round(100 * on(p, p.adjustedRate), 1)}%`,
    );
  };
  const series: RateSeries[] = [
    { name: t("fixed plan", "固定计划"), color: "var(--series-1)", rates: points.map((p) => on(p, p.fixedRate)) },
    { name: t("re-estimated plan", "重估计划"), color: "var(--series-2)", rates: points.map((p) => on(p, p.adjustedRate)) },
  ];
  const label = t(
    `Line chart: pass rate of the fixed and re-estimated plans at ${points.length} true ratios from ×${points[0].ratio} to ×${points[points.length - 1].ratio}; the margin is ×${round(1 + margin, 2)}. Tab to a ratio for its values; the table view below has every number.`,
    `折线图：固定计划和重估计划在 ${points.length} 个真实比率（×${points[0].ratio} 到 ×${points[points.length - 1].ratio}）上的通过率；界值为 ×${round(1 + margin, 2)}。用制表键 (Tab) 移到某个比率可查看数值；下方的表格视图列出全部数字。`,
  );
  return <RateChart ratios={points.map((p) => p.ratio)} series={series} margin={margin} tip={tip} label={label} data="curve" />;
}

/**
 * A line chart of pass rates against the true ratio, with a legend, the planned 80% and the margin marked, and one
 * focusable column per ratio whose tooltip text comes from `tip`. `data` names its data attributes (data-{data}-chart,
 * data-{data}-point, data-{data}-tip).
 */
export function RateChart({
  ratios,
  series,
  margin,
  tip,
  label,
  data,
  tickLabel,
  xLabel,
  refLine,
  yAxis,
}: {
  ratios: number[];
  series: RateSeries[];
  /** draws the margin line at 1 + margin; left out for charts whose x axis is not a ratio */
  margin?: number;
  tip: (i: number) => string;
  label: string;
  data: string;
  /** the label of the i-th tick; defaults to the ratio as ×r */
  tickLabel?: (i: number) => string;
  xLabel?: string;
  /** the dashed reference rate; defaults to the planned 80% */
  refLine?: { rate: number; label: string };
  /** a y axis in other units than a rate: the series values and the reference line are in these units, from 0 to max */
  yAxis?: { max: number; ticks: number[]; format: (v: number) => string };
}) {
  const { t } = useT();
  const tickText = (i: number) => (tickLabel ? tickLabel(i) : `×${Number(ratios[i].toFixed(3))}`);
  const ref = refLine ?? { rate: 0.8, label: t("planned 80%", "计划 80%") };
  const [active, setActive] = useState<number | null>(null);
  // labels keep at least 11 px when the chart shrinks to a phone; the margins grow with them
  const W = 480;
  const [svgRef, scale] = useSvgScale(W);
  const fs = minFont(11, 11, scale),
    tickFs = minFont(12, 11.5, scale),
    // the end tick labels are centred on the first and last ratios, so the side margins hold half a label
    halfTick = Math.round((tickFs * 0.62 * Math.max(...ratios.map((_, i) => tickText(i).length))) / 2) + 4,
    left = Math.max(50, Math.round(fs * 3.6), halfTick),
    right = Math.max(28, halfTick),
    top = Math.max(28, Math.round(fs * 2)),
    bottom = Math.max(34, Math.round(fs * 2.6)),
    H = 236 + (top - 28) + (bottom - 34);
  const lo = ratios[0],
    hi = ratios[ratios.length - 1];
  const x = (v: number) => left + ((v - lo) / (hi - lo || 1)) * (W - left - right);
  const yMax = yAxis?.max ?? 1;
  const y = (rate: number) => top + (1 - rate / yMax) * (H - top - bottom);
  const path = (rates: number[]) => rates.map((r, i) => `${i ? "L" : "M"}${x(ratios[i]).toFixed(1)},${y(r).toFixed(1)}`).join(" ");
  const colW = (W - left - right) / Math.max(1, ratios.length - 1);
  // label every tick when the labels fit side by side, otherwise every second or third
  const stride = tickStride(colW, tickFs, Math.max(...ratios.map((_, i) => tickText(i).length)));
  const attr = (k: string, v: string | number) => ({ [`data-${data}-${k}`]: v });
  return (
    <div className="relative w-full max-w-xl" onMouseLeave={() => setActive(null)}>
      <div className="flex flex-wrap gap-3 text-[11px] text-fg" {...attr("legend", series.length)}>
        {series.map((s, k) => (
          <span key={s.name} className="flex items-center gap-1">
            <svg width="22" height="10" aria-hidden="true">
              <line x1="0" x2="22" y1="5" y2="5" stroke={s.color} strokeWidth="2" strokeDasharray={DASHES[(s.style ?? k) % DASHES.length]} />
              <Marker shape={(s.style ?? k) % 3} cx={11} cy={5} color={s.color} />
            </svg>
            {s.name}
          </span>
        ))}
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" role="group" aria-label={label} {...attr("chart", "")}>
        {(yAxis?.ticks ?? [0, 0.25, 0.5, 0.75, 1]).map((g) => (
          <g key={g}>
            <line x1={left} x2={W - right} y1={y(g)} y2={y(g)} stroke="var(--border)" strokeWidth={0.5} />
            <text x={left - 6} y={y(g) + fs * 0.32} textAnchor="end" fontSize={fs} fill="var(--muted)">
              {yAxis ? yAxis.format(g) : `${Math.round(100 * g)}%`}
            </text>
          </g>
        ))}
        <line x1={left} x2={W - right} y1={y(ref.rate)} y2={y(ref.rate)} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={1} />
        <text x={x(hi) - 8} y={y(ref.rate) - 4} textAnchor="end" fontSize={fs} fill="var(--muted)">
          {ref.label}
        </text>
        {margin !== undefined && (
          <>
            <line x1={x(1 + margin)} x2={x(1 + margin)} y1={top} y2={H - bottom} stroke="var(--warning)" strokeWidth={1.5} />
            <text x={x(1 + margin) - 4} y={top - 0.55 * fs} textAnchor="end" fontSize={fs} fill="var(--warning)">
              {t("margin", "界值")}
            </text>
          </>
        )}
        {active !== null && <line x1={x(ratios[active])} x2={x(ratios[active])} y1={top} y2={H - bottom} stroke="var(--muted)" strokeWidth={1} />}
        {series.map((s, k) => (
          <path key={s.name} d={path(s.rates)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeDasharray={DASHES[(s.style ?? k) % DASHES.length]} {...attr("line", k)} />
        ))}
        {series.map((s, k) => s.rates.map((r, i) => <Marker key={`${s.name}-${i}`} shape={(s.style ?? k) % 3} cx={x(ratios[i])} cy={y(r)} color={s.color} />))}
        {ratios.map((ratio, i) => (
          <g
            key={`col-${ratio}`}
            tabIndex={0}
            role="img"
            aria-label={tip(i)}
            className="outline-none"
            {...attr("point", i)}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive((a) => (a === i ? null : a))}
          >
            <rect x={x(ratio) - colW / 2} y={top} width={colW} height={H - top - bottom} fill="transparent" />
            {active === i && <rect x={x(ratio) - 8} y={top - 2} width={16} height={H - top - bottom + 4} fill="none" stroke="var(--accent)" strokeWidth={1.5} />}
          </g>
        ))}
        <line x1={left} x2={W - right} y1={H - bottom} y2={H - bottom} stroke="var(--border)" />
        {/* every ratio gets a tick; labels are thinned only when they would collide */}
        {ratios.map((ratio, i) => (
          <g key={`t-${ratio}`}>
            <line x1={x(ratio)} x2={x(ratio)} y1={H - bottom} y2={H - bottom + 4} stroke="var(--border)" />
            {i % stride === 0 && (
              <text x={x(ratio)} y={H - bottom + tickFs + 4} textAnchor="middle" fontSize={tickFs} fill="var(--muted)" {...attr("tick", ratio)}>
                {tickText(i)}
              </text>
            )}
          </g>
        ))}
        <text x={(left + W - right) / 2} y={H - 3} textAnchor="middle" fontSize={fs} fill="var(--muted)">
          {xLabel ?? t("true ratio (new cost ÷ old)", "真实比率（新代价 ÷ 旧代价）")}
        </text>
      </svg>
      {active !== null && (
        <div
          role="tooltip"
          {...attr("tip", active)}
          className="pointer-events-none absolute z-10 w-max border border-line bg-surface px-2 py-1 font-mono text-[11px] text-fg shadow-sm"
          style={(() => {
            // beside the point, on the side with more room, but never past the chart's edges (a phone is narrower than the tip)
            const cw = W / scale,
              px = x(ratios[active]) / scale,
              tipMax = Math.min(272, cw - 8);
            return x(ratios[active]) > W / 2 ? { right: Math.max(0, Math.min(cw - px + 10, cw - tipMax)), top: "30%", maxWidth: tipMax } : { left: Math.max(0, Math.min(px + 10, cw - tipMax)), top: "30%", maxWidth: tipMax };
          })()}
        >
          {tip(active)}
        </div>
      )}
    </div>
  );
}

export type PilotPred = "closer" | "same";

/** Did the largest pilot bring the fixed plan's pass rate at no true difference closer to the planned 80% than the smallest? */
export function pilotGain(curves: { pilotN: number; points: ReestimateCurvePoint[] }[]): { at1: number[]; got: PilotPred } {
  const at1 = curves.map((c) => c.points.find((p) => Math.abs(p.ratio - 1) < 1e-9)!.fixedRate);
  return { at1, got: at1[at1.length - 1] - at1[0] > 0.02 ? "closer" : "same" };
}

/** The fixed plan's pass rate for each pilot size, with how many studies at the margin ran a test at all. */
export function PilotSizeView({ curves, margin, prediction }: { curves: { pilotN: number; points: ReestimateCurvePoint[] }[]; margin: number; prediction: PilotPred }) {
  const { t } = useT();
  const { at1, got } = pilotGain(curves);
  const ratios = curves[0].points.map((p) => p.ratio);
  const last = ratios.length - 1;
  const pc = (x: number) => `${round(100 * x, 1)}%`;
  const [basis, setBasis] = useState<Basis>("tested");
  const series: RateSeries[] = curves.map((c, k) => ({ name: t(`${c.pilotN}-instance pilot`, `${c.pilotN} 实例预实验`), color: `var(--series-${k + 1})`, rates: c.points.map((p) => basisRate(p, p.fixedRate, basis)) }));
  const tip = (i: number) =>
    basis === "tested"
      ? t(
          `True ×${ratios[i].toFixed(3)}, fixed plan: ${curves.map((c) => `${c.pilotN} → ${pc(c.points[i].fixedRate)} of ${c.points[i].tested}`).join("; ")}`,
          `真实 ×${ratios[i].toFixed(3)}，固定计划：${curves.map((c) => `${c.pilotN} → ${c.points[i].tested} 次中 ${pc(c.points[i].fixedRate)}`).join("；")}`,
        )
      : t(
          `True ×${ratios[i].toFixed(3)}, fixed plan over all ${curves[0].points[i].studies} studies: ${curves.map((c) => `${c.pilotN} → ${pc(basisRate(c.points[i], c.points[i].fixedRate, "all"))}`).join("; ")}`,
          `真实 ×${ratios[i].toFixed(3)}，固定计划在全部 ${curves[0].points[i].studies} 次研究中：${curves.map((c) => `${c.pilotN} → ${pc(basisRate(c.points[i], c.points[i].fixedRate, "all"))}`).join("；")}`,
        );
  const atMargin = curves.map((c) => c.points[last]);
  // false passes counted over every study, tested or not
  const overall = Math.max(...atMargin.map((p) => (p.tested * p.fixedRate) / p.studies));
  const label = t(
    `Line chart: the fixed plan's pass rate at ${ratios.length} true ratios, one line per pilot size (${curves.map((c) => c.pilotN).join(", ")}). Tab to a ratio for its values.`,
    `折线图：固定计划在 ${ratios.length} 个真实比率上的通过率，每种预实验规模（${curves.map((c) => c.pilotN).join("、")}）一条线。用制表键 (Tab) 移到某个比率可查看数值。`,
  );
  return (
    <div className="space-y-1" data-pilot-size data-at-one={at1.map((r) => round(100 * r, 1)).join("|")} data-tested-at-margin={atMargin.map((p) => p.tested).join("|")}>
      <p className={got === prediction ? "text-solution text-xs" : "text-warn text-xs"}>
        {t(
          `With no true difference the fixed plan passed ${at1.map(pc).join(", ")} of its tested studies with ${curves.map((c) => c.pilotN).join(", ")}-instance pilots${got === prediction ? " — as you predicted" : " — not what you predicted"}: a larger pilot gives a less noisy estimate to size from, so fewer tests are planned too small. At the margin the larger pilots also screen out more studies (${atMargin.map((p) => p.tested).join(", ")} of ${atMargin[0].studies} ran a test), so the error rate among the few tested is noisy (${atMargin.map((p) => pc(p.fixedRate)).join(", ")}); counted over every study, false passes were at most ${pc(overall)}.`,
          `没有真实差异时，使用 ${curves.map((c) => c.pilotN).join("、")} 实例预实验的固定计划在被检验的研究中分别通过 ${at1.map(pc).join("、")}${got === prediction ? "——与你的预测一致" : "——与你的预测不同"}：更大的预实验给出噪声更小的估计来确定规模，所以更少的检验被计划得太小。在界值处，更大的预实验也筛掉更多研究（${atMargin[0].studies} 次中分别有 ${atMargin.map((p) => p.tested).join("、")} 次进行了检验），所以少数被检验研究中的错误率有噪声（${atMargin.map((p) => pc(p.fixedRate)).join("、")}）；按所有研究计算，错误通过至多为 ${pc(overall)}。`,
        )}
      </p>
      <BasisSwitch basis={basis} setBasis={setBasis} />
      <RateChart ratios={ratios} series={series} margin={margin} tip={tip} label={label} data="pilot" />
    </div>
  );
}
