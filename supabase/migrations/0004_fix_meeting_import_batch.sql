-- WorkLog 0004：修复会议导入（import_batch_id NOT NULL 导致整批失败）
-- 改为先创建批次记录，插入会议时即关联该批次。

create or replace function public.fn_wl_import_meetings(
  p_target_month date, p_mode text, p_source_type text,
  p_source_name text, p_rows jsonb
) returns jsonb language plpgsql security invoker as $$
declare
  v_owner uuid := auth.uid(); v_month_end date;
  r jsonb; v_ord int;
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
  v_month_end := p_target_month + interval '1 month';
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

  -- 先建批次（计数随后更新）
  insert into public.wl_meeting_imports
    (owner_id, target_month, mode, source_type, source_name, total_rows, inserted_rows, skipped_duplicates, status)
  values (v_owner, p_target_month, p_mode, p_source_type, p_source_name,
          jsonb_array_length(p_rows), 0, 0, 'active')
  returning id into v_batch;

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
        raise exception 'ROW_%_BAD_CATEGORY: %', v_ord, v_cat;
      end if;

      if p_mode = 'append' and exists (
        select 1 from public.wl_meetings m
        where m.owner_id = v_owner and m.archived_at is null
          and m.meeting_date = v_d and m.meeting_name = v_name
          and m.category_id = v_cat_id and m.duration_minutes = v_dur
      ) then
        v_skipped := v_skipped + 1;
      else
        insert into public.wl_meetings
          (owner_id, meeting_date, meeting_name, category_id, duration_minutes, import_batch_id)
        values (v_owner, v_d, v_name, v_cat_id, v_dur, v_batch);
        v_inserted := v_inserted + 1;
      end if;
    exception when others then
      raise exception '%', sqlerrm;
    end;
  end loop;

  update public.wl_meeting_imports
     set inserted_rows = v_inserted, skipped_duplicates = v_skipped
   where id = v_batch;

  return jsonb_build_object('batch_id', v_batch, 'deleted_rows', v_deleted,
    'inserted_rows', v_inserted, 'skipped_duplicates', v_skipped,
    'total_rows', jsonb_array_length(p_rows));
end $$;
