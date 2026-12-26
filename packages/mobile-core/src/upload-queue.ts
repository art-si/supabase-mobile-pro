import { createUploadCancellation, type UploadSignal } from "./upload-progress.ts";

/** Bounded, deduplicated work queue. Clearing aborts active work and discards waiting work. */
export function createUploadQueue<T extends { key: string }>(
  run: (item: T, signal: UploadSignal) => Promise<void>,
  concurrency = 3,
) {
  if (!Number.isSafeInteger(concurrency) || concurrency <= 0) {
    throw new RangeError("Upload concurrency must be a positive integer");
  }
  type Job = { item: T; controller: ReturnType<typeof createUploadCancellation> };
  const jobs = new Map<string, Job>();
  const waiting: Job[] = [];
  let active = 0,
    paused = false;
  function drain() {
    while (!paused && active < concurrency && waiting.length) {
      const job = waiting.shift()!;
      if (job.controller.signal.aborted) continue;
      active++;
      void Promise.resolve()
        .then(() => {
          if (!job.controller.signal.aborted) return run(job.item, job.controller.signal);
        })
        .catch(() => {
          // Uploaders own per-item recovery. Never expose raw provider diagnostics.
          if (!job.controller.signal.aborted) console.warn("上传任务异常结束");
        })
        .finally(() => {
          active--;
          if (jobs.get(job.item.key) === job) jobs.delete(job.item.key);
          drain();
        });
    }
  }
  return {
    enqueue(item: T) {
      if (jobs.has(item.key)) return;
      const job = { item, controller: createUploadCancellation() };
      jobs.set(item.key, job);
      waiting.push(job);
      drain();
    },
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
      drain();
    },
    clear() {
      const canceled = [...jobs.values()];
      jobs.clear();
      waiting.length = 0;
      paused = false;
      for (const job of canceled) job.controller.abort();
      return canceled.map(job => job.item);
    },
    remove(key: string) {
      const job = jobs.get(key);
      if (job) {
        jobs.delete(key);
        const index = waiting.indexOf(job);
        if (index >= 0) waiting.splice(index, 1);
        job.controller.abort();
      }
    },
  };
}
