import ApiError from '../utils/ApiError.js';
export function staffScope(actor) {
    if (actor.role === 'ADMIN')
        return {};
    if (actor.role === 'TEACHER')
        return { authorId: actor.id };
    throw new ApiError(403, 'Bạn không có quyền truy cập.');
}

export function submissionScope(actor) {
    if (actor.role === 'ADMIN') return {};
    // Một đề có thể được quản trị viên dùng trong phòng thi của lớp khác.
    return { OR: [
        { activity: { teacherId: actor.id } },
        { activityId: null, quiz: staffScope(actor) },
    ] };
}

export function teachingClassScope(teacherId) {
    return { activities: { some: { teacherId } } };
}

export function teachingStudentScope(teacherId) {
    return {
        role: { in: ['STUDENT', 'USER'] },
        OR: [
            { studyMemberships: { some: { studyClass: { teacherId } } } },
            { academicClass: teachingClassScope(teacherId) },
        ],
    };
}
export function accountChange(actor, target, input, activeAdmins) {
    const data = {};
    if (input.role !== undefined) {
        if (!['STUDENT', 'TEACHER', 'ADMIN'].includes(input.role))
            throw new ApiError(400, 'Vai trò không hợp lệ.');
        data.role = input.role;
    }
    if (input.status !== undefined) {
        if (!['ACTIVE', 'BLOCKED', 'INACTIVE'].includes(input.status))
            throw new ApiError(400, 'Trạng thái không hợp lệ.');
        data.status = input.status;
    }
    const removesAdmin = (data.role && data.role !== 'ADMIN') || (data.status && data.status !== 'ACTIVE');
    if (target.id === actor.id && removesAdmin)
        throw new ApiError(400, 'Không thể tự hạ quyền hoặc khóa tài khoản.');
    if (target.role === 'ADMIN' && target.status === 'ACTIVE' && removesAdmin && activeAdmins <= 1)
        throw new ApiError(409, 'Phải giữ ít nhất một quản trị viên hoạt động.');
    if (!Object.keys(data).length)
        throw new ApiError(400, 'Chọn vai trò hoặc trạng thái.');
    return data;
}
export function reviewedGrade(attempt, points, reason) {
    if (attempt.status !== 'COMPLETED')
        throw new ApiError(409, 'Chỉ phúc khảo bài đã nộp.');
    if (typeof points !== 'number' || !Number.isFinite(points) || points < 0 || points > attempt.totalPoints)
        throw new ApiError(400, 'Điểm vượt phạm vi bài thi.');
    if (typeof reason !== 'string' || !reason.trim() || reason.length > 2000)
        throw new ApiError(400, 'Nhập lý do phúc khảo (tối đa 2000 ký tự).');
    return { pointsEarned: points, score: attempt.totalPoints ? Math.round(points / attempt.totalPoints * 100) : 0 };
}
export function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(text))
        text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
}
