import assert from 'node:assert/strict';
import test from 'node:test';

import worker from './index.ts';

const ALLOWED_ORIGINS = 'https://46log.com,https://sakamichi-platform-test.pages.dev,http://localhost:4321';

/** Minimal R2 bucket: one object, with the conditional-get semantics of `onlyIf` (no body when a precondition fails). */
function fakeBucket() {
  const object = { key: 'show/ep1.mp4', size: 5, httpEtag: '"abc"', uploaded: new Date('2026-06-01T00:00:00Z') };
  return {
    async get(key, options = {}) {
      if (key !== object.key) return null;
      const meta = { ...object, writeHttpMetadata: (headers) => headers.set('Content-Type', 'video/mp4') };
      const h = options.onlyIf;
      const failed = h && (
        (h.has('If-Match') && h.get('If-Match') !== object.httpEtag)
        || (h.has('If-None-Match') && h.get('If-None-Match') === object.httpEtag)
        || (h.has('If-Unmodified-Since') && object.uploaded > new Date(h.get('If-Unmodified-Since')))
        || (h.has('If-Modified-Since') && object.uploaded <= new Date(h.get('If-Modified-Since')))
      );
      return failed ? meta : { ...meta, body: 'hello' };
    },
  };
}

function get(headers = {}, country = '') {
  const request = Object.assign(new Request('https://r2.46log.com/show/ep1.mp4', { headers }), { cf: { country } });
  return worker.fetch(request, { VIDEO_BUCKET: fakeBucket(), ALLOWED_ORIGINS, FETCH_SECRET: 's' });
}

test('regional restriction only exempts requests whose Origin or Referer is exactly an allowed origin', async () => {
  const allowed = [
    { Origin: 'https://46log.com' },
    { Referer: 'https://46log.com/video/?show=sokokyoku' },
    { Origin: 'http://localhost:4321' },
    { Referer: 'https://sakamichi-platform-test.pages.dev/video' },
  ];
  for (const headers of allowed) assert.equal((await get(headers, 'JP')).status, 200, JSON.stringify(headers));

  const refused = [
    {},
    { Origin: 'https://46log.com.example.net' },
    { Referer: 'https://46log.com.example.net/video' },
    { Referer: 'https://46log.com@example.net/video' },
    { Origin: 'https://46log.community' },
    { Origin: 'http://localhost:43210' },
    { Origin: 'null' },
    { Referer: 'not a url' },
  ];
  for (const headers of refused) assert.equal((await get(headers, 'JP')).status, 403, JSON.stringify(headers));

  // Other regions are not restricted.
  assert.equal((await get({}, 'TW')).status, 200);
});

test('a failed precondition answers 304 or 412 with validators instead of an empty 200', async () => {
  const notModified = [
    { 'If-None-Match': '"abc"' },
    { 'If-Modified-Since': 'Tue, 02 Jun 2026 00:00:00 GMT' },
  ];
  const preconditionFailed = [
    { 'If-Match': '"other"' },
    { 'If-Unmodified-Since': 'Sun, 31 May 2026 00:00:00 GMT' },
  ];
  for (const [status, cases] of [[304, notModified], [412, preconditionFailed]]) {
    for (const headers of cases) {
      const res = await get(headers);
      assert.equal(res.status, status, JSON.stringify(headers));
      assert.equal(res.headers.get('etag'), '"abc"');
      assert.equal(res.headers.get('Last-Modified'), 'Mon, 01 Jun 2026 00:00:00 GMT');
      assert.equal(res.headers.get('Content-Length'), null);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://46log.com');
      assert.equal(await res.text(), '');
    }
  }

  // Preconditions that hold, and unconditional requests, still return the body.
  for (const headers of [{}, { 'If-None-Match': '"other"' }, { 'If-Match': '"abc"' }]) {
    const res = await get(headers);
    assert.equal(res.status, 200, JSON.stringify(headers));
    assert.equal(res.headers.get('Content-Length'), '5');
    assert.equal(await res.text(), 'hello');
  }
});
