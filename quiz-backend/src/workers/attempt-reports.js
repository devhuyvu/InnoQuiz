import { disconnectDatabase, prisma } from "../config/DB.js";
import { attemptKafkaConfig } from "../config/kafka.js";
import {
  ATTEMPT_REPORT_CONSUMER, decodeAttemptEvent, projectAttemptCompletion,
} from "../domain/attempt-events.js";

async function run() {
  if (process.env.ATTEMPT_REPORTS_ENABLED !== "true") {
    console.info(JSON.stringify({ event: "quiz_attempt_reports_disabled" }));
    return;
  }
  const { kafka, topic, groupId } = attemptKafkaConfig();
  const consumer = kafka.consumer({ groupId, allowAutoTopicCreation: false });
  const stop = new AbortController();
  process.once("SIGINT", () => stop.abort());
  process.once("SIGTERM", () => stop.abort());
  consumer.on(consumer.events.CRASH, ({ payload }) => {
    console.error(JSON.stringify({ event: "quiz_attempt_reports_crash", restart: payload.restart }));
    if (!payload.restart) {
      process.exitCode = 1;
      stop.abort();
    }
  });
  try {
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: true });
    await consumer.run({
      autoCommit: false,
      eachMessage: async ({ topic, partition, message }) => {
        let event;
        try {
          event = decodeAttemptEvent(message);
        } catch {
          const locator = { consumer: ATTEMPT_REPORT_CONSUMER, topic, partition, offset: message.offset };
          await prisma.consumerFailure.upsert({
            where: { consumer_topic_partition_offset: locator },
            create: { ...locator, reason: "INVALID_ATTEMPT_EVENT" },
            update: {},
          });
          console.warn(JSON.stringify({ event: "quiz_attempt_event_quarantined", topic, partition, offset: message.offset }));
        }
        if (event) await projectAttemptCompletion(prisma, event);
        await consumer.commitOffsets([{ topic, partition, offset: (BigInt(message.offset) + 1n).toString() }]);
      },
    });
    console.info(JSON.stringify({ event: "quiz_attempt_reports_started" }));
    if (!stop.signal.aborted) {
      await new Promise((resolve) => stop.signal.addEventListener("abort", resolve, { once: true }));
    }
  } finally {
    await consumer.disconnect();
  }
}

try {
  await run();
} catch (error) {
  console.error(JSON.stringify({ event: "quiz_attempt_reports_start_failed", cause: error.name }));
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
