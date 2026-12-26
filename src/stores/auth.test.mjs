import test from 'node:test';
import assert from 'node:assert/strict';

import { $auth, initAuth } from './auth.ts';

const user = {
  id: 'u1', email: 'u1@example.com', displayName: 'U1', avatarUrl: null, role: 'verified',
  isFirstLogin: false, oshiMember: null, verificationStatus: 'approved', geoStatus: null, paymentStatus: null,
};
const signedOut = { ...$auth.get() };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Replaces fetch with `handler(path)` and returns the list of requested paths. */
function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url) => {
    const path = new URL(String(url)).pathname;
    calls.push(path);
    return handler(path);
  };
  return calls;
}

const realFetch = globalThis.fetch;
const realError = console.error;
test.beforeEach(() => { $auth.set({ ...signedOut }); console.error = () => {}; });
test.afterEach(() => { globalThis.fetch = realFetch; console.error = realError; });

async function signIn() {
  mockFetch(() => json({ success: true, data: { user } }));
  await initAuth();
  assert.equal($auth.get().isLoggedIn, true);
}

test('initAuth stores the user and marks the state as initialized', async () => {
  assert.equal($auth.get().initialized, false);
  await signIn();
  assert.equal($auth.get().userId, 'u1');
  assert.equal($auth.get().initialized, true);
  assert.equal($auth.get().loading, false);
});

test('initAuth keeps a signed-in user when /me fails with a network error', async () => {
  await signIn();
  mockFetch(() => { throw new TypeError('fetch failed'); });
  await initAuth();
  assert.equal($auth.get().isLoggedIn, true);
  assert.equal($auth.get().verificationStatus, 'approved');
  assert.equal($auth.get().loading, false);
});

test('initAuth keeps a signed-in user when /me answers with a non-JSON 5xx', async () => {
  await signIn();
  mockFetch(() => new Response('<html>Bad Gateway</html>', { status: 502 }));
  await initAuth();
  assert.equal($auth.get().isLoggedIn, true);
});

test('initAuth keeps a signed-in user when /me answers with a JSON 5xx', async () => {
  await signIn();
  mockFetch(() => json({ success: false, error: 'internal_error' }, 500));
  await initAuth();
  assert.equal($auth.get().isLoggedIn, true);
});

test('initAuth signs the user out when the server answers 401 and the refresh is rejected', async () => {
  await signIn();
  const calls = mockFetch((path) => path.endsWith('/refresh')
    ? json({ success: false, error: 'unauthorized' }, 401)
    : json({ success: false, error: 'unauthorized', message: 'unauthorized' }, 401));
  await initAuth();
  assert.equal(calls.filter((path) => path.endsWith('/refresh')).length, 1);
  assert.equal($auth.get().isLoggedIn, false);
  assert.equal($auth.get().userId, null);
  assert.equal($auth.get().initialized, true);
  assert.equal($auth.get().loading, false);
});

test('initAuth still retries /me after a successful token refresh', async () => {
  let meCalls = 0;
  mockFetch((path) => {
    if (path.endsWith('/refresh')) return json({ success: true });
    meCalls += 1;
    return meCalls === 1 ? json({ success: false, error: 'unauthorized' }, 401) : json({ success: true, data: { user } });
  });
  await initAuth();
  assert.equal(meCalls, 2);
  assert.equal($auth.get().isLoggedIn, true);
});

test('a cold-load network error leaves the state uninitialized and not loading', async () => {
  mockFetch(() => { throw new TypeError('fetch failed'); });
  await initAuth();
  assert.equal($auth.get().isLoggedIn, false);
  assert.equal($auth.get().loading, false);
  assert.equal($auth.get().initialized, false);
});

test('concurrent initAuth calls share one /me request', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const calls = mockFetch(async () => { await gate; return json({ success: true, data: { user } }); });
  const pending = [initAuth(), initAuth(), initAuth()];
  release();
  await Promise.all(pending);
  assert.equal(calls.length, 1);
  assert.equal($auth.get().isLoggedIn, true);

  await initAuth();
  assert.equal(calls.length, 2, 'a later call revalidates again');
});

test('initAuth revalidates a signed-in user without entering the loading state', async () => {
  await signIn();
  const seen = [];
  const stop = $auth.listen((state) => seen.push(state.loading));
  mockFetch(() => json({ success: true, data: { user } }));
  await initAuth();
  stop();
  assert.ok(seen.length > 0);
  assert.ok(seen.every((loading) => loading === false));
});

test('initAuth shows the loading state while a signed-out visitor is checked', async () => {
  const seen = [];
  const stop = $auth.listen((state) => seen.push(state.loading));
  mockFetch(() => json({ success: false, error: 'unauthorized' }, 401));
  await initAuth();
  stop();
  assert.equal(seen[0], true);
  assert.equal($auth.get().loading, false);
});

test('a first check that cannot reach the server is reported as unreachable, and a retry clears it', async () => {
  mockFetch(() => { throw new TypeError('fetch failed'); });
  await initAuth();
  assert.equal($auth.get().unreachable, true);
  assert.equal($auth.get().loading, false);
  await signIn();
  assert.equal($auth.get().unreachable, false);
});

test('a signed-in user is not shown as unreachable when a later check fails', async () => {
  await signIn();
  mockFetch(() => { throw new TypeError('fetch failed'); });
  await initAuth();
  assert.equal($auth.get().unreachable, false);
});
