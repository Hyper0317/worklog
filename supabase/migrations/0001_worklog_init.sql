-- WorkLog 数据底座初始迁移
-- 对应技术协议 01（tech-protocol-01-database.md）
-- 应用方式：psql ... -v ON_ERROR_STOP=1 -f 0001_worklog_init.sql
-- 纯增量：所有对象 wl_ / v_wl_ / fn_wl_ 前缀，与小店现有对象隔离

-- ============ 0. 扩展与通用触发器函数 ============
create extension if not exists pg_trgm;

create or replace function public.fn_wl_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ============ 1. 表 ============
create table public.wl_workstreams (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  id_code     text not null unique,
  name        text not null,
  department  text not null check (department in ('体系管理','POP','跨部门','其他')),
  sort_order  integer not null default 0,
  active      boolean not null default true
);

create table public.wl_record_seq (
  owner_id  uuid not null,
  seq_date  date not null,
  last_no   integer not null default 0 check (last_no >= 0),
  primary key (owner_id, seq_date)
);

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

create table public.wl_meeting_imports (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid(),
  target_month        date not null,
  mode                text not null check (mode in ('replace','append')),
  source_type         text not null check (source_type in ('paste','xlsx','csv')),
  source_name         text not null,
  total_rows          integer not null check (total_rows >= 0),
  inserted_rows       integer not null check (inserted_rows >= 0),
  skipped_duplicates  integer not null default 0 check (skipped_duplicates >= 0),
  status              text not null default 'active'
                        check (status in ('active','superseded','revoked')),
  created_at          timestamptz not null default now(),
  constraint chk_wl_import_month_first_day
    check (target_month = date_trunc('month', target_month)::date)
);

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

create table public.wl_photos (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid(),
  work_record_id uuid not null references public.wl_work_records(id),
  storage_path   text not null,
  size_bytes     integer not null check (size_bytes > 0),
  caption        text,
  created_at     timestamptz not null default now()
);

-- ============ 2. 触发器 ============
create trigger trg_wl_work_records_touch before update on public.wl_work_records
for each row execute function public.fn_wl_set_updated_at();
create trigger trg_wl_meetings_touch before update on public.wl_meetings
for each row execute function public.fn_wl_set_updated_at();

create or replace function public.fn_wl_photos_before_insert()
returns trigger language plpgsql security invoker as $$
declare v_count int;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  new.owner_id := auth.uid();

  if not exists (
    select 1 from public.wl_work_records
    where id = new.work_record_id
      and owner_id = new.owner_id
      and archived_at is null
  ) then
    raise exception 'WORK_RECORD_NOT_OWNED_OR_ARCHIVED';
  end if;

  select count(*) into v_count
    from public.wl_photos where work_record_id = new.work_record_id;
  if v_count >= 3 then
    raise exception 'PHOTO_LIMIT_EXCEEDED';
  end if;
  return new;
end $$;

create trigger trg_wl_photos_before_insert before insert on public.wl_photos
for each row execute function public.fn_wl_photos_before_insert();

-- ============ 3. 索引 ============
create index idx_wl_work_owner_date on public.wl_work_records (owner_id, work_date desc);
create index idx_wl_work_workstream on public.wl_work_records (owner_id, workstream_id);
create index idx_wl_meeting_owner_date on public.wl_meetings (owner_id, meeting_date);
create index idx_wl_meeting_batch on public.wl_meetings (import_batch_id);
create index idx_wl_import_owner_month on public.wl_meeting_imports (owner_id, target_month);

create unique index uq_wl_meeting_alive4 on public.wl_meetings
  (owner_id, meeting_date, meeting_name, department, duration_minutes)
  where archived_at is null;

create index idx_wl_work_trgm on public.wl_work_records
  using gin (project_name gin_trgm_ops, action_text gin_trgm_ops,
             result_text gin_trgm_ops, coalesce(impact_text, '') gin_trgm_ops);

-- ============ 4. RLS ============
alter table public.wl_workstreams  enable row level security;
alter table public.wl_record_seq   enable row level security;
alter table public.wl_work_records enable row level security;
alter table public.wl_meeting_imports enable row level security;
alter table public.wl_meetings     enable row level security;
alter table public.wl_photos       enable row level security;

