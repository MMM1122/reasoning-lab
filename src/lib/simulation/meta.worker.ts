/// <reference lib="webworker" />
import { runJob, type MetaJob } from "./metaJobs";

self.onmessage = (ev: MessageEvent<{ id: number; job: MetaJob }>) => {
  const { id, job } = ev.data;
  try {
    let last = 0;
    const result = runJob(job, (done, total) => {
      const now = Date.now();
      if (now - last > 80 || done === total) {
        last = now;
        self.postMessage({ id, type: "progress", done, total });
      }
    });
    self.postMessage({ id, type: "result", result });
  } catch (e) {
    self.postMessage({ id, type: "error", message: e instanceof Error ? e.message : String(e) });
  }
};
