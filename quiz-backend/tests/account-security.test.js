import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import bcrypt from 'bcrypt';
import { createPasswordRecoveryService } from '../src/services/passwordRecovery.service.js';
import { validateSessionUser, validateRefreshSession } from '../src/services/sessionValidation.service.js';
import { changeAccountPassword } from '../src/services/accountPassword.service.js';
import { profileUpdateFields, validateAcademicUpdate } from '../src/domain/profile.js';
import { getUserById } from '../src/services/user.service.js';
import { requireRole } from '../src/middlewares/authMiddleware.js';

const digest = value => createHash('sha256').update(value).digest('hex');
function fixture() {
  const state = { user: { id: 'u1', email: 'test@example.com', status: 'ACTIVE', emailVerified: true, password: 'old' }, reset: null, sessions: ['s1'], sent: [] };
  const db = {
    user: { findUnique: async () => state.user, update: async ({ data }) => Object.assign(state.user, data) },
    passwordReset: {
      upsert: async ({ create }) => (state.reset = create),
      findUnique: async ({ where }) => state.reset?.tokenHash === where.tokenHash ? { ...state.reset, user: state.user } : null,
      deleteMany: async ({ where }) => { const found = state.reset && (!where.tokenHash || state.reset.tokenHash === where.tokenHash) && (!where.expiresAt || state.reset.expiresAt > where.expiresAt.gt); if (found) state.reset = null; return { count: found ? 1 : 0 }; },
    },
    userSession: { deleteMany: async () => { state.sessions = []; } },
    $transaction: async work => work(db),
  };
  const service = createPasswordRecoveryService(db, { sendPasswordResetEmail: async value => state.sent.push(value) });
  return { state, service };
}

test('recovery stores only a token hash and returns the same response for unknown accounts', async () => {
  const { state, service } = fixture();
  const known = await service.requestReset({ email: ' TEST@example.com ' });
  assert.equal(state.sent.length, 1);
  assert.equal(state.reset.tokenHash, digest(state.sent[0].token));
  assert.notEqual(state.reset.tokenHash, state.sent[0].token);
  assert.ok(state.reset.expiresAt > new Date());
  state.user = null;
  assert.deepEqual(await service.requestReset({ email: 'absent@example.com' }), known);
  assert.equal(state.sent.length, 1);
});

test('valid reset changes password, consumes token and revokes every session', async () => {
  const { state, service } = fixture();
  await service.requestReset({ email: 'test@example.com' });
  const token = state.sent[0].token;
  await service.resetPassword({ token, password: 'new-secret-123' });
  assert.ok(await bcrypt.compare('new-secret-123', state.user.password));
  assert.equal(state.reset, null);
  assert.deepEqual(state.sessions, []);
  await assert.rejects(service.resetPassword({ token, password: 'other-secret' }), { statusCode: 400 });
});

