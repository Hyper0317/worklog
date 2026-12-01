-- WorkLog 固定主线 seed（固定 UUID，环境间一致）
insert into public.wl_workstreams (id, code, id_code, name, department, sort_order) values
  ('00000000-0000-0000-0000-000000000101', '1.1',   '11',    'SEMI认证',         '体系管理', 10),
  ('00000000-0000-0000-0000-000000000201', '2.1',   '21',    '质量月活动',       '体系管理', 20),
  ('00000000-0000-0000-0000-000000000203', '2.3',   '23',    '质量文化建设',     '体系管理', 30),
  ('00000000-0000-0000-0000-000000000204', '2.4',   '24',    '质量经理训练营',   '体系管理', 40),
  ('00000000-0000-0000-0000-000000000302', '3.2',   '32',    'DFX',              '体系管理', 50),
  ('00000000-0000-0000-0000-000000000070', 'POP',   'POP',   'POP项目与交付管理','POP',      60),
  ('00000000-0000-0000-0000-000000000099', 'OTHER', 'OTHER', '其他',             '跨部门',   90)
on conflict (code) do update
  set id_code    = excluded.id_code,
      name       = excluded.name,
      department = excluded.department,
      sort_order = excluded.sort_order,
      active     = true;
