// WorkLog 数据底座验证 V1–V13
// 环境变量：WL_URL WL_ANON WL_EMAIL_A WL_PW_A WL_EMAIL_B WL_PW_B
const URL = process.env.WL_URL.replace(/\/$/, '');
const ANON = process.env.WL_ANON;
const EMAIL_A = process.env.WL_EMAIL_A, PW_A = process.env.WL_PW_A;
const EMAIL_B = process.env.WL_EMAIL_B, PW_B = process.env.WL_PW_B;

const WS = {
  '1.1': '00000000-0000-0000-0000-000000000101',
  POP:  '00000000-0000-0000-0000-000000000070',
  OTHER:'00000000-0000-0000-0000-000000000099',
};

let pass = 0, fail = 0;
const failures = [];
function ok(cond, id, detail) {
  if (cond) { pass++; console.log(`  PASS ${id}`); }
  else { fail++; failures.push(`${id}: ${detail}`); console.log(`  FAIL ${id}  ${detail}`); }
}
async function call(method, url, token, body, extra = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      apikey: ANON,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...extra.headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null, text = await res.text();
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}
const rest = (path) => `${URL}/rest/v1/${path}`;
async function rpc(name, args, token) {
  return call('POST', rest(`rpc/${name}`), token, args);
}
async function login(email, pw) {
  const r = await call('POST', `${URL}/auth/v1/token?grant_type=password`, null,
    { email, password: pw });
  if (r.status !== 200) throw new Error(`login ${email} failed: ${r.status} ${r.text}`);
  return r.json.access_token;
}
let seq = 0;
const newWork = (token, overrides = {}) => rpc('fn_wl_create_work_record', {
  p_workstream_id: WS['1.1'],
  p_project_name: 'V测试项目' + (++seq),
  p_work_type: '体系建设',
  p_my_role: '主责',
  p_action_text: '做了某事',
  p_result_text: '得到某结果',
  ...overrides,
}, token);
const imp = (token, month, mode, rows, source = 'paste') =>
  rpc('fn_wl_import_meetings', {
    p_target_month: month, p_mode: mode, p_source_type: source,
    p_source_name: 'verify', p_rows: rows,
  }, token);
const M = (d, n, dep = '体系管理', dur = 60) =>
  ({ meeting_date: d, meeting_name: n, department: dep, duration_minutes: dur });

