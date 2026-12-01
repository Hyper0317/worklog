# WorkLog 技术协议 01：数据底座

- 日期：2026-11-30
- 状态：**已实施并通过验收（2026-12-01，V1–V13 共 54 项全过）**
- 实施环境：独立 Supabase 项目 `worklog`（ref `iawepcvcqwvbfcfzvsme`，Singapore ap-southeast-1）
- 上游依据：`worklog/spec.md` v1.3
- 适用范围：Supabase Postgres（Schema、RLS、函数、Storage）；不含前端实现（留给技术协议 02）

## 0. 阅读约定

- 本协议中所有 SQL 即最终迁移文件内容的来源；实现阶段允许拆分文件编号，不允许改变语义。
- 枚举值一律使用 CHECK 约束落库，CHECK 列表是前后端共同契约，前端 Zod 枚举必须与之一致。
- 所有函数 `SECURITY INVOKER`（调用者权限），RLS 对函数内 SQL 照常生效；`owner_id` 在函数内部强制取 `auth.uid()`，不接受客户端传入。
- 业务日期存储为 `date`，语义上就是 Asia/Shanghai 的日历日；时刻存储为 `timestamptz`。时区换算只发生在"取当前日期/时刻"的地方。

## 1. 迁移结构与应用方式

```text
worklog/supabase/
├── config.toml                       # project_id 占位，link 时填写
├── migrations/
│   └── 0001_worklog_init.sql         # 本协议全部内容（实现时可按 1.1 顺序拆段）
└── seeds/
    └── 0001_workstreams.sql          # 七条固定主线
```

应用方式（二选一，以 A 为规范路径）：

- A. Supabase CLI：`supabase link --project-ref iawepcvcqwvbfcfzvsme` 后 `supabase db push`。
- B. psql 直连执行（本项目首次部署即此路径）：迁移 SQL 用 `-v ON_ERROR_STOP=1` 执行，执行后 `NOTIFY pgrst, 'reload schema'` 刷缓存。注意 2025 年后新项目 pooler 域名为 **`aws-1-ap-southeast-1.pooler.supabase.com`**（不是旧的 aws-0），6543/5432 均可。

所有对象建在 `public` schema，统一 `wl_` 前缀（视图用 `v_wl_`、函数用 `fn_wl_` 前缀避免与小店现有对象冲突）。

迁移分段顺序（同一事务内执行）：

1. 枚举与基础工具（updated_at 触发器函数）
2. 表与约束
3. 索引
4. RLS 策略与授权
5. 视图
6. 函数（取号、归档、导入、统计）
7. Storage Bucket 与策略
8. seed 数据

## 2. 表结构 DDL

### 2.1 固定主线 `wl_workstreams`

规格 5.1。在 code/name/department 之外增加 `id_code`（编号段），把规格 5.6 的映射固化到数据中。

```sql
create table public.wl_workstreams (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,          -- 1.1 / 2.1 / POP / OTHER
  id_code     text not null unique,          -- 11 / 21 / POP / OTHER
  name        text not null,
  department  text not null check (department in ('体系管理','POP','跨部门','其他')),
  sort_order  integer not null default 0,
  active      boolean not null default true
);
```

该表为全局配置，无 `owner_id`。RLS 策略为"已认证可读、前端不可写"，写入只走迁移/seed 或 service role。

### 2.2 取号计数表 `wl_record_seq`

规格 5.6：owner + 北京日期的全局递增序列。

```sql
create table public.wl_record_seq (
  owner_id  uuid not null,
  seq_date  date not null,                   -- Asia/Shanghai 日历日
  last_no   integer not null default 0 check (last_no >= 0),
  primary key (owner_id, seq_date)
);
```

### 2.3 工作记录 `wl_work_records`

```sql
create table public.wl_work_records (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid(),
  display_id      text not null,
  work_date       date not null default (timezone('Asia/Shanghai', now()))::date,
  workstream_id   uuid not null references public.wl_workstreams(id),
  project_name    text not null check (length(btrim(project_name)) > 0),
  work_type       text not null check (work_type in
                    ('认证','质量文化','培训','体系建设','流程改善','交付管理','项目支持','其他')),
  my_role         text not null check (my_role in ('主责','协办','支持','临时补位')),
  status          text not null default '推进中'
                    check (status in ('未开始','推进中','待审核','已完成','暂停','取消')),
  action_text     text not null check (length(btrim(action_text)) > 0),
  result_text     text not null check (length(btrim(result_text)) > 0),
  impact_text     text,
  next_step       text,
  highlight_level text not null default '一般'
                    check (highlight_level in ('一般','重点','核心成果')),
  evidence_url    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz,
  constraint uq_wl_work_display unique (owner_id, display_id)
);
```