-- 配置表：登录可读，前端不可写
create policy "wl_workstreams read" on public.wl_workstreams
  for select to authenticated using (true);

-- 取号计数表：仅 owner
create policy "wl_record_seq select" on public.wl_record_seq
  for select to authenticated using (owner_id = auth.uid());
create policy "wl_record_seq insert" on public.wl_record_seq
  for insert to authenticated with check (owner_id = auth.uid());
create policy "wl_record_seq update" on public.wl_record_seq
  for update to authenticated using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- 工作记录：owner 全读写，无 delete（归档走函数）
create policy "wl_work_records select" on public.wl_work_records
  for select to authenticated using (owner_id = auth.uid());
create policy "wl_work_records insert" on public.wl_work_records
  for insert to authenticated with check (owner_id = auth.uid());
create policy "wl_work_records update" on public.wl_work_records
  for update to authenticated using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- 会议：select/单条纠错走 owner；insert 仅 RPC（事务设置位守卫）
create policy "wl_meetings select" on public.wl_meetings
  for select to authenticated using (owner_id = auth.uid());
create policy "wl_meetings insert via import rpc" on public.wl_meetings
  for insert to authenticated
  with check (current_setting('wl.in_import', true) = '1' and owner_id = auth.uid());
create policy "wl_meetings update" on public.wl_meetings
  for update to authenticated using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- 批次：select owner；写入仅 RPC
create policy "wl_imports select" on public.wl_meeting_imports
  for select to authenticated using (owner_id = auth.uid());
create policy "wl_imports insert via rpc" on public.wl_meeting_imports
  for insert to authenticated
  with check (current_setting('wl.in_import', true) = '1' and owner_id = auth.uid());
create policy "wl_imports update via rpc" on public.wl_meeting_imports
  for update to authenticated
  using (current_setting('wl.in_import', true) = '1' and owner_id = auth.uid())
  with check (current_setting('wl.in_import', true) = '1' and owner_id = auth.uid());

-- 照片：owner；删除用于归档联动
create policy "wl_photos select" on public.wl_photos
  for select to authenticated using (owner_id = auth.uid());
create policy "wl_photos insert" on public.wl_photos
  for insert to authenticated with check (owner_id = auth.uid());
create policy "wl_photos delete" on public.wl_photos
  for delete to authenticated using (owner_id = auth.uid());

-- 不可变列守卫：Supabase 默认对角色授予表级权限，列级 REVOKE 无法收窄表级 GRANT，
-- 因此用 before-update 触发器拦截（TG_ARGV 指定受保护列）
create or replace function public.fn_wl_guard_immutable()
returns trigger language plpgsql as $$
declare c text;
begin
  foreach c in array TG_ARGV loop
    if to_jsonb(new) ->> c is distinct from to_jsonb(old) ->> c then
      raise exception 'IMMUTABLE_COLUMN_%', c using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;

create trigger trg_wl_work_guard before update on public.wl_work_records
for each row execute function public.fn_wl_guard_immutable(
  'display_id', 'owner_id', 'created_at');
create trigger trg_wl_meeting_guard before update on public.wl_meetings
for each row execute function public.fn_wl_guard_immutable(
  'import_batch_id', 'owner_id', 'created_at');

-- ============ 5. 授权 ============
grant select on public.wl_workstreams to authenticated;
grant select, insert, update on public.wl_record_seq to authenticated;
grant select, insert, update on public.wl_work_records to authenticated;
grant select, insert, update on public.wl_meeting_imports to authenticated;
grant select, insert, update on public.wl_meetings to authenticated;
grant select, insert, delete on public.wl_photos to authenticated;

-- ============ 6. 视图 ============
create or replace view public.v_wl_work_records
with (security_invoker = on) as
select r.*,
       extract(year    from r.work_date)::int as year_no,
       extract(quarter from r.work_date)::int as quarter_no,
       extract(month   from r.work_date)::int as month_no,
       to_char(r.work_date, 'IYYY')::int      as iso_year,
       to_char(r.work_date, 'IW')::int        as iso_week
from public.wl_work_records r;