async function main() {
  const A = await login(EMAIL_A, PW_A);
  const B = await login(EMAIL_B, PW_B);

  // ---------- V1 RLS 跨账号 ----------
  console.log('V1 RLS 跨账号读/改');
  const c1 = await newWork(A, { p_work_date: '2026-03-01' });
  const recId = c1.json.id;
  const aSee = await call('GET', rest(`wl_work_records?id=eq.${recId}&select=id,status`), A);
  const bSee = await call('GET', rest(`wl_work_records?id=eq.${recId}&select=id`), B);
  ok(aSee.status === 200 && aSee.json.length === 1, 'V1.1', 'A 读不到自己的记录');
  ok(Array.isArray(bSee.json) && bSee.json.length === 0, 'V1.2', `B 越权读到 ${bSee.json?.length} 行: ${bSee.text.slice(0,100)}`);
  const bPatch = await call('PATCH',
    rest(`wl_work_records?id=eq.${recId}`), B, { status: '已完成' },
    { headers: { Prefer: 'return=representation' } });
  const after = await call('GET', rest(`wl_work_records?id=eq.${recId}&select=status`), A);
  ok(Array.isArray(bPatch.json) && bPatch.json.length === 0, 'V1.3', `B PATCH 未被拦截: ${bPatch.text.slice(0,100)}`);
  ok(after.json[0].status === '推进中', 'V1.4', 'B 的修改生效了');

  // ---------- V1b Storage 越权 ----------
  console.log('V1b Storage 私有桶越权');
  const claims = JSON.parse(Buffer.from(A.split('.')[1], 'base64').toString());
  const idA = claims.sub;
  const claimsB = JSON.parse(Buffer.from(B.split('.')[1], 'base64').toString());
  const idB = claimsB.sub;
  const objPath = `${idA}/work-records/${recId}/v1-test.webp`;
  const webpBytes = Buffer.from('RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00');
  const up = await fetch(`${URL}/storage/v1/object/wl-photos/${encodeURI(objPath)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${A}`, apikey: ANON, 'Content-Type': 'image/webp' },
    body: webpBytes,
  });
  ok(up.status === 200, 'V1.5', `A 上传照片失败 ${up.status} ${await up.text()}`);
  const signA = await call('POST',
    `${URL}/storage/v1/object/sign/wl-photos/${encodeURI(objPath)}`, A, { expiresIn: 600 });
  ok(signA.status === 200 && !!signA.json.signedURL, 'V1.6', `A 签名失败: ${signA.text.slice(0,120)}`);
  const signB = await call('POST',
    `${URL}/storage/v1/object/sign/wl-photos/${encodeURI(objPath)}`, B, {});
  ok(signB.status >= 400, 'V1.7', `B 能签 A 的照片: ${signB.status}`);
  await fetch(`${URL}/storage/v1/object/wl-photos/${encodeURI(objPath)}`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${A}`, apikey: ANON } });

  // ---------- V2 注册收口 ----------
  console.log('V2 公开注册');
  const settings = await call('GET', `${URL}/auth/v1/settings`);
  const signupEmail = `wltest-signup-${Date.now()}@126.com`;
  const signup = await call('POST', `${URL}/auth/v1/signup`, null,
    { email: signupEmail, password: 'SignupTest123!' });
  const rejected = signup.status >= 400;
  ok(settings.json.disable_signup === true && rejected, 'V2',
    `disable_signup=${settings.json.disable_signup}, signup HTTP ${signup.status}（若 FAIL：需在 Dashboard 关闭公开注册）`);

  // ---------- V3 并发取号 ----------
  console.log('V3 并发 10 连号');
  const results = await Promise.all([...Array(10)].map((_, i) =>
    newWork(A, { p_work_date: '2026-12-15', p_project_name: `并发${i}` })));
  const ids = results.map(r => r.json.display_id).sort();
  const allOk = results.every(r => r.status === 200);
  const expected = [...Array(10)].map((_, i) =>
    `20261215-11-${String(i + 1).padStart(3, '0')}`);
  ok(allOk && ids.length === 10 && new Set(ids).size === 10,
    'V3.1', `有失败或重复: ${results.map(r => r.status).join(',')}`);
  ok(JSON.stringify(ids) === JSON.stringify(expected), 'V3.2',
    `流水不符: ${ids.join(',')}`);

  // ---------- V4 跨主线全局流水 ----------
  console.log('V4 当日全局流水');
  const v4a = await newWork(A, { p_work_date: '2026-12-16' });
  const v4b = await newWork(A, { p_work_date: '2026-12-16', p_workstream_id: WS.POP, p_work_type: '交付管理' });
  ok(v4a.json.display_id === '20261216-11-001', 'V4.1', v4a.json.display_id);
  ok(v4b.json.display_id === '20261216-POP-002', 'V4.2', v4b.json.display_id);

  // ---------- V5 改日期不重发 ----------
  console.log('V5 改日期编号不变');
  const v5 = await newWork(A, { p_work_date: '2026-12-17' });
  const oldId = v5.json.display_id;
  const patch = await call('PATCH', rest(`wl_work_records?id=eq.${v5.json.id}`), A,
    { work_date: '2026-12-10' }, { headers: { Prefer: 'return=representation' } });
  ok(patch.status === 200 && patch.json[0].display_id === oldId
     && patch.json[0].work_date === '2026-12-10', 'V5',
     `${patch.status} ${patch.text.slice(0,120)}`);
  const colGuard = await call('PATCH', rest(`wl_work_records?id=eq.${v5.json.id}`), A,
    { display_id: 'HACK-001' });
  ok(colGuard.status >= 400, 'V5b', `编号可被前端改写: ${colGuard.status} ${colGuard.text.slice(0,80)}`);

  // ---------- V6 导入事务原子性（2026-10） ----------
  console.log('V6 非法导入整批回滚');
  const v6ok = await imp(A, '2026-10-01', 'append', [
    M('2026-10-08', '十月例会1'), M('2026-10-15', '十月例会2', 'POP', 90)]);
  ok(v6ok.status === 200 && v6ok.json.inserted_rows === 2, 'V6.1', v6ok.text.slice(0,150));
  const badCases = [
    [M('2026-10-09', '坏时长', '体系管理', 0)],
    [M('2026-11-09', '跨月日期')],
    [M('2026-10-09', '坏部门', '品质二部', 30)],
    [{ meeting_date: 'not-a-date', meeting_name: '坏日期', department: 'POP', duration_minutes: 30 }],
  ];
  for (let i = 0; i < badCases.length; i++) {
    const r = await imp(A, '2026-10-01', 'append', badCases[i]);
    ok(r.status >= 400 && /ROW_1_/.test(r.json?.message || ''), `V6.2.${i}`,
       `${r.status} ${r.json?.message || r.text.slice(0,80)}`);
  }
  const batches = await call('GET',
    rest(`wl_meeting_imports?target_month=eq.2026-10-01&select=id`), A);
  const aliveMeetings = await call('GET',
    rest(`wl_meetings?meeting_date=gte.2026-10-01&meeting_date=lt.2026-11-01&archived_at=is.null&select=id`), A);
  ok(batches.json.length === 1, 'V6.3', `批次=${batches.json.length}（非法导入产生了批次）`);
  ok(aliveMeetings.json.length === 2, 'V6.4', `存活会议=${aliveMeetings.json.length}（部分写入）`);

  // ---------- V7 替换/撤销状态机（2026-09） ----------
  console.log('V7 替换与撤销状态机');
  const b1 = await imp(A, '2026-09-01', 'append', [
    M('2026-09-01', '九月旧1'), M('2026-09-02', '九月旧2')]);
  const b2 = await imp(A, '2026-09-01', 'replace', [
    M('2026-09-05', '九月新1'), M('2026-09-06', '九月新2', 'POP', 30)]);
  ok(b2.json.deleted_rows === 2 && b2.json.inserted_rows === 2, 'V7.1',
     `deleted=${b2.json.deleted_rows} ins=${b2.json.inserted_rows}`);
  const sepBatches = await call('GET',
    rest(`wl_meeting_imports?target_month=eq.2026-09-01&select=id,status&order=created_at.asc`), A);
  ok(sepBatches.json[0].status === 'superseded' && sepBatches.json[1].status === 'active',
     'V7.2', JSON.stringify(sepBatches.json));
  const revokeOld = await rpc('fn_wl_revoke_meeting_import', { p_batch_id: b1.json.batch_id }, A);
  ok(revokeOld.status >= 400 && /BATCH_NOT_REVOCABLE/.test(revokeOld.json?.message || ''),
     'V7.3', `已被替换批次可撤销: ${revokeOld.status} ${revokeOld.json?.message || ''}`);
  const revokeNew = await rpc('fn_wl_revoke_meeting_import', { p_batch_id: b2.json.batch_id }, A);
  ok([200, 204].includes(revokeNew.status), 'V7.4', `HTTP ${revokeNew.status} ${revokeNew.text.slice(0,100)}`);
  const sepAlive = await call('GET',
    rest(`wl_meetings?meeting_date=gte.2026-09-01&meeting_date=lt.2026-10-01&archived_at=is.null&select=id`), A);
  const b2State = await call('GET',
    rest(`wl_meeting_imports?id=eq.${b2.json.batch_id}&select=status`), A);
  ok(sepAlive.json.length === 0 && b2State.json[0].status === 'revoked', 'V7.5',
     `存活=${sepAlive.json.length} 批次=${b2State.json[0]?.status}`);

  // ---------- V8 RLS 委托开关 ----------
  console.log('V8 直写会议被拒');
  const direct = await call('POST', rest('wl_meetings'), A, {
    meeting_date: '2026-10-02', meeting_name: '直写', department: 'POP',
    duration_minutes: 30, import_batch_id: b1.json.batch_id });
  ok(direct.status === 401 || direct.status === 403, 'V8',
     `HTTP ${direct.status} ${direct.json?.message || direct.text.slice(0,80)}`);

  // ---------- V9 追加去重（2026-08） ----------
  console.log('V9 存活去重 / 软删后可再插');
  const X = M('2026-08-03', '八月X'), Y = M('2026-08-04', '八月Y'), Z = M('2026-08-05', '八月Z');
  await imp(A, '2026-08-01', 'append', [X, Y]);
  const again = await imp(A, '2026-08-01', 'append', [X, Z]);
  ok(again.json.inserted_rows === 1 && again.json.skipped_duplicates === 1, 'V9.1',
     JSON.stringify(again.json));
  const xRow = await call('GET',
    rest(`wl_meetings?meeting_date=eq.2026-08-03&meeting_name=eq.八月X&archived_at=is.null&select=id`), A);
  await call('PATCH', rest(`wl_meetings?id=eq.${xRow.json[0].id}`), A, { archived_at: new Date().toISOString() });
  const reAdd = await imp(A, '2026-08-01', 'append', [X]);
  ok(reAdd.json.inserted_rows === 1, 'V9.2',
     `软删后仍判重: ${reAdd.json.inserted_rows} ${reAdd.text.slice(0,100)}`);

  // ---------- V10 时区默认日期 ----------
  console.log('V10 默认北京时间日期');
  const v10 = await newWork(A);  // 不传 p_work_date
  const beijingToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  ok(v10.json.work_date === beijingToday && v10.json.display_id.startsWith(beijingToday.replace(/-/g, '')),
     'V10', `db=${v10.json.work_date} expect=${beijingToday}`);

  // ---------- V11 照片约束 ----------
  console.log('V11 照片 3 张上限与归属校验');
  const v11rec = await newWork(A, { p_work_date: '2026-05-01' });
  const addPhoto = (token, rid, n = 1) => call('POST', rest('wl_photos'), token, {
    work_record_id: rid, storage_path: `${idA}/x/${n}.webp`, size_bytes: 100 });
  for (let i = 1; i <= 3; i++) {
    const r = await addPhoto(A, v11rec.json.id, i);
    ok(r.status === 201, `V11.${i}`, `${r.status} ${r.json?.message || ''}`);
  }
  const fourth = await addPhoto(A, v11rec.json.id, 4);
  ok(fourth.status >= 400 && /PHOTO_LIMIT_EXCEEDED/.test(fourth.json?.message || ''),
     'V11.4', `${fourth.status} ${fourth.json?.message || ''}`);
  const bRec = await newWork(B, { p_work_date: '2026-05-01' });
  const crossOwner = await addPhoto(A, bRec.json.id, 9);
  ok(crossOwner.status >= 400 && /WORK_RECORD_NOT_OWNED_OR_ARCHIVED/.test(crossOwner.json?.message || ''),
     'V11.5', `${crossOwner.status} ${crossOwner.json?.message || ''}`);
  const arch = await rpc('fn_wl_archive_work_record', { p_id: v11rec.json.id }, A);
  const afterArch = await addPhoto(A, v11rec.json.id, 8);
  ok([200, 204].includes(arch.status) && afterArch.status >= 400
     && /WORK_RECORD_NOT_OWNED_OR_ARCHIVED/.test(afterArch.json?.message || ''),
     'V11.6', `arch=${arch.status} photo=${afterArch.status} ${afterArch.json?.message || ''}`);

  // ---------- V12 统计口径（2026-07） ----------
  console.log('V12 统计口径 fixture');
  await newWork(A, { p_work_date: '2026-07-10', p_status: '已完成', p_highlight_level: '核心成果',
                     p_project_name: '核心' });
  await newWork(A, { p_work_date: '2026-07-11', p_workstream_id: WS.POP, p_work_type: '交付管理',
                     p_status: '取消', p_project_name: '取消项' });
  await newWork(A, { p_work_date: '2026-07-12', p_workstream_id: WS.OTHER, p_work_type: '其他',
                     p_status: '推进中', p_highlight_level: '重点', p_project_name: '重点项' });
  await imp(A, '2026-07-01', 'append', [
    M('2026-07-02', '体系会1', '体系管理', 60),
    M('2026-07-03', '体系会2', '体系管理', 60),
    M('2026-07-04', 'POP会', 'POP', 90),
    M('2026-07-05', '跨部门会', '跨部门', 30)]);
  const st = await rpc('fn_wl_get_stats', { p_from: '2026-07-01', p_to: '2026-07-31' }, A);
  const s = st.json;
  const checks = [
    ['work_total=3', s.work_total === 3],
    ['work_cancelled=1', s.work_cancelled === 1],
    ['work_completed=1', s.work_completed === 1],
    ['highlight_key=2', s.highlight_key === 2],
    ['highlight_core=1', s.highlight_core === 1],
    ['meetings_count=4', s.meetings_count === 4],
    ['meetings_minutes=240', s.meetings_minutes === 240],
    ['core_per_10h=2.5', s.core_per_10h === 2.5],
    ['deps 体系 50.0/2', s.meetings_by_department[0].share === 50.0 && s.meetings_by_department[0].count === 2],
    ['deps POP 37.5', s.meetings_by_department[1].share === 37.5],
    ['deps 跨部门 12.5', s.meetings_by_department[2].share === 12.5],
    ['by_workstream 7 行', s.by_workstream.length === 7],
    ['1.1 核心1完成1', s.by_workstream[0].highlight_core === 1 && s.by_workstream[0].work_completed === 1],
    ['POP 含取消1', s.by_workstream.find(w => w.code === 'POP').work_total === 1],
    ['OTHER 重点1', s.by_workstream.find(w => w.code === 'OTHER').highlight_key === 1],
    ['2.1 零值补0', s.by_workstream[1].work_total === 0],
  ];
  for (const [name, cond] of checks) ok(cond, `V12 ${name}`, JSON.stringify(s).slice(0, 200));
  const st0 = await rpc('fn_wl_get_stats', { p_from: '2026-06-01', p_to: '2026-06-30' }, A);
  ok(st0.json.core_per_10h === null && st0.json.work_total === 0
     && st0.json.meetings_by_department.length === 3, 'V12 零会议月 N/A',
     JSON.stringify(st0.json).slice(0, 150));

  // ---------- V13 归档联动 ----------
  console.log('V13 归档联动照片');
  const v13 = await newWork(A, { p_work_date: '2026-04-01' });
  await addPhoto(A, v13.json.id, 1);
  await addPhoto(A, v13.json.id, 2);
  const arc = await rpc('fn_wl_archive_work_record', { p_id: v13.json.id }, A);
  const phLeft = await call('GET',
    rest(`wl_photos?work_record_id=eq.${v13.json.id}&select=id`), A);
  const arcRow = await call('GET',
    rest(`wl_work_records?id=eq.${v13.json.id}&select=archived_at`), A);
  ok([200, 204].includes(arc.status) && phLeft.json.length === 0 && arcRow.json[0].archived_at !== null,
     'V13', `arc=${arc.status} photos=${phLeft.json.length} archived=${arcRow.json[0]?.archived_at}`);

  console.log(`\n==== 结果: ${pass} passed, ${fail} failed ====`);
  if (fail) { console.log(failures.join('\n')); process.exit(1); }
}
main().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
