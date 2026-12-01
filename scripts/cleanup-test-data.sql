-- 清理全部 wltest-*@126.com 测试用户及其产生的数据（幂等）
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

-- storage.objects 禁止 SQL 直删；测试对象由 verify-db.mjs 通过 Storage API 删除
delete from auth.identities
 where user_id in (select id from auth.users where email like 'wltest-%@126.com');

delete from auth.users where email like 'wltest-%@126.com';

commit;

select 'remaining_test_users=' || count(*) from auth.users
 where email like 'wltest-%@126.com';
