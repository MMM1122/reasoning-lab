"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { runAchievedJob, type AchievedJob, type AchievedJobResult } from "@/lib/statistics/achieved";

type Pending = { id: number; resolve: (r: AchievedJobResult) => void; reject: (e: Error) => void };

/** The message a job's promise is rejected with when it is cancelled; callers ignore it. */
export const ACHIEVED_CANCELLED = "cancelled";

/**
 * Run the calculator's achieved-power jobs in a Web Worker, one at a time, so the page stays responsive while a sign
 * plan's simulations run. A new job, or leaving the page, terminates the one still running. Without workers the job
 * runs on the main thread after a short delay, so the busy label paints first. `inWorker` says which happened.
 */
export function useAchievedJobs() {
  const worker = useRef<Worker | null>(null);
  const pending = useRef<Pending | null>(null);
  const nextId = useRef(1);
  const [busy, setBusy] = useState<AchievedJob["kind"] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [inWorker, setInWorker] = useState<boolean | null>(null);

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
  }, []);
  useEffect(
    () => () => {
      stop();
      pending.current = null;
    },
    [stop],
  );

  const spawn = useCallback((): Worker | null => {
    if (worker.current) return worker.current;
    if (typeof Worker === "undefined") return null;
    try {
      const w = new Worker(new URL("../lib/simulation/achieved.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (ev: MessageEvent<{ id: number; type: string; result?: AchievedJobResult; message?: string; done?: number; total?: number }>) => {
        const m = ev.data;
        const p = pending.current;
        if (!p || p.id !== m.id) return;
        if (m.type === "progress") {
          setProgress({ done: m.done!, total: m.total! });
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
        stop();
        p?.reject(new Error(ev.message || "worker error"));
      };
      worker.current = w;
      return w;
    } catch {
      return null;
    }
  }, [stop]);

  // cancelling terminates the worker (a running simulation cannot be interrupted any other way); the next job starts a fresh one
  const cancel = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    stop();
    setBusy(null);
    setProgress(null);
    p.reject(new Error(ACHIEVED_CANCELLED));
  }, [stop]);

  const run = useCallback(
    (job: AchievedJob): Promise<AchievedJobResult> => {
      // a job still running is abandoned: its worker is terminated and the next job starts a fresh one
      if (pending.current) {
        pending.current = null;
        stop();
      }
      const id = nextId.current++;
      setBusy(job.kind);
      setProgress(null);
      return new Promise((resolve, reject) => {
        pending.current = { id, resolve, reject };
        const w = spawn();
        setInWorker(!!w);
        if (w) {
          w.postMessage({ id, job });
          return;
        }
        setTimeout(() => {
          if (pending.current?.id !== id) return;
          pending.current = null;
          setBusy(null);
          try {
            resolve(runAchievedJob(job));
          } catch (e) {
            reject(e instanceof Error ? e : new Error(String(e)));
          }
        }, 30);
      });
    },
    [spawn, stop],
  );

  return { run, cancel, busy, progress, inWorker };
}
