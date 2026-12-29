import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { ATTEMPT_COMPLETED } from "../domain/attempt-events.js";

export async function publishAttemptBatch({ db, schema, producer, topic }) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) throw new Error("Invalid database schema");
  const outbox = Prisma.raw(`"${schema}"."OutboxEvent"`);
  const token = randomUUID();
  const rows = await db.$queryRaw(Prisma.sql`
    UPDATE ${outbox} AS target
    SET "leaseToken" = ${token},
        "leaseUntil" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '60 seconds',
        "attempts" = "attempts" + 1
    WHERE id IN (
      SELECT id FROM ${outbox}
      WHERE "eventType" = ${ATTEMPT_COMPLETED}
        AND "publishedAt" IS NULL
        AND "availableAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
        AND ("leaseUntil" IS NULL OR "leaseUntil" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))
      ORDER BY "availableAt", "occurredAt", id
      LIMIT 50
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, "aggregateId", "aggregateVersion", "occurredAt", payload, attempts
  `);
  if (!rows.length) return { claimed: 0, published: 0 };

  const claim = { id: { in: rows.map((row) => row.id) }, leaseToken: token };
  try {
    await producer.send({
      topic,
      acks: -1,
      messages: rows.map((row) => ({
        key: row.aggregateId,
        value: JSON.stringify({
          eventId: row.id,
          type: ATTEMPT_COMPLETED,
          attemptId: row.aggregateId,
          quizId: row.payload.quizId,
          version: row.aggregateVersion,
          occurredAt: row.occurredAt,
        }),
      })),
    });
  } catch (error) {
    const attempts = Math.max(...rows.map((row) => row.attempts));
    const retryMs = Math.min(60_000, 1000 * 2 ** Math.min(attempts - 1, 6)) + Math.random() * 500;
    await db.outboxEvent.updateMany({
      where: claim,
      data: { availableAt: new Date(Date.now() + retryMs), leaseToken: null, leaseUntil: null },
    });
    return { claimed: rows.length, published: 0, deferred: rows.length, cause: error.name };
  }

  // A crash after the broker ACK can lead to a re-delivery with the same event ID.
  const { count } = await db.outboxEvent.updateMany({
    where: claim,
    data: { publishedAt: new Date(), leaseToken: null, leaseUntil: null },
  });
  return { claimed: rows.length, published: count };
}
