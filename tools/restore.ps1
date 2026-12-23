#Requires -Version 5.1
<#
.SYNOPSIS
  回滚到某个历史快照（backups/ 下），或列出可用快照。

.DESCRIPTION
  安全流程：
    1. 若当前 dist 与快照不同，先把当前 dist 快照到 backups/pre-restore-<时间戳>/。
    2. 再把选定快照的 .user.js 覆盖回 dist/gemini-focus-local.user.js。
    3. 打印哈希与版本，提示需要在 Tampermonkey 里重新粘贴。
  注意：src/ 与 git 历史不会被改动，回滚只影响交付产物。

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/restore.ps1 -List
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/restore.ps1 -From '3.0.0-20261219-170809'
#>
[CmdletBinding()]
param(
    [switch]$List,
    [string]$From
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$backups = Join-Path $root 'backups'
$base = 'gemini-focus-local'

if (-not (Test-Path $backups)) { New-Item -ItemType Directory -Force -Path $backups | Out-Null }

function Show-Snapshots {
    Get-ChildItem -LiteralPath $backups -Directory |
        Sort-Object Name -Descending |
        ForEach-Object {
            $f = Join-Path $_.FullName "$base.user.js"
            $bytes = if (Test-Path $f) { (Get-Item -LiteralPath $f).Length } else { 0 }
            $h = if (Test-Path $f) { (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLower().Substring(0, 12) } else { '-' }
            [pscustomobject]@{ snapshot = $_.Name; bytes = $bytes; sha256_12 = $h }
        } | Format-Table -AutoSize
}

if ($List -or -not $From) {
    Write-Host '可用快照（新 -> 旧）：' -ForegroundColor Cyan
    Show-Snapshots
    Write-Host "`n用法：tools/restore.ps1 -From '<snapshot 名称>'"
    exit 0
}

if ($From -match '[\\/]' -or $From -match '\.\.') {
    throw "快照名称非法（不能包含路径分隔符或 ..）：$From"
}
$snapshotDir = Join-Path $backups $From
if (-not (Test-Path $snapshotDir)) { throw "找不到快照：$snapshotDir（先 -List 查看）" }
$source = Join-Path $snapshotDir "$base.user.js"
if (-not (Test-Path $source)) { throw "快照内缺少 $base.user.js：$snapshotDir" }

# 1) 先保住当前产物
if (Test-Path (Join-Path $dist "$base.user.js")) {
    $safety = Join-Path $backups ('pre-restore-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    New-Item -ItemType Directory -Force -Path $safety | Out-Null
    Get-ChildItem -LiteralPath $dist -File | Copy-Item -Destination $safety -Force
    Write-Host "[OK] 当前 dist 已另存：$safety" -ForegroundColor Yellow
}

# 2) 覆盖交付产物
foreach ($name in @("$base.user.js", "$base.meta.js", 'SHA256SUMS.txt', 'build-info.json')) {
    $srcFile = Join-Path $snapshotDir $name
    if (Test-Path $srcFile) {
        Copy-Item -LiteralPath $srcFile -Destination (Join-Path $dist $name) -Force
    }
}
$hash = (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLower()
Write-Host "[OK] 已回滚到快照 $From" -ForegroundColor Green
Write-Host "     sha256: $hash"
Write-Host '     下一步：tools/install.ps1 -NoVerify 重新粘贴到 Tampermonkey。'
Write-Host '     若要连源码一起回到旧版：git log --oneline -- src/ 然后 git checkout <commit> -- src/'
