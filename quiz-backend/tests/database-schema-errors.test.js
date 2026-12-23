import assert from 'node:assert/strict';
import { test } from 'node:test';
import { errorHandlingMiddleware } from '../src/middlewares/errorHandlingMiddleware.js';

test('missing Prisma tables or columns return 503 without leaking database details', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  for (const code of ['P2021', 'P2022']) {
    const response = {
      status(statusCode) { this.statusCode = statusCode; return this; },
      json(body) { this.body = body; return this; },
    };
    const error = Object.assign(new Error('public.SystemNotification runtime details'), {
      name: 'PrismaClientKnownRequestError',
      code,
      meta: { modelName: 'SystemNotification' },
    });
    errorHandlingMiddleware(error, {}, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.code, 'DATABASE_SCHEMA_OUTDATED');
    assert.equal(response.body.statusCode, 503);
    assert.ok(!JSON.stringify(response.body).includes('SystemNotification'));
    assert.equal(response.body.stack, undefined);
  }
  assert.equal(log.mock.callCount(), 2);
});
