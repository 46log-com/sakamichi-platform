# AGENTS.md — 46log（sakamichi-platform）

## 分支
- **`sakamichi-platform` 是生产分支**。PR 都以它为目标；`master` 只是 GitHub 默认分支，不部署。
- Homeserver 每天约 4 次直接向生产分支推送 `public/seichi/hinatazaka-all.geojson`。合并或部署前先 `git fetch`。

## 发布
- **前端和 Pages Functions 自动部署**（`.github/workflows/deploy.yml`）：开 PR 跑全部 `*.test.mjs`、构建和 SEO 检查；合并到 `sakamichi-platform` 后再跑一遍，通过才部署到 46log.com。**合并 = 上线**，没得到用户同意不要合并。
- 只改上面那个圣巡文件的提交不触发部署：Function 直接从 GitHub 读取它。
- **Workers（`workers/*`）和 D1 迁移手动发布**，不要加进自动部署。先确认目标、备份和回退版本，再按部署地图操作。前端依赖新接口时，先发 Worker，再合并前端。
- 不要再从本机对生产分支执行 `wrangler pages deploy`，否则下一次合并会把它覆盖。仅当 GitHub Actions 不可用时手动部署，并且只部署已推送的提交。
- 预览：`npx wrangler pages deploy dist --project-name sakamichi-platform --branch=preview-<名字>`。
- 回退：Cloudflare → Pages → `sakamichi-platform` → Deployments，选上一个生产部署 Rollback；再在 Git 里 revert，否则下次合并又会上线。

## 密钥
- `CLOUDFLARE_API_TOKEN`（只有 Pages 编辑权限）和 `CLOUDFLARE_ACCOUNT_ID` 只放在 GitHub Environment `production`，它只允许 `sakamichi-platform` 分支使用。仓库是公开的：不要放到仓库级 Secrets，不要写进代码或日志，不要用 `pull_request_target`。

## 扩展 ZIP
- `public/downloads/46log-miguri-sync.zip` 来自 `miguri-sync-extension` 的 GitHub Release（中文包）。换包时同时更新 Dashboard、`src/i18n/miguri.ts`、支持页和公告弹窗里的版本号。

## 提交前
```sh
git ls-files -z '*.test.mjs' | xargs -0 node --test
npm run build && npm run check:seo
```
