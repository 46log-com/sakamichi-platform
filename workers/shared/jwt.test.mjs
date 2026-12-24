import assert from 'node:assert/strict';
import test from 'node:test';

import * as sharedJwt from './jwt.ts';
import * as authJwt from '../auth/src/utils/jwt.ts';

const secret = 'test-secret-that-is-not-used-in-production';

for (const [name, jwt] of [['shared', sharedJwt], ['auth', authJwt]]) {
  test(`${name} verifyAccessToken treats malformed tokens as invalid instead of throwing`, async () => {
    const good = await jwt.signAccessToken('user-1', 'member', secret);
    assert.equal((await jwt.verifyAccessToken(good, secret))?.sub, 'user-1');

    const [header, payload] = good.split('.');
    const malformed = [
      'a.b.c',
      `${header}.${payload}.!!!not-base64!!!`,
      `${header}.${payload}.%E0%A4%A`,
      `${header}.${payload}.`,
      '..',
      'garbage',
    ];
    for (const token of malformed) {
      assert.equal(await jwt.verifyAccessToken(token, secret), null, token);
    }
  });
}

test('auth verifyEmergencyRefreshToken treats malformed tokens as invalid instead of throwing', async () => {
  assert.equal(await authJwt.verifyEmergencyRefreshToken('a.b.!!!', secret), null);
});
