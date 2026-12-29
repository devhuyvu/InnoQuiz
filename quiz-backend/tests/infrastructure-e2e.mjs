import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import bcrypt from "bcrypt";
import pg from "pg";
import { createClient } from "redis";

assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1", "Use a disposable local database.");
const nonce = randomUUID().replaceAll("-", "");
const schema = `infra_test_${nonce}`;
process.env.DATABASE_SCHEMA = schema;
process.env.BUILD_MODE = "development";
process.env.VERCEL = "1";
process.env.CATALOG_CACHE_ENABLED = "true";
process.env.CATALOG_TRACE_SAMPLE = "1";
process.env.REDIS_URL = "redis://127.0.0.1:56379";
process.env.REDIS_CACHE_NAMESPACE = `test-${nonce}`;
process.env.OUTBOX_ENABLED = "true";
process.env.KAFKA_BROKERS = "127.0.0.1:59092";
process.env.KAFKA_NAMESPACE = `test-${nonce}`;
process.env.KAFKA_TLS = "false";
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
const redis = createClient({ url: process.env.REDIS_URL }).on("error", () => {});
const traces = [];
const log = console.info;
let app, db, disconnectDatabase, kafkaAdmin, producer, consumer, publisher, topic, childOutput = "";
let schemaCreated = false;
const before = await mkdtemp(join(tmpdir(), "quiz-infra-baseline-"));

async function eventually(check) {
  for (let retry = 0; retry < 100; retry++) {
    if (await check()) return;
    if (consumer && consumer.exitCode !== null) throw new Error(`Consumer exited: ${childOutput}`);
    await delay(150);
  }
  throw new Error(`Timed out waiting for infrastructure state: ${childOutput}`);
}

