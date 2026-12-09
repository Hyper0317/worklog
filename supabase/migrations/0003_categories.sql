-- WorkLog 0003：两级可编辑分类 + 8 位纯数字编号
-- 单事务执行；失败整体回滚。执行前已做 CSV 备份。

begin;

-- ============ 1. 分类表 ============
create table public.wl_categories (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid(),
  parent_id   uuid references public.wl_categories(id),
  name        text not null check (btrim(name) <> ''),
  code        text,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint chk_category_self_parent check (parent_id <> id)
);
create unique index uq_wl_category_sibling
  on public.wl_categories (owner_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), name);
create unique index uq_wl_category_code
  on public.wl_categories (owner_id, code) where code is not null and parent_id is not null;
create index idx_wl_category_owner_parent on public.wl_categories (owner_id, parent_id);

alter table public.wl_categories enable row level security;
create policy "wl categories select" on public.wl_categories
  for select to authenticated using (owner_id = auth.uid());
create policy "wl categories insert" on public.wl_categories
  for insert to authenticated with check (owner_id = auth.uid());
create policy "wl categories update" on public.wl_categories
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "wl categories delete" on public.wl_categories
  for delete to authenticated using (owner_id = auth.uid());
grant select, insert, update, delete on public.wl_categories to authenticated;

-- ============ 2. 种子两级分类（映射旧 code） ============
create temporary table _cat_map (
  old_code text primary key,
  l1_code  text, l1_name text, l1_sort int,
  l2_code  text, l2_name text, l2_sort int,
  l1_id    uuid, l2_id uuid
);
insert into _cat_map (old_code,l1_code,l1_name,l1_sort,l2_code,l2_name,l2_sort) values
  ('1.1',  'SYS','体系',1,'1.1','SEMI认证',10),
  ('2.1',  'SYS','体系',1,'2.1','质量月活动',20),
  ('2.3',  'SYS','体系',1,'2.3','质量文化建设',30),
  ('2.4',  'SYS','体系',1,'2.4','质量经理训练营',40),
  ('3.2',  'SYS','体系',1,'3.2','DFX',50),
  ('POP',  'POP','POP',2,'POP','POP项目与交付管理',10),
  ('OTHER','OTH','其他',3,'OTHER','其他',90);

insert into public.wl_categories (owner_id, parent_id, name, code, sort_order)
select distinct o.id, null::uuid, m.l1_name, m.l1_code, m.l1_sort
from _cat_map m cross join auth.users o
where not exists (select 1 from public.wl_categories c where c.code = m.l1_code and c.owner_id = o.id);

update _cat_map m set l1_id = c.id
from public.wl_categories c
where c.code = m.l1_code and c.parent_id is null
  and c.owner_id = (select id from auth.users limit 1);

insert into public.wl_categories (owner_id, parent_id, name, code, sort_order)
select (select id from auth.users limit 1), m.l1_id, m.l2_name, m.l2_code, m.l2_sort
from _cat_map m
where not exists (
  select 1 from public.wl_categories c
  where c.code = m.l2_code and c.owner_id = (select id from auth.users limit 1)
    and c.parent_id is not null
);

update _cat_map m set l2_id = c.id
from public.wl_categories c
where c.code = m.l2_code and c.parent_id = m.l1_id;

-- ============ 3. 工作记录挂接 category_id ============
alter table public.wl_work_records add column category_id uuid;
update public.wl_work_records r
set category_id = m.l2_id
from public.wl_workstreams s
join _cat_map m on m.old_code = s.code
where r.workstream_id = s.id;

-- ============ 4. 会议挂接 category_id（去掉 department 文本列） ============
alter table public.wl_meetings add column category_id uuid;
update public.wl_meetings mt
set category_id = m.l2_id
from _cat_map m
where (mt.meeting_name like '%SEMI%' and m.old_code='1.1')
   or (mt.meeting_name like '%TR4A%' and m.old_code='POP');