要点：

- `display_id` 唯一约束按 owner 维度；编号在同一用户内不重复。
- 三个必录文本字段用 `btrim` 拒绝纯空格；这是规格 6.2"只需亲手填 3 个文本字段"的落库保证。
- 编辑只允许普通 UPDATE（RLS 限定 owner）；归档（软删除）必须走 `fn_wl_archive_work_record`，以联动照片元数据（见 6.3），前端不直接写 `archived_at`。

### 2.4 导入批次 `wl_meeting_imports`

规格 5.4。

```sql
create table public.wl_meeting_imports (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid(),
  target_month        date not null,             -- 固定存该月 1 号
  mode                text not null check (mode in ('replace','append')),
  source_type         text not null check (source_type in ('paste','xlsx','csv')),
  source_name         text not null,
  total_rows          integer not null check (total_rows >= 0),
  inserted_rows       integer not null check (inserted_rows >= 0),
  skipped_duplicates  integer not null default 0 check (skipped_duplicates >= 0),
  status              text not null default 'active'
                        check (status in ('active','superseded','revoked')),
  created_at          timestamptz not null default now(),
  constraint chk_month_first_day check (target_month = date_trunc('month', target_month)::date)
);
```

状态机（数据库侧保证）：

- 新批次恒为 `active`。
- `active → superseded`：同月发生替换导入时，由导入函数对该用户当月所有 active 批次置位。
- `active → revoked`：由撤销函数置位。
- `superseded`、`revoked` 为终态；函数对终态批次执行撤销直接抛错。

### 2.5 会议 `wl_meetings`

```sql
create table public.wl_meetings (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid(),
  meeting_date     date not null,
  meeting_name     text not null check (length(btrim(meeting_name)) > 0),
  department       text not null check (department in ('体系管理','POP','跨部门')),
  duration_minutes integer not null check (duration_minutes > 0),
  import_batch_id  uuid not null references public.wl_meeting_imports(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz
);
```

存活行四字段全等唯一（规格 6.3 追加重复判定 + 数据库兜底）：

```sql
create unique index uq_wl_meeting_alive4
  on public.wl_meetings (owner_id, meeting_date, meeting_name, department, duration_minutes)
  where archived_at is null;
```

单条纠错（规格 5.3/6.3）：前端直接 PATCH 存活行的四字段（PostgREST + RLS），`import_batch_id` 保持不变；不允许前端 INSERT（新增只能经导入函数，CHECK 上无法表达，用 RLS 不放 insert 策略实现）；不允许硬删除，删除即 PATCH `archived_at`。为防止 PATCH 软删后绕开批次语义，`archived_at` 仅允许由单条删除置位，函数路径自己写值——通过可更新视图代价过高，改为约定 + 测试 V7 固化。

### 2.6 照片 `wl_photos`

```sql
create table public.wl_photos (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid(),
  work_record_id uuid not null references public.wl_work_records(id),
  storage_path   text not null,
  size_bytes     integer not null check (size_bytes > 0),
  caption        text,
  created_at     timestamptz not null default now()
);
```

`work_record_id` 不设 ON DELETE CASCADE：工作记录只软删，照片行由归档函数显式硬删（Storage 对象由前端在调用前尽力删除，孤儿由维护脚本兜底）。

触发器保证业务约束（外键本身不校验父记录归属）：

```sql
create or replace function public.fn_wl_photos_before_insert() returns trigger
language plpgsql security invoker as $$
declare v_count int;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  new.owner_id := auth.uid();

  if not exists (
    select 1 from public.wl_work_records
    where id = new.work_record_id and owner_id = new.owner_id and archived_at is null
  ) then
    raise exception 'WORK_RECORD_NOT_OWNED_OR_ARCHIVED';
  end if;

  select count(*) into v_count from public.wl_photos where work_record_id = new.work_record_id;
  if v_count >= 3 then
    raise exception 'PHOTO_LIMIT_EXCEEDED';
  end if;
  return new;
end $$;

create trigger trg_wl_photos_before_insert before insert on public.wl_photos
for each row execute function public.fn_wl_photos_before_insert();
```

