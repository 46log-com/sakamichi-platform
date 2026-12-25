import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The dashboard copy lives in i18n/miguri.ts since it follows 日本語 (2026-10-26); zh is kept verbatim there.
const dashboardSource =
  readFileSync(new URL("./MiguriDashboard.tsx", import.meta.url), "utf8") +
  readFileSync(new URL("../../i18n/miguri.ts", import.meta.url), "utf8");
const prototypeSource = readFileSync(
  new URL("./MeguriPrototype.tsx", import.meta.url),
  "utf8",
);
const supportSource = readFileSync(
  new URL("../../pages/miguri-support.astro", import.meta.url),
  "utf8",
);

// The ZIP version moves with every extension release; read it from the download
// link and check every user-facing mention agrees, instead of pinning a number here.
const zipVersion = dashboardSource.match(/46log-miguri-sync\.zip\?v=(\d+\.\d+\.\d+\.\d+)/)?.[1];
const zipVersionPattern = (zipVersion ?? "").replaceAll(".", "\\.");
const withZipVersion = (template) => new RegExp(template.replace("VERSION", zipVersionPattern));

test("Extension ZIP version is consistent across dashboard and support page", () => {
  assert.ok(zipVersion, "dashboard links a versioned extension ZIP");
  const mentioned = (source) =>
    [...source.matchAll(/(?<![\d.])1\.1\.\d+\.\d+(?![\d.])/g)].map((m) => m[0]);
  for (const version of [...mentioned(dashboardSource), ...mentioned(supportSource)]) {
    assert.equal(version, zipVersion);
  }
});

test("Dashboard presents extension sync and removes legacy compatibility import", () => {
  assert.match(dashboardSource, withZipVersion("修复版 ZIP · vVERSION"));
  assert.match(dashboardSource, /MIN_RECOMMENDED_EXTENSION_VERSION = \[1, 1, 29, 3\]/);
  assert.match(dashboardSource, /安装最新版同步扩展/);
  assert.match(dashboardSource, /当前版本需要更新/);
  assert.match(dashboardSource, withZipVersion("vVERSION 支持多个 Meets 账号"));
  assert.match(dashboardSource, /extensionNeedsUpdate/);
  assert.match(dashboardSource, /startShop\(shop, lang\)/);
  assert.match(dashboardSource, /櫻坂46 GOODS · Plus Member/);
  assert.match(dashboardSource, /グッズ・FCを同期/);
  assert.match(dashboardSource, /同步周边与 FC/);
  assert.match(dashboardSource, /kdfpdlijajcjianjpffgnmodnmigckdh/);
  assert.match(dashboardSource, /从 Chrome Web Store 安装/);
  assert.match(dashboardSource, withZipVersion("下载 vVERSION ZIP"));
  assert.match(dashboardSource, /单轮超过 10/);
  assert.match(dashboardSource, /downloads\/46log-miguri-sync\.zip/);
  assert.match(supportSource, withZipVersion("修复版 ZIP · vVERSION"));
  assert.match(supportSource, /App Pay 可选同步与 Meets 多账号同步/);
  assert.match(supportSource, /若 Chrome Web Store 版本低于/);
  assert.match(supportSource, withZipVersion("下载 vVERSION ZIP"));
  assert.match(supportSource, /加载已解压的扩展程序/);
  assert.match(supportSource, withZipVersion("zip\\?v=VERSION"));
  assert.match(supportSource, /kdfpdlijajcjianjpffgnmodnmigckdh/);
  assert.doesNotMatch(supportSource, /等待更新/);
  assert.match(dashboardSource, /一键同步 Music \+ Meets/);
  assert.match(dashboardSource, /仅同步 Meets/);
  assert.match(dashboardSource, /浏览器运行时自动同步/);
  assert.match(dashboardSource, /限定盘折扣/);
  assert.match(dashboardSource, /type="range"/);
  assert.match(dashboardSource, /max="30"/);
  assert.match(dashboardSource, /MEETS_DISCOUNT_STORAGE_KEY/);
  assert.match(dashboardSource, /"Meets 支付合计"/);
  assert.match(dashboardSource, /サイン会支付/);
  assert.match(dashboardSource, /combinedMiguriEntries/);
  assert.match(dashboardSource, /\[periodEntries, selectedGroup\]/);
  assert.match(dashboardSource, /リアミ＋全国共同支付/);
  assert.match(dashboardSource, /formatYen\(combinedMiguriSpend\.paid\)/);
  assert.match(dashboardSource, /リアミ＋全国落选金额合计/);
  assert.match(dashboardSource, /formatYen\(combinedMiguriSpend\.lost\)/);
  assert.match(dashboardSource, /"实付金额"/);
  assert.match(dashboardSource, /落选金额合计/);
  assert.match(dashboardSource, /"实付合计"/);
  assert.match(dashboardSource, /サイン会一口需要多张碟，按官方 used 序列号张数计费/);
  assert.match(dashboardSource, /リアミ／全国每次用自己买的碟应募按 1 张碟计费，中没中都算进支付合计/);
  assert.match(dashboardSource, /<span>\{tr\("rescue"\)\}<\/span>/);
  assert.match(dashboardSource, /rescue: "保障应募"/);
  assert.match(dashboardSource, /Music 只统计已核实付款或保有的券；Meets 用自己买的碟应募的中没中都算，保障应募不重复计费/);
  assert.match(dashboardSource, /没收录的单曲用同步时官方页面的販売価格/);
  assert.match(dashboardSource, /落选金额计入支付合计及成员排行/);
  assert.match(dashboardSource, /支付金额/);
  assert.match(dashboardSource, /中签张数/);
  assert.match(dashboardSource, /中签率/);
  assert.match(dashboardSource, /单张成本/);
  assert.doesNotMatch(dashboardSource, /兼容导入/);
  assert.doesNotMatch(dashboardSource, /拖动安装旧版书签/);
  assert.doesNotMatch(dashboardSource, /使用粘贴导入/);
  assert.doesNotMatch(dashboardSource, /46log 不接收 forTUNE/);
});
