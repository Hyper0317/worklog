$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$web = Join-Path $root "web"
$logDir = Join-Path $env:LOCALAPPDATA "WorkLog\logs"
$stdout = Join-Path $logDir "server.out.log"
$stderr = Join-Path $logDir "server.err.log"

New-Item -ItemType Directory -Path $logDir -Force | Out-Null
Set-Location -LiteralPath $web
$env:NEXT_TELEMETRY_DISABLED = "1"

$existing = Get-NetTCPConnection -State Listen -LocalPort 3101 -ErrorAction SilentlyContinue | Select-Object -First 1
if ($existing) { exit 0 }

$indexFile = Join-Path $web "out\index.html"
if (-not (Test-Path -LiteralPath $indexFile)) {
  $npm = (Get-Command npm.cmd).Source
  & $npm run build 1>> $stdout 2>> $stderr
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$node = (Get-Command node.exe).Source
& $node scripts\serve-static.mjs 3101 1>> $stdout 2>> $stderr
exit $LASTEXITCODE
