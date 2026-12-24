import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DATABASE_URL = 'postgresql://127.0.0.1:1/test';
const { prisma } = await import('../src/config/DB.js');
const { otpService } = await import('../src/services/otp.service.js');
const { authController } = await import('../src/controllers/auth.controller.js');

const accepted = { version: '2026-12-22', terms: true, account: true };
const form = {
  fullName: 'Người kiểm thử', email: 'test@example.invalid', studentCode: 'TEST123',
  majorId: 'm1', password: 'test-password',
};

function fixture(t, existing = null) {
  const writes = [];
  // Prisma exposes model methods through proxies without normal property descriptors.
  function stub(object, key, fn) {
    const original = object[key];
    object[key] = fn;
    t.after(() => { object[key] = original; });
  }
  const lookup = t.mock.fn(async () => ({ id: 'm1', status: 'ACTIVE', allowRegistration: true }));
  stub(prisma.major, 'findUnique', lookup);
  stub(prisma.user, 'findFirst', async () => existing);
  stub(prisma.user, 'findUnique', async () => existing);
  for (const method of ['create', 'update']) {
    stub(prisma.user, method, async args => {
      writes.push({ method, ...args });
      return { id: 'u1' };
    });
  }
  const otherEvents = t.mock.fn(async () => ({}));
  stub(prisma.securityEvent, 'create', otherEvents);
  const sendOtp = t.mock.method(otpService, 'createVerificationOtp', async () => {});
  const submit = async consent => {
    const req = { body: { ...form, consent }, ip: '192.0.2.1' };
    const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    await authController.register(req, res, err => { throw err; });
    return res;
  };
  return { submit, writes, lookup, sendOtp, otherEvents };
}

test('registration requires a current, explicit choice for each purpose before accessing personal data', async t => {
  const { submit, writes, lookup, sendOtp } = fixture(t);
  for (const consent of [undefined, null, {}, true, { ...accepted, terms: false },
    { ...accepted, account: false }, { ...accepted, account: 'true' },
    { ...accepted, terms: 1 }, { ...accepted, version: 'old' }]) {
    await assert.rejects(submit(consent), { statusCode: 400, code: 'INVALID_REGISTRATION_CONSENT' });
  }
  assert.equal(lookup.mock.callCount(), 0);
  assert.equal(sendOtp.mock.callCount(), 0);
  assert.equal(writes.length, 0);
});

for (const method of ['create', 'update']) {
  test(`registration stores the versioned receipt in the same ${method} as the pending account`, async t => {
    const pending = { id: 'u1', role: 'STUDENT', status: 'ACTIVE', emailVerified: false };
    const { submit, writes, otherEvents, sendOtp } = fixture(t, method === 'update' ? pending : null);
    const res = await submit({ ...accepted, extra: form.password });
    assert.equal(res.code, 201);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].method, method);
    if (method === 'update') assert.deepEqual(writes[0].where, { ...pending, socialIdentities: { none: {} } });
    const receipt = writes[0].data.securityEvents.create;
    assert.equal(receipt.eventType, 'REGISTER');
    assert.deepEqual(receipt.details.consent, accepted);
    assert.equal(receipt.details.purpose, 'STUDENT_ACCOUNT');
    for (const secret of [form.password, form.studentCode, form.email, form.fullName, '192.0.2.1']) {
      assert.ok(!JSON.stringify(receipt).includes(secret));
    }
    assert.equal(sendOtp.mock.callCount(), 1);
    assert.deepEqual(otherEvents.mock.calls.map(call => call.arguments[0].data.eventType), ['OTP_SENT']);
  });
}

test('a failed receipt write prevents an OTP from being sent', async t => {
  const { submit, sendOtp } = fixture(t);
  prisma.user.create = async () => { throw new Error('write failed'); };
  await assert.rejects(submit(accepted), /write failed/);
  assert.equal(sendOtp.mock.callCount(), 0);
});

test('self-registration cannot attach consent to a staff, blocked or verified account', async t => {
  const existing = { id: 'u1', emailVerified: false, role: 'TEACHER', status: 'ACTIVE' };
  const { submit, writes, sendOtp } = fixture(t, existing);
  for (const [role, status, emailVerified] of [
    ['TEACHER', 'ACTIVE', false], ['ADMIN', 'ACTIVE', false],
    ['STUDENT', 'BLOCKED', false], ['STUDENT', 'ACTIVE', true],
  ]) {
    Object.assign(existing, { role, status, emailVerified });
    await assert.rejects(submit(accepted), { statusCode: 409 });
  }
  assert.equal(writes.length, 0);
  assert.equal(sendOtp.mock.callCount(), 0);
});
