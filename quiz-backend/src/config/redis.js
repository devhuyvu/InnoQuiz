import { createClient } from "redis";

const commandTimeoutMs = 150;
const cooldownMs = 5000;

export function createRedisConnection(url) {
  const parsed = new URL(url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "rediss:" && !(local && parsed.protocol === "redis:")) {
    throw new Error("Redis requires TLS outside loopback");
  }
  let client;
  let connecting;
  let retryAt = 0;

  async function command(run) {
    if (Date.now() < retryAt) throw new Error("Redis is cooling down");
    let timer;
    let active;
    try {
      active = client ??= createClient({
        url,
        disableOfflineQueue: true,
        socket: { connectTimeout: commandTimeoutMs, reconnectStrategy: false },
      }).on("error", () => { retryAt = Date.now() + cooldownMs; });

      const operation = (async () => {
        if (!active.isReady) {
          connecting ??= active.connect().finally(() => { connecting = undefined; });
          await connecting;
        }
        return run(active);
      })();
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Redis command timed out")), commandTimeoutMs);
      });
      return await Promise.race([operation, timeout]);
    } catch (error) {
      retryAt = Date.now() + cooldownMs;
      if (client === active) {
        if (client?.isOpen) client.destroy();
        client = undefined;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    get: (key) => command((active) => active.get(key)),
    set: (key, value, options) => command((active) => active.set(key, value, options)),
    release: (key, token) => command((active) => active.eval(
      'if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) end return 0',
      { keys: [key], arguments: [token] },
    )),
    close() {
      if (client?.isOpen) client.destroy();
      client = undefined;
    },
  };
}
