import test from 'node:test';
import assert from 'node:assert/strict';

import { signAccessToken } from '../../../shared/jwt.ts';
import { handleMiguriSoldOutImport, MAX_SOLDOUT_IMPORT_CELLS } from './manage-miguri.ts';

const JWT_SECRET = 'test-secret-that-is-not-used-in-production';
const SYNC_SECRET = 'sync-secret-for-tests';

function fakeEnv(overrides = {}) {
  const writes = [];
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    async first() { return { maxRound: null }; },
    async all() { return { results: [] }; },
    async run() { writes.push({ sql, args }); return { meta: { changes: 1 } }; },
  });
  return { env: { JWT_SECRET, MIGURI_SYNC_SECRET: SYNC_SECRET, MIGURI_DB: { prepare: (sql) => statement(sql) }, ...overrides }, writes };
}

const cell = { date: '2026-06-14', slot: 1, member: '山下 瞳月' };

function importRequest(headers = {}, body = { eventSlug: 'sakurazaka_202606', cells: [cell] }) {
  return new Request('https://api.46log.com/api/miguri/soldout-import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const cookieFor = async (role) => ({ Cookie: `access_token=${await signAccessToken('user-1', role, JWT_SECRET)}` });

test('sold-out import is refused for anonymous and non-admin callers', async () => {
  const rejected = [
    {},
    { Cookie: 'access_token=garbage' },
    { 'x-miguri-sync-secret': 'wrong' },
    await cookieFor('member'),
    await cookieFor('verified'),
    await cookieFor('translator'),
  ];
  for (const headers of rejected) {
    const { env, writes } = fakeEnv();
    const res = await handleMiguriSoldOutImport(importRequest(headers), env);
    assert.equal(res.status, 403, JSON.stringify(headers));
    assert.equal((await res.json()).success, false);
    assert.deepEqual(writes, []);
  }

  // An unset secret must not match an empty header.
  const { env, writes } = fakeEnv({ MIGURI_SYNC_SECRET: '' });
  assert.equal((await handleMiguriSoldOutImport(importRequest({ 'x-miguri-sync-secret': '' }), env)).status, 403);
  assert.deepEqual(writes, []);
});

test('sold-out import accepts the sync secret or an admin session', async () => {
  for (const headers of [{ 'x-miguri-sync-secret': SYNC_SECRET }, await cookieFor('admin')]) {
    const { env, writes } = fakeEnv();
    const res = await handleMiguriSoldOutImport(importRequest(headers), env);
    assert.equal(res.status, 200);
    assert.deepEqual((await res.json()).data, { roundNumber: 1, newCells: 1, totalCells: 1 });
    assert.equal(writes.length, 2);
    assert.deepEqual(writes[1].args, ['sakurazaka_202606', 1, '2026-06-14', 1, '山下瞳月']);
  }
});

test('sold-out import rejects an oversized cells array before writing', async () => {
  const headers = { 'x-miguri-sync-secret': SYNC_SECRET };
  const cells = (n) => Array.from({ length: n }, (_, i) => ({ date: '2026-06-14', slot: i + 1, member: '山下瞳月' }));

  const over = fakeEnv();
  const res = await handleMiguriSoldOutImport(importRequest(headers, { eventSlug: 'e', cells: cells(MAX_SOLDOUT_IMPORT_CELLS + 1) }), over.env);
  assert.equal(res.status, 400);
  assert.deepEqual(over.writes, []);

  const atLimit = fakeEnv();
  assert.equal((await handleMiguriSoldOutImport(importRequest(headers, { eventSlug: 'e', cells: cells(MAX_SOLDOUT_IMPORT_CELLS) }), atLimit.env)).status, 200);
  assert.equal(atLimit.writes.length, MAX_SOLDOUT_IMPORT_CELLS + 1);
});
