# WorkLog 技术协议 02：前端与部署

- 日期：2026-12-01
- 状态：待评审
- 上游依据：`worklog/spec.md` v1.3、`tech-protocol-01-database.md`（已验收 54/54）
- 适用范围：Next.js 工程、鉴权、数据访问、导入解析、表单/草稿、照片、统计、导出、PWA、Netlify 部署与测试

## 0. 边界与原则

1. 前端**不写业务规则**：统计口径只调 `fn_wl_get_stats`；编号、去重、批次状态机、事务都在协议 01 的 RPC 内。前端只做：录入默认值、解析预览、展示、错误转译。
2. 枚举契约单一来源 = 数据库 CHECK。构建时用 `supabase gen types` 生成 `types/database.ts`；Zod schema 从生成类型派生，禁止手写第二份枚举。
3. 浏览器只有 anon key；service role 仅出现在 `scripts/` 维护脚本中。
4. 所有页面 `noindex`；除 `/login` 外全部需要登录态。
5. 中文界面；日期全部按 Asia/Shanghai 处理（date 类型本身无时区，避免任何 `new Date(str)` 本地解析，统一 `dayjs` + 自定义北京日期工具）。

## 1. 技术选型与版本

| 用途 | 选型 | 备注 |
|---|---|---|
| 框架 | Next.js 15（App Router、RSC） | 部署到 Netlify 官方 runtime |
| 语言 | TypeScript 5（strict） | |
| UI | Tailwind CSS 3.4 | 不用 v4（生态稳定优先） |
| 表单 | react-hook-form 7 + zod 3 + @hookform/resolvers | |
| Supabase | `@supabase/ssr` + `@supabase/supabase-js` | 不用已废弃的 auth-helpers |
| 本地草稿 | dexie 4（IndexedDB） | |
| 日期 | dayjs（isoWeek 插件） | 仅做展示与 ISO 周 |
| Excel/CSV | SheetJS `xlsx` 0.20.x | 从 `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` 安装 |
| ZIP | fflate | 导出包，纯浏览器压缩 |
| PWA | `@serwist/next`（workbox 继任，支持 Next 15） | 只缓存静态资源，**不缓存 API** |
| 测试 | Vitest（解析器/导出器单测）+ Playwright（E2E） | |

Netlify 适配：`@netlify/plugin-nextjs@latest`（Netlify 自动安装），`netlify.toml` 声明。

## 2. 工程结构

```text
worklog/web/
├── netlify.toml
├── .env.local                      # 仅 NEXT_PUBLIC_SUPABASE_URL / ANON（不入库）
├── .env.example
├── src/
│   ├── app/
│   │   ├── login/page.tsx          # 唯一公开页
│   │   ├── (app)/
│   │   │   ├── layout.tsx          # 左侧导航 + 顶部按钮 + 登录守卫
│   │   │   ├── page.tsx            # 工作台
│   │   │   ├── records/            # 工作记录时间线
│   │   │   ├── meetings/           # 月度导入整页 + 紧凑表 + 批次历史
│   │   │   ├── stats/              # 年/季/月统计
│   │   │   ├── export/             # 同步导出
│   │   │   └── settings/
│   │   └── robots.ts               # noindex
│   ├── components/
│   │   ├── work/                   # 工作弹窗、字段、照片上传
│   │   ├── meetings/               # 粘贴框、预览表、错误行、批次列表
│   │   ├── stats/  …
│   ├── lib/
│   │   ├── supabase/{client,server,middleware}.ts
│   │   ├── db/                     # 类型安全的查询与 RPC 封装
│   │   ├── domain/{enums,dates,defaults}.ts
│   │   ├── import/                 # 见第 6 章
│   │   ├── photos/                 # 见第 8 章
│   │   ├── export/                 # 见第 9 章
│   │   └── drafts/                 # dexie
│   └── types/database.ts          # 生成物
├── tests/
│   ├── unit/                       # vitest：解析器、日期、导出
│   ├── fixtures/                   # GB18030 CSV、坏行 xlsx、期望 JSON
│   └── e2e/                        # playwright，映射验收标准
└── scripts/gen-types.sh
```

