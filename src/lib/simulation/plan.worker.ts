/// <reference lib="webworker" />
import { runPlanJob, type PlanJob } from "./planJobs";

self.onmessage = (ev: MessageEvent<{ id: number; job: PlanJob }>) => {
  const { id, job } = ev.data;
  try {
    self.postMessage({ id, type: "result", result: runPlanJob(job) });
  } catch (e) {
    self.postMessage({ id, type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};
