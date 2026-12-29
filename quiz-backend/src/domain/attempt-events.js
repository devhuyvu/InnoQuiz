export const ATTEMPT_COMPLETED = "attempt.completed.v1";
export const ATTEMPT_REPORT_CONSUMER = "reports-v1";

export async function recordCompletedAttempt(tx, attempt, occurredAt) {
  if (process.env.OUTBOX_ENABLED !== "true") return;
  await tx.outboxEvent.createMany({
    data: [{
      eventType: ATTEMPT_COMPLETED,
      aggregateId: attempt.id,
      occurredAt,
      availableAt: occurredAt,
      payload: { quizId: attempt.quizId },
    }],
    skipDuplicates: true,
  });
}

export function decodeAttemptEvent(message) {
  const event = JSON.parse(message.value?.toString() ?? "null");
  const identifier = (value) => typeof value === "string" && /^[\w-]{1,128}$/.test(value);
  if (event?.type !== ATTEMPT_COMPLETED || event.version !== 1 || !identifier(event.eventId) ||
      !identifier(event.attemptId) || !identifier(event.quizId) || message.key?.toString() !== event.attemptId ||
      typeof event.occurredAt !== "string" || !Number.isFinite(Date.parse(event.occurredAt))) {
    throw new Error("Invalid attempt event");
  }
  return event;
}

export async function projectAttemptCompletion(db, event) {
  return db.$transaction(async (tx) => {
    const inserted = await tx.processedEvent.createMany({
      data: { consumer: ATTEMPT_REPORT_CONSUMER, eventId: event.eventId },
      skipDuplicates: true,
    });
    if (!inserted.count) return false;
    await tx.attemptReportTotal.upsert({
      where: { quizId: event.quizId },
      create: { quizId: event.quizId, completedCount: 1 },
      update: { completedCount: { increment: 1 } },
    });
    return true;
  });
}