## 3. 环境与类型生成

`.env.local`：

```text
NEXT_PUBLIC_SUPABASE_URL=https://iawepcvcqwvbfcfzvsme.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<wl-anon.txt 的内容>
```

Netlify 站点环境变量同名配置（Production + Deploy previews 一致）。

类型生成（需要 Management Token，仅在依赖/迁移变化时运行）：

```bash
SUPABASE_ACCESS_TOKEN=$(cat /d/claude/.secrets/supabase-mgmt-token.txt) \
  npx supabase@latest gen types typescript --project-id iawepcvcqwvbfcfzvsme \
  > src/types/database.ts
```

Zod 枚举以生成类型为源，例：

```ts
export const zStatus = z.enum(['未开始','推进中','待审核','已完成','暂停','取消']);
```

配套一个单测 `contract.test.ts`：拉取数据库 CHECK 定义（或维护脚本导出 JSON）与 Zod 枚举比对，漂移即构建失败。

## 4. 鉴权与会话（规格第 8 章）

- `lib/supabase/middleware.ts`：标准 `@supabase/ssr` middleware——每个路由 `getUser()` 刷新会话；未登录且路径非 `/login` → 重定向；已登录访问 `/login` → 工作台。
- 浏览器 client / 服务端 client 分别用 `@supabase/ssr` 的 `createBrowserClient` / `createServerClient`（cookie 存储）。
- 登录页只有邮箱 + 密码两个输入框和登录按钮；**没有注册链接、忘记密码链接**。登录失败只显示"邮箱或密码错误"（不区分）。
- 会话策略依赖 Supabase 默认 refresh token 长期有效；不做主动登出倒计时。
- `auth.onAuthStateChange`：收到 `SIGNED_OUT`/登录失效事件时，提示"登录已失效，请重新登录"，草稿保留（dexie 不随登出清理）。
- RLS/401 统一在 db 层拦截转译；RPC 返回的业务异常（如 `ROW_3_BAD_DEPARTMENT`）按第 11 章映射中文。

## 5. 数据访问层（`lib/db`）

- 一个 `db.ts` 封装 RPC 与表查询，全部带类型；组件不直接出现 `supabase.from(...)`。
- 工作记录创建只走 `fn_wl_create_work_record`；归档只走 `fn_wl_archive_work_record`；编辑走表 PATCH（受不可变列触发器保护，冲突时提示错误，不提供重试改写编号）。
- 会议写入只走 `fn_wl_import_meetings` / `fn_wl_revoke_meeting_import`；单条纠错 PATCH 四字段。
- 列表键集分页（规格 P1 落地）：
  - 工作：`(work_date desc, id desc)`，每页 30，"加载更多"；筛选/搜索作为 query params 同步 URL。
  - 模糊搜索：`ilike` 四字段 OR；不做高亮分词。
- 统计：年/季/月在客户端换算为 `[from,to]` 调 `fn_wl_get_stats`；三档选择器生成自然季度首日末日。

## 6. 会议导入解析器（最复杂的纯逻辑，单测全覆盖）

输入两种：粘贴文本（TSV，Excel/WPS 复制板）或文件（`.csv/.xlsx/.xls`）。

### 6.1 解析管线

```text
原始输入 → 解码 → 工作簿/TSV 成行 → 列定位 → 逐行解析归一化 → {validRows, errorRows, skippedByHeader}
```

1. 解码：
   - xlsx/xls：`XLSX.read(arrayBuffer, {type:'array'})`，取第一个 sheet，`sheet_to_json({header:1, raw:false})`。
   - csv：先读为 ArrayBuffer；BOM 检测 → `TextDecoder('utf-8')` 严格解码失败时回退 `TextDecoder('gb18030')`（浏览器/Node 原生支持）。再用 SheetJS `read(csvString,{type:'string'})` 复用行列切分，或轻量 CSV 解析（含引号转义）。
