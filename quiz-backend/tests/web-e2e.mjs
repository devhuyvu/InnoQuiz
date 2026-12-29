import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import pg from "pg";
import bcrypt from "bcrypt";
import sharp from "sharp";
import "dotenv/config";
import { configureSocialTest, verifyGoogleSignup, verifySocialHttp } from "./social-login-fixtures.mjs";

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
const useSocialFixtures = process.argv.includes("--social");
const restoreFetch = configureSocialTest(useSocialFixtures, process.env.E2E_WEB_URL || "http://127.0.0.1:5189");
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
          explanation: `Practice explanation ${order + 1}`,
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
        ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        // Keep the API runner's request budget separate from the browser on loopback.
        "X-Forwarded-For": "192.0.2.10",
        ...(role ? { Authorization: `Bearer ${tokens[role]}` } : {}),
      },
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    });
    const result = response.status === 204 ? {} : await response.json();
    const allowedStatuses = Array.isArray(status) ? status : [status];
    assert.ok(
      allowedStatuses.includes(response.status),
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
  await check("admins publish per-screen banners and toggle UI features with isolated image storage", async () => {
    const publicPath = "/site-interface";
    const adminPath = "/admin/site-interface";
    const bannerPath = adminPath + "/banners/profile";
    const featurePath = adminPath + "/features/pets";
    assert.equal((await request(publicPath)).features.pets, true);
    await request(adminPath, { status: 401 });
    await request(featurePath, { role: "STUDENT", method: "PATCH", status: 403, body: { enabled: false } });
    await request(featurePath, { role: "ADMIN", method: "PATCH", status: 400, body: { enabled: "false" } });
    assert.equal((await request(featurePath, { role: "ADMIN", method: "PATCH", body: { enabled: false } })).enabled, false);
    assert.equal((await request(publicPath)).features.pets, false);
    await request("/admin/security/settings", { role: "ADMIN", method: "PATCH", status: 400, body: { "SITE_INTERFACE:feature:pets": "true" } });
    assert.equal((await request("/admin/security/settings", { role: "ADMIN" }))["SITE_INTERFACE:feature:pets"], undefined);
    await request(featurePath, { role: "ADMIN", method: "PATCH", body: { enabled: true } });

    const draft = { title: "Lịch ôn tập", description: "Thời gian cập nhật của khoa", alt: "Hình minh họa lịch ôn tập",
      action: "Mở kho đề", href: "/quiz", enabled: true, revision: "", removeImages: [] };
    const image = await sharp({ create: { width: 10, height: 8, channels: 3, background: "#4f46e5" } }).png().toBuffer();
    const form = (values = draft, files = {}) => {
      const multipart = new FormData();
      multipart.append("settings", JSON.stringify(values));
      for (const [slot, buffer] of Object.entries(files)) {
        multipart.append(slot, new Blob([buffer], { type: "image/png" }), slot + ".png");
      }
      return multipart;
    };
    await request(bannerPath, { role: "TEACHER", method: "PUT", body: form(), status: 403 });
    await request(bannerPath, { role: "ADMIN", method: "PUT", body: form({ ...draft, href: "//bad.example" }), status: 400 });
    await request(bannerPath, { role: "ADMIN", method: "PUT", body: form(draft, { desktop: Buffer.from("not an image") }), status: 400 });
    await request(bannerPath, { role: "ADMIN", method: "PUT", body: form(draft, { desktop: Buffer.alloc(1750 * 1024 + 1) }), status: 413 });
    const published = await request(bannerPath, { role: "ADMIN", method: "PUT", body: form(draft, { desktop: image, mobile: image }) });
    assert.deepEqual(published.images, { desktop: true, mobile: true });
    const { id: legacyId, campusPhoto: _campusPhoto, ...legacy } = published;
    assert.equal(legacyId, "legacy");
    await db.securitySetting.update({ where: { key: "SITE_INTERFACE:banner:profile" }, data: { value: JSON.stringify(legacy) } });
    const publicConfig = await request(publicPath);
    assert.equal(publicConfig.banners.profile.title, draft.title);
    assert.equal(publicConfig.banners.home, undefined);
    assert.ok(!Object.hasOwn(publicConfig.banners.profile, "base64"));
    const imageUrl = `http://127.0.0.1:${port}/v1${publicPath}/banners/profile/images/mobile?revision=${published.revision}`;
    const file = await fetch(imageUrl);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get("content-type"), "image/webp");
    assert.equal((await sharp(Buffer.from(await file.arrayBuffer())).metadata()).format, "webp");
    await request(bannerPath, { role: "ADMIN", method: "PUT", body: form(), status: 409 });
    const next = await request(bannerPath, { role: "ADMIN", method: "PUT",
      body: form({ ...draft, revision: published.revision, enabled: false, removeImages: ["mobile"] }) });
    assert.deepEqual(next.images, { desktop: true, mobile: false });
    assert.equal((await request(publicPath)).banners.profile, undefined);
    assert.equal((await request(adminPath, { role: "ADMIN" })).banners.profile.enabled, false);
    assert.equal((await fetch(imageUrl)).status, 404);
  });
  await check("admins organize, edit and delete individual slides while public access respects display mode", async () => {
    const publicPath = "/site-interface";
    const adminPath = "/admin/site-interface";
    const path = adminPath + "/banners/catalog";
    const first = randomUUID();
    const second = randomUUID();
    const draft = { title: "Banner một", description: "Lịch thi", alt: "Lịch thi", action: "", href: "",
      enabled: true, campusPhoto: false, removeImages: [], revision: "" };
    function save(id, settings, bytes) {
      const body = new FormData();
      body.append("settings", JSON.stringify(settings));
      if (bytes) body.append("mobile", new Blob([bytes], { type: "image/png" }), "sample.png");
      return request(path + "/" + id, { role: "ADMIN", method: "PUT", body });
    }
    const image = await sharp({ create: { width: 12, height: 8, channels: 3, background: "#4f46e5" } }).avif().toBuffer();
    await save(first, draft, image);
    const collection = await save(second, { ...draft, title: "Banner hai", campusPhoto: true });
    assert.deepEqual(collection.items.map(item => item.id), [first, second]);
    assert.deepEqual((await request(publicPath)).bannerGroups.catalog.items.map(item => item.id), [first]);
    const initial = { mode: "slideshow", intervalSeconds: 3, showDefault: true, revision: collection.revision, order: [second, first] };
    await request(path, { role: "STUDENT", method: "PATCH", body: initial, status: 403 });
    await request(path, { role: "ADMIN", method: "PATCH", body: { ...initial, intervalSeconds: 0 }, status: 400 });
    await request(path, { role: "ADMIN", method: "PATCH", body: { ...initial, order: [first, first] }, status: 400 });
    const reordered = await request(path, { role: "ADMIN", method: "PATCH", body: initial });
    assert.notEqual(reordered.revision, collection.revision);
    const shown = (await request(publicPath)).bannerGroups.catalog;
    assert.equal(shown.mode, "slideshow");
    assert.equal(shown.intervalSeconds, 3);
    assert.deepEqual(shown.items.map(item => item.id), [second, first]);
    const previous = shown.items[1];
    const mobile = (banner) => `http://127.0.0.1:${port}/v1${publicPath}/banners/catalog/images/mobile?id=${banner.id}&revision=${banner.revision}`;
    assert.equal((await fetch(mobile(previous))).status, 200);
    await request(path, { role: "ADMIN", method: "PATCH", body: initial, status: 409 });
    const updated = await save(first, { ...draft, title: "Banner một đã sửa", revision: previous.revision });
    const edited = updated.items.find(item => item.id === first);
    assert.equal(edited.title, "Banner một đã sửa");
    assert.equal(edited.images.mobile, true);
    assert.equal((await fetch(mobile(previous))).status, 404);
    assert.equal((await fetch(mobile(edited))).status, 200);
    const deletion = (role, revision, status) =>
      request(path + "/" + first + "?revision=" + revision, { role, method: "DELETE", status });
    await deletion("TEACHER", edited.revision, 403);
    await deletion("ADMIN", previous.revision, 409);
    const remaining = await deletion("ADMIN", edited.revision, 200);
    assert.deepEqual(remaining.items.map(item => item.id), [second]);
    assert.equal((await fetch(mobile(edited))).status, 404);
    assert.equal(await db.securitySetting.count({ where: { key: `SITE_INTERFACE:image:catalog:${first}:mobile` } }), 0);
    assert.deepEqual((await request(adminPath, { role: "ADMIN" })).bannerGroups.catalog.items.map(item => item.id), [second]);
  });
  if (useSocialFixtures) {
    await check("Google and Facebook require account linkage, consume the attempt once and reuse account sessions", () =>
      verifySocialHttp({ request, password, student: users.STUDENT, db, tokens }));
    await check("Google signup creates a consented student and verifies non-Google mailboxes by OTP", () =>
      verifyGoogleSignup({ request, db, tokens, deliveries }));
  } else {
    await check("social login stays disabled without provider configuration", async () => {
      assert.deepEqual((await request("/auth/social/providers")).providers, []);
      await request("/auth/social/google/start", { method: "POST", status: 404 });
    });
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
  const announcement = { id: randomUUID(), title: "E2E system bulletin", message: "Thông báo bảo trì\nHệ thống mở lại lúc 8 giờ." };
  const remainingAnnouncement = { ...announcement, id: randomUUID(), title: "E2E ongoing bulletin" };
  await check("system broadcasts can be edited and deleted only by admins, with receipts kept private", async () => {
    const path = "/notifications/broadcasts";
    const publish = (role, status, body = announcement) => request(path, { method: "POST", role, body, status });
    await request("/notifications", { status: 401 });
    await publish(undefined, 401);
    await publish("STUDENT", 403);
    await publish("TEACHER", 403);
    await publish("ADMIN", 400, { ...announcement, message: " ".repeat(3) });
    await publish("ADMIN", 400, { ...announcement, title: "A".repeat(121) });
    const [sent, retried] = await Promise.all([
      publish("ADMIN", [200, 201]),
      publish("ADMIN", [200, 201]),
    ]);
    assert.equal(sent.id, announcement.id);
    assert.deepEqual(retried, sent);
    await publish("ADMIN", 200);
    await publish("ADMIN", 409, { ...announcement, message: "Nội dung khác" });
    assert.equal(await db.systemNotification.count(), 1);
    assert.equal(await db.adminAuditLog.count({ where: { targetId: sent.id, action: "PUBLISH_SYSTEM_NOTIFICATION" } }), 1);
    assert.equal(await db.systemNotificationReceipt.count(), 0);

    const inbox = (role) => request("/notifications", { role });
    const receipt = (role, action, ids, status = 204) => request("/notifications/receipts", {
      role, method: "PATCH", body: { action, ids, userId: users.TEACHER.id }, status,
    });
    for (const role of ["STUDENT", "TEACHER", "ADMIN"]) {
      const [item] = await inbox(role);
      assert.deepEqual(item, { ...sent, isRead: false });
    }
    await receipt("STUDENT", "read", [randomUUID()], 404);
    await receipt("STUDENT", "read", [sent.id, sent.id]);
    assert.equal((await inbox("STUDENT"))[0].isRead, true);
    assert.equal((await inbox("TEACHER"))[0].isRead, false);
    await receipt("STUDENT", "dismiss", [sent.id]);
    await receipt("STUDENT", "read", [sent.id]);
    assert.equal((await inbox("STUDENT")).length, 0);
    assert.equal((await inbox("TEACHER"))[0].isRead, false);
    await Promise.all([
      receipt("ADMIN", "read", [sent.id]),
      receipt("ADMIN", "dismiss", [sent.id]),
    ]);
    assert.equal((await inbox("ADMIN")).length, 0);
    assert.equal((await request(path, { role: "ADMIN" }))[0].id, sent.id);

    const target = path + "/" + sent.id;
    const correction = { title: "Thông báo đã sửa", message: "Nội dung cập nhật.", previousTitle: sent.title, previousMessage: sent.message };
    const edit = (role, status, body = correction) => request(target, { method: "PATCH", role, body, status });
    const remove = (role, status) => request(target, { method: "DELETE", role, status });
    await edit(undefined, 401);
    await edit("TEACHER", 403);
    await remove("STUDENT", 403);
    await edit("ADMIN", 400, { ...correction, message: "  " });
    const edited = await edit("ADMIN", 200);
    assert.deepEqual(edited, { ...sent, title: correction.title, message: correction.message });
    assert.deepEqual(await edit("ADMIN", 200), edited);
    await edit("ADMIN", 409, { ...correction, title: "Bản cũ ghi đè" });
    assert.equal((await inbox("TEACHER"))[0].title, correction.title);
    assert.equal((await inbox("STUDENT")).length, 0);
    assert.equal(await db.adminAuditLog.count({ where: { targetId: sent.id, action: "EDIT_SYSTEM_NOTIFICATION" } }), 1);

    const newer = Array.from({ length: 30 }, (_, index) => ({
      id: randomUUID(), title: "Phân trang " + index, message: "Nội dung", createdBy: users.ADMIN.id,
      createdAt: new Date(Date.parse(sent.createdAt) + 1000 * (index + 1)),
    }));
    await db.systemNotification.createMany({ data: newer });
    assert.equal((await request(path, { role: "ADMIN" })).length, 30);
    assert.deepEqual(await request(path + "?page=2", { role: "ADMIN" }), [edited]);
    await request(path + "?page=0", { role: "ADMIN", status: 400 });
    await db.systemNotification.deleteMany({ where: { id: { in: newer.map((item) => item.id) } } });

    await Promise.all([remove("ADMIN", 204), remove("ADMIN", 204)]);
    assert.equal(await db.adminAuditLog.count({ where: { targetId: sent.id, action: "DELETE_SYSTEM_NOTIFICATION" } }), 1);
    assert.equal(await db.systemNotificationReceipt.count({ where: { notificationId: sent.id } }), 0);
    await edit("ADMIN", 404);
    await publish("ADMIN", 409);
    await receipt("TEACHER", "read", [sent.id], 404);
    assert.deepEqual(await inbox("TEACHER"), []);
    assert.deepEqual(await request(path, { role: "ADMIN" }), []);
    await publish("ADMIN", 201, remainingAnnouncement);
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
    const login = await request("/auth/login", { method: "POST", body: { email: form.email, password } });
    tokens.NEW_STUDENT = login.userInfo.accessToken;
    assert.deepEqual((await request("/notifications", { role: "NEW_STUDENT" })).map((item) => item.id), [remainingAnnouncement.id]);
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
    "personal practice preloads feedback, preserves XP once, and keeps other answer keys private",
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
      assert.equal(practice.questions[0].answers.find((answer) => answer.id === body.answerId).isCorrect, true);
      assert.equal(practice.questions[0].explanation, question.explanation);
      const resumed = await request(`/exam-sessions/${practice.sessionId}`, { role: "STUDENT" });
      assert.equal(resumed.questions[0].answers.find((answer) => answer.id === body.answerId).isCorrect, true);

      for (const [mode, immediate] of [["MOCK_EXAM", true], ["PRACTICE", false]]) {
        const hidden = await request("/exam-sessions", {
          role: "STUDENT", method: "POST", status: 201,
          body: { quizId: quiz.id, mode, config: { showAnswerImmediately: immediate, showExplanation: false } },
        });
        const reopened = await request(`/exam-sessions/${hidden.sessionId}`, { role: "STUDENT" });
        for (const version of [hidden, reopened]) {
          assert.ok(version.questions.every((item) =>
            !Object.hasOwn(item, "explanation") && item.answers.every((answer) => !Object.hasOwn(answer, "isCorrect"))));
        }
      }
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
  await check("large imported quiz stays complete through draft creation, edits and publication", async () => {
    const sections = [45, 112, 68].map((count, section) => ({
      title: `Phần ${section + 1}`,
      questions: Array.from({ length: count }, (_, question) => ({
        content: `Câu hỏi ${section + 1}.${question + 1}`,
        answers: Array.from({ length: 4 }, (_, answer) => ({
          content: `Lựa chọn ${answer + 1}`,
          isCorrect: answer === question % 4,
        })),
      })),
    }));
    const draft = await request("/quizzes", {
      role: "TEACHER", method: "POST", status: 201,
      body: { title: "Đề nhập 225 câu", categoryId: category.id, sections },
    });
    assert.equal(draft.status, "DRAFT");
    assert.deepEqual(draft.sections.map(({ questions }) => questions.length), [45, 112, 68]);

    sections[1].questions[0].answers[0].content = "Lựa chọn đã sửa";
    const edited = await request(`/quizzes/${draft.id}`, {
      role: "TEACHER", method: "PUT", body: { sections },
    });
    assert.deepEqual(edited.sections.map(({ order }) => order), [1, 2, 3]);
    assert.deepEqual(edited.sections.map(({ questions }) => questions.length), [45, 112, 68]);
    for (const [sectionIndex, section] of edited.sections.entries()) {
      for (const [questionIndex, question] of section.questions.entries()) {
        assert.equal(question.order, questionIndex + 1);
        assert.equal(question.sectionId, section.id);
        assert.equal(question.content, sections[sectionIndex].questions[questionIndex].content);
        assert.deepEqual(question.answers.map(({ content, isCorrect, order }) => ({ content, isCorrect, order })),
          sections[sectionIndex].questions[questionIndex].answers.map((answer, index) => ({ ...answer, order: index + 1 })));
      }
    }

    await request(`/quizzes/${draft.id}`, {
      role: "TEACHER", method: "PUT", status: 400,
      body: { title: "Bản cập nhật lỗi", sections: [{ ...sections[0], order: 1 }, { ...sections[1], order: 1 }] },
    });
    const restored = await request(`/quizzes/${draft.id}`, { role: "TEACHER" });
    assert.equal(restored.title, draft.title);
    assert.deepEqual(restored.sections.map(({ id, questions }) => [id, questions.length]),
      edited.sections.map(({ id, questions }) => [id, questions.length]));

    const published = await request(`/quizzes/${draft.id}/publish`, { role: "TEACHER", method: "PATCH" });
    assert.equal(published.status, "PUBLISHED");
    assert.equal(published._count.questions, 225);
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
        socialFixtures: useSocialFixtures,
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
  restoreFetch();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) await db.$disconnect();
  await admin.query("SET search_path TO public");
  await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.end();
  // Application security timers are normally process-lifetime resources.
  setTimeout(() => process.exit(process.exitCode || 0), 100).unref();
}
