import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./GoogleAnalytics.astro', import.meta.url), 'utf8');
const constants = readFileSync(new URL('../../utils/constants.ts', import.meta.url), 'utf8');
const privacy = readFileSync(new URL('../../pages/privacy.astro', import.meta.url), 'utf8');
const layouts = ['BaseLayout', 'BlogLayout'].map((name) => readFileSync(new URL(`../../layouts/${name}.astro`, import.meta.url), 'utf8'));

test('GA4 loads only on 46log.com with an ID, never under Do Not Track / GPC', () => {
  assert.match(constants, /export const GA4_MEASUREMENT_ID = '(?:G-[A-Z0-9]+)?';/);
  assert.match(source, /location\.hostname === '46log\.com' && !location\.pathname\.startsWith\('\/auth\/'\)/);
  assert.match(source, /GA4_MEASUREMENT_ID && allowedPage && !optedOut/);
  assert.match(source, /doNotTrack === '1' \|\| nav\.globalPrivacyControl === true/);
  for (const layout of layouts) assert.match(layout, /<GoogleAnalytics \/>/);
});

test('GA4 gets no account, no Google signals, and counts page views itself', () => {
  assert.match(source, /allow_google_signals: false, allow_ad_personalization_signals: false/);
  assert.match(source, /page_location: location\.origin \+ location\.pathname/);
  assert.doesNotMatch(source, /'page_view'|send_page_view/);
  assert.doesNotMatch(source, /user_id|\$auth|access_token/);
});

test('the privacy policy describes Google Analytics in both languages', () => {
  for (const text of ['Google Analytics 4', '_ga_*', 'Google Analytics 的用户级数据保留 2 个月', 'gaoptout']) assert.ok(privacy.includes(text), text);
  assert.doesNotMatch(privacy, /不使用第三方分析服务|no third-party analytics service/);
});