2. 列定位：第一行命中表头名（日期/会议名称/名称/归属部门/部门/时长/会议时长）→ 按名映射；否则按固定列序 1–4。
3. 跳过行：表头行；合计/总计行（首列含"合计/总计"，或日期列为空且时长列为类合计数字）；整行空白。
4. 逐行产出 `ParsedRow`：

```ts
type ParsedRow =
 | { ok: true; rowNo: number; meeting_date: string /*YYYY-MM-DD*/;
     meeting_name: string; department: '体系管理'|'POP'|'跨部门'; duration_minutes: number }
 | { ok: false; rowNo: number; raw: string[]; reason: string };
```

### 6.2 归一化规则（与 spec 6.3 一致，全部可单测）

- 日期：
  - `YYYY-MM-DD`、`YYYY/M/D`、`M月D日`（年份取所选统计月的年份）。
  - Excel 序列号（xlsx raw:false 已规避；仍兜底 1899-12-30 换算）。
  - 不在所选月份 `[first,last]` → 错误"日期不在 X 月内"。
- 部门映射表（trim、全半角空格不敏感）：
  - 体系管理：`体系管理/体系/体系部/质量管理体系`
  - POP：`POP/pop/Pop`（大小写不敏感）
  - 跨部门：`跨部门`
  - 其他 → 错误"无法识别的部门：xxx"，**不归类、不入库**。
- 时长：
  - `90`、`90分钟`、`1.5小时`/`1.5h`、`1:30`（=90）、`90min`。
  - 解析为正整数分钟；空/0/负/非数 → 错误。
- 名称：trim 后空 → 错误。

### 6.3 预览与提交

- 预览表只读：有效行可滚动查看；错误行置顶红色块，显示行号/四列原值/原因；存在错误行时"确认导入"按钮禁用（必须改源数据重新粘贴，与"错误行不入库"一致）。
- 顶部汇总：有效行数、总时长、三部门计数。
- 重复处理在服务端（追加模式 anti-join），前端不预判重复；提交返回的 `skipped_duplicates` 显示在结果提示中。
- 二次确认弹窗（替换模式）显示：删除 N 行 / 新增 M 行（N 来自预览时查询的当月存活数，M=有效行）；必须勾选确认或输入月份。
- 提交调用单个 RPC，loading 期间按钮禁用；失败按第 11 章展示，整批不写入由数据库保证。
- 批次历史列表：批次时间、模式、来源、新增/跳过/状态；`active` 批次显示"撤销本批"（二次确认），终态批次不可点。
- 紧凑表：单条编辑四字段（行内校验同解析器）、单条软删除（确认弹窗）。

## 7. 工作弹窗、默认值、快捷键、草稿

- 必录仅 3 个文本：项目/事项、做了什么、当前结果；其余全部有默认。
- 默认值来源（`localStorage` 键 `wl:lastDefaults`，非 IndexedDB）：workstream_id、project_name、work_type、my_role；status=推进中、highlight=一般、date=今天北京日。
- 编号：新建时显示"保存后自动生成"；保存成功 Toast 显示 display_id 与项目名（规格第 7 章）。
- "保存并继续"：成功后不清主线/类型/角色默认，清空三个文本与日期重置为今天，焦点回到项目字段。
- 快捷键：`N` 打开、`Ctrl/Cmd+Enter` 保存、`+Shift` 保存并继续、`Esc` 关闭。全局监听过滤 `input/textarea/select/contenteditable` 与模态嵌套；脏数据（dexie 中有草稿）时 Esc 弹一次确认。
- 草稿（Dexie schema v1）：
  - 表 `drafts: key(主键), payload, updatedAt`。
  - 新建草稿 key=`new`；编辑草稿 key=`rec:<id>`，两者独立。
  - 防抖 800ms 写入；保存成功后删除对应草稿；打开弹窗时若存在草稿，顶部显示"有未保存草稿（时间），恢复 / 丢弃"。
  - 保留期 30 天，应用启动时清理过期草稿（P1 决策落地）。
