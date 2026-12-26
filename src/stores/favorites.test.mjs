import test from 'node:test';
import assert from 'node:assert/strict';

// favorites.ts only talks to storage and the server in a browser; give it the two globals it reads.
const storage = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => { storage.set(key, String(value)); },
  removeItem: (key) => { storage.delete(key); },
};

const { $auth } = await import('./auth.ts');
const { $favorites, initFavorites, replaceFavorites } = await import('./favorites.ts');

const LS_KEY = 'sakamichi_favorites';
const signedOut = { ...$auth.get() };
const signedIn = { ...signedOut, isLoggedIn: true, userId: 'u1', email: 'u1@example.com', role: 'member', initialized: true };
const local = [{ name: '山川宇衣', group: '日向坂46', imageUrl: 'local.jpg', addedAt: 10 }];
const remote = [
  { name: '高井俐香', group: '日向坂46', imageUrl: 'remote-a.jpg', addedAt: 20 },
  { name: '佐藤優羽', group: '日向坂46', imageUrl: 'remote-b.jpg', addedAt: 30 },
];
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Replaces fetch with `handler(path, method)` and returns the list of `METHOD path` requests. */
function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(String(url)).pathname;
    const method = options.method || 'GET';
    calls.push(`${method} ${path}`);
    return handler(path, method);
  };
  return calls;
}
const favoritesCalls = (calls, method) => calls.filter((call) => call.startsWith(`${method} `) && call.endsWith('/favorites'));

const realFetch = globalThis.fetch;
const realError = console.error;
test.beforeEach(() => {
  console.error = () => {};
  mockFetch(() => json({ success: false, error: 'unauthorized' }, 401));
  $auth.set({ ...signedOut });
  storage.clear();
  storage.set(LS_KEY, JSON.stringify(local));
});
test.afterEach(() => { globalThis.fetch = realFetch; console.error = realError; });

test('a failed favorites request does not overwrite the server with local favorites', async () => {
  const calls = mockFetch((path) => {
    if (path.endsWith('/favorites')) throw new TypeError('fetch failed');
    return json({ success: true, data: { oshiMember: null, followedMembers: [] } });
  });
  $auth.set({ ...signedIn });
  await initFavorites();

  assert.equal(favoritesCalls(calls, 'GET').length, 1);
  assert.deepEqual(favoritesCalls(calls, 'PUT'), []);
  assert.deepEqual(JSON.parse(storage.get(LS_KEY)), local);

  // The user was not marked as hydrated, so the next call asks the server again and merges.
  const retryCalls = mockFetch((path, method) => {
    if (method === 'PUT') return json({ success: true });
    if (path.endsWith('/favorites')) return json({ success: true, data: { favorites: remote } });
    return json({ success: true, data: { oshiMember: null, followedMembers: [] } });
  });
  $auth.set({ ...signedIn });
  await initFavorites();

  assert.equal(favoritesCalls(retryCalls, 'GET').length, 1);
  assert.deepEqual($favorites.get().map((favorite) => favorite.name).sort(), ['山川宇衣', '高井俐香', '佐藤優羽'].sort());
});

test('a server error answer for favorites does not trigger a backfill either', async () => {
  const calls = mockFetch((path) => {
    if (path.endsWith('/favorites')) return json({ success: false, error: 'internal_error' }, 500);
    return json({ success: true, data: { oshiMember: null, followedMembers: [] } });
  });
  $auth.set({ ...signedIn });
  await initFavorites();
  assert.deepEqual(favoritesCalls(calls, 'PUT'), []);
});

test('local favorites are still backfilled when the server list is really empty', async () => {
  const calls = mockFetch((path, method) => {
    if (method === 'PUT') return json({ success: true });
    if (path.endsWith('/favorites')) return json({ success: true, data: { favorites: [] } });
    return json({ success: true, data: { oshiMember: null, followedMembers: [] } });
  });
  $auth.set({ ...signedIn });
  await initFavorites();
  assert.equal(favoritesCalls(calls, 'PUT').length, 1);
});

test('replaceFavorites can update the local list without another server write', async () => {
  const calls = mockFetch((path, method) => {
    if (method === 'PUT') return json({ success: true });
    if (path.endsWith('/favorites')) return json({ success: true, data: { favorites: remote } });
    return json({ success: true, data: { oshiMember: null, followedMembers: [] } });
  });
  $auth.set({ ...signedIn });
  await initFavorites();
  calls.length = 0;

  replaceFavorites(local, { syncRemote: false });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(favoritesCalls(calls, 'PUT'), []);
  assert.deepEqual($favorites.get().map((favorite) => favorite.name), ['山川宇衣']);
  assert.deepEqual(JSON.parse(storage.get(LS_KEY)).map((favorite) => favorite.name), ['山川宇衣']);

  replaceFavorites(local);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(favoritesCalls(calls, 'PUT').length, 1);
});
