import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const stored = new Map([['user', JSON.stringify({ id: 'old', role: 'ADMIN' })]]);
const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
const location = { pathname: '/', href: '/' };
Object.defineProperty(globalThis, 'window', { configurable: true, value: { location } });
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: key => stored.delete(key),
  },
});

try {
  const { default: auth, clearUser, setUser } = await server.ssrLoadModule('/src/store/slices/auth.slice.ts');
  const { store } = await server.ssrLoadModule('/src/store/index.ts');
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

  const user = { id: 'test-home', name: 'Test student', role: 'STUDENT', email: 'student@example.invalid' };
  stored.set('accessToken', 'old');
  stored.set('refreshToken', 'home-refresh');
  store.dispatch(setUser(user));
  publicApi.defaults.adapter = async (config) => {
    assert.equal(config.timeout, 10000);
    throw Object.assign(new Error('unavailable'), { config, isAxiosError: true, response: { status: 503 } });
  };
  await assert.rejects(privateApi.get('/auth/me'), /unavailable/);
  assert.equal(store.getState().auth.user.id, user.id);
  assert.equal(stored.get('refreshToken'), 'home-refresh');
  assert.equal(location.href, '/');

  publicApi.defaults.adapter = async (config) => {
    throw Object.assign(new Error('revoked'), { config, isAxiosError: true, response: { status: 401 } });
  };
  await assert.rejects(privateApi.get('/auth/me'), /revoked/);
  assert.equal(store.getState().auth.user, null);
  assert.equal(stored.size, 0);
  assert.equal(location.href, '/');

  location.pathname = '/profile';
  stored.set('accessToken', 'old');
  store.dispatch(setUser(user));
  await assert.rejects(privateApi.get('/auth/me'), /expired/);
  assert.equal(location.href, '/login');
  assert.equal(store.getState().auth.user, null);
  console.log('Cached roles, token refresh, logout and account changes passed.');
} finally {
  if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
  else delete globalThis.localStorage;
  if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor);
  else delete globalThis.window;
  await server.close();
}