-- 兜底：未匹配会议归到 L2 "其他"
update public.wl_meetings mt set category_id = (select l2_id from _cat_map where old_code='OTHER')
where category_id is null;

-- ============ 5. 编号重排为 8 位 YYMMDD+NN ============
alter table public.wl_work_records disable trigger trg_wl_work_guard;
with ranked as (
  select id,
         to_char(work_date,'YYMMDD') || lpad(row_number()
           over (partition by owner_id, work_date order by created_at, id)::text, 2, '0') as new_id
  from public.wl_work_records
)
update public.wl_work_records r set display_id = ranked.new_id
from ranked where ranked.id = r.id;
alter table public.wl_work_records enable trigger trg_wl_work_guard;

truncate public.wl_record_seq;
insert into public.wl_record_seq (owner_id, seq_date, last_no)
select owner_id, work_date,
       max(cast(substr(display_id, 7) as int))
from public.wl_work_records
group by 1,2;

-- ============ 6. 约束/索引切换（回填完成后置 NOT NULL、删旧列） ============
-- 先删旧视图（其引用 workstream_id / department），稍后用新结构重建
drop view if exists public.v_wl_meetings;
drop view if exists public.v_wl_work_records;

alter table public.wl_work_records alter column category_id set not null;
alter table public.wl_meetings alter column category_id set not null;

alter table public.wl_work_records
  add constraint wl_work_records_category_fkey foreign key (category_id) references public.wl_categories(id);
alter table public.wl_meetings
  add constraint wl_meetings_category_fkey foreign key (category_id) references public.wl_categories(id);

create index idx_wl_work_category on public.wl_work_records (owner_id, category_id);
create index idx_wl_meeting_category on public.wl_meetings (owner_id, category_id);

-- 照片 FK 引用 work_records，旧 workstream 约束删除前先重建照片/记录约束无需变
alter table public.wl_work_records drop constraint wl_work_records_workstream_id_fkey;
drop index if exists public.idx_wl_work_workstream;
alter table public.wl_work_records drop column workstream_id;
alter table public.wl_meetings drop column department;
drop table public.wl_workstreams cascade;

-- ============ 7. 视图重建 ============
drop view if exists public.v_wl_meetings;
drop view if exists public.v_wl_work_records;
create view public.v_wl_work_records with (security_invoker = on) as
  select r.*, c.name as category_name, c.code as category_code,
         p.name as l1_name, p.code as l1_code
  from public.wl_work_records r
  join public.wl_categories c on c.id = r.category_id
  left join public.wl_categories p on p.id = c.parent_id;
create view public.v_wl_meetings with (security_invoker = on) as
  select m.*, c.name as category_name, c.code as category_code,
         p.name as l1_name, p.code as l1_code
  from public.wl_meetings m
  join public.wl_categories c on c.id = m.category_id
  left join public.wl_categories p on p.id = c.parent_id;
grant select on public.v_wl_work_records, public.v_wl_meetings to authenticated;

-- ============ 8. 函数：取号（参数改 category_id，编号 8 位） ============
create or replace function public.fn_wl_create_work_record(
  p_workstream_id uuid, p_project_name text, p_work_type text,
  p_my_role text, p_action_text text, p_result_text text,
  p_work_date date default null, p_status text default '推进中',
  p_highlight_level text default '一般', p_next_step text default null,
  p_impact_text text default null, p_evidence_url text default null
) returns public.wl_work_records language plpgsql security invoker as $$
declare v_owner uuid := auth.uid(); v_date date; v_no integer;
        v_display text; v_row public.wl_work_records; v_attempt int;
