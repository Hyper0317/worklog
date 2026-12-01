-- 删除 wle2e-/wluitest- 临时用户的全部业务数据（幂等）
\set QUIET on
begin;
delete from public.wl_photos where owner_id in (select id from auth.users where email like 'wle2e-%' or email like 'wluitest-%');
delete from public.wl_meetings where owner_id in (select id from auth.users where email like 'wle2e-%' or email like 'wluitest-%');
delete from public.wl_meeting_imports where owner_id in (select id from auth.users where email like 'wle2e-%' or email like 'wluitest-%');
delete from public.wl_work_records where owner_id in (select id from auth.users where email like 'wle2e-%' or email like 'wluitest-%');
delete from public.wl_record_seq where owner_id in (select id from auth.users where email like 'wle2e-%' or email like 'wluitest-%');
select 'remaining business rows: '||count(*) from public.wl_work_records;
commit;
