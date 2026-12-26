import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../../functions/api/proxy-image.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const image = () => new Response(PNG, { headers: { 'content-type': 'image/png' } });
const redirect = (location, status = 302) => new Response(null, { status, headers: { location } });

// Runs the Function with `routes` (URL -> () => Response) as the only reachable upstream.
async function proxy(target, routes = {}) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, redirect: init?.redirect });
    assert.ok(routes[url], 'unexpected upstream request: ' + url);
    return routes[url]();
  };
  try {
    const request = new Request('https://46log.com/api/proxy-image?url=' + encodeURIComponent(target));
    return { response: await onRequest({ request }), calls };
  } finally {
    globalThis.fetch = original;
  }
}

test('an http target is refused without any upstream request', async () => {
  const { response, calls } = await proxy('http://www.nogizaka46.com/a.png');
  assert.equal(response.status, 403);
  assert.deepEqual(calls, []);
});

test('an allowed https image is served', async () => {
  const url = 'https://www.nogizaka46.com/a.png';
  const { response, calls } = await proxy(url, { [url]: image });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=86400, s-maxage=86400');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), PNG);
  assert.deepEqual(calls, [{ url, redirect: 'manual' }]);
});

test('a redirect to a host outside the allowlist is refused and never requested', async () => {
  const url = 'https://www.nogizaka46.com/a.png';
  const { response, calls } = await proxy(url, { [url]: () => redirect('https://evil.test/a.png') });
  assert.equal(response.status, 403);
  assert.deepEqual(calls.map(c => c.url), [url]);
});

test('a redirect to plain http is refused and never requested', async () => {
  const url = 'https://www.nogizaka46.com/a.png';
  const { response, calls } = await proxy(url, { [url]: () => redirect('http://www.nogizaka46.com/a.png', 301) });
  assert.equal(response.status, 403);
  assert.deepEqual(calls.map(c => c.url), [url]);
});

test('redirects inside the allowlist are followed, relative ones included', async () => {
  const first = 'https://sakurazaka46.com/a.png';
  const second = 'https://www.sakurazaka46.com/a.png';
  const third = 'https://www.sakurazaka46.com/images/b.png';
  const { response, calls } = await proxy(first, {
    [first]: () => redirect(second, 301),
    [second]: () => redirect('/images/b.png'),
    [third]: image,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), PNG);
  assert.deepEqual(calls.map(c => c.url), [first, second, third]);
  assert.ok(calls.every(c => c.redirect === 'manual'));
});

test('a redirect loop stops after a few hops', async () => {
  const url = 'https://www.nogizaka46.com/a.png';
  const { response, calls } = await proxy(url, { [url]: () => redirect(url) });
  assert.equal(response.status, 502);
  assert.equal(calls.length, 4);
});