let exitCode = 0;
try {
  await admin.connect();
  await redis.connect();
  await cp("src/prisma", before, {
    recursive: true,
    filter: (file) => !/(?:migrations|CatalogRevision\.prisma|OutboxEvent\.prisma)$/.test(file),
  });
  const baseline = execFileSync(process.execPath, [
    "node_modules/prisma/build/index.js", "migrate", "diff", "--from-empty", "--to-schema", before, "--script",
  ], { encoding: "utf8" });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  schemaCreated = true;
  await admin.query(`SET search_path TO "${schema}"`);
  await admin.query(baseline.replaceAll('"public"', `"${schema}"`));
  for (const migration of ["20261228110000_catalog_revision", "20261228111000_attempt_event_outbox"]) {
    await admin.query(await readFile(`src/prisma/migrations/${migration}/migration.sql`, "utf8"));
  }
  ({ prisma: db, disconnectDatabase } = await import("../src/config/DB.js"));
  const [{ default: expressApp }, { createCatalogCache }, { createRedisConnection }, { publishAttemptBatch }, { attemptKafkaConfig }] =
    await Promise.all([
      import("../src/server.js"), import("../src/services/cache/catalog-cache.js"),
      import("../src/config/redis.js"), import("../src/workers/outbox.js"), import("../src/config/kafka.js"),
    ]);
  const teacher = await db.user.create({ data: {
    email: "teacher@infra.test", password: "unused", role: "TEACHER", emailVerified: true,
  } });
  const password = "QuizInfraTest2026!";
  const student = await db.user.create({ data: {
    email: "student@infra.test", password: await bcrypt.hash(password, 10), role: "STUDENT", emailVerified: true,
  } });
  const category = await db.category.create({ data: { name: "Infrastructure", slug: "infrastructure" } });
  const quiz = await db.quiz.create({ data: {
    title: "Public practice quiz", status: "PUBLISHED", authorId: teacher.id, categoryId: category.id,
    questions: { create: [{ content: "Sample question", order: 1, answers: { create: [
      { content: "Correct", isCorrect: true, order: 1 }, { content: "Wrong", isCorrect: false, order: 2 },
    ] } }] },
  } });
  const privateQuiz = await db.quiz.create({ data: {
    title: "Owner-only practice", status: "PUBLISHED", majorScope: "SPECIFIC_MAJORS", authorId: student.id, categoryId: category.id,
  } });

  app = await new Promise((resolve, reject) => {
    const server = expressApp.listen(0, "127.0.0.1", () => resolve(server));
    server.once("error", reject);
  });
  console.info = (value, ...args) => {
    if (typeof value === "string" && value.includes('"event":"quiz_catalog_request"')) traces.push(JSON.parse(value));
    else log(value, ...args);
  };
  const request = async (route, { body, token, headers, expected = 200 } = {}) => {
    const start = performance.now();
    const response = await fetch(`http://127.0.0.1:${app.address().port}/v1${route}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const json = await response.json();
    assert.equal(response.status, expected, JSON.stringify(json));
    return { data: json.data ?? json, ms: performance.now() - start };
  };
  const login = await request("/auth/login", { body: { email: student.email, password } });
  const token = login.data.userInfo.accessToken;
  const ids = (page) => page.data.items.map(({ id }) => id);
  assert.deepEqual(ids(await request("/quizzes")), [quiz.id]);
  assert.deepEqual(ids(await request("/quizzes")), [quiz.id]);
  assert.equal(traces.at(-1).cache, "hit");
  assert.ok(ids(await request("/quizzes", { token })).includes(privateQuiz.id));
  assert.deepEqual(ids(await request("/quizzes", { headers: { Authorization: "Bearer invalid" } })), [quiz.id]);
  assert.equal(traces.at(-1).cache, undefined);

  await db.quiz.update({ where: { id: quiz.id }, data: { status: "ARCHIVED" } });
  assert.deepEqual(ids(await request("/quizzes")), []);
  await db.quiz.update({ where: { id: quiz.id }, data: { status: "PUBLISHED" } });

  await admin.query(`
    INSERT INTO "Quiz" (id,title,"authorId","categoryId",status,"createdAt","updatedAt")
      SELECT 'load-quiz-'||i,'Load test '||i,$1,$2,'PUBLISHED',now()-interval '1 day',now()
      FROM generate_series(1,2500) AS i
  `, [teacher.id, category.id]);
  await admin.query(`
    INSERT INTO "Question" (id,"quizId",content,"order","updatedAt")
      SELECT id||'-q-'||i,id,'Sample question '||i,i,now()
      FROM "Quiz" CROSS JOIN generate_series(1,30) AS i WHERE id LIKE 'load-quiz-%'
  `);
  await admin.query(`
    INSERT INTO "QuizAttempt" (id,"quizId","userId","totalQuestions","updatedAt")
      SELECT id||'-a-'||i,id,$1,30,now()
      FROM "Quiz" CROSS JOIN generate_series(1,50) AS i WHERE id LIKE 'load-quiz-%'
  `, [student.id]);
  await admin.query('ANALYZE "Quiz", "Question", "QuizAttempt"');

  const bypass = { Cookie: "cache-test=off" };
  const baselinePage = (await request("/quizzes", { headers: bypass })).data;
  for (const [phase, headers] of [["off", bypass], ["cold", {}], ["warm", {}]]) {
    const load = await Promise.all(Array.from({ length: 100 }, () => request("/quizzes", { headers })));
    assert.ok(load.every((page) => ids(page).includes(quiz.id) && !ids(page).includes(privateQuiz.id)));
    const sampled = traces.slice(-100);
    assert.equal(sampled.length, 100);
    assert.ok(sampled.every((entry) => entry.poolAcquires > 0 && Number.isFinite(entry.phases.securityCheckMs)));
    for (const { data } of load) assert.deepEqual(data, baselinePage);
    const cacheHits = sampled.filter((trace) => trace.cache === "hit").length;
    if (phase === "warm") assert.equal(cacheHits, 100);
    const p95 = (values) => Math.round(values.toSorted((a, b) => a - b)[94]);
    console.log(JSON.stringify({
      event: "catalog_burst_passed", phase, ok: load.length, p95Ms: p95(load.map(({ ms }) => ms)),
      poolAcquireP95Ms: p95(sampled.map((trace) => trace.poolMaxAcquireMs)),
      cacheHits, coalesced: sampled.filter((trace) => trace.cache === "coalesced").length,
    }));
  }

  const offlineRedis = createRedisConnection("redis://127.0.0.1:1");
  const offline = createCatalogCache({ redis: offlineRedis, namespace: "test-offline", readRevision: async () => "1" });
  assert.equal(await offline(async () => "database-result"), "database-result");
  offlineRedis.close();
  console.log("PASS Redis hits, auth isolation, publication invalidation, telemetry and Redis outage fallback");

  const attempt = await request("/attempts/start", { body: { quizId: quiz.id, mode: "PRACTICE" }, token, expected: 201 });
  const submit = () => request(`/attempts/${attempt.data.sessionId}/submit`, { body: {}, token });
  await Promise.all([submit(), submit()]);
  const persisted = await db.outboxEvent.findMany({ where: { aggregateId: attempt.data.sessionId } });
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0].publishedAt, null);

  const config = attemptKafkaConfig();
  topic = config.topic;
  kafkaAdmin = config.kafka.admin();
  await kafkaAdmin.connect();
  await kafkaAdmin.createTopics({ topics: [{ topic, numPartitions: 1, replicationFactor: 1 }] });
  producer = config.kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
  await producer.connect();
  consumer = spawn(process.execPath, ["src/workers/attempt-reports.js"], {
    env: { ...process.env, ATTEMPT_REPORTS_ENABLED: "true" }, stdio: ["pipe", "pipe", "pipe"],
  });
  consumer.stdout.on("data", (chunk) => { childOutput += chunk; });
  consumer.stderr.on("data", (chunk) => { childOutput += chunk; });
  await eventually(() => childOutput.includes("quiz_attempt_reports_started"));

  const resent = await publishAttemptBatch({ db, schema, topic, producer: {
    send: async (request) => {
      await producer.send(request);
      throw new Error("Simulated missing ACK after broker accepted the event");
    },
  } });
  assert.equal(resent.deferred, 1);
  await eventually(async () => (await db.attemptReportTotal.findUnique({ where: { quizId: quiz.id } }))?.completedCount === 1);
  await db.outboxEvent.update({ where: { id: persisted[0].id }, data: { availableAt: new Date(0) } });
  assert.equal((await publishAttemptBatch({ db, schema, topic, producer })).published, 1);

  await producer.send({ topic, messages: [{ key: attempt.data.sessionId, value: "invalid test event" }] });
  await eventually(async () => await db.consumerFailure.count() === 1);
  assert.equal((await db.attemptReportTotal.findUnique({ where: { quizId: quiz.id } })).completedCount, 1);
  assert.equal(await db.processedEvent.count(), 1);

  const second = await request("/attempts/start", { body: { quizId: quiz.id, mode: "PRACTICE" }, token, expected: 201 });
  await request(`/attempts/${second.data.sessionId}/submit`, { body: {}, token });
  publisher = spawn(process.execPath, ["src/workers/outbox-publisher.js"], {
    env: { ...process.env, OUTBOX_PUBLISHER_ENABLED: "true" }, stdio: ["ignore", "pipe", "pipe"],
  });
  publisher.stdout.on("data", (chunk) => { childOutput += chunk; });
  publisher.stderr.on("data", (chunk) => { childOutput += chunk; });
  await eventually(async () => (await db.attemptReportTotal.findUnique({ where: { quizId: quiz.id } }))?.completedCount === 2);
  await eventually(async () => await db.outboxEvent.count({ where: { publishedAt: null } }) === 0);
  console.log("PASS submission without Kafka, real Kafka retry, duplicate suppression, quarantine and publisher CLI");
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  console.info = log;
  for (const child of [consumer, publisher]) {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await exited;
    }
  }
  if (producer) await producer.disconnect();
  if (kafkaAdmin) await kafkaAdmin.disconnect();
  if (redis.isOpen) redis.destroy();
  if (app) await new Promise((resolve) => app.close(resolve));
  if (disconnectDatabase) await disconnectDatabase();
  if (schemaCreated) {
    await admin.query("ROLLBACK");
    await admin.query("SET search_path TO public");
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
  }
  await admin.end();
  await rm(before, { recursive: true, force: true });
  process.exit(exitCode);
}
