import test from 'node:test';
import assert from 'node:assert/strict';

import { saveProblem } from './onboarding-save.ts';

const unauthorized = { success: false, error: 'unauthorized', httpStatus: 401 };

test('a 401 is an expired session only for someone who was signed in', () => {
  assert.equal(saveProblem(unauthorized, true), 'expired');
  assert.equal(saveProblem(unauthorized, false), null);
});

test('other failures are lost saves, and a success is not a problem', () => {
  assert.equal(saveProblem({ success: false, error: 'network_error' }, true), 'failed');
  assert.equal(saveProblem({ success: false, httpStatus: 500 }, false), 'failed');
  assert.equal(saveProblem({ success: true, httpStatus: 200 }, true), null);
});