create or replace view public.v_wl_meetings
with (security_invoker = on) as
select m.*,
       extract(year    from m.meeting_date)::int as year_no,
       extract(quarter from m.meeting_date)::int as quarter_no,
       extract(month   from m.meeting_date)::int as month_no
from public.wl_meetings m;

grant select on public.v_wl_work_records, public.v_wl_meetings to authenticated;

-- ============ 7. 函数 ============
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
  v_owner   uuid := auth.uid();
  v_date    date := coalesce(p_work_date, (timezone('Asia/Shanghai', now()))::date);
  v_no      integer;
  v_code    text;
  v_display text;
  v_row     public.wl_work_records;
  v_attempt int;
begin
  if v_owner is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select id_code into v_code
    from public.wl_workstreams where id = p_workstream_id and active;
  if not found then
    raise exception 'WORKSTREAM_NOT_FOUND';
  end if;

  for v_attempt in 1..3 loop
    begin
      insert into public.wl_record_seq (owner_id, seq_date, last_no)
      values (v_owner, v_date, 1)
      on conflict (owner_id, seq_date)
      do update set last_no = public.wl_record_seq.last_no + 1
      returning last_no into v_no;

      v_display := to_char(v_date, 'YYYYMMDD') || '-' || v_code || '-'
                   || lpad(v_no::text, 3, '0');

      insert into public.wl_work_records (
        owner_id, display_id, work_date, workstream_id, project_name, work_type,
        my_role, status, action_text, result_text, impact_text, next_step,
        highlight_level, evidence_url
      ) values (
        v_owner, v_display, v_date, p_workstream_id, btrim(p_project_name),
        p_work_type, p_my_role, p_status, btrim(p_action_text), btrim(p_result_text),
        p_impact_text, p_next_step, p_highlight_level, p_evidence_url
      ) returning * into v_row;

      return v_row;
    exception
      when unique_violation then
        if v_attempt = 3 then
          raise exception 'DISPLAY_ID_CONFLICT_RETRIES_EXHAUSTED';
        end if;
        -- 计数与编号不一致（人工修数等）：推高计数后重试
        update public.wl_record_seq
           set last_no = last_no + 1
         where owner_id = v_owner and seq_date = v_date;
    end;
  end loop;
end $$;

create or replace function public.fn_wl_archive_work_record(p_id uuid)
returns void language plpgsql security invoker as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  perform 1 from public.wl_work_records
   where id = p_id and owner_id = auth.uid() and archived_at is null
   for update;
  if not found then
    raise exception 'RECORD_NOT_FOUND';
  end if;

  delete from public.wl_photos
   where work_record_id = p_id and owner_id = auth.uid();
  update public.wl_work_records set archived_at = now()
   where id = p_id and owner_id = auth.uid();
end $$;

create or replace function public.fn_wl_revoke_meeting_import(p_batch_id uuid)
returns void language plpgsql security invoker as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  perform set_config('wl.in_import', '1', true);

  update public.wl_meeting_imports
     set status = 'revoked'
   where id = p_batch_id and owner_id = auth.uid() and status = 'active';
  if not found then
    raise exception 'BATCH_NOT_REVOCABLE';
  end if;

  update public.wl_meetings
     set archived_at = now()
   where import_batch_id = p_batch_id
     and owner_id = auth.uid()
     and archived_at is null;
end $$;

create or replace function public.fn_wl_import_meetings(
  p_target_month date,
  p_mode         text,
  p_source_type  text,
  p_source_name  text,
  p_rows         jsonb
) returns jsonb
language plpgsql security invoker as $$
declare
  v_owner    uuid := auth.uid();
  v_month_end date := (p_target_month + interval '1 month')::date;
  r          record;
  v_d        date;
  v_name     text;
  v_dep      text;
  v_dur      integer;
  v_batch    uuid;
  v_deleted  integer := 0;
  v_total    integer;
  v_inserted integer;
  v_skipped  integer;
