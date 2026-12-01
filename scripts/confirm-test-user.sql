-- 用法：psql -v email=... -f confirm-test-user.sql
-- 确认 GoTrue signup 创建的测试用户邮箱，输出 uid
\set QUIET on
update auth.users set email_confirmed_at = now()
 where email = :'email' and email_confirmed_at is null;
select id::text from auth.users where email = :'email';
