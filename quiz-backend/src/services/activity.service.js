import { activityResultVisible, assertActivityMembership, canManageActivity, validateActivity } from "../domain/activities.js";
import { randomBytes } from "node:crypto";
import { prisma } from "../config/DB.js";
import ApiError from "../utils/ApiError.js";
import { createAttemptService } from "./attempt.service.js";

const isStaff = (user) => ["ADMIN", "TEACHER"].includes(user.role);
const classView = {
  teacher: { select: { id: true, name: true } },
  category: { select: { id: true, name: true } },
  _count: { select: { members: true, activities: true } },
};
function pageOf(query = {}) {
  const page = Number(query.page ?? 1),
    limit = Number(query.limit ?? 20);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw new ApiError(400, "Phân trang không hợp lệ");
  return { page, limit, skip: (page - 1) * limit };
}
export function createActivityService(db = prisma) {
  const attempts = createAttemptService(db);
  async function actor(userId) {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true,majorId:true,classId:true },
    });
    if (!user || user.status !== "ACTIVE")
      throw new ApiError(403, "Tài khoản không được phép truy cập");
    return user;
  }
  async function permitted(userId, id, manage = false) {
    const user = await actor(userId);
    const activity = await db.learningActivity.findUnique({
      where: { id },
      include: {
        studyClass: {
          include: { members: { where: { userId }, select: { id: true } } },
        },
        academicClass:{select:{id:true,name:true,code:true}},
        quiz: {
          select: {
            id: true,
            title: true,
            status: true,
            _count: { select: { questions: true } },
          },
        },
        teacher: { select: { id: true, name: true } },
        attempts: { where: { userId, status: 'IN_PROGRESS' }, select: { id: true, status: true } },
      },
    });
    if (!activity) throw new ApiError(404, "Không tìm thấy hoạt động");
    const owner = canManageActivity(activity, user);
    if (manage && !owner)
      throw new ApiError(403, "Bạn không quản lý hoạt động này");
    if (!owner && activity.status === "DRAFT")
      throw new ApiError(403, "Bạn chưa tham gia lớp của hoạt động này");
    assertActivityMembership(activity,user);
    return { user, activity, owner };
  }
  function safe(activity) {
    const { studyClass, ...rest } = activity;
    return {
      ...rest,
      studyClass: studyClass
        ? { id: studyClass.id, name: studyClass.name }
        : null,
    };
  }
  return {
    async classOptions(userId) {
      const user=await actor(userId);
      if(!isStaff(user)) throw new ApiError(403,'Chỉ giảng viên hoặc quản trị viên được chọn lớp');
      const [academic,study]=await Promise.all([
        user.role === 'TEACHER' && !user.majorId ? [] : db.academicClass.findMany({
          where: { status: 'ACTIVE', ...(user.role === 'TEACHER' ? { majorId: user.majorId } : {}) },
          select: { id: true, name: true, code: true },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
        db.studyClass.findMany({where:user.role==='ADMIN'?{}:{teacherId:userId},select:{id:true,name:true,code:true},orderBy:[{name:'asc'},{id:'asc'}]}),
      ]);
      return [...academic.map(c=>({id:c.id,name:c.name,code:c.code,kind:'ACADEMIC'})),...study.map(c=>({id:c.id,name:c.name,code:c.code,kind:'STUDY'}))];
    },
    async quizOptions(userId) {
      const user = await actor(userId);
      if (!isStaff(user)) throw new ApiError(403, "Chỉ giảng viên hoặc quản trị viên được chọn đề thi");
      return db.quiz.findMany({
        where: {
          ...(user.role === 'ADMIN' ? {} : { authorId: userId }),
          status: { not: 'ARCHIVED' },
          questions: { some: {} },
        },
        select: { id: true, title: true, status: true, _count: { select: { questions: true } } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      });
    },
    async classes(userId) {
      const user = await actor(userId);
      const where =
        user.role === "ADMIN"
          ? {}
          : user.role === "TEACHER"
            ? { teacherId: userId }
            : { members: { some: { userId } } };
      return db.studyClass.findMany({
        where,
        include: classView,
        orderBy: { createdAt: "desc" },
      });
    },
    async createClass(userId, input) {
      const user = await actor(userId);
      if (!isStaff(user))
        throw new ApiError(
          403,
          "Chỉ giảng viên hoặc quản trị viên có thể tạo lớp",
        );
      if (
        typeof input.name !== "string" ||
        !input.name.trim() ||
        input.name.length > 200
      )
        throw new ApiError(400, "Tên lớp không hợp lệ");
      if (
        input.categoryId &&
        !(await db.category.findUnique({ where: { id: input.categoryId } }))
      )
        throw new ApiError(400, "Môn học không tồn tại");
      return db.studyClass.create({
        data: {
          name: input.name.trim(),
          categoryId: input.categoryId || null,
          teacherId: userId,
          code: randomBytes(5).toString("hex").toUpperCase(),
        },
        include: classView,
      });
    },
    async joinClass(userId, code) {
      await actor(userId);
      if (typeof code !== "string" || code.length > 30)
        throw new ApiError(400, "Mã lớp không hợp lệ");
      const studyClass = await db.studyClass.findUnique({
        where: { code: code.trim().toUpperCase() },
      });
      if (!studyClass) throw new ApiError(404, "Không tìm thấy lớp với mã này");
      await db.studyClassMember.upsert({
        where: { classId_userId: { classId: studyClass.id, userId } },
        create: { classId: studyClass.id, userId },
        update: {},
      });
      return db.studyClass.findUnique({
        where: { id: studyClass.id },
        include: classView,
      });
    },
    async list(userId, query = {}) {
      const user = await actor(userId),
        { page, limit, skip } = pageOf(query),
        now = new Date();
      const where = {};
      if (user.role === "TEACHER") where.teacherId = userId;
      if (!isStaff(user)) {
        where.status = { not: "DRAFT" };
        where.OR = [
          { classId: null,academicClassId:null },
          { studyClass: { members: { some: { userId } } } },
          ...(user.classId?[{academicClassId:user.classId}]:[]),
        ];
      }
      if (query.kind === "rooms") where.mode = "MOCK_EXAM";
      if (query.kind === "assignments")
        where.mode = { in: ["TEST", "ASSIGNMENT"] };
      if (query.classId) where.classId = query.classId;
      if (query.academicClassId) where.academicClassId=query.academicClassId;
      if (query.status === "history")
        where.AND = [{ OR: [{ status: "CLOSED" }, { dueAt: { lt: now } }] }];
      else if (query.status === "active")
        where.AND = [
          { status: "OPEN" },
          { OR: [{ dueAt: null }, { dueAt: { gte: now } }] },
        ];
      const [items, total] = await Promise.all([
        db.learningActivity.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: "desc" },
          include: {
            quiz: {
              select: {
                id: true,
                title: true,
                _count: { select: { questions: true } },
              },
            },
            teacher: { select: { id: true, name: true } },
            studyClass: { select: { id: true, name: true } },
            academicClass:{select:{id:true,name:true,code:true}},
            _count: { select: { attempts: true } },
            attempts: {
              where: { userId },
              select: { id: true, status: true, score: true, finishedAt: true },
            },
          },
        }),
        db.learningActivity.count({ where }),
      ]);
      return {
        items: items.map(item => ({...item, attempts: item.attempts.map(attempt => { const {score,...safe}=attempt; return activityResultVisible(item)?{...safe,score,resultsReleased:true}:{...safe,resultsReleased:false}; })})),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    },
    async create(userId, input) {
      const user = await actor(userId);
      if (!isStaff(user))
        throw new ApiError(
          403,
          "Chỉ giảng viên hoặc quản trị viên có thể giao bài",
        );
      const data = validateActivity(input);
      const quiz = await db.quiz.findUnique({
        where: { id: data.quizId },
        select: { authorId: true, _count: { select: { questions: true } } },
      });
      if (!quiz || (quiz.authorId !== userId && user.role !== "ADMIN"))
        throw new ApiError(403, "Bạn không quản lý đề thi này");
      if (!quiz._count.questions)
        throw new ApiError(400, "Đề thi chưa có câu hỏi");
      if (data.classId) {
        const studyClass = await db.studyClass.findUnique({
          where: { id: data.classId },
        });
        if (
          !studyClass ||
          (studyClass.teacherId !== userId && user.role !== "ADMIN")
        )
          throw new ApiError(403, "Bạn không quản lý lớp này");
      }
      if(data.academicClassId) {
        const academicClass=await db.academicClass.findUnique({where:{id:data.academicClassId},select:{id:true,status:true,majorId:true}});
        if (!academicClass || academicClass.status !== 'ACTIVE' ||
            (user.role === 'TEACHER' && (!user.majorId || academicClass.majorId !== user.majorId))) {
          throw new ApiError(403, 'Lớp hành chính không hoạt động hoặc không thuộc phạm vi giảng dạy');
        }
      }
      return db.learningActivity.create({
        data: {
          ...data,
          teacherId: userId,
          code: randomBytes(5).toString("hex").toUpperCase(),
        },
      });
    },
    async get(userId, id) {
      const { activity } = await permitted(userId, id);
      return safe(activity);
    },
    async join(userId, code) {
      if (typeof code !== "string" || code.length > 30)
        throw new ApiError(400, "Mã hoạt động không hợp lệ");
      const found = await db.learningActivity.findUnique({
        where: { code: code.trim().toUpperCase() },
        select: { id: true },
      });
      if (!found)
        throw new ApiError(404, "Mã phòng hoặc bài tập không tồn tại");
      return this.get(userId, found.id);
    },
    async start(userId, id) {
      await permitted(userId, id);
      return attempts.startSession(userId, { activityId: id });
    },
    async monitor(userId, id) {
      const { activity } = await permitted(userId, id, true);
      const items = await db.quizAttempt.findMany({
        where: { activityId: id },
        orderBy: { startedAt: "desc" },
        include: {
          user: { select: { id: true, name: true, studentCode: true } },
          _count: { select: { answers: true } },
          violations: {
            select: { id: true, eventType: true, createdAt: true },
            orderBy: { createdAt: "desc" },
            take: 25,
          },
        },
      });
      return {
        activity: safe(activity),
        items: items.map(({ config, questionOrder, ...item }) => item),
      };
    },
    async status(userId, id, status) {
      await permitted(userId, id, true);
      if (!["OPEN", "CLOSED", "DRAFT"].includes(status))
        throw new ApiError(400, "Trạng thái không hợp lệ");
      return db.learningActivity.update({ where: { id }, data: { status } });
    },
    async publication(userId, id, published) {
      await permitted(userId, id, true);
      if (typeof published !== 'boolean') throw new ApiError(400, 'Trạng thái công bố không hợp lệ');
      return db.learningActivity.update({where:{id},data:{showAnswers:published,showAnswersAt:null}});
    },
    async violation(userId, attemptId, eventType) {
      if (!["TAB_HIDDEN", "WINDOW_BLUR"].includes(eventType))
        throw new ApiError(400, "Loại cảnh báo không hợp lệ");
      const attempt = await db.quizAttempt.findFirst({
        where: {
          id: attemptId,
          userId,
          status: "IN_PROGRESS",
          activityId: { not: null },
        },
        select: { id: true },
      });
      if (!attempt)
        throw new ApiError(404, "Không tìm thấy phiên hoạt động đang làm");
      const recent = await db.examViolation.findFirst({
        where: {
          attemptId,
          eventType,
          createdAt: { gt: new Date(Date.now() - 3000) },
        },
      });
      if (recent) return { recorded: false };
      await db.examViolation.create({ data: { attemptId, eventType } });
      return { recorded: true };
    },
    async forceSubmit(userId, attemptId) {
      const attempt = await db.quizAttempt.findUnique({
        where: { id: attemptId },
        select: { userId: true, activityId: true },
      });
      if (!attempt?.activityId)
        throw new ApiError(404, "Không tìm thấy phiên hoạt động");
      await permitted(userId, attempt.activityId, true);
      return attempts.submitSession(attempt.userId, attemptId, null, {
        force: true,
      });
    },
  };
}
export const activityService = createActivityService();
