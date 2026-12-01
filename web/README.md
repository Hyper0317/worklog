# WorkLog Web

个人工作记录与会议统计 Web 应用。技术协议见上级目录 `tech-protocol-02-frontend.md`。

## 本地开发

```bash
npm install
cp .env.example .env.local   # 填入 NEXT_PUBLIC_SUPABASE_URL / ANON
npm run dev                  # http://localhost:3000（dev 产物目录 .next-dev，与生产构建隔离）
```

## 脚本

- `npm run build` / `npm start`：生产构建与运行
- `npm run typecheck`：严格类型检查
- `npm test`：Vitest 单测（当前覆盖会议导入解析器，20 用例）
- `npx playwright test`：端到端（首次需 `npx playwright install chromium`）

## 环境变量

仅两个公开变量（浏览器 anon key，受 RLS 保护）。service role key 只允许出现在本地维护脚本，禁止进入仓库或站点环境变量。

## 部署（Netlify）

1. Netlify 中 Add new site → Import an existing project（或先把 `worklog/web` 推到 Git 仓库）。
2. Build command `npm run build`，Publish directory `.next`——仓库已含 `netlify.toml` 与 Next runtime 插件，通常自动识别。
3. Site settings → Environment variables 配置：
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. 部署后：
   - 用 `worklog/probe-access.html` 在公司 WiFi 与手机流量复测真实域名可达性（验收第 16 条）。
   - Supabase Dashboard → Authentication → URL Configuration 添加该站点 URL。
5. xlsx 依赖以 `vendor/xlsx-0.20.3.tgz` 随仓库提供，无需访问外网安装。

## 目录约定

- `src/lib/db`：数据访问；`src/lib/domain`：枚举与日期；业务口径只存在数据库 RPC，前端不复制。
- `src/lib/import`：会议解析纯函数；`src/lib/photos`：压缩；`src/lib/export`：ZIP 导出；`src/lib/drafts`：IndexedDB 草稿。
