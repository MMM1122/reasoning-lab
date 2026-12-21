"use client";
import { useT } from "@/hooks/useT";
import { useNotebook, type NotebookEntry } from "@/store/notebook";
import { useToast } from "@/store/toast";
import { buttonClass } from "@/components/simulation/Controls";

type Draft = Partial<NotebookEntry> & { name: string; module: string };

/** A "save experiment" button for a finished result block: stores a notebook entry and links to it. */
export function SaveToNotebook({ build, label }: { build: () => Draft; label?: string }) {
  const { t } = useT();
  const add = useNotebook((s) => s.add);
  const toast = useToast((s) => s.show);
  return (
    <button
      className={buttonClass}
      onClick={() => {
        const id = add(build());
        toast(t("Saved to your experiment notebook.", "已保存到实验笔记本。"), `/notebook#${id}`);
      }}
    >
      ✎ {label ?? t("Save experiment", "保存实验")}
    </button>
  );
}
