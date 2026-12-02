-- WorkLog 安全加固 0002（对应 Supabase 安全顾问告警）
-- 背景：Supabase 默认把新建函数 EXECUTE 授给 PUBLIC/anon。函数均为 SECURITY INVOKER
-- 且入口强制 auth.uid()，数据不会泄漏；这里显式收回，缩小未认证暴露面并消除告警。
-- authenticated 的 EXECUTE 权限保持不变（0001 中显式授予）。

revoke execute on function
  public.fn_wl_create_work_record(uuid,text,text,text,text,text,date,text,text,text,text,text),
  public.fn_wl_archive_work_record(uuid),
  public.fn_wl_import_meetings(date,text,text,text,jsonb),
  public.fn_wl_revoke_meeting_import(uuid),
  public.fn_wl_get_stats(date,date)
from public, anon;

-- 触发器辅助函数不需要任何角色直接 EXECUTE
revoke execute on function
  public.fn_wl_guard_immutable(),
  public.fn_wl_photos_before_insert(),
  public.fn_wl_set_updated_at()
from public, anon;

-- 收回 anon 在业务表上由平台默认 ACL 带来的权限外观（RLS 本身已拦截所有读写，
-- 此语句仅让权限列表与"anon 零访问"的真实意图一致；保留 authenticated）
do $$
declare t text;
begin
  foreach t in array array[
    'wl_workstreams','wl_record_seq','wl_work_records',
    'wl_meeting_imports','wl_meetings','wl_photos'
  ] loop
    execute format('revoke all on table public.%I from anon', t);
  end loop;
  execute 'revoke select on public.v_wl_work_records, public.v_wl_meetings from anon';
end $$;
