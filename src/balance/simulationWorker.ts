/// <reference lib="webworker" />
import { runSingleMatch } from './matchRunner';
import { MatchJob, SingleMatchTelemetry, WorkerInMessage, WorkerOutMessage } from './types';

declare const self: DedicatedWorkerGlobalScope;

let activeRunId: string | null = null;
let cancelRequested = false;

function postMsg(msg: WorkerOutMessage): void {
  self.postMessage(msg);
}

function runJobsChunked(runId: string, jobs: MatchJob[], batchSize: number): void {
  const startTime = performance.now();
  let cursor = 0;

  const step = () => {
    if (activeRunId !== runId) return;
    if (cancelRequested) {
      activeRunId = null;
      postMsg({
        type: 'done',
        runId,
        cancelled: true,
        durationMs: performance.now() - startTime,
      });
      return;
    }

    const sliceStart = performance.now();
    const batch: SingleMatchTelemetry[] = [];

    try {
      while (cursor < jobs.length) {
        batch.push(runSingleMatch(jobs[cursor]));
        cursor += 1;
        if (batch.length >= batchSize || performance.now() - sliceStart >= 45) {
          break;
        }
      }
    } catch (err) {
      activeRunId = null;
      postMsg({
        type: 'fatal',
        runId,
        error: err instanceof Error ? err.message : String(err),
      });
      return;
    }

    if (batch.length > 0) {
      postMsg({ type: 'batch', runId, results: batch });
    }

    if (cursor >= jobs.length) {
      activeRunId = null;
      postMsg({
        type: 'done',
        runId,
        cancelled: false,
        durationMs: performance.now() - startTime,
      });
      return;
    }

    // Yield back to event loop so cancel messages are processed promptly
    setTimeout(step, 0);
  };

  setTimeout(step, 0);
}

self.addEventListener('message', (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'cancel') {
    if (activeRunId === msg.runId) {
      cancelRequested = true;
    }
    return;
  }

  if (msg.type === 'start') {
    activeRunId = msg.runId;
    cancelRequested = false;
    runJobsChunked(msg.runId, msg.jobs, Math.max(1, msg.batchSize ?? 4));
  }
});
