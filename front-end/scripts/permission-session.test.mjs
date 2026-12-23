import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const stored = new Map([['user', JSON.stringify({ id: 'old', role: 'ADMIN' })]]);
const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: key => stored.delete(key),
  },
});

try {
  const { default: auth, clearUser } = await server.ssrLoadModule('/src/store/slices/auth.slice.ts');
  const { publicApi, privateApi } = await server.ssrLoadModule('/src/utils/axiosInstance.ts');
  assert.equal(auth(undefined, { type: 'init' }).user, null, 'a cached role without a token is anonymous');

  const expired = config => Object.assign(new Error('expired'), { config, response: { status: 410, data: {} } });
  const success = (config, data) => ({ status: 200, statusText: 'OK', config, headers: {}, data });
  let refreshes = 0;
  publicApi.defaults.adapter = async config => {
    assert.equal(config.url, '/auth/refresh_token');
    refreshes++;
    return success(config, { accessToken: 'new' });
  };
  privateApi.defaults.adapter = async config => {
    if (config.headers.Authorization === 'Bearer old') throw expired(config);
    return success(config, config.headers.Authorization);
  };

  stored.set('token', 'old');
  stored.set('refreshToken', 'refresh');
  assert.equal((await privateApi.get('/auth/me')).data, 'Bearer new');
  assert.equal(refreshes, 1);
  auth(undefined, clearUser());
  assert.equal(stored.size, 0);
  assert.equal((await privateApi.get('/auth/me')).data, undefined, 'no previous bearer after logout');

  stored.set('accessToken', 'old');
  stored.set('refreshToken', 'refresh');
  publicApi.defaults.adapter = async config => {
    stored.set('accessToken', 'other-account');
    stored.set('refreshToken', 'other-refresh');
    return success(config, { accessToken: 'stale' });
  };
  await assert.rejects(privateApi.get('/auth/me'), { code: 'ERR_CANCELED' });
  assert.equal(stored.get('accessToken'), 'other-account');
  assert.equal(stored.get('refreshToken'), 'other-refresh');
  console.log('Cached roles, token refresh, logout and account changes passed.');
} finally {
  if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
  else delete globalThis.localStorage;
  await server.close();
}
