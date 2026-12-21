/// <reference lib="webworker" />
import { runAchievedJob, type AchievedJob } from "@/lib/statistics/achieved";

// achieved-power simulations for the notebook's calculator: a sign plan's curve or planned-power search can take several seconds
self.onmessage = (ev: MessageEvent<{ id: number; job: AchievedJob }>) => {
  const { id, job } = ev.data;
  try {
    const result = runAchievedJob(job, (done, total) => self.postMessage({ id, type: "progress", done, total }));
    self.postMessage({ id, type: "result", result });
  } catch (e) {
    self.postMessage({ id, type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};