begin
  if v_owner is null then raise exception using errcode='28000', message='NOT_AUTHENTICATED'; end if;
  v_date := coalesce(p_work_date, (timezone('Asia/Shanghai', now()))::date);

  if not exists (select 1 from public.wl_categories
                 where id = p_workstream_id and owner_id = v_owner and active) then
    raise exception 'CATEGORY_NOT_FOUND';
  end if;

  for v_attempt in 1..3 loop
    insert into public.wl_record_seq (owner_id, seq_date, last_no)
    values (v_owner, v_date, 1)
    on conflict (owner_id, seq_date) do update set last_no = public.wl_record_seq.last_no + 1
    returning last_no into v_no;
    v_display := to_char(v_date,'YYMMDD') || lpad(v_no::text, greatest(2, length(v_no::text)), '0');
    begin
      insert into public.wl_work_records (
        owner_id, display_id, work_date, category_id, project_name, work_type,
        my_role, status, action_text, result_text, impact_text, next_step,
        evidence_url, created_at, updated_at
      ) values (
        v_owner, v_display, v_date, p_workstream_id, btrim(p_project_name), p_work_type,
        p_my_role, p_status, btrim(p_action_text), btrim(p_result_text),
        p_impact_text, p_next_step, p_evidence_url, now(), now()
      ) returning * into v_row;
      return v_row;
    exception when unique_violation then
      if v_attempt = 3 then raise; end if;
    end;
  end loop;
end $$;
comment on function public.fn_wl_create_work_record(uuid,text,text,text,text,text,date,text,text,text,text,text)
  is 'p_workstream_id 实参为二级分类 category_id（旧参数名保留以兼容调用签名）';

-- ============ 9. 函数：会议导入（category 文本解析为 L2） ============
create or replace function public.fn_wl_import_meetings(
  p_target_month date, p_mode text, p_source_type text,
  p_source_name text, p_rows jsonb
) returns jsonb language plpgsql security invoker as $$
declare
  v_owner uuid := auth.uid(); v_month_end date; v_rows jsonb; r jsonb; v_ord int;
  v_d date; v_name text; v_cat text; v_dur int; v_cat_id uuid;
  v_deleted int := 0; v_inserted int := 0; v_skipped int := 0;
  v_batch uuid;
