import { prisma, databaseSchema } from '../config/DB.js';
import { assertQuizDefinitionEditable } from '../domain/quiz-integrity.js';
import ApiError from '../utils/ApiError.js';
import { accountChange, reviewedGrade, staffScope, submissionScope, csvCell } from '../domain/workspace.js';
const userSelect = { id: true, name: true, email: true, role: true, status: true, studentCode: true, createdAt: true };
const contains = (value) => ({ contains: String(value).trim(), mode: 'insensitive' });
const pageOptions = (q) => { const page = Math.max(1, parseInt(q.page) || 1), take = Math.min(100, Math.max(1, parseInt(q.limit) || 20)); return { page, take, skip: (page - 1) * take }; };
const audit = (tx, actor, action, targetType, targetId, details, meta = {}) => tx.adminAuditLog.create({ data: { adminId: actor.id, adminEmail: actor.email, action, targetType, targetId, details, ipAddress: meta.ip || 'unknown', userAgent: meta.userAgent || null } });
const admin = (actor) => { if (actor.role !== 'ADMIN')
    throw new ApiError(403, 'Chỉ quản trị viên được thực hiện.'); };
const submissionWhere = (actor, q = {}) => ({
    ...submissionScope(actor),
    ...(q.search ? { AND: [{ OR: [
        { quiz: { title: contains(q.search) } },
        { user: { name: contains(q.search) } },
        { user: { email: contains(q.search) } },
    ] }] } : {}),
});
export const workspaceService = {
    async faculties(actor, q = {}) {
        admin(actor);
        return prisma.faculty.findMany({ where: q.search ? { OR: [{ name: contains(q.search) }, { code: contains(q.search) }] } : {}, orderBy: { name: 'asc' }, include: { majors: { select: { id: true, name: true, code: true, _count: { select: { students: true, classes: true } } } } } });
    },
    async saveFaculty(actor, id, input, meta) {
        admin(actor);
        const code = typeof input.code === 'string' ? input.code.trim() : '';
        const name = typeof input.name === 'string' ? input.name.trim() : '';
        if (!code || !name || code.length > 40 || name.length > 200)
            throw new ApiError(400, 'Nhập mã khoa (tối đa 40) và tên khoa (tối đa 200 ký tự).');
        if (input.status !== undefined && !['ACTIVE', 'INACTIVE'].includes(input.status))
            throw new ApiError(400, 'Trạng thái không hợp lệ.');
        if (input.majorIds !== undefined && (!Array.isArray(input.majorIds) || input.majorIds.length > 500 || input.majorIds.some(v => typeof v !== 'string')))
            throw new ApiError(400, 'Danh sách ngành không hợp lệ.');
        return prisma.$transaction(async (tx) => {
            const data = { code, name, description: typeof input.description === 'string' ? input.description.trim().slice(0, 2000) : null, status: input.status || 'ACTIVE' };
            if (id && !await tx.faculty.findUnique({ where: { id } }))
                throw new ApiError(404, 'Không tìm thấy khoa.');
            const faculty = id ? await tx.faculty.update({ where: { id }, data }) : await tx.faculty.create({ data });
            if (input.majorIds !== undefined) {
                const majorIds = [...new Set(input.majorIds)];
                if (await tx.major.count({ where: { id: { in: majorIds } } }) !== majorIds.length)
                    throw new ApiError(400, 'Ngành học không tồn tại.');
                await tx.major.updateMany({ where: { facultyId: faculty.id, id: { notIn: majorIds } }, data: { facultyId: null } });
                await tx.major.updateMany({ where: { id: { in: majorIds } }, data: { facultyId: faculty.id } });
            }
            await audit(tx, actor, id ? 'FACULTY_UPDATE' : 'FACULTY_CREATE', 'Faculty', faculty.id, { ...data, ...(input.majorIds !== undefined ? { majorIds: input.majorIds } : {}) }, meta);
            return faculty;
        });
    },
    async majorOptions(actor) { admin(actor); return prisma.major.findMany({ select: { id: true, name: true, code: true, facultyId: true, faculty: { select: { name: true } } }, orderBy: { name: 'asc' } }); },
    async deleteFaculty(actor, id, meta) {
        admin(actor);
        return prisma.$transaction(async (tx) => {
            const faculty = await tx.faculty.findUnique({ where: { id }, include: { _count: { select: { majors: true } } } });
            if (!faculty)
                throw new ApiError(404, 'Không tìm thấy khoa.');
            if (faculty._count.majors)
                throw new ApiError(409, 'Chuyển ngành sang khoa khác trước khi xóa khoa.');
            await tx.faculty.delete({ where: { id } });
            await audit(tx, actor, 'FACULTY_DELETE', 'Faculty', id, { name: faculty.name }, meta);
            return { id };
        });
    },
    async users(actor, q = {}) {
        admin(actor);
        const { page, take, skip } = pageOptions(q);
        const where = q.search ? { OR: [{ name: contains(q.search) }, { email: contains(q.search) }] } : {};
        const [items, total] = await Promise.all([prisma.user.findMany({ where, select: userSelect, take, skip, orderBy: { createdAt: 'desc' } }), prisma.user.count({ where })]);
        return { items, total, page, totalPages: Math.max(1, Math.ceil(total / take)) };
    },
    async updateUser(actor, id, input, meta, { studentOnly = false } = {}) {
        admin(actor);
        return prisma.$transaction(async (tx) => {
            // Serialize administrator changes so concurrent demotions cannot remove every administrator.
            await tx.$executeRaw `SELECT pg_advisory_xact_lock(91824017)`;
            const target = await tx.user.findUnique({
                where: { id, ...(studentOnly ? { role: { in: ['USER', 'STUDENT'] } } : {}) },
                select: userSelect,
            });
            if (!target)
                throw new ApiError(404, 'Không tìm thấy tài khoản.');
            const activeAdmins = await tx.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
            const data = accountChange(actor, target, input, activeAdmins);
            const updated = await tx.user.update({ where: { id }, data, select: userSelect });
            await tx.userSession.deleteMany({ where: { userId: id } });
            await audit(tx, actor, 'ACCOUNT_UPDATE', 'User', id, { before: { role: target.role, status: target.status }, after: data }, meta);
            return updated;
        });
    },
    async questions(actor, q = {}) {
        const { page, take, skip } = pageOptions(q);
        const where = { quiz: staffScope(actor), ...(q.search ? { content: contains(q.search) } : {}) };
        const [items, total] = await Promise.all([prisma.question.findMany({ where, include: { quiz: { select: { id: true, title: true, authorId: true, category: { select: { name: true } } } }, answers: { orderBy: { order: 'asc' } }, _count: { select: { userAnswers: true } } }, orderBy: { updatedAt: 'desc' }, take, skip }), prisma.question.count({ where })]);
        return { items, total, page, totalPages: Math.max(1, Math.ceil(total / take)) };
    },
    async editQuestion(actor, id, input, meta) {
        return prisma.$transaction(async (tx) => {
            const question = await tx.question.findFirst({ where: { id, quiz: staffScope(actor) }, include: { quiz: true, _count: { select: { userAnswers: true } } } });
            if (!question)
                throw new ApiError(404, 'Không tìm thấy câu hỏi trong phạm vi quản lý.');
            await assertQuizDefinitionEditable(tx,question.quizId,databaseSchema);
            if (question._count.userAnswers || await tx.quizAttempt.count({ where: { quizId: question.quizId } }))
                throw new ApiError(409, 'Đề đã có lượt làm bài. Sao chép đề để chỉnh sửa mà vẫn giữ kết quả cũ.');
            if (typeof input.content !== 'string' || !input.content.trim())
                throw new ApiError(400, 'Nhập nội dung câu hỏi.');
            const updated = await tx.question.update({ where: { id }, data: { content: input.content.trim(), ...(typeof input.explanation === 'string' ? { explanation: input.explanation.trim() } : {}) } });
            await audit(tx, actor, 'QUESTION_UPDATE', 'Question', id, { before: question.content, after: updated.content }, meta);
            return updated;
        });
    },
    async deleteQuestion(actor, id, meta) {
        return prisma.$transaction(async (tx) => {
            const question = await tx.question.findFirst({ where: { id, quiz: staffScope(actor) } });
            if (!question)
                throw new ApiError(404, 'Không tìm thấy câu hỏi.');
            await assertQuizDefinitionEditable(tx,question.quizId,databaseSchema);
            if (await tx.quizAttempt.count({ where: { quizId: question.quizId } }))
                throw new ApiError(409, 'Không thể xóa câu hỏi của đề đã có lượt làm bài.');
            await tx.question.delete({ where: { id } });
            await audit(tx, actor, 'QUESTION_DELETE', 'Question', id, { quizId: question.quizId }, meta);
            return { id };
        });
    },
    async quizzes(actor, q = {}) {
        const { page, take, skip } = pageOptions(q);
        const where = { ...staffScope(actor), ...(q.search ? { title: contains(q.search) } : {}) };
        const [items, total] = await Promise.all([prisma.quiz.findMany({ where, include: { category: { select: { id: true, name: true } }, _count: { select: { questions: true, attempts: true } } }, orderBy: { updatedAt: 'desc' }, take, skip }), prisma.quiz.count({ where })]);
        return { items, total, page, totalPages: Math.max(1, Math.ceil(total / take)) };
    },
    async subjects(actor, q = {}) {
        const scope = staffScope(actor);
        return prisma.category.findMany({ where: { ...(actor.role === 'ADMIN' ? {} : { OR: [{ quizzes: { some: scope } }, { studyClasses: { some: { teacherId: actor.id } } }] }), ...(q.search ? { name: contains(q.search) } : {}) }, select: { id: true, name: true, code: true, credits: true, quizzes: { where: scope, select: { id: true, title: true, status: true, _count: { select: { questions: true, attempts: true } } } } }, orderBy: { name: 'asc' } });
    },
    async submissions(actor, q = {}) {
        const { page, take, skip } = pageOptions(q), where = submissionWhere(actor, q);
        const [items, total] = await Promise.all([prisma.quizAttempt.findMany({ where, include: { user: { select: userSelect }, quiz: { select: { id: true, title: true } }, activity: { select: { id: true, title: true } } }, orderBy: { createdAt: 'desc' }, take, skip }), prisma.quizAttempt.count({ where })]);
        return { items, total, page, totalPages: Math.max(1, Math.ceil(total / take)) };
    },
    async submission(actor, id) {
        const attempt = await prisma.quizAttempt.findFirst({ where: { id, ...submissionWhere(actor) }, include: { user: { select: userSelect }, quiz: { select: { id: true, title: true } }, answers: { include: { question: { include: { answers: { orderBy: { order: 'asc' } } } }, answer: true } }, activity: { select: { id: true, title: true } } } });
        if (!attempt)
            throw new ApiError(404, 'Không tìm thấy bài làm.');
        const reviews = await prisma.adminAuditLog.findMany({ where: { targetId: id, action: 'GRADE_REVIEW' }, orderBy: { createdAt: 'desc' }, select: { id: true, adminEmail: true, details: true, createdAt: true } });
        return { ...attempt, reviews };
    },
    async review(actor, id, input, meta) {
        return prisma.$transaction(async (tx) => {
            await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${id}))`;
            const attempt = await tx.quizAttempt.findFirst({ where: { id, ...submissionWhere(actor) } });
            if (!attempt)
                throw new ApiError(404, 'Không tìm thấy bài làm.');
            const data = reviewedGrade(attempt, input.pointsEarned, input.reason);
            const updated = await tx.quizAttempt.update({ where: { id }, data });
            await audit(tx, actor, 'GRADE_REVIEW', 'QuizAttempt', id, { before: { pointsEarned: attempt.pointsEarned, score: attempt.score }, after: data, reason: input.reason.trim() }, meta);
            return updated;
        });
    },
    async analytics(actor, q = {}) {
        const attempts = await prisma.quizAttempt.findMany({ where: { ...submissionWhere(actor, q), status: 'COMPLETED' }, select: { id: true, score: true, pointsEarned: true, totalPoints: true, finishedAt: true, user: { select: { id: true, name: true, email: true, studentCode: true, academicClass: { select: { id: true, name: true, code: true } } } }, quiz: { select: { id: true, title: true, category: { select: { id: true, name: true } } } }, activity: { select: { studyClass: { select: { id: true, name: true, code: true } } } } } });
        const classes = new Map(), subjects = new Map();
        for (const a of attempts) {
            for (const [map, key] of [[classes, a.activity?.studyClass || a.user.academicClass], [subjects, a.quiz.category]]) {
                const id = key?.id || 'none';
                const row = map.get(id) || { id, name: key?.name || 'Chưa phân loại', attempts: 0, totalScore: 0, passed: 0, students: new Set(), distribution: [0, 0, 0, 0, 0] };
                row.attempts++;
                row.totalScore += a.score;
                row.passed += a.score >= 50 ? 1 : 0;
                row.students.add(a.user.id);
                row.distribution[Math.min(4, Math.max(0, Math.floor(a.score / 20)))]++;
                map.set(id, row);
            }
        }
        const serialize = map => [...map.values()].map(r => ({ ...r, students: r.students.size, averageScore: Math.round(r.totalScore / r.attempts * 10) / 10 }));
        const answers = await prisma.userAnswer.findMany({ where: { attempt: { ...submissionWhere(actor, q), status: 'COMPLETED' } }, select: { questionId: true, isCorrect: true, selectedAnswerIds: true, answerId: true, question: { select: { content: true, quizId: true } }, attempt: { select: { score: true } } } });
        const questions = new Map();
        for (const a of answers) {
            const row = questions.get(a.questionId) || { id: a.questionId, content: a.question.content, quizId: a.question.quizId, responses: 0, correct: 0, wrong: 0, unanswered: 0, choices: {}, upperCorrect: 0, upperCount: 0, lowerCorrect: 0, lowerCount: 0 };
            row.responses++;
            if (a.isCorrect === true)
                row.correct++;
            else if (a.answerId || a.selectedAnswerIds.length)
                row.wrong++;
            else
                row.unanswered++;
            for (const id of a.selectedAnswerIds.length ? a.selectedAnswerIds : (a.answerId ? [a.answerId] : []))
                row.choices[id] = (row.choices[id] || 0) + 1;
            if (a.attempt.score >= 75) {
                row.upperCount++;
                row.upperCorrect += a.isCorrect ? 1 : 0;
            }
            if (a.attempt.score < 50) {
                row.lowerCount++;
                row.lowerCorrect += a.isCorrect ? 1 : 0;
            }
            questions.set(a.questionId, row);
        }
        return { totalAttempts: attempts.length, averageScore: attempts.length ? Math.round(attempts.reduce((n, a) => n + a.score, 0) / attempts.length * 10) / 10 : null, classes: serialize(classes), subjects: serialize(subjects), questions: [...questions.values()].map(r => ({ ...r, accuracy: Math.round(r.correct / r.responses * 100), discrimination: r.upperCount && r.lowerCount ? Math.round((r.upperCorrect / r.upperCount - r.lowerCorrect / r.lowerCount) * 100) / 100 : null })), attempts };
    },
    async exportReport(actor, q) {
        const { attempts } = await this.analytics(actor, q);
        return '\uFEFF' + [['Mã sinh viên', 'Họ tên', 'Email', 'Lớp', 'Môn học', 'Đề thi', 'Điểm (%)', 'Điểm đạt', 'Tổng điểm', 'Nộp lúc'], ...attempts.map(a => [a.user.studentCode, a.user.name, a.user.email, a.activity?.studyClass?.name || a.user.academicClass?.name, a.quiz.category?.name, a.quiz.title, a.score, a.pointsEarned, a.totalPoints, a.finishedAt?.toISOString()])].map(row => row.map(csvCell).join(',')).join('\r\n');
    },
};
