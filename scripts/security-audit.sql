-- Supabase 安全顾问常见告警自查
\echo === [1] public 中未启用 RLS 的业务表 ===
select n.nspname || '.' || c.relname as tbl
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public') and c.relkind='r' and not c.relrowsecurity
order by 1;

\echo === [2] anon 角色可直接访问的表/视图（非 RLS 防护下的数据暴露面）===
select table_schema||'.'||table_name as obj, string_agg(privilege_type,',' order by privilege_type) as privs
from information_schema.role_table_grants
where grantee='anon' and table_schema not in ('pg_catalog','information_schema')
group by 1 order by 1;

\echo === [3] 授予 anon 的函数（RPC 暴露面）===
select n.nspname||'.'||p.proname as fn
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where has_function_privilege('anon', p.oid, 'execute')
  and n.nspname not in ('pg_catalog','information_schema')
order by 1;

\echo === [4] 可被 anon 写入的函数（security definer 风险）===
select n.nspname||'.'||p.proname as fn, p.prosecdef
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where has_function_privilege('anon', p.oid, 'execute')
  and n.nspname not in ('pg_catalog','information_schema')
  and p.prosecdef;

\echo === [5] PostgREST 暴露的 schema ===
select setting from pg_settings where name='search_path';

\echo === [6] wl_ 表 RLS 状态确认 ===
select relname, relrowsecurity from pg_class
where relnamespace='public'::regnamespace and relname like 'wl_%' and relkind='r'
order by 1;

\echo === [7] 认证用户数与公开注册状态（仅计数）===
select 'auth_users='||count(*) from auth.users;
