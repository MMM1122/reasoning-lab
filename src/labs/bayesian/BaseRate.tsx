"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Slider, Metric } from "@/components/simulation/StatePanel";
import { TeX } from "@/components/mathematics/TeX";
import { mulberry32, shuffle } from "@/lib/random/rng";

/** 1,000 simulated individuals: counts are the expected frequencies, rounded, placed in a seeded random order. */
export function BaseRate() {
  const { t } = useT();
  const [prev, setPrev] = useState(0.01);
  const [sens, setSens] = useState(0.95);
  const [fpr, setFpr] = useState(0.05);
  const N = 1000;
  const counts = useMemo(() => {
    const sick = Math.round(N * prev);
    const tp = Math.round(sick * sens);
    const fn = sick - tp;
    const healthy = N - sick;
    const fp = Math.round(healthy * fpr);
    const tn = healthy - fp;
    return { sick, tp, fn, healthy, fp, tn };
  }, [prev, sens, fpr]);
  const people = useMemo(() => {
    const arr: ("tp" | "fn" | "fp" | "tn")[] = [...Array(counts.tp).fill("tp"), ...Array(counts.fn).fill("fn"), ...Array(counts.fp).fill("fp"), ...Array(counts.tn).fill("tn")];
    return shuffle(mulberry32(7), arr);
  }, [counts]);
  const exact = (prev * sens) / (prev * sens + (1 - prev) * fpr);
  const COL = { tp: "var(--error)", fn: "color-mix(in srgb, var(--error) 45%, var(--surface))", fp: "var(--current)", tn: "var(--unvisited)" };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Slider label={t("prevalence P(D)", "患病率 P(D)")} value={prev} min={0.001} max={0.5} step={0.001} onChange={setPrev} format={(v) => `${(v * 100).toFixed(1)}%`} />
        <Slider label={t("sensitivity P(+|D)", "灵敏度 P(+|D)")} value={sens} min={0.5} max={1} step={0.005} onChange={setSens} format={(v) => `${(v * 100).toFixed(1)}%`} />
        <Slider label={t("false-positive rate P(+|¬D)", "假阳性率 P(+|¬D)")} value={fpr} min={0} max={0.3} step={0.005} onChange={setFpr} format={(v) => `${(v * 100).toFixed(1)}%`} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <svg viewBox="0 0 400 250" className="w-full border border-line bg-bg/60" role="img" aria-label="1000 individuals">
          {people.map((p, i) => (
            <rect key={i} x={(i % 40) * 10 + 1.5} y={Math.floor(i / 40) * 10 + 1.5} width={7} height={7} rx={3.5} fill={COL[p]} />
          ))}
        </svg>
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap gap-2 font-mono text-[11px]">
            <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COL.tp }} />{t("sick, test +", "患病，阳性")} ({counts.tp})</span>
            <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COL.fn }} />{t("sick, test −", "患病，阴性")} ({counts.fn})</span>
            <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COL.fp }} />{t("healthy, test +", "健康，阳性")} ({counts.fp})</span>
            <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: COL.tn }} />{t("healthy, test −", "健康，阴性")} ({counts.tn})</span>
          </div>
          <TeX block>{`P(D \\mid +) = \\frac{P(+\\mid D)P(D)}{P(+\\mid D)P(D) + P(+\\mid \\neg D)P(\\neg D)} = \\frac{${sens.toFixed(3)}\\cdot ${prev.toFixed(3)}}{${sens.toFixed(3)}\\cdot ${prev.toFixed(3)} + ${fpr.toFixed(3)}\\cdot ${(1 - prev).toFixed(3)}} = ${exact.toFixed(3)}`}</TeX>
          <p>
            {t(
              `Among the ${counts.tp + counts.fp} people who test positive, only ${counts.tp} are sick: ${counts.tp}/${counts.tp + counts.fp} ≈ ${((counts.tp / Math.max(1, counts.tp + counts.fp)) * 100).toFixed(1)}%. The test is accurate, but healthy people vastly outnumber sick people, so even a small false-positive rate produces many false alarms.`,
              `在 ${counts.tp + counts.fp} 个阳性者中，只有 ${counts.tp} 人真正患病：${counts.tp}/${counts.tp + counts.fp} ≈ ${((counts.tp / Math.max(1, counts.tp + counts.fp)) * 100).toFixed(1)}%。检测本身准确，但健康人远多于患者，因此即便很小的假阳性率也会产生大量误报。`,
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Metric label={t("P(D|+) exact", "P(D|+) 精确")} value={exact.toFixed(3)} tone="accent" />
            <Metric label={t("sensitivity", "灵敏度")} value={sens.toFixed(3)} />
          </div>
          <p className="text-[12px] text-muted">{t("Counts are expected frequencies rounded to whole people, so the dot fraction can differ slightly from the exact formula.", "人数为四舍五入的期望频数，因此点的比例可能与精确公式略有差异。")}</p>
        </div>
      </div>
    </div>
  );
}
