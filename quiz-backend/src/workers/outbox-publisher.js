import { setTimeout as delay } from "node:timers/promises";
import { databaseSchema, disconnectDatabase, prisma } from "../config/DB.js";
import { attemptKafkaConfig } from "../config/kafka.js";
import { ATTEMPT_COMPLETED } from "../domain/attempt-events.js";
import { publishAttemptBatch } from "./outbox.js";

async function run() {
  if (process.env.OUTBOX_PUBLISHER_ENABLED !== "true") {
    console.info(JSON.stringify({ event: "quiz_outbox_publisher_disabled" }));
    return;
  }
  const { kafka, topic } = attemptKafkaConfig();
  const producer = kafka.producer({
    allowAutoTopicCreation: false,
    idempotent: true,
    maxInFlightRequests: 1,
    retry: { retries: 3, maxRetryTime: 3000 },
  });
  const stop = new AbortController();
  process.once("SIGINT", () => stop.abort());
  process.once("SIGTERM", () => stop.abort());
  let connected = false;
  let nextStatus = 0;
  try {
    while (!stop.signal.aborted) {
      try {
        if (!connected) {
          await producer.connect();
          connected = true;
        }
        const result = await publishAttemptBatch({ db: prisma, schema: databaseSchema, producer, topic });
        if (result.claimed) console.info(JSON.stringify({ event: "quiz_outbox_batch", ...result }));
        if (Date.now() >= nextStatus) {
          const oldest = await prisma.outboxEvent.findFirst({
            where: { eventType: ATTEMPT_COMPLETED, publishedAt: null },
            orderBy: { occurredAt: "asc" }, select: { occurredAt: true },
          });
          console.info(JSON.stringify({
            event: "quiz_outbox_status",
            oldestPendingMs: oldest ? Math.max(0, Date.now() - oldest.occurredAt.getTime()) : 0,
          }));
          nextStatus = Date.now() + 60_000;
        }
        if (result.claimed < 50 || result.published === 0) await delay(1000, null, { signal: stop.signal });
      } catch (error) {
        if (stop.signal.aborted) break;
        console.warn(JSON.stringify({ event: "quiz_outbox_retry", cause: error.name }));
        await delay(3000, null, { signal: stop.signal }).catch((waitError) => {
          if (waitError.name !== "AbortError") throw waitError;
        });
      }
    }
  } finally {
    await producer.disconnect();
  }
}

try {
  await run();
} catch (error) {
  console.error(JSON.stringify({ event: "quiz_outbox_start_failed", cause: error.name }));
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
