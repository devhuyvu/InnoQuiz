import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { noteCatalogCache, timeCatalogStep } from "../../utils/catalogTelemetry.js";

const defaultLimit = 10;

export function isPublicCatalogRequest(req) {
  const { page, limit, search, categoryId, majorId } = req.query;
  return !req.user && !req.jwtDecoded && !req.headers.authorization && !req.headers.cookie &&
    (page === undefined || page === "1") && (limit === undefined || limit === String(defaultLimit)) &&
    (search === undefined || typeof search === "string" && !search.trim()) &&
    categoryId === undefined && majorId === undefined;
}

function parsePublicPage(raw) {
  if (raw === null) return undefined;
  const page = JSON.parse(raw);
  if (page?.page !== 1 || page.limit !== defaultLimit || !Number.isInteger(page.total) ||
      !Number.isInteger(page.totalPages) || !Array.isArray(page.items) || page.items.length > defaultLimit ||
      !page.items.every((item) => item?.status === "PUBLISHED" && item.majorScope === "ALL_MAJORS" &&
        Number.isInteger(item._count?.questions) && Number.isInteger(item._count?.attempts))) {
    throw new Error("Invalid public catalog cache entry");
  }
  return page;
}

export function createCatalogCache({ redis, readRevision, namespace, ttlSeconds = 20 }) {
  const prefix = `quizhub:${namespace}:catalog:v1`;
  const pending = new Map();
  const observe = (result, data) => { noteCatalogCache(result); return data; };

  async function refresh(key, read) {
    const lock = `${key}:lock`;
    const token = randomUUID();
    let ownsLock;
    try {
      try {
        ownsLock = await redis.set(lock, token, { condition: "NX", expiration: { type: "PX", value: 3000 } });
        if (!ownsLock) await delay(75);
        const cached = parsePublicPage(await redis.get(key));
        if (cached) return { result: "hit", data: cached };
      } catch {
        return { result: "redis_fallback", data: await read() };
      }

      const data = await read();
      if (!ownsLock) return { result: "lock_fallback", data };
      try {
        const ttl = Math.max(5, ttlSeconds + Math.floor(Math.random() * 11) - 5);
        await redis.set(key, JSON.stringify(data), { expiration: { type: "EX", value: ttl } });
        return { result: "miss", data };
      } catch {
        return { result: "redis_fallback", data };
      }
    } finally {
      // If Redis is unavailable, the lock expires on its own.
      if (ownsLock) await timeCatalogStep("redisReleaseMs", () => redis.release(lock, token)).catch(() => null);
    }
  }

  return async function readCatalog(read) {
    let revision;
    try {
      revision = await timeCatalogStep("catalogRevisionMs", readRevision);
    } catch {
      return observe("revision_fallback", await read({ sharePending: false }));
    }
    if (!revision) return observe("revision_fallback", await read({ sharePending: false }));

    const key = `${prefix}:rev:${revision}:page:1:limit:${defaultLimit}`;
    let cached;
    try {
      cached = parsePublicPage(await timeCatalogStep("redisGetMs", () => redis.get(key)));
    } catch {
      return observe("redis_fallback", await read({ catalogRevision: revision }));
    }
    if (cached) return observe("hit", cached);
    let loading = pending.get(key);
    const joined = Boolean(loading);
    if (!loading) {
      if (pending.size >= 32) return observe("capacity_fallback", await read({ catalogRevision: revision }));
      loading = refresh(key, () => read({ catalogRevision: revision })).finally(() => pending.delete(key));
      pending.set(key, loading);
    }
    const { result, data } = await timeCatalogStep("catalogRefreshMs", () => loading);
    return observe(joined && result === "miss" ? "coalesced" : result, data);
  };
}