### 2.7 通用 updated_at

```sql
create or replace function public.fn_wl_set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger trg_wl_work_records_touch before update on public.wl_work_records
for each row execute function public.fn_wl_set_updated_at();
create trigger trg_wl_meetings_touch before update on public.wl_meetings
for each row execute function public.fn_wl_set_updated_at();
```

### 2.8 seed：固定主线（`seeds/0001_workstreams.sql`）

固定 UUID 保证各环境（本地/线上）引用一致，前端可直接按 code 查找。

```sql
insert into public.wl_workstreams (id, code, id_code, name, department, sort_order) values
  ('00000000-0000-0000-0000-000000000101', '1.1',   '11',    'SEMI认证',       '体系管理', 10),
  ('00000000-0000-0000-0000-000000000201', '2.1',   '21',    '质量月活动',     '体系管理', 20),
  ('00000000-0000-0000-0000-000000000203', '2.3',   '23',    '质量文化建设',   '体系管理', 30),
  ('00000000-0000-0000-0000-000000000204', '2.4',   '24',    '质量经理训练营', '体系管理', 40),
  ('00000000-0000-0000-0000-000000000302', '3.2',   '32',    'DFX',            '体系管理', 50),
  ('00000000-0000-0000-0000-000000000070', 'POP',   'POP',   'POP项目与交付管理','POP',    60),
  ('00000000-0000-0000-0000-000000000099', 'OTHER', 'OTHER', '其他',           '跨部门',   90)
on conflict (code) do update
  set id_code = excluded.id_code, name = excluded.name,
      department = excluded.department, sort_order = excluded.sort_order, active = true;
```

## 3. 索引

```sql
create index idx_wl_work_owner_date   on public.wl_work_records (owner_id, work_date desc);
create index idx_wl_work_workstream   on public.wl_work_records (owner_id, workstream_id);
create index idx_wl_meeting_owner_date on public.wl_meetings (owner_id, meeting_date);
create index idx_wl_meeting_batch      on public.wl_meetings (import_batch_id);
create index idx_wl_import_owner_month on public.wl_meeting_imports (owner_id, target_month);
-- 模糊搜索兜底（前端 ILIKE 走此索引）
create extension if not exists pg_trgm;
create index idx_wl_work_trgm on public.wl_work_records
  using gin (project_name gin_trgm_ops, action_text gin_trgm_ops,
             result_text gin_trgm_ops, coalesce(impact_text,'') gin_trgm_ops);
```

## 4. RLS 策略与授权

### 4.1 业务表（owner 维度）

`wl_record_seq`、`wl_work_records`、`wl_meeting_imports`、`wl_meetings`、`wl_photos` 统一启用 RLS。模板（以 wl_work_records 为例，其余同构）：

```sql
alter table public.wl_work_records enable row level security;

create policy "wl_work_records select" on public.wl_work_records
  for select to authenticated using (owner_id = auth.uid());
create policy "wl_work_records insert" on public.wl_work_records
  for insert to authenticated with check (owner_id = auth.uid());
create policy "wl_work_records update" on public.wl_work_records
  for update to authenticated using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
-- 不建 delete 策略：工作记录只能软删（归档走函数，函数内部用 service 权限路径见 6.3 说明）
```

差异点：

| 表 | select | insert | update | delete |
|---|---|---|---|---|
| wl_record_seq | owner | owner（实际仅取号函数 upsert） | 同左 | 无 |
| wl_work_records | owner | owner | owner（`display_id/owner_id/created_at` 由不可变列触发器守卫） | 无 |
| wl_meeting_imports | owner | 仅 RPC（设置位守卫，见下） | 仅 RPC（设置位守卫） | 无 |
| wl_meetings | owner | 仅 RPC（设置位守卫，见下） | owner（单条纠错/软删；`import_batch_id` 由不可变列触发器守卫） | 无 |
| wl_photos | owner | owner（触发器额外校验） | 无 | owner（删照片元数据） |

说明：函数是 `SECURITY INVOKER`，函数内 SQL 仍受 RLS 约束。会议写入采用**事务级设置位守卫**：仅当本事务内由函数显式 `set_config('wl.in_import','1',true)` 后写入才放行，直接 PostgREST 调用因设置为空被拒。策略如下，由测试 V8 固化：

