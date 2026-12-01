-- 仅清理 wl_* 业务数据，保留测试账号（重跑验证用）
\set QUIET on
begin;
delete from public.wl_photos
 where owner_id in (select id from auth.users where email like 'wltest-%@126.com');
delete from public.wl_meetings
 where owner_id in (select id from auth.users where email like 'wltest-%@126.com');
delete from public.wl_meeting_imports
 where owner_id in (select id from auth.users where email like 'wltest-%@126.com');
delete from public.wl_work_records
 where owner_id in (select id from auth.users where email like 'wltest-%@126.com');
delete from public.wl_record_seq
 where owner_id in (select id from auth.users where email like 'wltest-%@126.com');
commit;
