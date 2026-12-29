import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

const requests = new AsyncLocalStorage();

export function traceCatalogRequests(req, res, next) {
  const sample = Number(process.env.CATALOG_TRACE_SAMPLE || 0);
  if (!(sample > 0) || req.method !== "GET" || !/^\/(?:api\/)?v1\/quizzes\/?$/i.test(req.path) ||
      Math.random() >= Math.min(sample, 1)) return next();

  const start = performance.now();
  const trace = {
    event: "quiz_catalog_request",
    requestId: randomUUID(),
    region: process.env.VERCEL_REGION ?? "local",
    instanceAgeMs: Math.round(process.uptime() * 1000),
    poolAcquires: 0,
    poolAcquireMs: 0,
    poolMaxAcquireMs: 0,
    poolPeakWaiting: 0,
    phases: {},
  };
  res.once("finish", () => {
    console.info(JSON.stringify({
      ...trace, httpStatus: res.statusCode, requestMs: Math.round(performance.now() - start),
    }));
  });
  requests.run(trace, next);
}

export async function timeCatalogStep(step, run) {
  const trace = requests.getStore();
  if (!trace) return run();
  const start = performance.now();
  try {
    return await run();
  } finally {
    trace.phases[step] = Math.round(performance.now() - start);
  }
}

export function noteCatalogCache(result) {
  const trace = requests.getStore();
  if (trace) trace.cache = result;
}

export function observePoolAcquire(waitingCount) {
  const trace = requests.getStore();
  if (!trace) return undefined;
  const start = performance.now();
  trace.poolPeakWaiting = Math.max(trace.poolPeakWaiting, waitingCount);
  return () => {
    const duration = Math.round(performance.now() - start);
    trace.poolAcquires++;
    trace.poolAcquireMs += duration;
    trace.poolMaxAcquireMs = Math.max(trace.poolMaxAcquireMs, duration);
  };
}
