import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { leftovers, visible } from "./zhRender";
import { HmmDriftChart, HmmLab, HmmStepView } from "@/labs/bayesian/HmmLab";
import { ParticleErrorChart, ParticleFilter, ParticleRun } from "@/labs/bayesian/ParticleFilter";
import { filter, machineHMM, MACHINE_SEQUENCE } from "@/lib/algorithms/hmm";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

describe("hidden Markov model filtering in Chinese mode", () => {
  it("the lab, the step arithmetic, the table and the chart caption leave no English outside parentheses", () => {
    const lab = visible(createElement(HmmLab));
    expect(leftovers(lab, new Set())).toEqual([]);
    expect(lab).toContain("隐马尔可夫模型（hidden Markov model）");
    const h = machineHMM();
    const steps = filter(h, [...MACHINE_SEQUENCE, null]);
    for (const hour of [1, 2, 11]) {
      const v = visible(createElement(HmmStepView, { h, steps, hour }));
      expect(leftovers(v, new Set())).toEqual([]);
    }
    expect(visible(createElement(HmmStepView, { h, steps, hour: 2 }))).toContain("第 2 小时：检查结果为未通过");
    expect(visible(createElement(HmmStepView, { h, steps, hour: 11 }))).toContain("没有观测，所以信念就是预测");
    const chart = visible(createElement(HmmDriftChart, { h, seq: MACHINE_SEQUENCE }));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("到第 9 小时已在 0.01 以内");
  });
  it("the particle filter, its run table and its error chart leave no English outside parentheses", () => {
    const intro = visible(createElement(ParticleFilter));
    expect(leftovers(intro, new Set())).toEqual([]);
    expect(intro).toContain("粒子滤波（particle filter）");
    const run = visible(createElement(ParticleRun));
    expect(leftovers(run, new Set())).toEqual([]);
    expect(run).toContain("重采样后故障数");
    const chart = visible(createElement(ParticleErrorChart));
    expect(leftovers(chart, new Set())).toEqual([]);
    expect(chart).toContain("1000 个粒子 0.0129");
  });
});
