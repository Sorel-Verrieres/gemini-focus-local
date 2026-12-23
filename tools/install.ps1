#Requires -Version 5.1
<#
.SYNOPSIS
  安装前检查 + 把 dist 产物交付到你手上（剪贴板 / 打开文件夹）。

.DESCRIPTION
  脚本不会自动改写浏览器扩展存储（Tampermonkey 的脚本存在浏览器 LevelDB 里，
  直接写会破坏扩展数据），因此这里只做三件事：
    1. 跑 tools/verify.ps1 的等价校验（构建一致性 + 静态测试）。
    2. 可选 -Clipboard：把整份 userscript 文本放进剪贴板，方便直接粘贴到 Tampermonkey。
    3. 打开 dist 目录，便于拖拽导入。
  然后用 README 里的手动步骤安装。

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/install.ps1
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/install.ps1 -Clipboard
#>
[CmdletBinding()]
param(
    [switch]$Clipboard,
    [switch]$NoVerify,
    [switch]$NoOpen
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$artifact = Join-Path $root 'dist\gemini-focus-local.user.js'

if (-not $NoVerify) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'verify.ps1')
    if ($LASTEXITCODE -ne 0) { throw '校验未通过，已中止安装。' }
}

if (-not (Test-Path $artifact)) { throw "产物不存在：$artifact（先运行 npm run build）" }

$version = (Get-Content -LiteralPath (Join-Path $root 'VERSION') -Raw -Encoding UTF8).Trim()
Write-Host "`n产物：v$version -> $artifact" -ForegroundColor Cyan

if ($Clipboard) {
    Get-Content -LiteralPath $artifact -Raw -Encoding UTF8 | Set-Clipboard
    Write-Host '[OK] 已复制到剪贴板。' -ForegroundColor Green
}

Write-Host @"

手动安装 / 更新步骤：
  1. 点工具栏里的篡改猴（Tampermonkey）图标 -> 管理面板 -> 新建用户脚本（或编辑已有版本）。
  2. 全选编辑器内容后删除，粘贴本脚本（或把 dist 目录里的 .user.js 拖进浏览器窗口）。
  3. Ctrl+S 保存；确认列表中只保留本脚本一个版本，停用旧版。
  4. 打开 https://gemini.google.com/ 并刷新，右侧中部出现圆形半透明触发球即为生效。
  5. 点开面板 -> 详情，确认版本为 v$version。

排查：脚本没生效时，先看篡改猴设置里是否启用了"允许用户脚本"，
      再确认网址是 gemini.google.com（不是 aistudio 或其它域名）。
"@ -ForegroundColor Gray

if (-not $NoOpen) { Start-Process -FilePath explorer.exe -ArgumentList "/select,`"$artifact`"" }
