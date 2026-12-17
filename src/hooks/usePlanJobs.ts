"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { runPlanJob, type PlanJob, type PlanJobResult } from "@/lib/simulation/planJobs";

type Pending = { id: number; resolve: (r: PlanJobResult) => void; reject: (e: Error) => void };

export const CANCELLED = "cancelled";

/**
 * Run one schema-planning job at a time in its own Web Worker, so a long search never freezes the page.
 * The worker is created on the first job. Cancelling terminates it (a synchronous search cannot be interrupted
 * any other way) and the next job starts a fresh one. A new job cancels the one still running.
 * Where workers are unavailable the job runs on the main thread, after a frame so the "running" state paints.
 */
export function usePlanJobs() {
  const worker = useRef<Worker | null>(null);
  const pending = useRef<Pending | null>(null);
  const nextId = useRef(1);
  const [busy, setBusy] = useState<PlanJob["kind"] | null>(null);
  const [supported, setSupported] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; search?: { frontier: number; f: number } } | null>(null);

  useEffect(() => {
    setSupported(typeof Worker !== "undefined");
    return () => {
      worker.current?.terminate();
      worker.current = null;
      pending.current = null;
    };
  }, []);

  const spawn = useCallback((): Worker | null => {
    if (worker.current) return worker.current;
    if (typeof Worker === "undefined") return null;
    try {
      const w = new Worker(new URL("../lib/simulation/plan.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (ev: MessageEvent<{ id: number; type: string; result?: PlanJobResult; message?: string; done?: number; total?: number; search?: { frontier: number; f: number } }>) => {
        const m = ev.data;
        const p = pending.current;
        if (!p || p.id !== m.id) return;
        if (m.type === "progress") {
          setProgress({ done: m.done!, total: m.total!, search: m.search });
          return;
        }
        pending.current = null;
        setBusy(null);
        setProgress(null);
        if (m.type === "result") p.resolve(m.result!);
        else p.reject(new Error(m.message));
      };
      w.onerror = (ev) => {
        const p = pending.current;
        pending.current = null;
        setBusy(null);
        setProgress(null);
        worker.current?.terminate();
        worker.current = null;
        p?.reject(new Error(ev.message || "worker error"));
      };
      worker.current = w;
      return w;
    } catch {
      return null;
    }
  }, []);

  const cancel = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    worker.current?.terminate();
    worker.current = null;
    setBusy(null);
    setProgress(null);
    p.reject(new Error(CANCELLED));
  }, []);

  const run = useCallback(
    (job: PlanJob): Promise<PlanJobResult> => {
      cancel();
      const id = nextId.current++;
      setBusy(job.kind);
      return new Promise((resolve, reject) => {
        pending.current = { id, resolve, reject };
        const w = spawn();
        if (w) {
          w.postMessage({ id, job });
          return;
        }
        setTimeout(() => {
          if (pending.current?.id !== id) return;
          pending.current = null;
          setBusy(null);
          try {
            resolve(runPlanJob(job));
          } catch (e) {
            reject(e instanceof Error ? e : new Error(String(e)));
          }
        }, 20);
      });
    },
    [cancel, spawn],
  );

  return { run, cancel, busy, supported, progress };
}
