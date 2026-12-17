"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { runJob, type MetaJob, type MetaJobResult } from "@/lib/simulation/metaJobs";

type Pending = { resolve: (r: MetaJobResult) => void; reject: (e: Error) => void };

/**
 * Run meta-reasoning batches and sweeps in a Web Worker, with progress and cancellation.
 * Falls back to the main thread where workers are unavailable. A new job cancels any job still running.
 */
export function useMetaJobs() {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, Pending>());
  const nextId = useRef(1);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [running, setRunning] = useState<MetaJob["kind"] | null>(null);

  const spawn = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    if (typeof Worker === "undefined") return;
    try {
      const w = new Worker(new URL("../lib/simulation/meta.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (ev: MessageEvent<{ id: number; type: string; done?: number; total?: number; result?: MetaJobResult; message?: string }>) => {
        const m = ev.data;
        const p = pending.current.get(m.id);
        if (!p) return;
        if (m.type === "progress") setProgress({ done: m.done!, total: m.total! });
        else {
          pending.current.delete(m.id);
          setProgress(null);
          setRunning(null);
          if (m.type === "result") p.resolve(m.result!);
          else p.reject(new Error(m.message));
        }
      };
      worker.current = w;
    } catch {
      worker.current = null;
    }
  }, []);

  useEffect(() => {
    spawn();
    const map = pending.current;
    return () => {
      worker.current?.terminate();
      map.clear();
    };
  }, [spawn]);

  const cancel = useCallback(() => {
    for (const p of pending.current.values()) p.reject(new Error("cancelled"));
    pending.current.clear();
    setProgress(null);
    setRunning(null);
    spawn();
  }, [spawn]);

  const run = useCallback(
    (job: MetaJob): Promise<MetaJobResult> => {
      if (pending.current.size) cancel();
      if (!worker.current) {
        // main-thread fallback
        return Promise.resolve(runJob(job));
      }
      const id = nextId.current++;
      setProgress({ done: 0, total: 1 });
      setRunning(job.kind);
      return new Promise((resolve, reject) => {
        pending.current.set(id, { resolve, reject });
        worker.current!.postMessage({ id, job });
      });
    },
    [cancel],
  );

  return { run, cancel, progress, running, busy: progress !== null };
}