```sql
create policy "wl_meetings insert via import rpc" on public.wl_meetings
  for insert to authenticated
  with check (current_setting('wl.in_import', true) = '1' and owner_id = auth.uid());
create policy "wl_imports all via rpc" on public.wl_meeting_imports
  for all to authenticated
  using (current_setting('wl.in_import', true) = '1' and owner_id = auth.uid())
  with check (current_setting('wl.in_import', true) = '1' and owner_id = auth.uid());
```

函数体入口 `perform set_config('wl.in_import','1',true);`。直接绕开函数的 PostgREST 写入因该设置为空而被拒，由测试 V8 固化。

### 4.2 配置表

```sql
alter table public.wl_workstreams enable row level security;
create policy "wl_workstreams authenticated read" on public.wl_workstreams
  for select to authenticated using (true);
-- 无写入策略：前端任何角色不可改
```

### 4.3 授权

> 实施勘误（2026-11-30 实测）：Supabase 默认对 `anon/authenticated/service_role` 授予**表级**全列权限；PostgreSQL 的列级 `REVOKE (col)` 无法收窄表级 GRANT。因此不可变列保护改用 before-update 触发器实现（V5b 验证）：
>
> ```sql
> create function public.fn_wl_guard_immutable() returns trigger as $$
> declare c text;
> begin
>   foreach c in array TG_ARGV loop
>     if to_jsonb(new)->>c is distinct from to_jsonb(old)->>c then
>       raise exception 'IMMUTABLE_COLUMN_%', c using errcode='42501';
>     end if;
>   end loop;
>   return new;
> end $$ language plpgsql;
> -- 工作记录守卫 display_id/owner_id/created_at；会议守卫 import_batch_id/owner_id/created_at
> ```
>
> 服务端维护如需修改这些列，先 `alter table ... disable trigger ...`。

```sql
grant select on public.wl_workstreams to authenticated;
grant select, insert, update on public.wl_record_seq, public.wl_work_records to authenticated;
grant select, insert, update on public.wl_meeting_imports to authenticated; -- 写操作受设置位策略拦截
grant select, insert, update on public.wl_meetings to authenticated;        -- 写操作受设置位策略拦截
grant select, insert, delete on public.wl_photos to authenticated;
revoke update (display_id, owner_id, created_at)
  on public.wl_work_records from authenticated;
grant execute on function
  public.fn_wl_create_work_record,
  public.fn_wl_archive_work_record,
  public.fn_wl_import_meetings,
  public.fn_wl_revoke_meeting_import,
  public.fn_wl_get_stats
  to authenticated;
```

## 5. 派生视图

视图显式 `security_invoker`，使 RLS 对视图生效。

```sql
create view public.v_wl_work_records
with (security_invoker = on) as
select r.*,
       extract(year    from r.work_date)::int            as year_no,
       extract(quarter from r.work_date)::int            as quarter_no,
       extract(month   from r.work_date)::int            as month_no,
       to_char(r.work_date, 'IYYY')::int                 as iso_year,
       to_char(r.work_date, 'IW')::int                   as iso_week
from public.wl_work_records r;

create view public.v_wl_meetings
with (security_invoker = on) as
select m.*,
       extract(year    from m.meeting_date)::int         as year_no,
       extract(quarter from m.meeting_date)::int         as quarter_no,
       extract(month   from m.meeting_date)::int         as month_no
from public.wl_meetings m;
```

`date` 无时区，入库即北京日历日，派生不涉及时区转换；时区只在 work_date 默认值和取号日期两处出现（均已显式 `timezone('Asia/Shanghai', now())`）。

## 6. 数据库函数

### 6.1 工作记录取号 + 创建 `fn_wl_create_work_record`

规格 5.6：同一事务内取号并插入，借计数表主键行锁原子递增；允许流水号因事务回滚而不产生缺口外的任何重复（回滚连计数一并回退）。