- 移动端：同一表单渲染为底部全宽 sheet（CSS + 媒体查询，不做第二套组件）。

## 8. 照片（规格第 9 章）

时序硬约束：**记录创建成功拿到 id 后才允许上传**；弹窗中照片区在保存前显示"保存记录后可添加照片"。

压缩管线（Web Worker 内执行，避免卡 UI）：

1. `createImageBitmap(file)` → 按最长边 1600 等比缩放到离屏 canvas。
2. `canvas.convertToBlob({type:'image/webp', quality})`（不支持时回退 `toBlob`）。
3. 质量阶梯 0.8 → 0.7 → 0.6，首个 ≤300KB 即采用；0.6 仍超限时以 0.6 结果放行，界面标注实际大小（如"312KB"）。
4. canvas 重编码天然去除 EXIF；另在选择时校验 MIME 以 `image/` 开头（服务端桶限定 image/webp）。
5. 上传：路径 `{uid}/work-records/{recordId}/{photoId}.webp`（photoId 用 crypto.randomUUID），先 `storage.from('wl-photos').upload(path, blob, {contentType:'image/webp'})`，再 insert `wl_photos`（含 size_bytes）。insert 失败则删除已传对象，保证不产生孤儿。
6. 读取：列表/详情统一通过 `createSignedUrl(path, 600)`；不用公链。
7. 删除：先 Storage 删对象、再删行；失败保留行并标注重试（维护脚本兜底，协议 01 第 9 章）。
8. 数量：已有 3 张时隐藏添加入口；DB 触发器是最终防线（V11）。

## 9. 统计页与导出包

- 统计页直接渲染 RPC 返回；占比注记"经四舍五入，合计可能非 100%"；`core_per_10h === null` 显示 `N/A`；七个工作主线固定行、零值补 0。
- 导出（规格第 10 章）范围选择月/季/年，客户端生成：
  - 查 work records（含 workstream 关联）、meetings、photos 元数据、workstreams。
  - fflate `zipSync`：`snapshot.json`（数字直接取 `fn_wl_get_stats` 结果，**禁止前端另算**）、`work-records.json`、`meetings.json`、`photos.json`、`README.md`。
  - README 模板内置（字段释义、编号不可变、Asia/Shanghai+ISO 周、占比/密度口径与 N/A 规则、四字段局限、建议 Codex 指令）。
  - 文件名 `worklog-export-YYYY-MM.zip`（季/年时为 `worklog-export-2026-Q3.zip` / `worklog-export-2026.zip`）。
  - 下载用 Blob + `a[download]`；失败提示可改选更小范围（分月）。

## 10. PWA 与移动端

- `manifest.json`：name WorkLog、图标（192/512/maskable）、`display:standalone`、主题色。
- workbox 只预缓存 app shell 与静态构建产物；API/Storage/Auth 请求全部 networkOnly。
- 离线行为：可打开弹窗写草稿（dexie）；保存按钮在离线时显示"离线中，将保留草稿"，不做后台同步（规格非目标）。
- 移动端验收：新增工作全流程、查看时间线、导入页可查看（手机不强制做批量导入，规格 2：手机完成新增和查看）。

## 11. 错误码转译表

| 数据库/网络信号 | 界面文案 |
|---|---|
| `NOT_AUTHENTICATED` / 401 | 登录已失效，请重新登录（草稿已保留） |
| `PHOTO_LIMIT_EXCEEDED` | 每条记录最多 3 张照片 |
| `WORK_RECORD_NOT_OWNED_OR_ARCHIVED` | 记录不存在或已删除 |
| `IMMUTABLE_COLUMN_*` / 42501 | 系统字段不可修改 |
| `ROW_<n>_*`（导入） | 第 n 行：<原因中文化>，整批未写入 |
| `BATCH_NOT_REVOCABLE` | 该批次已撤销或已被后续替换覆盖，不可撤销 |
| `RECORD_NOT_FOUND` | 记录不存在或已删除 |
| 网络超时/失败 | 网络异常，内容已保留，请重试 |

