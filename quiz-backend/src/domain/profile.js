import ApiError from '../utils/ApiError.js';

export function profileUpdateFields(payload) {
  if (payload.email !== undefined) {
    throw new ApiError(400, 'Email đăng nhập không thể đổi trong hồ sơ. Vui lòng liên hệ quản trị viên.', [], 'EMAIL_CHANGE_NOT_SUPPORTED');
  }
  return Object.fromEntries(['name', 'avatar', 'studentCode', 'majorId', 'classId'].filter(field => payload[field] !== undefined).map(field => [field, payload[field]]));
}

export async function validateAcademicUpdate(db, user, patch) {
  if (!['STUDENT', 'USER'].includes(user.role)) {
    throw new ApiError(403, 'Chỉ sinh viên được tự bổ sung thông tin học tập.');
  }
  for (const key of ['studentCode', 'majorId', 'classId']) {
    if (patch[key] === undefined) continue;
    if (typeof patch[key] !== 'string' || !patch[key].trim()) {
      throw new ApiError(400, 'Thông tin học tập không được để trống.');
    }
    patch[key] = patch[key].trim();
    if (user[key] && user[key] !== patch[key]) {
      throw new ApiError(403, 'Vui lòng liên hệ quản trị viên để thay đổi thông tin học tập đã xác nhận.');
    }
  }
  if (patch.majorId && !user.majorId) {
    const major = await db.major.findUnique({ where: { id: patch.majorId }, select: { status: true, allowRegistration: true } });
    if (major?.status !== 'ACTIVE' || !major.allowRegistration) {
      throw new ApiError(400, 'Ngành học không còn nhận đăng ký.');
    }
  }
  if (patch.classId && !user.classId) {
    const academicClass = await db.academicClass.findUnique({
      where: { id: patch.classId },
      select: { status: true, allowRegistration: true, majorId: true },
    });
    if (academicClass?.status !== 'ACTIVE' || !academicClass.allowRegistration) {
      throw new ApiError(400, 'Lớp học không còn nhận đăng ký.', [], 'INVALID_CLASS');
    }
    if (academicClass.majorId !== (user.majorId || patch.majorId)) {
      throw new ApiError(400, 'Lớp học không thuộc ngành học của bạn.', [], 'CLASS_NOT_IN_MAJOR');
    }
  }
  if (user.classId && !user.majorId && patch.majorId && patch.majorId !== user.academicClass?.majorId) {
    throw new ApiError(400, 'Ngành học không khớp với lớp đã được phân công.');
  }
}
