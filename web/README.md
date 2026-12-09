# WorkLog Web

个人工作记录与会议统计 Web 应用。技术协议见上级目录 `tech-protocol-02-frontend.md`。

## 本地开发

```bash
npm install
cp .env.example .env.local
npm run dev
```

本地开发默认地址为 `http://localhost:3000/`。`NEXT_PUBLIC_BASE_PATH` 在本地保持为空。

## 静态构建与预览

```bash
npm run build
npm start
```

`npm run build` 输出到 `out/`，`npm start` 使用 `scripts/serve-static.mjs` 服务静态文件。应用不再使用 `next start`。

## 测试

- `npm run typecheck`：严格类型检查
- `npm test`：Vitest 单元测试
- `npx playwright test`：Playwright E2E 测试

## GitHub Pages 部署

项目通过 `gh-pages` 静态分支发布到：

```text
https://hyper0317.github.io/worklog/
```

首次发布前在 `web/.env.local` 配置 `NEXT_PUBLIC_SUPABASE_URL` 和 `NEXT_PUBLIC_SUPABASE_ANON_KEY`。在项目根目录运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Publish-GitHubPages.ps1
```

脚本固定使用 `NEXT_PUBLIC_BASE_PATH=/worklog` 构建，写入 `.nojekyll`，并发布到 `gh-pages` 分支。GitHub Pages Source 使用 `gh-pages` 分支和 `/` 根目录。

Supabase Dashboard 的 Authentication URL Configuration 需要加入：

```text
https://hyper0317.github.io/worklog/
```

## 安全约束

- 只允许 `NEXT_PUBLIC_SUPABASE_URL` 和 anon key 进入静态构建。
- service role key、真实登录密码和本地 `.env.local` 不得进入仓库。
- 数据安全依赖 Supabase Auth 与 RLS，不能依赖前端登录页提供访问控制。

## 目录约定

- `src/lib/db`：数据访问
- `src/lib/domain`：业务日期与枚举
- `src/lib/import`：会议导入解析
- `src/lib/photos`：照片压缩
- `src/lib/export`：ZIP 导出
- `src/lib/drafts`：IndexedDB 草稿