test('requesting a new reset invalidates the previous code and concurrent redemption succeeds once', async () => {
  const { state, service } = fixture();
  await service.requestReset({ email: 'test@example.com' });
  const previous = state.sent[0].token;
  await service.requestReset({ email: 'test@example.com' });
  await assert.rejects(service.resetPassword({ token: previous, password: 'new-secret' }), { statusCode: 400 });
  const token = state.sent[1].token;
  const results = await Promise.allSettled([
    service.resetPassword({ token, password: 'new-secret-one' }),
    service.resetPassword({ token, password: 'new-secret-two' }),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected').length, 1);
});

test('expired, invalid, blocked and weak reset requests cannot change a password', async () => {
  const { state, service } = fixture();
  await assert.rejects(service.requestReset({ email: 'invalid' }), { statusCode: 400 });
  await service.requestReset({ email: 'test@example.com' });
  const token = state.sent[0].token;
  await assert.rejects(service.resetPassword({ token, password: '123' }), { statusCode: 400 });
  await assert.rejects(service.resetPassword({ token: 'z'.repeat(64), password: 'valid-secret' }), { statusCode: 400 });
  state.reset.expiresAt = new Date(0);
  await assert.rejects(service.resetPassword({ token, password: 'valid-secret' }), { statusCode: 400 });
  state.reset.expiresAt = new Date(Date.now() + 60000);
  state.user.status = 'BLOCKED';
  await assert.rejects(service.resetPassword({ token, password: 'valid-secret' }), { statusCode: 400 });
  assert.equal(state.user.password, 'old');
});

test('access session guard rejects revoked sessions and blocked accounts, allows active legacy sessions', async () => {
  const user = { id: 'u1', role: 'STUDENT', status: 'ACTIVE', emailVerified: true };
  let active = true;
  const db = { user: { findUnique: async () => user }, userSession: { findFirst: async ({ where }) => active && (!where.id || where.id === 's1') ? { id: 's1' } : null } };
  assert.equal((await validateSessionUser(db, { id: 'u1', sessionId: 's1' })).id, 'u1');
  assert.equal((await validateSessionUser(db, { id: 'u1' })).id, 'u1');
  await assert.rejects(validateSessionUser(db, { id: 'u1', sessionId: 'another' }), { statusCode: 401 });
  active = false;
  await assert.rejects(validateSessionUser(db, { id: 'u1' }), { statusCode: 401 });
  active = true; user.status = 'BLOCKED';
  await assert.rejects(validateSessionUser(db, { id: 'u1', sessionId: 's1' }), { statusCode: 401 });
});

test('refresh requires the exact stored unexpired session even for legacy JWTs', async () => {
  let active = true;
  const db = { userSession: { findFirst: async ({ where }) => active && where.refreshTokenHash === digest('refresh') ? { id: 's1', userId: 'u1' } : null } };
  assert.equal((await validateRefreshSession(db, 'refresh', { id: 'u1' })).id, 's1');
  await assert.rejects(validateRefreshSession(db, 'another', { id: 'u1' }), { statusCode: 401 });
  active = false;
  await assert.rejects(validateRefreshSession(db, 'refresh', { id: 'u1' }), { statusCode: 401 });
});

test('profile password change requires current password and invalidates all sessions and recovery codes', async () => {
  const { state } = fixture();
  state.user.password = await bcrypt.hash('current-secret', 4);
  const db = {
    user: { findUnique: async () => state.user, update: async ({ data }) => Object.assign(state.user, data) },
    userSession: { deleteMany: async () => { state.sessions = []; } },
    passwordReset: { deleteMany: async () => { state.reset = null; } },
    $transaction: async work => work(db),
  };
  await assert.rejects(changeAccountPassword(db, 'u1', 'new-secret', ''), { statusCode: 400 });
  await assert.rejects(changeAccountPassword(db, 'u1', 'new-secret', 'wrong'), { statusCode: 400 });
  assert.deepEqual(state.sessions, ['s1']);
  await changeAccountPassword(db, 'u1', 'new-secret', 'current-secret');
  assert.ok(await bcrypt.compare('new-secret', state.user.password));
  assert.deepEqual(state.sessions, []);
});

test('profile updates cannot bypass email verification or elevate a role', () => {
  assert.throws(() => profileUpdateFields({ email: 'attacker@example.com', name: 'Name' }), { statusCode: 400 });
  assert.deepEqual(profileUpdateFields({ name: 'Name', role: 'ADMIN', password: 'attack' }), { name: 'Name' });
});

test('access checks use current role, major and class even when assignments were removed', async () => {
  const db = {
    user: { findUnique: async () => ({ id: 'u', role: 'USER', status: 'ACTIVE', emailVerified: true, majorId: null, classId: null }) },
    userSession: { findFirst: async () => ({ id: 's' }) },
  };
  const actor = await validateSessionUser(db, { id: 'u', sessionId: 's', role: 'ADMIN', majorId: 'old', classId: 'old' });
  assert.equal(actor.role, 'STUDENT');
  assert.equal(actor.majorId, null);
  assert.equal(actor.classId, null);
});

test('role gates deny anonymous, unknown and mismatched roles, preserving legacy students', () => {
  const portals = ['STUDENT', 'TEACHER', 'ADMIN'];
  for (const portal of portals) {
    for (const role of [null, 'USER', ...portals, 'UNKNOWN']) {
      const user = role ? { role } : null;
      const expected = !user ? 401 : (role === 'USER' ? 'STUDENT' : role) === portal ? 200 : 403;
      let status;
      requireRole(portal)({ user }, {}, error => { status = error?.statusCode || 200; });
      assert.equal(status, expected, String(role) + ' → ' + portal);
    }
  }
});

test('legacy profile lookup rejects unrelated students and teachers before reading data', async () => {
  for (const role of ['USER', 'STUDENT', 'TEACHER']) {
    await assert.rejects(getUserById('other', { id: 'me', role }), { statusCode: 403 });
  }
});

test('self-service can fill a vacant class only when it accepts students from the assigned major', async () => {
  const user = { role: 'STUDENT', majorId: 'm', studentCode: '001', classId: null };
  const active = { status: 'ACTIVE', allowRegistration: true, majorId: 'm' };
  const db = { academicClass: { findUnique: async () => active }, major: { findUnique: async () => active } };
  await validateAcademicUpdate(db, user, { studentCode: '001', majorId: 'm', classId: 'c' });
  await validateAcademicUpdate(db, { role: 'USER' }, { studentCode: '001', majorId: 'm', classId: 'c' });
  for (const role of ['TEACHER', 'ADMIN']) {
    await assert.rejects(validateAcademicUpdate(db, { ...user, role }, { classId: 'c' }), { statusCode: 403 });
  }
  for (const patch of [{ majorId: 'other' }, { studentCode: '002' }, { classId: 'other' }]) {
    await assert.rejects(validateAcademicUpdate(db, { ...user, classId: 'c' }, patch), { statusCode: 403 });
  }
  for (const patch of [{ allowRegistration: false }, { status: 'INACTIVE' }, { majorId: 'foreign' }]) {
    db.academicClass.findUnique = async () => ({ ...active, ...patch });
    await assert.rejects(validateAcademicUpdate(db, user, { classId: 'c' }), { statusCode: 400 });
  }
});
