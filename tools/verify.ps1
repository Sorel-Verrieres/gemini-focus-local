#Requires -Version 5.1
<#
.SYNOPSIS
  校验当前工作区：构建一致性 + 静态测试 + 产物哈希。

.DESCRIPTION
  依次执行：
    1. node build/build.mjs --check   产物与 src 是否同步
    2. node --test test/              静态测试（头部、禁止项、幂等、哈希）
    3. 打印产物哈希与大小，便于和浏览器里装的版本对照
  不写任何文件，安全可重复执行。

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/verify.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
$code = 0
try {
    Write-Host '=== 1/4 产物与源码一致性 ===' -ForegroundColor Cyan
    node build/build.mjs --check
    if ($LASTEXITCODE -ne 0) { $code = 1 }

    Write-Host "`n=== 2/4 自动化测试 ===" -ForegroundColor Cyan
    node --test test/domain.test.mjs test/static.test.mjs test/runtime.test.mjs
    if ($LASTEXITCODE -ne 0) { $code = 1 }

    Write-Host "`n=== 3/4 PowerShell 脚本语法 ===" -ForegroundColor Cyan
    $psFiles = Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.ps1' -File
    foreach ($pf in $psFiles) {
        $tokens = $null
        $errors = $null
        [void][System.Management.Automation.Language.Parser]::ParseFile($pf.FullName, [ref]$tokens, [ref]$errors)
        if ($errors -and $errors.Count -gt 0) {
            Write-Host "  [FAIL] $($pf.Name): $($errors[0].Message)" -ForegroundColor Red
            $code = 1
        }
        else {
            Write-Host "  [OK] $($pf.Name)" -ForegroundColor Green
        }
    }

    Write-Host "`n=== 4/4 产物信息 ===" -ForegroundColor Cyan
    $artifact = Join-Path $root 'dist\gemini-focus-local.user.js'
    if (Test-Path $artifact) {
        $item = Get-Item -LiteralPath $artifact
        $hash = (Get-FileHash -LiteralPath $artifact -Algorithm SHA256).Hash.ToLower()
        $version = (Get-Content -LiteralPath (Join-Path $root 'VERSION') -Raw -Encoding UTF8).Trim()
        Write-Host ("  version : v{0}" -f $version)
        Write-Host ("  bytes   : {0}" -f $item.Length)
        Write-Host ("  sha256  : {0}" -f $hash)
        Write-Host ("  path    : {0}" -f $item.FullName)
    }
    else {
        Write-Host '  未找到产物，请先 npm run build' -ForegroundColor Yellow
        $code = 1
    }
}
finally {
    Pop-Location
}

if ($code -eq 0) { Write-Host "`n[OK] 校验通过" -ForegroundColor Green }
else { Write-Host "`n[FAIL] 校验未通过" -ForegroundColor Red }
exit $code
