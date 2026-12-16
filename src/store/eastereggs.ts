"use client";
import { create } from "zustand";

export type EggId = "infinite-search" | "constraint-paradox" | "bayesian-surprise" | "overthinking" | "local-optimum";

export const EGG_TEXT: Record<EggId, { en: string; zh: string; title: { en: string; zh: string } }> = {
  "infinite-search": { title: { en: "The Infinite Search", zh: "无尽的搜索" }, en: "You are searching efficiently in the wrong universe.", zh: "你正在错误的宇宙里高效地搜索。" },
  "constraint-paradox": { title: { en: "The Constraint Paradox", zh: "约束悖论" }, en: "Freedom without structure is computationally expensive.", zh: "没有结构的自由，在计算上代价高昂。" },
  "bayesian-surprise": { title: { en: "The Bayesian Surprise", zh: "贝叶斯惊奇" }, en: "Reality has updated your beliefs.", zh: "现实已经更新了你的信念。" },
  overthinking: { title: { en: "The Overthinking Agent", zh: "想太多的智能体" }, en: "Your agent has become a philosopher. Unfortunately, it has not reached the goal.", zh: "你的智能体成了一位哲学家。遗憾的是，它没有到达目标。" },
  "local-optimum": { title: { en: "The Local Optimum", zh: "局部最优" }, en: "Congratulations. You have optimized the wrong neighborhood.", zh: "恭喜。你优化了错误的邻域。" },
};

interface EggState {
  active: EggId | null;
  seen: EggId[];
  trigger: (id: EggId) => void;
  dismiss: () => void;
}

/** Easter eggs are shown once per session, never block execution, and are dismissible. */
export const useEasterEggs = create<EggState>()((set, get) => ({
  active: null,
  seen: [],
  trigger: (id) => {
    if (get().seen.includes(id)) return;
    set((s) => ({ active: id, seen: [...s.seen, id] }));
  },
  dismiss: () => set({ active: null }),
}));
