-- 克隆已确认用户创建测试账号 B，自动排除生成列（users.confirmed_at / identities.email）
-- 用法：psql -v emailA=源 -v emailB=目标 -v pw=密码 -f clone-test-user.sql
\set QUIET on
begin;

create temp table wl_clone_out (new_id uuid);

-- 1) users
create temp table tmp_u on commit drop as select * from auth.users where email = :'emailA' limit 1;
alter table tmp_u drop column confirmed_at;
update tmp_u set
  id = gen_random_uuid(),
  email = :'emailB',
  encrypted_password = crypt(:'pw', gen_salt('bf')),
  email_confirmed_at = now(),
  confirmation_token = '',
  confirmation_sent_at = null,
  recovery_token = '',
  recovery_sent_at = null,
  email_change = '',
  email_change_token_new = '',
  email_change_token_current = '',
  email_change_confirm_status = 0,
  reauthentication_token = '',
  reauthentication_sent_at = null,
  last_sign_in_at = null,
  created_at = now(),
  updated_at = now(),
  deleted_at = null,
  is_anonymous = false,
  is_sso_user = false,
  banned_until = null;

do $$
declare cols text; v_id uuid;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
   where table_name = 'tmp_u';
  execute 'insert into auth.users (' || cols || ') select ' || cols || ' from tmp_u returning id' into v_id;
  insert into wl_clone_out values (v_id);
end $$;

-- 2) identities（email 为生成列，不插入）
create temp table tmp_i on commit drop as
  select * from auth.identities
   where user_id = (select id from auth.users where email = :'emailA' limit 1) limit 1;
alter table tmp_i drop column email;
update tmp_i set
  id = gen_random_uuid(),
  user_id = (select new_id from wl_clone_out),
  provider_id = :'emailB',
  identity_data = jsonb_build_object('sub', (select new_id from wl_clone_out)::text, 'email', :'emailB'),
  last_sign_in_at = null,
  created_at = now(),
  updated_at = now();

do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
   where table_name = 'tmp_i';
  execute 'insert into auth.identities (' || cols || ') select ' || cols || ' from tmp_i';
end $$;

commit;

select new_id::text from wl_clone_out;