```sql
create or replace function public.fn_wl_create_work_record(
  p_workstream_id   uuid,
  p_project_name    text,
  p_work_type       text,
  p_my_role         text,
  p_action_text     text,
  p_result_text     text,
  p_work_date       date     default null,
  p_status          text     default '推进中',
  p_highlight_level text     default '一般',
  p_next_step       text     default null,
  p_impact_text     text     default null,
  p_evidence_url    text     default null
) returns public.wl_work_records
language plpgsql security invoker as $$
declare
  v_owner uuid := auth.uid();
  v_date  date := coalesce(p_work_date, (timezone('Asia/Shanghai', now()))::date);
  v_no    integer;
  v_code  text;
  v_display text;
  v_row   public.wl_work_records;
begin
  if v_owner is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;

  select id_code into v_code from public.wl_workstreams where id = p_workstream_id and active;
  if not found then raise exception 'WORKSTREAM_NOT_FOUND'; end if;

  insert into public.wl_record_seq (owner_id, seq_date, last_no)
  values (v_owner, v_date, 1)
  on conflict (owner_id, seq_date)
  do update set last_no = public.wl_record_seq.last_no + 1
  returning last_no into v_no;

  v_display := to_char(v_date, 'YYYYMMDD') || '-' || v_code || '-' || lpad(v_no::text, 3, '0');

  insert into public.wl_work_records (
    owner_id, display_id, work_date, workstream_id, project_name, work_type, my_role,
    status, action_text, result_text, impact_text, next_step, highlight_level, evidence_url
  ) values (
    v_owner, v_display, v_date, p_workstream_id, btrim(p_project_name), p_work_type, p_my_role,
    p_status, btrim(p_action_text), btrim(p_result_text), p_impact_text, p_next_step,
    p_highlight_level, p_evidence_url
  ) returning * into v_row;

  return v_row;
end $$;
```

冲突处理：`uq_wl_work_display` 撞键概率仅来自计数表与记录表不一致（人为修数），捕获 `unique_violation` 后重新取号一次，仍失败则抛出（规格第 11 章"编号冲突服务端重新生成"）。实现时补 exception 子句，最多重试 3 次。

### 6.2 工作记录编辑

普通 PATCH（PostgREST）即可。约束：

- `display_id`、`owner_id`、`created_at` 不接受更新（前端不提供；数据库侧通过列级 revoke 加固：`revoke update (display_id, owner_id, created_at) on ... from authenticated`）。
- 改 `work_date` 不触发重新取号（规格 5.6 第 4 条）。

### 6.3 归档（软删）`fn_wl_archive_work_record`

```sql
create or replace function public.fn_wl_archive_work_record(p_id uuid)
returns void language plpgsql security invoker as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;

  -- 行锁确保与照片插入不并发
  perform 1 from public.wl_work_records
   where id = p_id and owner_id = auth.uid() and archived_at is null
   for update;
  if not found then raise exception 'RECORD_NOT_FOUND'; end if;

  delete from public.wl_photos where work_record_id = p_id and owner_id = auth.uid();
  update public.wl_work_records set archived_at = now()
   where id = p_id and owner_id = auth.uid();
end $$;
```

Storage 文件不在数据库能力范围内：前端调用本函数**之前**先尽力删除三个 Storage 对象；失败的对象由维护脚本按月清理（规格第 9 章）。软删后撤销 = 前端 PATCH 清空 `archived_at`（照片已不可恢复，属预期）。

### 6.4 会议整批导入 `fn_wl_import_meetings`

规格 6.3。签名：

```text
fn_wl_import_meetings(
  p_target_month  date,        -- 必须为该月 1 号
  p_mode          text,        -- 'replace' | 'append'
  p_source_type   text,        -- 'paste' | 'xlsx' | 'csv'
  p_source_name   text,
  p_rows          jsonb        -- [{meeting_date, meeting_name, department, duration_minutes}, ...]
) returns jsonb
-- {batch_id, deleted_rows, inserted_rows, skipped_duplicates}
```

函数逻辑（单事务，任一异常整体回滚）：

1. 鉴权与参数校验：登录态；`p_target_month = date_trunc('month', ...)`；mode/source 枚举合法。
2. `perform set_config('wl.in_import','1',true);` 打开 RLS 委托开关。
3. 逐行二次防御校验（预览已在前端做过，服务端不信任前端）：
   - 四字段非空；`meeting_name` btrim 后非空。
   - `meeting_date` 必须落在 `[p_target_month, p_target_month + interval '1 month - 1 day']`，否则 `raise exception 'ROW_DATE_OUT_OF_MONTH'` 带行号。
   - department ∈ 三枚举；duration 为正整数。
   - 任一非法：抛异常回滚整批（前端永远不应发送非法行；错误信息含服务端行号便于定位）。
4. 输入内部去重：按四字段（名称 btrim）保第一条，其余计入 `skipped_duplicates`。
5. replace：
   - `update wl_meetings set archived_at = now() where owner=me and archived_at is null and meeting_date within month` → 影响行数 = deleted_rows。
   - `update wl_meeting_imports set status='superseded' where owner=me and target_month=p_target_month and status='active'`。
