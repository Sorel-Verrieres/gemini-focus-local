#Requires -Version 5.1
<#
.SYNOPSIS
  把当前 dist 产物快照到 backups/ 下，形成可回滚的版本档案。

.DESCRIPTION
  只读取 dist/ 并写入 backups/<version>-<yyyyMMdd-HHmmss>/，不修改任何现有文件。
  每个快照包含：userscript 本体、SHA256SUMS.txt、build-info.json、VERSION、META 文件。

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/backup.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/backup.ps1 -Keep 10
#>
[CmdletBinding()]
param(
    # 只保留最近 N 份快照（0 = 全部保留）
    [int]$Keep = 0
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$backups = Join-Path $root 'backups'

if (-not (Test-Path $dist)) { throw "找不到 dist 目录，请先运行 npm run build：$dist" }

$version = (Get-Content -LiteralPath (Join-Path $root 'VERSION') -Raw -Encoding UTF8).Trim()
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$target = Join-Path $backups "$version-$stamp"

New-Item -ItemType Directory -Force -Path $target | Out-Null
Get-ChildItem -LiteralPath $dist -File | Copy-Item -Destination $target -Force

$manifest = Get-ChildItem -LiteralPath $target -File | ForEach-Object {
    $h = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLower()
    [pscustomobject]@{ file = $_.Name; bytes = $_.Length; sha256 = $h }
}
$manifest | Format-Table -AutoSize
$manifest | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $target 'manifest.json') -Encoding UTF8

Write-Host "`n[OK] 已备份 v$version 到 $target" -ForegroundColor Green
Write-Host "     回滚方式：tools/restore.ps1 -From '$version-$stamp'"

if ($Keep -gt 0) {
    # 先筛选本脚本创建的形如 3.0.0-20261219-170809 的快照目录，避免 pre-restore-* 挤占保留名额。
    $all = Get-ChildItem -LiteralPath $backups -Directory |
        Where-Object { $_.Name -match '^\d+\.\d+\.\d+-\d{8}-\d{6}$' } |
        Sort-Object Name -Descending
    $drop = $all | Select-Object -Skip $Keep
    foreach ($d in $drop) {
        Remove-Item -LiteralPath $d.FullName -Recurse -Force
        Write-Host "     已清理旧快照：$($d.Name)" -ForegroundColor Yellow
    }
}
