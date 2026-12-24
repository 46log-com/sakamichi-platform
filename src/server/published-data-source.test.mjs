import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as middleware } from '../../functions/_middleware.ts';
import { onRequest as seichiData } from '../../functions/api/seichi-data/[map].ts';

// Published data lives in the 46log-com organisation's repository.
const REPO = 'https://raw.githubusercontent.com/46log-com/sakamichi-platform/';

async function capture(run, respond) {
  const original = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (input) => {
    urls.push(String(input instanceof Request ? input.url : input));
    return respond();
  };
  try {
    return { response: await run(), urls };
  } finally {
    globalThis.fetch = original;
  }
}

test('middleware reads the released pages from the 46log-com repository', async () => {
  const sitemap = '<?xml version="1.0"?><urlset></urlset>';
  const { response, urls } = await capture(
    () => middleware({
      request: new Request('https://46log.com/sitemap.xml'),
      env: {}, data: {}, next: async () => new Response('fallback', { status: 500 }),
    }),
    () => new Response(sitemap),
  );
  assert.deepEqual(urls, [REPO + 'refs/heads/data/46log-public-pages/sitemap.xml']);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), sitemap);
});

for (const [map, file] of Object.entries({
  'yamakawa-ui': 'yamakawa-ui.geojson',
  oversea: 'oversea.geojson',
  sakurazaka: 'sakurazaka-all.geojson',
  hinatazaka: 'hinatazaka-all.geojson',
})) {
  test(`seichi-data/${map} reads ${file} from the 46log-com repository`, async () => {
    const { urls } = await capture(
      () => seichiData({ params: { map }, request: new Request('https://46log.com/api/seichi-data/' + map) }),
      () => new Response('{}'),
    );
    assert.deepEqual(urls, [REPO + 'sakamichi-platform/public/seichi/' + file]);
  });
}
