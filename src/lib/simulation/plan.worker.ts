/// <reference lib="webworker" />
import { runPlanJob, type PlanJob } from "./planJobs";

self.onmessage = (ev: MessageEvent<{ id: number; job: PlanJob }>) => {
  const { id, job } = ev.data;
  try {
    let last = 0;
    const result = runPlanJob(job, (done, total, search) => {
      const t = Date.now();
      if (t - last > 100 || done === total) {
        last = t;
        self.postMessage({ id, type: "progress", done, total, search });
      }
    });
    self.postMessage({ id, type: "result", result });
  } catch (e) {
    self.postMessage({ id, type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};