begin
  if v_owner is null then raise exception using errcode='28000', message='NOT_AUTHENTICATED'; end if;
  if p_target_month <> date_trunc('month', p_target_month)::date then
    raise exception 'TARGET_MONTH_MUST_BE_FIRST_DAY';
  end if;
  if p_mode not in ('replace','append') then raise exception 'BAD_MODE'; end if;
  if p_source_type not in ('paste','xlsx','csv') then raise exception 'BAD_SOURCE_TYPE'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'ROWS_MUST_BE_ARRAY'; end if;
  v_month_end = p_target_month + interval '1 month';

  perform set_config('wl.in_import','1',true);

  if p_mode = 'replace' then
    with upd as (
      update public.wl_meetings set archived_at = now()
      where owner_id = v_owner and archived_at is null
        and meeting_date >= p_target_month and meeting_date < v_month_end
      returning 1
    ) select count(*) into v_deleted from upd;
    update public.wl_meeting_imports set status='superseded'
    where owner_id = v_owner and target_month = p_target_month and status='active';
  end if;

  v_rows := p_rows;
  for r, v_ord in
    select t.value, t.ordinality::int
    from jsonb_array_elements(p_rows) with ordinality as t(value, ordinality)
  loop
    begin
      v_d := (r ->> 'meeting_date')::date;
      v_name := btrim(coalesce(r ->> 'meeting_name',''));
      v_cat := btrim(coalesce(r ->> 'category',''));
      v_dur := (r ->> 'duration_minutes')::int;
      if v_name = '' then raise exception 'ROW_%_EMPTY_NAME', v_ord; end if;
      if v_d is null then raise exception 'ROW_%_BAD_DATE: %', v_ord, r ->> 'meeting_date'; end if;
      if v_d < p_target_month or v_d >= v_month_end then
        raise exception 'ROW_%_DATE_OUT_OF_MONTH', v_ord;
      end if;
      if v_dur is null or v_dur <= 0 then raise exception 'ROW_%_BAD_DURATION', v_ord; end if;

      select id into v_cat_id from public.wl_categories
       where owner_id = v_owner and parent_id is not null
         and (lower(code) = lower(v_cat) or name = v_cat)
       limit 1;
      if v_cat_id is null then
        raise exception 'ROW_%_BAD_CATEGORY: %', r.ord, v_cat;
      end if;

      if p_mode = 'append' and not exists (
        select 1 from public.wl_meetings m
        where m.owner_id = v_owner and m.archived_at is null
          and m.meeting_date = v_d and m.meeting_name = v_name
          and m.category_id = v_cat_id and m.duration_minutes = v_dur
      ) then
        perform set_config('wl.in_import','1',true);
        insert into public.wl_meetings
          (owner_id, meeting_date, meeting_name, category_id, duration_minutes, import_batch_id)
        values (v_owner, v_d, v_name, v_cat_id, v_dur, null);
        v_inserted := v_inserted + 1;
      elsif p_mode = 'replace' then
        perform set_config('wl.in_import','1',true);
        insert into public.wl_meetings
          (owner_id, meeting_date, meeting_name, category_id, duration_minutes, import_batch_id)
        values (v_owner, v_d, v_name, v_cat_id, v_dur, null);
        v_inserted := v_inserted + 1;
      else
        v_skipped := v_skipped + 1;
      end if;
    exception when others then
      raise exception '%', sqlerrm;
    end;
  end loop;

  insert into public.wl_meeting_imports
    (owner_id, target_month, mode, source_type, source_name, total_rows, inserted_rows, skipped_duplicates, status)
  values (v_owner, p_target_month, p_mode, p_source_type, p_source_name,
          jsonb_array_length(p_rows), v_inserted, v_skipped, 'active')
  returning id into v_batch;

  update public.wl_meetings set import_batch_id = v_batch
  where owner_id = v_owner and import_batch_id is null
    and meeting_date >= p_target_month and meeting_date < v_month_end;

  return jsonb_build_object('batch_id', v_batch, 'deleted_rows', v_deleted,
    'inserted_rows', v_inserted, 'skipped_duplicates', v_skipped, 'total_rows', jsonb_array_length(p_rows));
end $$;

-- ============ 10. 函数：统计（动态分类） ============
create or replace function public.fn_wl_get_stats(p_from date, p_to date)
returns jsonb language plpgsql security invoker as $$
declare v_owner uuid := auth.uid();
  v_total int; v_cancel int; v_completed int; v_key int; v_core int;
  v_mcount int; v_mmin bigint; v_deps jsonb; v_work jsonb; v_core10 numeric;
