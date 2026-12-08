import { BalanceAggregator } from './aggregator';
import { runSingleMatch } from './matchRunner';
import { buildSimulationPlan } from './planBuilder';
import {
  BalanceLabReport,
  MatchJob,
  SimulationConfig,
  SimulationProgress,
  SingleMatchTelemetry,
  WorkerInMessage,
  WorkerOutMessage,
} from './types';

export interface RunSimulationCallbacks {
  onProgress: (progress: SimulationProgress) => void;
  onComplete: (report: BalanceLabReport) => void;
  onError: (message: string, partialReport: BalanceLabReport | null) => void;
}

export interface SimulationHandle {
  runId: string;
  cancel: () => void;
  dispose: () => void;
}

function makeProgress(
  agg: BalanceAggregator,
  planned: number,
  startMs: number,
  running: boolean,
  cancelled: boolean
): SimulationProgress {
  const elapsedMs = Math.max(0, performance.now() - startMs);
  const processed = agg.executed;
  const percent = planned > 0 ? Math.min(100, (processed / planned) * 100) : 100;
  let etaMs: number | null = null;
  if (running && processed >= 2 && processed < planned) {
    const msPerMatch = elapsedMs / processed;
    etaMs = Math.round(msPerMatch * (planned - processed));
  }
  return {
    running,
    cancelled,
    planned,
    completed: agg.completed,
    incomplete:
      agg.incompleteByTurnLimit + agg.incompleteByActionLimit + agg.incompleteByNoAction,
    errors: agg.invalidActionErrors + agg.exceptionErrors,
    processed,
    percent,
    elapsedMs,
    etaMs,
  };
}

/**
 * Starts a local simulation in a dedicated Web Worker (with cooperative chunked fallback
 * when Worker is unavailable, e.g., Node/headless unit tests).
 */
export function startLocalSimulation(
  config: SimulationConfig,
  callbacks: RunSimulationCallbacks
): SimulationHandle {
  const runId = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const jobs = buildSimulationPlan(config);
  const agg = new BalanceAggregator();
  const startMs = performance.now();

  let worker: Worker | null = null;
  let finished = false;
  let cancelFlag = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  callbacks.onProgress(makeProgress(agg, jobs.length, startMs, true, false));

  if (jobs.length === 0) {
    finished = true;
    const report = agg.finalizeReport({ config, jobs, cancelled: false, durationMs: 0 });
    callbacks.onProgress(makeProgress(agg, 0, startMs, false, false));
    callbacks.onComplete(report);
    return { runId, cancel: () => {}, dispose: () => {} };
  }

  const finishWith = (cancelled: boolean, durationMs: number) => {
    if (finished) return;
    finished = true;
    if (worker) {
      worker.terminate();
      worker = null;
    }
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    const report = agg.finalizeReport({ config, jobs, cancelled, durationMs });
    callbacks.onProgress(makeProgress(agg, jobs.length, startMs, false, cancelled));
    callbacks.onComplete(report);
  };

  const runChunkedFallback = () => {
    let cursor = 0;
    const step = () => {
      if (finished) return;
      if (cancelFlag) {
        finishWith(true, performance.now() - startMs);
        return;
      }
      const sliceStart = performance.now();
      const batch: SingleMatchTelemetry[] = [];
      try {
        while (cursor < jobs.length) {
          batch.push(runSingleMatch(jobs[cursor++]));
          if (batch.length >= 2 || performance.now() - sliceStart >= 24) break;
        }
      } catch (err) {
        finished = true;
        const partial =
          agg.executed > 0
            ? agg.finalizeReport({
                config,
                jobs,
                cancelled: true,
                durationMs: performance.now() - startMs,
              })
            : null;
        callbacks.onError(err instanceof Error ? err.message : String(err), partial);
        return;
      }
      if (batch.length > 0) {
        agg.addBatch(batch);
        callbacks.onProgress(makeProgress(agg, jobs.length, startMs, true, cancelFlag));
      }
      if (cursor >= jobs.length) {
        finishWith(false, performance.now() - startMs);
      } else {
        fallbackTimer = setTimeout(step, 0);
      }
    };
    fallbackTimer = setTimeout(step, 0);
  };

  const canUseWorker = typeof Worker !== 'undefined';
  if (canUseWorker) {
    try {
      worker = new Worker(new URL('./simulationWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.addEventListener('message', (ev: MessageEvent<WorkerOutMessage>) => {
        const msg = ev.data;
        if (!msg || msg.runId !== runId || finished) return;
        if (msg.type === 'batch') {
          agg.addBatch(msg.results);
          callbacks.onProgress(makeProgress(agg, jobs.length, startMs, true, cancelFlag));
        } else if (msg.type === 'done') {
          finishWith(msg.cancelled || cancelFlag, msg.durationMs);
        } else if (msg.type === 'fatal') {
          finished = true;
          worker?.terminate();
          worker = null;
          const partial =
            agg.executed > 0
              ? agg.finalizeReport({
                  config,
                  jobs,
                  cancelled: true,
                  durationMs: performance.now() - startMs,
                })
              : null;
          callbacks.onProgress(makeProgress(agg, jobs.length, startMs, false, true));
          callbacks.onError(msg.error, partial);
        }
      });
      worker.addEventListener('error', (err) => {
        if (finished) return;
        // Fallback to chunked main-thread execution if Worker failed to start before processing anything
        if (agg.executed === 0) {
          worker?.terminate();
          worker = null;
          runChunkedFallback();
          return;
        }
        finished = true;
        worker?.terminate();
        worker = null;
        const partial = agg.finalizeReport({
          config,
          jobs,
          cancelled: true,
          durationMs: performance.now() - startMs,
        });
        callbacks.onProgress(makeProgress(agg, jobs.length, startMs, false, true));
        callbacks.onError(err.message || 'Erro no Web Worker local.', partial);
      });

      const startMsg: WorkerInMessage = {
        type: 'start',
        runId,
        jobs,
        batchSize: jobs.length > 200 ? 6 : 3,
      };
      worker.postMessage(startMsg);
    } catch {
      worker = null;
      runChunkedFallback();
    }
  } else {
    runChunkedFallback();
  }

  return {
    runId,
    cancel: () => {
      if (finished) return;
      cancelFlag = true;
      if (worker) {
        const msg: WorkerInMessage = { type: 'cancel', runId };
        worker.postMessage(msg);
      }
      callbacks.onProgress(makeProgress(agg, jobs.length, startMs, true, true));
    },
    dispose: () => {
      cancelFlag = true;
      finished = true;
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    },
  };
}

/**
 * Synchronous helper for deterministic Node.js unit tests (and optional partial cancellation testing).
 */
export function runSimulationSync(
  config: SimulationConfig,
  options?: { stopAfterJobs?: number }
): { report: BalanceLabReport; jobs: MatchJob[] } {
  const start = performance.now();
  const jobs = buildSimulationPlan(config);
  const agg = new BalanceAggregator();
  const limit =
    options?.stopAfterJobs !== undefined
      ? Math.max(0, Math.min(jobs.length, options.stopAfterJobs))
      : jobs.length;

  for (let i = 0; i < limit; i++) {
    agg.addBatch([runSingleMatch(jobs[i])]);
  }
  const cancelled = limit < jobs.length;
  const report = agg.finalizeReport({
    config,
    jobs,
    cancelled,
    durationMs: performance.now() - start,
  });
  return { report, jobs };
}
