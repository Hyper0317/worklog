#!/usr/bin/env bash
# 从 Supabase Management API 拉取生成类型并解包 {types} 信封
set -euo pipefail
REF=iawepcvcqwvbfcfzvsme
TOKEN_FILE=/d/claude/.secrets/supabase-mgmt-token.txt
OUT=src/types/database.ts
TOKEN=$(tr -d '\r\n' < "$TOKEN_FILE")
curl -sf --max-time 30 \
  "https://api.supabase.com/v1/projects/$REF/types/typescript" \
  -H "Authorization: Bearer $TOKEN" \
| node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);if(!j.types)throw new Error('types 字段缺失');process.stdout.write(j.types)})" \
> "$OUT"
echo "wrote $OUT"
