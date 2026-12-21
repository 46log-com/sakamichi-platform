// 订单核对 (2026-12-18; default on from extension 1.1.29.8, 2026-12-21): the ORDER_CHECK message and the small print.
import test from 'node:test';
import assert from 'node:assert/strict';
import { miguriMessages } from '../../i18n/miguri.ts';

const listeners = [], posted = [];
globalThis.window = {
  location: { origin: 'https://46log.com' },
  addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); },
  removeEventListener: () => {},
  postMessage: (message) => posted.push(message),
};
const { subscribeMiguriExtension } = await import('./miguri-extension.ts');
const last = (state) => ({ state, orders: 19, pages: 2, at: '2026-12-18T10:00:00.000Z' });

test('only a well-formed ORDER_CHECK from the extension reaches the page', () => {
  const events = [];
  subscribeMiguriExtension((event) => events.push(event));
  const send = (data, extra = {}) => listeners.at(-1)({ source: globalThis.window, origin: 'https://46log.com', data, ...extra });
  const message = (orderCheck) => ({ source: '46log-miguri-extension', type: 'ORDER_CHECK', orderCheck });
  send(message({ enabled: true, last: { ...last('checked'), html: '<p>x</p>' } }));
  send(message({ enabled: 'yes' }));
  send(message({ enabled: false, last: { state: 'other' } }));
  send(message({ enabled: true, last: last('checked') }), { origin: 'https://evil.invalid' });
  send({ ...message({ enabled: true, last: null }), source: 'someone-else' });
  assert.deepEqual(events, [
    { type: 'ORDER_CHECK', orderCheck: { enabled: true, last: last('checked') } },
    { type: 'ORDER_CHECK', orderCheck: { enabled: false, last: null } },
  ]);
});

test('unverified Music wins are one line of small print, and the footnote says orders stay on the computer', () => {
  for (const [lang, text] of Object.entries(miguriMessages)) {
    assert.match(text.musicUnverified, /\{n\}/, lang);
    assert.doesNotMatch(text.musicUnverified, /选项|オプション|options/, lang);
    assert.match(text.footnote, /forTUNE/, lang);
    assert.ok(!Object.keys(text).some((key) => key.startsWith('orderCheck')), lang);
  }
});
