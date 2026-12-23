import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import pg from "pg";
import bcrypt from "bcrypt";
import "dotenv/config";

// Real HTTP routes and PostgreSQL, isolated from all configured application data.
const schema = `web_test_${randomUUID().replaceAll("-", "")}`;
const port = Number(process.env.E2E_PORT || 3220);
assert.match(schema, /^web_test_[a-f0-9]{32}$/);
process.env.DATABASE_SCHEMA = schema;
process.env.BUILD_MODE = "development";
process.env.VERCEL = "1"; // Import the actual app without its default listener.
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
await admin.connect();
let db, server;
const checks = [];
try {
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const sql = execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "diff",
      "--from-empty",
      "--to-schema",
      "src/prisma",
      "--script",
    ],
    { encoding: "utf8" },
  );
  await admin
    .query(
      `BEGIN; SET LOCAL search_path TO "${schema}"; ${sql.replaceAll('"public"', `"${schema}"`)} COMMIT;`,
    )
    .catch(async (error) => {
      await admin.query("ROLLBACK");
      throw error;
    });
  ({ prisma: db } = await import("../src/config/DB.js"));
  const { mailService } = await import("../src/services/mail.service.js");
  const deliveries = [];
  mailService.isConfigured = () => true;
  mailService.sendPasswordResetEmail = async (message) => {
    deliveries.push(message);
  };
  mailService.sendVerificationEmail = async (message) => {
    deliveries.push(message);
  };
  const { default: app } = await import("../src/server.js");
  server = await new Promise((resolve, reject) => {
    const instance = app.listen(port, "127.0.0.1", () => resolve(instance));
    instance.once("error", reject);
  });
  const password = "QuizTest2026!";
  const users = {};
  for (const role of ["ADMIN", "TEACHER", "STUDENT"])
    users[role] = await db.user.create({
      data: {
        email: `${role.toLowerCase()}@web.test.invalid`,
        name: `E2E ${role}`,
        role,
        emailVerified: true,
        password: await bcrypt.hash(password, 10),
      },
    });
  const category = await db.category.create({ data: { name: "Tiếng Anh", slug: "tieng-anh" } });
  const quiz = await db.quiz.create({
    data: {
      title: "E2E English practice",
      categoryId: category.id,
      status: "PUBLISHED",
      authorId: users.TEACHER.id,
      questions: {
        create: [0, 1].map((order) => ({
          content: `Choose correct ${order + 1}`,
          order,
          answers: {
            create: [
              { content: "Correct answer", isCorrect: true, order: 0 },
              { content: "Wrong answer", isCorrect: false, order: 1 },
            ],
          },
        })),
      },
    },
    include: { questions: { include: { answers: true } } },
  });
  const tokens = {};
  async function request(
    path,
    { role, method = "GET", body, status = 200 } = {},
  ) {
    const response = await fetch(`http://127.0.0.1:${port}/v1${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(role ? { Authorization: `Bearer ${tokens[role]}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(
      response.status,
      status,
      `${method} ${path}: ${JSON.stringify(result)}`,
    );
    return result.data ?? result;
  }
  async function check(name, action) {
    await action();
    checks.push(name);
    console.log(`PASS ${name}`);
  }
  for (const role of Object.keys(users)) {
    const result = await request("/auth/login", {
      method: "POST",
      body: { email: users[role].email, password },
    });
    tokens[role] = result.userInfo.accessToken;
  }
  await check("room dropdowns include managed quizzes and existing academic classes", async () => {
    const major = await db.major.create({data:{code:"E2E-CS",name:"Computer Science"}});
    const academic = await db.academicClass.create({data:{code:"E2E-K30",name:"Lớp K30 CNTT",majorId:major.id}});
    const empty = await db.quiz.create({data:{title:"Empty draft",authorId:users.ADMIN.id}});
    const choices = await request('/activities/quiz-options',{role:'ADMIN'});
    assert.ok(choices.some(item=>item.id===quiz.id), 'admin sees teacher source');
    assert.ok(!choices.some(item=>item.id===empty.id), 'empty quizzes cannot be selected');
    await request('/activities/quiz-options',{role:'STUDENT',status:403});
    const classChoices = await request('/activities/class-options',{role:'ADMIN'});
    assert.ok(classChoices.some(item=>item.kind==='ACADEMIC'&&item.id===academic.id));
    await request('/activities/class-options',{role:'STUDENT',status:403});
    const room = await request('/activities',{role:'ADMIN',method:'POST',body:{title:'Academic class room',quizId:quiz.id,academicClassId:academic.id,mode:'MOCK_EXAM',duration:600,maxAttempts:2}});
    await request(`/activities/${room.id}/start`,{role:'STUDENT',method:'POST',body:{},status:403});
    let visible = await request('/activities',{role:'STUDENT'});
    assert.ok(!visible.items.some(item=>item.id===room.id));
    await db.user.update({where:{id:users.STUDENT.id},data:{classId:academic.id,majorId:major.id}});
    visible = await request('/activities',{role:'STUDENT'});
    assert.ok(visible.items.some(item=>item.id===room.id));
    const started = await request(`/activities/${room.id}/start`,{role:'STUDENT',method:'POST',body:{}});
    assert.ok(started.sessionId);
    await db.user.update({where:{id:users.STUDENT.id},data:{classId:null,majorId:null}});
    await request('/attempts/start',{role:'STUDENT',method:'POST',body:{activityId:room.id},status:403});
  });
  await check("category search respects major scope and pagination", async () => {
    await db.quiz.create({
      data: { authorId: users.ADMIN.id, categoryId: category.id, title: "Closed", status: "PUBLISHED", majorScope: "SPECIFIC_MAJORS" },
    });
    const path = "/quizzes?search=" + encodeURIComponent("Tiếng Anh") + "&limit=500";
    for (const role of [undefined, "STUDENT"]) {
      const result = await request(path, { role });
      assert.deepEqual(result.items.map(item => item.id), [quiz.id]);
      assert.equal(result.limit, 100);
    }
  });
  await check("login, current account and role separation", async () => {
    await request("/auth/me", { role: "STUDENT" });
    await request("/workspace/users", { role: "STUDENT", status: 403 });
    await request("/pets/me", { status: 401 });
    await request(`/users/profile/${users.STUDENT.id}`, { role: "STUDENT" });
    await request(`/users/profile/${users.STUDENT.id}`, { role: "ADMIN" });
    await request(`/users/profile/${users.STUDENT.id}`, { role: "TEACHER", status: 403 });
    await request(`/admin/students/${users.ADMIN.id}/status`, {
      role: "ADMIN", method: "PATCH", body: { status: "BLOCKED" }, status: 404,
    });
    assert.equal((await request("/teacher/students", { role: "TEACHER" })).total, 0);
  });
  await check("registration records each explicit choice and verifies the email", async () => {
    const major = await db.major.findUniqueOrThrow({ where: { code: "E2E-CS" } });
    const academic = await db.academicClass.findUniqueOrThrow({ where: { code: "E2E-K30" } });
    const form = {
      email: "new-student@web.test.invalid", password, fullName: "E2E New Student",
      studentCode: "2026000123", majorId: major.id, classId: academic.id,
    };
    await request("/auth/register", { method: "POST", body: form, status: 400 });
    assert.equal(await db.user.count({ where: { email: form.email } }), 0);
    const consent = { version: "2026-12-22", terms: true, account: true };
    await request("/auth/register", { method: "POST", body: { ...form, consent }, status: 201 });
    const user = await db.user.findUniqueOrThrow({
      where: { email: form.email },
      include: { securityEvents: { where: { eventType: "REGISTER" } } },
    });
    assert.equal(user.emailVerified, false);
    assert.deepEqual(user.securityEvents.map(event => event.details), [{ purpose: "STUDENT_ACCOUNT", consent }]);
    const otp = deliveries.find(message => message.to === form.email)?.otp;
    assert.ok(otp);
    await request("/auth/verify-email", { method: "POST", body: { email: form.email, otp } });
    assert.ok((await request("/auth/login", { method: "POST", body: { email: form.email, password } })).userInfo.accessToken);
  });
  await check(
    "favorites persist and repeated saves remain unique",
    async () => {
      for (let i = 0; i < 2; i++)
        await request(`/community/favorites/${quiz.id}`, {
          role: "STUDENT",
          method: "PUT",
        });
      const list = await request("/community/favorites", { role: "STUDENT" });
      assert.equal(list.total, 1);
    },
  );
  await check("feature requests and concurrent votes", async () => {
    const feature = await request("/community/features", {
      role: "STUDENT",
      method: "POST",
      body: {
        title: "Improve study sessions",
        description: "A real suggestion from the isolated test.",
      },
    });
    await Promise.all(
      [1, 2].map(() =>
        request(`/community/features/${feature.id}/vote`, {
          role: "STUDENT",
          method: "PUT",
        }),
      ),
    );
    assert.equal(await db.featureVote.count(), 1);
    await request(`/community/features/${feature.id}/status`, {
      role: "STUDENT",
      method: "PATCH",
      body: { status: "PLANNED" },
      status: 403,
    });
  });
  await check("contact reaches administrator inbox", async () => {
    await request("/community/contact", {
      method: "POST",
      body: {
        fullName: "E2E learner",
        phone: "0900000000",
        course: "Support",
        note: "Isolated test message",
      },
    });
    const inbox = await request("/community/support", { role: "ADMIN" });
    assert.equal(inbox.total, 1);
    await request("/community/support", { role: "TEACHER", status: 403 });
  });
  let activity, attempt;
  await check("teaching classes, membership and room access", async () => {
    const cls = await request("/activities/classes", {
      role: "TEACHER",
      method: "POST",
      body: { name: "E2E English class" },
    });
    activity = await request("/activities", {
      role: "TEACHER",
      method: "POST",
      body: {
        title: "E2E timed room",
        quizId: quiz.id,
        classId: cls.id,
        mode: "MOCK_EXAM",
        duration: 600,
        maxAttempts: 1,
        showAnswers: false,
      },
    });
    await request(`/activities/${activity.id}/start`, {
      role: "STUDENT",
      method: "POST",
      body: {},
      status: 403,
    });
    await request("/activities/classes/join", {
      role: "STUDENT",
      method: "POST",
      body: { code: cls.code },
    });
    assert.ok((await request("/teacher/students", { role: "TEACHER" })).items.some(user => user.id === users.STUDENT.id));
    attempt = await request(`/activities/${activity.id}/start`, {
      role: "STUDENT",
      method: "POST",
      body: {},
    });
    assert.equal(attempt.activityId, activity.id);
    const rejoined=await request('/activities/join',{role:'STUDENT',method:'POST',body:{code:activity.code}});
    assert.equal(rejoined.attempts[0].id,attempt.sessionId,'QR/code re-entry resumes saved work');
    assert.ok(
      attempt.questions.every((q) =>
        q.answers.every((a) => a.isCorrect === undefined),
      ),
    );
  });
  await check(
    "answers, monitoring, maximum attempts and forced submission",
    async () => {
      const question = quiz.questions[0];
      await request(`/attempts/${attempt.sessionId}/answers`, {
        role: "STUDENT",
        method: "POST",
        body: {
          questionId: question.id,
          answerId: question.answers.find((a) => a.isCorrect).id,
        },
      });
      await request(`/activities/attempts/${attempt.sessionId}/violations`, {
        role: "STUDENT",
        method: "POST",
        body: { eventType: "TAB_HIDDEN" },
      });
      const monitor = await request(`/activities/${activity.id}/monitor`, {
        role: "TEACHER",
      });
      assert.equal(monitor.items[0]._count.answers, 1);
      await request(`/activities/${activity.id}/monitor`, {
        role: "STUDENT",
        status: 403,
      });
      await request(`/activities/${activity.id}/start`, {
        role: "STUDENT",
        method: "POST",
        body: {},
        status: 400,
      });
      await request(`/activities/attempts/${attempt.sessionId}/force-submit`, {
        role: "TEACHER",
        method: "POST",
        body: {},
      });
      const result = await request(`/attempts/${attempt.sessionId}/result`, {
        role: "STUDENT",
      });
      assert.equal(result.score, undefined);
      assert.equal(result.resultsReleased, false);
      assert.equal(result.answersReleased, false);
      assert.equal(result.questionResults.length, 0);
      const wrong = await request("/attempts/wrong-answers", {
        role: "STUDENT",
      });
      assert.equal(wrong.total, 0);
      const history=await request('/attempts/history',{role:'STUDENT'});
      assert.equal(history.items.find(item=>item.id===attempt.sessionId).score,undefined);
      assert.equal((await request('/attempts/progress',{role:'STUDENT'})).totalSessions,0);
      const rooms=await request('/activities',{role:'STUDENT'});
      assert.equal(rooms.items.find(item=>item.id===activity.id).attempts[0].score,undefined);
      await request(`/activities/${activity.id}/publication`,{role:'STUDENT',method:'PATCH',body:{published:true},status:403});
      await request(`/activities/${activity.id}/publication`,{role:'TEACHER',method:'PATCH',body:{published:true}});
      const released=await request(`/attempts/${attempt.sessionId}/result`,{role:'STUDENT'});
      assert.equal(released.score,50);assert.equal(released.resultsReleased,true);
      await request(`/activities/${activity.id}/publication`,{role:'TEACHER',method:'PATCH',body:{published:false}});
      assert.equal((await request(`/attempts/${attempt.sessionId}/result`,{role:'STUDENT'})).score,undefined);
    },
  );
  await check(
    "practice awards XP once and history/progress persist",
    async () => {
      const practice = await request("/attempts/start", {
        role: "STUDENT",
        method: "POST",
        status: 201,
        body: { quizId: quiz.id, mode: "PRACTICE" },
      });
      const question = quiz.questions[0],
        body = {
          questionId: question.id,
          answerId: question.answers.find((a) => a.isCorrect).id,
        };
      const first = await request(`/attempts/${practice.sessionId}/answers`, {
        role: "STUDENT",
        method: "POST",
        body,
      });
      const second = await request(`/attempts/${practice.sessionId}/answers`, {
        role: "STUDENT",
        method: "POST",
        body,
      });
      assert.equal(first.petXpEarned, 10);
      assert.equal(second.petXpEarned, 0);
      await request(`/attempts/${practice.sessionId}/submit`, {
        role: "STUDENT",
        method: "POST",
        body: {},
      });
      await request("/attempts/history", { role: "STUDENT" });
      await request("/attempts/progress", { role: "STUDENT" });
      await request("/pets/leaderboard", { role: "STUDENT" });
    },
  );
  await check("staff management and live reports", async () => {
    for (const path of [
      "faculties",
      "users",
      "questions",
      "practice-bank",
      "subjects",
      "submissions",
      "analytics",
    ])
      await request(`/workspace/${path}`, { role: "ADMIN" });
    const faculty = await request("/workspace/faculties", {
      role: "ADMIN",
      method: "POST",
      body: { name: "E2E faculty", code: "E2E" },
    });
    await request(`/workspace/faculties/${faculty.id}`, {
      role: "ADMIN",
      method: "DELETE",
    });
    await request(`/workspace/users/${users.ADMIN.id}`, {
      role: "ADMIN",
      method: "PATCH",
      body: { role: "STUDENT" },
      status: 400,
    });
  });
  await check("used quiz definitions preserve historical results", async () => {
    const before = await db.quiz.findUnique({ where: { id: quiz.id } });
    await request(`/quizzes/${quiz.id}`, {
      role: "TEACHER",
      method: "PUT",
      body: { title: "Changed historical title" },
      status: 409,
    });
    await request(`/questions/${quiz.questions[0].id}`, {
      role: "TEACHER",
      method: "PUT",
      body: { content: "Changed historical question" },
      status: 409,
    });
    await request(`/questions/${quiz.questions[0].id}`, {
      role: "TEACHER",
      method: "DELETE",
      status: 409,
    });
    await request(`/quizzes/${quiz.id}`, {
      role: "TEACHER",
      method: "DELETE",
      status: 409,
    });
    const after = await db.quiz.findUnique({ where: { id: quiz.id } });
    assert.equal(after.title, before.title);
    assert.equal(after.updatedAt.toISOString(), before.updatedAt.toISOString());
  });
  await check(
    "recovery email, single-use code, revoked old session",
    async () => {
      await request("/auth/forgot-password", {
        method: "POST",
        body: { email: users.TEACHER.email },
      });
      assert.ok(deliveries.at(-1)?.token);
      await request("/auth/reset-password", {
        method: "POST",
        body: {
          email: users.TEACHER.email,
          token: deliveries.at(-1).token,
          password: "NewQuizTest2026!",
        },
      });
      await request("/auth/me", { role: "TEACHER", status: 401 });
      await request("/auth/reset-password", {
        method: "POST",
        body: {
          email: users.TEACHER.email,
          token: deliveries.at(-1).token,
          password: "NewQuizTest2026!",
        },
        status: 400,
      });
    },
  );
  console.log(
    `HTTP E2E: ${checks.length} groups passed; isolated schema ${schema}`,
  );
  if (process.argv.includes("--serve")) {
    await writeFile(
      process.env.E2E_READY_FILE || "../.agents/cache/web-e2e-ready.json",
      JSON.stringify({
        schema,
        port,
        quizId: quiz.id,
        studentEmail: users.STUDENT.email,
        password,
        adminEmail: users.ADMIN.email,
        teacherEmail: users.TEACHER.email,
        teacherPassword: "NewQuizTest2026!",
      }),
    );
    console.log(`READY for browser verification on isolated HTTP server ${port}`);
    await new Promise((resolve) => {
      process.once("SIGINT", resolve);
      process.once("SIGTERM", resolve);
      process.stdin.resume();
      process.stdin.once("data", resolve);
    });
  }
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) await db.$disconnect();
  await admin.query("SET search_path TO public");
  await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.end();
  // Application security timers are normally process-lifetime resources.
  setTimeout(() => process.exit(process.exitCode || 0), 100).unref();
}
