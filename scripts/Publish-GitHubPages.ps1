$ErrorActionPreference = "Stop"

$repo = Split-Path -Parent $PSScriptRoot
$web = Join-Path $repo "web"
$temp = Join-Path $env:TEMP "worklog-pages-$PID"

if (Test-Path -LiteralPath $temp) {
  throw "Temporary publish directory already exists: $temp"
}

try {
  Set-Location -LiteralPath $web
  $env:NEXT_PUBLIC_BASE_PATH = "/worklog"
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw "Static build failed." }

  New-Item -ItemType Directory -Path $temp | Out-Null
  Copy-Item -Path (Join-Path $web "out\*") -Destination $temp -Recurse -Force
  New-Item -ItemType File -Path (Join-Path $temp ".nojekyll") -Force | Out-Null

  Set-Location -LiteralPath $temp
  git init -b gh-pages | Out-Null
  git config user.name "Huang"
  git config user.email "hyper@local"
  git add -A
  git commit -m "deploy: publish WorkLog static site" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Publish commit failed." }

  git remote add origin "https://github.com/Hyper0317/worklog.git"
  $pushed = $false
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    git push origin gh-pages --force
    if ($LASTEXITCODE -eq 0) {
      $pushed = $true
      break
    }
    if ($attempt -lt 3) { Start-Sleep -Seconds 3 }
  }
  if (-not $pushed) { throw "Publishing to gh-pages failed after 3 attempts." }

  Write-Host "Published: https://hyper0317.github.io/worklog/"
} finally {
  Set-Location -LiteralPath $repo
  if (Test-Path -LiteralPath $temp) {
    $resolvedTemp = (Resolve-Path -LiteralPath $temp).Path
    $resolvedSystemTemp = (Resolve-Path -LiteralPath $env:TEMP).Path
    if (-not $resolvedTemp.StartsWith($resolvedSystemTemp, [System.StringComparison]::OrdinalIgnoreCase)) {
      throw "Refusing to remove unexpected path: $resolvedTemp"
    }
    Remove-Item -LiteralPath $resolvedTemp -Recurse -Force
  }
}
