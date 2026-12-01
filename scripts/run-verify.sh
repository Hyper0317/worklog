#!/usr/bin/env bash
# WorkLog V1–V13 验证编排（注册关闭后仍可跑：用 Admin API 建/删测试用户）
# 凭据：D:/claude/.secrets/ 下 wl-url、wl-anon、wl-service-key、wl-db-conn
set -uo pipefail

PGBIN="/d/AI/ChatGPT/WenwenShopAndroid/work/postgresql-18.7.0/postgresql-18.7.0-x86_64-pc-windows-msvc/bin"
PSQL="$PGBIN/psql.exe"
CONN=$(tr -d '\r\n' < /d/claude/.secrets/wl-db-conn.txt)
ANON=$(tr -d '\r\n' < /d/claude/.secrets/wl-anon.txt)
SVC=$(tr -d '\r\n' < /d/claude/.secrets/wl-service-key.txt)
URL=$(tr -d '\r\n' < /d/claude/.secrets/wl-url.txt)
SQLDIR="D:/claude/worklog/scripts"

TS=$(date +%s)
EMAIL_A="wltest-a-$TS@126.com"
EMAIL_B="wltest-b-$TS@126.com"
PW="TestPass123!"
A_ID=""; B_ID=""

cleanup() {
  echo "== 清理测试数据"
  "$PSQL" "$CONN" -X -q -f "$SQLDIR/reset-test-business.sql"
  for ID in "$A_ID" "$B_ID"; do
    [ -n "$ID" ] && curl -s -o /dev/null -X DELETE "$URL/auth/v1/admin/users/$ID" \
      -H "apikey: $SVC" -H "Authorization: Bearer $SVC"
  done
}
trap cleanup EXIT

mkuser() {
  curl -s -X POST "$URL/auth/v1/admin/users" \
    -H "apikey: $SVC" -H "Authorization: Bearer $SVC" -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"$PW\",\"email_confirm\":true}" \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);if(!j.id){console.error(JSON.stringify(j).slice(0,200));process.exit(1)}process.stdout.write(j.id)})"
}

echo "== Admin API 创建测试用户 A/B（绕过注册开关）"
A_ID=$(mkuser "$EMAIL_A"); echo "   A=$A_ID"
B_ID=$(mkuser "$EMAIL_B"); echo "   B=$B_ID"

set +e
WL_URL="$URL" WL_ANON="$ANON" WL_EMAIL_A="$EMAIL_A" WL_PW_A="$PW" WL_EMAIL_B="$EMAIL_B" WL_PW_B="$PW" \
  node "$SQLDIR/verify-db.mjs"
RC=$?
set -e
exit $RC