begin
  if v_owner is null then raise exception using errcode='28000', message='NOT_AUTHENTICATED'; end if;
  if p_from is null or p_to is null then raise exception 'BAD_PERIOD'; end if;

  select count(*), count(*) filter (where status='取消'),
         count(*) filter (where status='已完成'),
         count(*) filter (where highlight_level in ('重点','核心成果')),
         count(*) filter (where highlight_level='核心成果')
    into v_total, v_cancel, v_completed, v_key, v_core
  from public.wl_work_records where owner_id=v_owner and archived_at is null
    and work_date between p_from and p_to;

  select count(*), coalesce(sum(duration_minutes),0)
    into v_mcount, v_mmin
  from public.wl_meetings where owner_id=v_owner and archived_at is null
    and meeting_date between p_from and p_to;

  if v_mmin > 0 then v_core10 := round((v_core::numeric / (v_mmin::numeric/60.0))*10,1);
  else v_core10 := null; end if;

  -- 会议按一级分类聚合
  select coalesce(jsonb_agg(jsonb_build_object(
    'category', p.name, 'count', coalesce(s.c,0),
    'minutes', coalesce(s.m,0),
    'share', case when v_mmin>0 then round(coalesce(s.m,0)::numeric/v_mmin::numeric*100,1) else 0 end
  ) order by p.sort_order, p.name), '[]'::jsonb)
  into v_deps
  from public.wl_categories p
  left join (
    select c.parent_id as pid, count(*) c, sum(m.duration_minutes) m
    from public.wl_meetings m
    join public.wl_categories c on c.id=m.category_id
    where m.owner_id=v_owner and m.archived_at is null
      and m.meeting_date between p_from and p_to
    group by c.parent_id
  ) s on s.pid = p.id
  where p.owner_id=v_owner and p.parent_id is null and p.active;

  -- 工作按二级分类（带一级名）
  select coalesce(jsonb_agg(jsonb_build_object(
    'l1_code', p.code, 'l1_name', p.name,
    'l2_code', c.code, 'l2_name', c.name,
    'work_total', coalesce(r.t,0), 'work_completed', coalesce(r.cmp,0),
    'highlight_key', coalesce(r.k,0), 'highlight_core', coalesce(r.co,0)
  ) order by p.sort_order, c.sort_order, c.name), '[]'::jsonb)
  into v_work
  from public.wl_categories c
  join public.wl_categories p on p.id = c.parent_id
  left join (
    select category_id, count(*) t,
           count(*) filter (where status='已完成') cmp,
           count(*) filter (where highlight_level in ('重点','核心成果')) k,
           count(*) filter (where highlight_level='核心成果') co
    from public.wl_work_records
    where owner_id=v_owner and archived_at is null
      and work_date between p_from and p_to
    group by category_id
  ) r on r.category_id = c.id
  where c.owner_id=v_owner and c.active;

  return jsonb_build_object(
    'period', jsonb_build_object('from',p_from,'to',p_to),
    'work_total',v_total,'work_cancelled',v_cancel,'work_completed',v_completed,
    'highlight_key',v_key,'highlight_core',v_core,
    'meetings_count',v_mcount,'meetings_minutes',v_mmin,
    'meetings_by_l1',v_deps,'core_per_10h',v_core10,'by_category',v_work);
end $$;

-- ============ 11. 默认分类初始化函数（供新用户/测试） ============
create or replace function public.fn_seed_default_categories()
returns void language plpgsql security invoker as $$
declare v_owner uuid := auth.uid();
  t_id uuid; p_id uuid; o_id uuid;
begin
  if v_owner is null then raise exception using errcode='28000', message='NOT_AUTHENTICATED'; end if;
  if exists (select 1 from public.wl_categories where owner_id=v_owner and parent_id is null) then
    return;  -- 已有一级分类，不重复初始化
  end if;
  insert into public.wl_categories (owner_id,parent_id,name,code,sort_order) values
    (v_owner,null,'体系','SYS',1) returning id into t_id;
  insert into public.wl_categories (owner_id,parent_id,name,code,sort_order) values
    (v_owner,null,'POP','POP',2) returning id into p_id;
  insert into public.wl_categories (owner_id,parent_id,name,code,sort_order) values
    (v_owner,null,'其他','OTH',3) returning id into o_id;
  insert into public.wl_categories (owner_id,parent_id,name,code,sort_order) values
    (v_owner,t_id,'SEMI认证','1.1',10),
    (v_owner,t_id,'质量月活动','2.1',20),
    (v_owner,t_id,'质量文化建设','2.3',30),
    (v_owner,t_id,'质量经理训练营','2.4',40),
    (v_owner,t_id,'DFX','3.2',50),
    (v_owner,p_id,'POP项目与交付管理','POP',10),
    (v_owner,o_id,'其他','OTHER',90);
end $$;
grant execute on function public.fn_seed_default_categories() to authenticated;

-- ============ 12. 旧 0002 中对 wl_workstreams 的 revoke 已随表消失；补新表 anon 收口 ============
revoke all on public.wl_categories from anon;

commit;