6. append：与当月存活行做四字段 anti-join（`wl_meetings` 含 `archived_at is null`，软删行不参与，规格 6.3）；命中计入 skipped。
7. 登记批次行（计数先写最终值），insert 全部会议行（`import_batch_id` 指向新批次）。存活行唯一索引 `uq_wl_meeting_alive4` 是并发兜底。
8. 返回摘要 jsonb。

归一化（trim、日期/时长/部门解析、GB18030 解码、表头/合计行识别）全部在前端解析器完成（技术协议 02 定义），服务端只做最终枚举/范围校验——解析与存储的边界据此冻结。

### 6.5 批次撤销 `fn_wl_revoke_meeting_import`

```text
fn_wl_revoke_meeting_import(p_batch_id uuid) returns void
```

- 批次必须属于当前用户且 `status='active'`，否则抛错（终态不可撤销，规格 6.3）。
- 同事务：软删该批次全部存活会议行；批次置 `revoked`。
- 单条删除/编辑过的行仍属于本批次，撤销时按行现状处理（已被单条软删的行自然跳过）。

### 6.6 统计 `fn_wl_get_stats`

口径严格实现规格 6.8，前端统计页与导出包共用此函数，禁止各自重算。

```text
fn_wl_get_stats(p_from date, p_to date) returns jsonb
```

返回：

```json
{
  "period": {"from": "2026-11-01", "to": "2026-11-30"},
  "work_total": 0, "work_cancelled": 0, "work_completed": 0,
  "highlight_key": 0, "highlight_core": 0,
  "meetings_count": 0, "meetings_minutes": 0,
  "meetings_by_department": [
    {"department": "体系管理", "count": 0, "minutes": 0, "share": 0.0}
  ],
  "core_per_10h": 1.2,
  "by_workstream": [
    {"code": "1.1", "id_code": "11", "work_total": 0, "work_completed": 0,
     "highlight_key": 0, "highlight_core": 0}
  ]
}
```

计算规则（SQL 口径）：

- 工作侧：`work_date between p_from and p_to` 且未软删。`work_cancelled` 单列但计入 `work_total`。
- 会议侧：同区间按 `meeting_date`，未软删；`meetings_by_department` 固定输出体系管理/POP/跨部门三行（零值补 0）。
- share = round(部门分钟 / 全部分钟 × 100, 1)，分母为 0 时三行均为 0.0；三部门份额四舍五入后合计可能 ≠100.0，前端标注"占比经四舍五入"。
- `core_per_10h`：会议总分钟为 0 时返回 jsonb `null`（前端/导出渲染 `N/A`）；否则 `round(core / (minutes/60.0) * 10, 1)`。
- `by_workstream` 固定输出七行（按 sort_order），零值补 0。
- 年/季/月边界由调用方换算为日期对传入（季度 = 自然季度）。

## 7. Storage

```sql
insert into storage.buckets (id, name, public)
values ('wl-photos', 'wl-photos', false)
on conflict (id) do nothing;
```

路径契约：`{owner_id}/work-records/{work_record_id}/{photo_id}.webp`

```sql
-- 读：签名 URL 由 PostgREST 使用受限 key 生成；直连策略同样按归属拦截
create policy "wl photos read" on storage.objects for select to authenticated
  using (bucket_id = 'wl-photos' and (storage.foldername(name))[1] = auth.uid()::text);
-- 写/改/删同构，with check 同样校验首段
create policy "wl photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'wl-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wl photos update" on storage.objects for update to authenticated
  using (bucket_id = 'wl-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'wl-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wl photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'wl-photos' and (storage.foldername(name))[1] = auth.uid()::text);
```

签名 URL：服务端/客户端创建读取签名 URL，有效期 600 秒（规格 8.2）。Bucket 设单文件上限 10MB（防误传，正常文件 ≤1MB 量级）。MIME 与文件头双重校验在前端协议 02；数据库无法约束对象内容。

## 8. 验证用例（数据底座验收）

实现完成后必须全部通过，结果记入实施记录。用 Node + `@supabase/supabase-js` 或原生 fetch（anon key）执行，脚本放 `worklog/scripts/`（已实现：`verify-db.mjs` + `run-verify.sh`，2026-11-30 首次执行 V1–V13 中 53/54 通过，V2 待 Dashboard 关闭注册后复测）。