begin
  if v_owner is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  if p_target_month is null
     or p_target_month <> date_trunc('month', p_target_month)::date then
    raise exception 'TARGET_MONTH_MUST_BE_FIRST_DAY';
  end if;
  if p_mode not in ('replace','append') then
    raise exception 'BAD_MODE';
  end if;
  if p_source_type not in ('paste','xlsx','csv') then
    raise exception 'BAD_SOURCE_TYPE';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'ROWS_MUST_BE_ARRAY';
  end if;

  v_total := jsonb_array_length(p_rows);
  if v_total = 0 then
    raise exception 'EMPTY_ROWS';
  end if;

  -- 逐行防御校验（前端已解析预览，服务端不信任前端）
  for r in
    select ord, value
      from jsonb_array_elements(p_rows) with ordinality as t(value, ord)
  loop
    if jsonb_typeof(r.value) <> 'object' then
      raise exception 'ROW_%_NOT_OBJECT', r.ord;
    end if;

    begin
      v_d := (r.value ->> 'meeting_date')::date;
    exception when others then
      raise exception 'ROW_%_BAD_DATE: %', r.ord, r.value ->> 'meeting_date';
    end;
    if v_d is null
       or v_d < p_target_month or v_d >= v_month_end then
      raise exception 'ROW_%_DATE_OUT_OF_MONTH: %', r.ord, v_d;
    end if;

    v_name := btrim(coalesce(r.value ->> 'meeting_name', ''));
    if v_name = '' then
      raise exception 'ROW_%_EMPTY_NAME', r.ord;
    end if;

    v_dep := r.value ->> 'department';
    if v_dep not in ('体系管理','POP','跨部门') then
      raise exception 'ROW_%_BAD_DEPARTMENT: %', r.ord, v_dep;
    end if;

    begin
      v_dur := (r.value ->> 'duration_minutes')::int;
    exception when others then
      raise exception 'ROW_%_BAD_DURATION: %', r.ord, r.value ->> 'duration_minutes';
    end;
    if v_dur is null or v_dur <= 0 then
      raise exception 'ROW_%_BAD_DURATION: %', r.ord, r.value ->> 'duration_minutes';
    end if;
  end loop;

  perform set_config('wl.in_import', '1', true);
  -- 同用户同月导入串行化
  perform pg_advisory_xact_lock(
    hashtextextended(v_owner::text || '|' || p_target_month::text, 0));

  if p_mode = 'replace' then
    with upd as (
      update public.wl_meetings
         set archived_at = now()
       where owner_id = v_owner
         and archived_at is null
         and meeting_date >= p_target_month
         and meeting_date < v_month_end
      returning 1
    ) select count(*) into v_deleted from upd;

    update public.wl_meeting_imports
       set status = 'superseded'
     where owner_id = v_owner
       and target_month = p_target_month
       and status = 'active';
  end if;

  insert into public.wl_meeting_imports (
    owner_id, target_month, mode, source_type, source_name,
    total_rows, inserted_rows, skipped_duplicates, status
  ) values (
    v_owner, p_target_month, p_mode, p_source_type, p_source_name,
    v_total, 0, 0, 'active'
  ) returning id into v_batch;

  with parsed as (
    select ord,
           (value ->> 'meeting_date')::date      as md,
           btrim(value ->> 'meeting_name')        as mn,
           value ->> 'department'                 as dep,
           (value ->> 'duration_minutes')::int    as dur
      from jsonb_array_elements(p_rows) with ordinality as t(value, ord)
  ),
  deduped as (
    select *, row_number() over (partition by md, mn, dep, dur order by ord) as dup_no
      from parsed
  )
  insert into public.wl_meetings (
    owner_id, meeting_date, meeting_name, department, duration_minutes, import_batch_id
  )
  select v_owner, c.md, c.mn, c.dep, c.dur, v_batch
    from deduped c
   where c.dup_no = 1
     and (
       p_mode = 'replace'
       or not exists (
         select 1 from public.wl_meetings m
          where m.owner_id = v_owner
            and m.archived_at is null
            and m.meeting_date = c.md
            and m.meeting_name = c.mn
            and m.department = c.dep
            and m.duration_minutes = c.dur
       )
     );
  get diagnostics v_inserted = row_count;

  v_skipped := v_total - v_inserted;
  update public.wl_meeting_imports
     set inserted_rows = v_inserted, skipped_duplicates = v_skipped
   where id = v_batch;

  return jsonb_build_object(
    'batch_id', v_batch,
    'deleted_rows', v_deleted,
    'inserted_rows', v_inserted,
    'skipped_duplicates', v_skipped,
    'total_rows', v_total
  );
