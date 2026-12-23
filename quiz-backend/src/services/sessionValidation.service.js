import ApiError from '../utils/ApiError.js';
import crypto from 'node:crypto';

export async function validateRefreshSession(db, token, payload) {
  const refreshTokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const session = await db.userSession.findFirst({ where: { userId: payload.id, refreshTokenHash, expiresAt: { gt: new Date() }, ...(payload.sessionId ? { id: payload.sessionId } : {}) } });
  if (!session) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi.', [], 'SESSION_REVOKED');
  return session;
}

export async function validateSessionUser(db, payload) {
  const user = payload?.id && await db.user.findUnique({
    where: { id: payload.id },
    select: { id: true, role: true, status: true, emailVerified: true, majorId: true, classId: true, studentCode: true },
  });
  if (!user || user.status !== 'ACTIVE' || !user.emailVerified) throw new ApiError(401, 'Tài khoản không còn hoạt động. Vui lòng đăng nhập lại.');
  // Legacy access JWTs have no sessionId: retain them while any original session remains active.
  const session = await db.userSession.findFirst({ where: { userId: user.id, ...(payload.sessionId ? { id: payload.sessionId } : {}), expiresAt: { gt: new Date() } } });
  if (!session) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi.', [], 'SESSION_REVOKED');
  // Quyền theo ngành và lớp có thể bị thu hồi trước khi JWT hết hạn.
  return {
    ...payload,
    role: user.role === 'USER' ? 'STUDENT' : user.role,
    majorId: user.majorId,
    classId: user.classId,
    studentCode: user.studentCode,
  };
}
