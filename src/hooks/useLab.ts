"use client";
import { useEffect } from "react";
import { useToast } from "@/store/toast";
import { useProgress } from "@/store/progress";
import { useNotebook } from "@/store/notebook";
import { useT } from "./useT";
import { downloadJSON } from "@/lib/persistence/download";

/** Common lab wiring: mark module as seen, save configurations into the notebook, export JSON. */
export function useLab(moduleId: string) {
  const markSeen = useProgress((s) => s.markSeen);
  const completeExperiment = useProgress((s) => s.completeExperiment);
  const add = useNotebook((s) => s.add);
  const toast = useToast((s) => s.show);
  const { t } = useT();
  useEffect(() => {
    // Wait for the persisted progress to load; writing earlier would overwrite saved progress.
    const run = () => markSeen(moduleId);
    if (useProgress.persist.hasHydrated()) run();
    else return useProgress.persist.onFinishHydration(run);
  }, [moduleId, markSeen]);

  const save = (name: string, configuration: unknown, results: string, resultRows?: Record<string, string | number | boolean>[]) => {
    const id = add({ name, module: moduleId, configuration, results, resultRows });
    completeExperiment(`${moduleId}:${name}`);
    toast(t("Saved to your experiment notebook.", "已保存到实验笔记本。"), `/notebook#${id}`);
    return id;
  };
  const exportJSON = (name: string, data: unknown) => {
    downloadJSON(`${moduleId}-${name}.json`, data);
    completeExperiment(`${moduleId}:${name}`);
  };
  return { save, exportJSON, completeExperiment: (n: string) => completeExperiment(`${moduleId}:${n}`) };
}