end $$;

create or replace function public.fn_wl_get_stats(p_from date, p_to date)
returns jsonb
language plpgsql security invoker stable as $$
declare
  v_owner     uuid := auth.uid();
  v_total     int; v_cancel int; v_completed int; v_key int; v_core int;
  v_mcount    int; v_mmin bigint;
  v_core10    numeric;
  v_deps      jsonb;
  v_streams   jsonb;
begin
  if v_owner is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'BAD_PERIOD';
  end if;

  select count(*),
         count(*) filter (where status = '取消'),
         count(*) filter (where status = '已完成'),
         count(*) filter (where highlight_level in ('重点','核心成果')),
         count(*) filter (where highlight_level = '核心成果')
    into v_total, v_cancel, v_completed, v_key, v_core
    from public.wl_work_records
   where owner_id = v_owner
     and archived_at is null
     and work_date between p_from and p_to;

  select count(*), coalesce(sum(duration_minutes), 0)
    into v_mcount, v_mmin
    from public.wl_meetings
   where owner_id = v_owner
     and archived_at is null
     and meeting_date between p_from and p_to;

  if v_mmin > 0 then
    v_core10 := round((v_core::numeric / (v_mmin::numeric / 60.0)) * 10, 1);
  else
    v_core10 := null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'department', d.dep,
           'count', coalesce(s.c, 0),
           'minutes', coalesce(s.m, 0),
           'share', case when v_mmin > 0
                         then round(coalesce(s.m, 0)::numeric / v_mmin::numeric * 100, 1)
                         else 0 end
         ) order by d.ord), '[]'::jsonb)
    into v_deps
    from (values ('体系管理',1), ('POP',2), ('跨部门',3)) as d(dep, ord)
    left join (
      select department, count(*) as c, sum(duration_minutes) as m
        from public.wl_meetings
       where owner_id = v_owner and archived_at is null
         and meeting_date between p_from and p_to
       group by department
    ) s on s.department = d.dep;

  select coalesce(jsonb_agg(jsonb_build_object(
           'code', w.code,
           'id_code', w.id_code,
           'work_total', coalesce(r.t, 0),
           'work_completed', coalesce(r.cmp, 0),
           'highlight_key', coalesce(r.k, 0),
           'highlight_core', coalesce(r.cor, 0)
         ) order by w.sort_order), '[]'::jsonb)
    into v_streams
    from public.wl_workstreams w
    left join (
      select workstream_id,
             count(*) as t,
             count(*) filter (where status = '已完成') as cmp,
             count(*) filter (where highlight_level in ('重点','核心成果')) as k,
             count(*) filter (where highlight_level = '核心成果') as cor
        from public.wl_work_records
       where owner_id = v_owner and archived_at is null
         and work_date between p_from and p_to
       group by workstream_id
    ) r on r.workstream_id = w.id;

  return jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'work_total', v_total,
    'work_cancelled', v_cancel,
    'work_completed', v_completed,
    'highlight_key', v_key,
    'highlight_core', v_core,
    'meetings_count', v_mcount,
    'meetings_minutes', v_mmin,
    'meetings_by_department', v_deps,
    'core_per_10h', v_core10,
    'by_workstream', v_streams
  );
end $$;

grant execute on function
  public.fn_wl_create_work_record(uuid,text,text,text,text,text,date,text,text,text,text,text),
  public.fn_wl_archive_work_record(uuid),
  public.fn_wl_import_meetings(date,text,text,text,jsonb),
  public.fn_wl_revoke_meeting_import(uuid),
  public.fn_wl_get_stats(date,date)
  to authenticated;

-- ============ 8. Storage ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wl-photos', 'wl-photos', false, 10485760, array['image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = array['image/webp'];

create policy "wl photos read" on storage.objects
  for select to authenticated
  using (bucket_id = 'wl-photos'
         and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wl photos insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wl-photos'
         and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wl photos update" on storage.objects
  for update to authenticated
  using (bucket_id = 'wl-photos'
         and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'wl-photos'
         and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wl photos delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'wl-photos'
         and (storage.foldername(name))[1] = auth.uid()::text);