测试账号创建注意（实测）：① 纯 SQL 插 `auth.users/identities` 会登录 500——新版 `identities.email` 为生成列，必须让 GoTrue/Admin API 建行；② GoTrue 屏蔽 example.com，且内置 SMTP 有发信限流。**注册开关已关闭的当前环境**：用 service_role 调 `POST /auth/v1/admin/users`（`email_confirm:true`）直接建 A/B，`run-verify.sh` 已采用此路径，可反复执行。返回 void 的 RPC HTTP 状态为 204。2026-12-01 在独立项目上 54/54 全部通过。

| 编号 | 场景 | 步骤 | 通过标准 |
|---|---|---|---|
| V1 | RLS 跨账号读 | A、B 两个临时账号；A 创建记录；B 查询 | B 结果集为空；B 直接 PATCH A 的记录返回 401/404；B 读 A 照片签名 URL 被拒 |
| V2 | 注册收口 | 用新邮箱走 supabase.auth.signUp | 注册被拒（Dashboard 已关闭公开注册） |
| V3 | 并发取号 | A 同日期并发 10 次 `fn_wl_create_work_record` | 10 条全部成功；流水 001–010 无重复无缺口；display_id 唯一 |
| V4 | 跨主线全局流水 | 1.1 一条后接 POP 一条 | 编号分别为 `...-11-001`、`...-POP-002` |
| V5 | 改日期不重发 | 创建后 PATCH work_date 到昨天 | display_id 不变；新日期视图派生正确 |
| V6 | 导入事务 | append 正常批次；再发含 1 非法行（时长 0、跨月日期、表外部门各一例） | 正常批次存活；三次非法调用均整体失败，`wl_meetings`/`wl_meeting_imports` 行数不变 |
| V7 | 替换与撤销状态机 | 当月先 append 批次 1，再 replace 批次 2 | 批次 1 = superseded、其会议软删；批次 2 = active；撤销批次 1 被拒；撤销批次 2 成功且行软删、status=revoked |
| V8 | RLS 委托开关 | 不经过 RPC，直接 PostgREST insert wl_meetings | 被策略拒绝（`wl.in_import` 为空） |
| V9 | 追加去重 | 存活行四字段全等插入 / 软删后同数据再插 | 前者 skipped 不计入；后者作为新行插入 |
| V10 | 时区默认值 | 对照 UTC 16:00（北京次日 00:00）前后的创建 | work_date 与编号日期均为北京日期（测试中可显式传 p_work_date 辅助验证；默认值以单元 SQL 断言） |
| V11 | 照片约束 | 第 4 张插入；引用他人 record_id；先归档再插图 | 分别抛 PHOTO_LIMIT_EXCEEDED、WORK_RECORD_NOT_OWNED_OR_ARCHIVED、同左 |
| V12 | 统计口径 | 灌入固定 fixture（含取消、零会议月、三部门会议、核心/重点各若干） | work_total 含取消；share 合计口径符合 6.8；零会议月 core_per_10h = null；七行工作主线/三行部门零值补 0 |
| V13 | 归档联动 | 对含 2 图记录执行归档函数 | archived_at 写入；wl_photos 两行硬删；Storage 对象由前端删除步骤/清理脚本兜底（单独演练一次） |

fixture 与期望数值在实现时随脚本一并提交（`worklog/scripts/fixtures/2026-11.sql`）。

## 9. 运维脚本边界（本协议只定接口，实现归实施阶段）

- 孤儿照片清理（service role，本地月度运行）：列出 bucket 对象与 `wl_photos.storage_path` 双向差集，删除无元数据对象、报告无对象元数据。
- 备份：规格 P1 待定；本协议只保证所有业务数据可由 service role 全量导出。
- service role key 仅存于本地维护脚本环境，禁止进入仓库、Vercel/Netlify 环境变量和前端。

## 10. 未决与留给技术协议 02 的事项

- 前端解析器（SheetJS、GB18030 解码、日期/时长/部门归一化、表头合计行）的具体实现与测试矩阵。
- 客户端调用 RPC 的封装、Zod 枚举从本协议 CHECK 列表生成/同步的方式。
- Netlify Next.js 适配、`@supabase/ssr` 会话、PWA、IndexedDB 草稿。
- 统计 share 四舍五入展示注记的具体文案。
