"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Prereg } from "@/lib/persistence/prereg";

export interface NotebookEntry {
  id: string;
  createdAt: number;
  updatedAt: number;
  name: string;
  module: string;
  researchQuestion: string;
  hypothesis: string;
  configuration: unknown;
  observations: string;
  results: string;
  /** raw tabular results for CSV export */
  resultRows?: Record<string, string | number | boolean>[];
  interpretation: string;
  alternatives: string;
  nextExperiment: string;
  /** an optional pre-registration, locked before results are added */
  prereg?: Prereg;
}

interface NotebookState {
  entries: NotebookEntry[];
  add: (e: Partial<NotebookEntry> & { name: string; module: string }) => string;
  update: (id: string, patch: Partial<NotebookEntry>) => void;
  remove: (id: string) => void;
  replaceAll: (entries: NotebookEntry[]) => void;
}

export const useNotebook = create<NotebookState>()(
  persist(
    (set) => ({
      entries: [],
      add: (e) => {
        const id = `exp-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
        const now = Date.now();
        set((s) => ({
          entries: [
            {
              id,
              createdAt: now,
              updatedAt: now,
              researchQuestion: "",
              hypothesis: "",
              configuration: null,
              observations: "",
              results: "",
              interpretation: "",
              alternatives: "",
              nextExperiment: "",
              ...e,
            },
            ...s.entries,
          ],
        }));
        return id;
      },
      update: (id, patch) => set((s) => ({ entries: s.entries.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: Date.now() } : x)) })),
      remove: (id) => set((s) => ({ entries: s.entries.filter((x) => x.id !== id) })),
      replaceAll: (entries) => set({ entries }),
    }),
    { name: "rl-notebook", skipHydration: true },
  ),
);

/** Pending configuration handed from the notebook back to a lab ("reopen experiment"). */
export function stashReopen(module: string, configuration: unknown) {
  if (typeof window !== "undefined") window.sessionStorage.setItem(`rl-reopen-${module}`, JSON.stringify(configuration));
}
export function takeReopen<T>(module: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(`rl-reopen-${module}`);
  if (!raw) return null;
  window.sessionStorage.removeItem(`rl-reopen-${module}`);
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