## 12. Netlify 部署

`netlify.toml`：

```toml
[build]
command = "npm run build"
publish = ".next"

[build.environment]
NODE_VERSION = "20"
NEXT_TELEMETRY_DISABLED = "1"
```

- 安装 `@netlify/plugin-nextjs`（或依赖 Netlify 自动检测）；Node 20。
- 环境变量在 Netlify UI 配置两个 `NEXT_PUBLIC_*`；预览部署同样配置。
- 部署后冒烟（Playwright smoke）：`/` 未登录跳 `/login`；登录→新建→时间线可见；响应头含 `X-Robots-Tag: noindex`（middleware 统一加）。
- 部署域名生成后，更新 `probe-access.html` 增加真实站点 URL，并在公司 WiFi/手机流量复测（spec 4.4 验收第 16 条）。

## 13. 测试矩阵

**Vitest 单测（解析器是重点）**

- GB18030 编码 CSV 正确解码（fixture 用 GB18030 实际写出）；UTF-8 BOM/无 BOM。
- xlsx 三部门混合、含表头与合计行、多 sheet 取首表。
- TSV 粘贴：列序乱序按表头映射；无表头按固定列序。
- 日期矩阵：三种格式、`11月3日`、跨月行、12/1 与 1 月边界。
- 时长矩阵：90/90分钟/1.5小时/1:30/0/空/负数。
- 部门：归一化表全命中 + 表外名称报错。
- 导出：fixture 数据生成 zip，校验 snapshot 数字与直接调 stats 一致、README 存在。

**Playwright E2E（映射 spec 第 12 章）**

- E2E-1 未登录重定向；错误密码提示。
- E2E-2 新建只填 3 字段成功，Toast 显示编号；再建一条流水 +1。
- E2E-3 快捷键 N / Ctrl+Enter；Esc 脏数据确认；刷新后恢复草稿。
- E2E-4 导入：粘贴坏数据预览报错误行且按钮禁用；正常数据追加成功；重复导入显示跳过；替换二次确认；撤销批次。
- E2E-5 时间线筛选（本月/部门/编号/重点）与搜索。
- E2E-6 照片：上传自动压缩（构造大图 fixture，断言 ≤300KB 或放行提示）、第 4 张被拒、签名 URL 可显示。
- E2E-7 统计：季/月切换、N/A、零值补 0。
- E2E-8 导出 zip 下载与内容校验。
- E2E-9 移动端视口（375px）新建流程。

E2E 使用独立测试账号（Admin API 临时创建，结束删除，复用 run-verify 的模式），**不在生产库留数据**。

## 14. 实施任务拆分（建议顺序）

1. 脚手架：create-next-app、Tailwind、eslint/tsconfig strict、目录骨架、env、Netlify 空部署打通。
2. 类型生成与 db 层；middleware 登录守卫；登录页。
3. 应用外壳（导航、顶部按钮）+ 工作台只读数据。
4. 工作弹窗 + RPC 联调 + 默认值 + 快捷键。
5. Dexie 草稿与恢复。
6. 时间线、筛选、搜索、分页、详情侧栏、编辑、归档/撤销。
7. 会议解析器（先单测）→ 预览 → RPC 提交/替换/撤销 → 紧凑表单条纠错。
8. 照片 Worker 压缩/上传/签名展示/删除。
9. 统计页（三档）。
10. 导出包。
11. PWA + 移动端适配。
12. Playwright E2E 全套 + Netlify 部署 + 多网络复测。

## 15. 不做的事

- 不做注册/找回密码 UI、不做多人、不做公开分享。
- 不做离线提交/后台同步、不做实时推送。
- 不引入状态管理库（RSC + 局部状态足够）、不引 UI 组件大套件（Tailwind + 少量 headless 原语）。
- 不在前端复制统计口径或编号生成逻辑。
