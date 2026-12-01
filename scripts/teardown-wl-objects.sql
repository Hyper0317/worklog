-- WorkLog 对象拆除脚本（幂等）
-- 顺序：视图 → 函数 → 表 → 策略
-- Storage bucket 用 Storage API 删除（见执行编排）

drop view if exists public.v_wl_meetings;
drop view if exists public.v_wl_work_records;

drop function if exists public.fn_wl_create_work_record(
  uuid,text,text,text,text,text,date,text,text,text,text,text);
drop function if exists public.fn_wl_archive_work_record(uuid);
drop function if exists public.fn_wl_import_meetings(date,text,text,text,jsonb);
drop function if exists public.fn_wl_revoke_meeting_import(uuid);
drop function if exists public.fn_wl_get_stats(date,date);
drop function if exists public.fn_wl_photos_before_insert() cascade;
drop function if exists public.fn_wl_guard_immutable() cascade;
drop function if exists public.fn_wl_set_updated_at() cascade;

drop table if exists public.wl_photos;
drop table if exists public.wl_meetings;
drop table if exists public.wl_meeting_imports;
drop table if exists public.wl_work_records;
drop table if exists public.wl_record_seq;
drop table if exists public.wl_workstreams;

drop policy if exists "wl photos read" on storage.objects;
drop policy if exists "wl photos insert" on storage.objects;
drop policy if exists "wl photos update" on storage.objects;
drop policy if exists "wl photos delete" on storage.objects;
