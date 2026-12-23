# gemini-focus-local

> 非官方个人开源用户脚本，与 Google 无关。基于 GPL-3.0-or-later 协议开源。

Gemini 页面「本地减负」用户脚本的工程化工作区。把单文件 userscript 变成
**可构建、可校验、可回滚**的小项目：源码与产物分离，版本号单一来源，
交付前自动跑静态测试，历史版本留快照。

- 当前版本：见 `VERSION`（v1.1.0）
- 交付产物：`dist/gemini-focus-local.user.js`
- 运行环境：Chrome / Edge + 篡改猴（Tampermonkey）

## 这个脚本做什么

在 `https://gemini.google.com/*` 页面上，把「最后一轮对话之前」的
`user-query` / `model-response` 节点加上一个私有属性，并用一条 CSS 规则
`[<token>="hidden"]{display:none!important}` 隐藏它们，从而降低长会话的渲染负担。

它**不做**这些事：不发网络请求、不读 cookie、不写 localStorage、不碰输入框、
不拦截键盘、不监听 MutationObserver、不修改对话内容、不卸载会话历史。

面板（右侧半透明圆形 **G** 触发球，下方附轻量位置进度条）主视图提供 `精简` / `全部`；右上角齿轮 `⚙` 收纳模式（自动 / 手动）、保留轮数、简体 / 繁體（HK）语言切换与 `本页关闭`。滚动时采用滑动窗口，上滑显示更早一轮的同时隐藏下方多余最新轮。

## 目录结构

```
gemini-focus-local/
├─ VERSION                  # 版本号唯一来源
├─ package.json             # 脚本入口（build / check / test / verify / backup）
├─ src/                    # 零依赖模块化源码（由 build/build.mjs 按顺序打包）
│  ├─ header.txt           # userscript 头部模板（__VERSION__ 占位符）
│  ├─ constants.mjs        # 常量与纯用户向文案字典
│  ├─ domain.mjs           # 纯业务逻辑（轮次切分、保护判定、Shadow DOM 焦点穿透）
│  ├─ controller.mjs       # 状态与副作用协调器（输出纯 ViewModel）
│  ├─ ui.mjs               # Shadow DOM 面板视图层（<dl> 状态卡片，无 JSON 暴露）
│  └─ index.mjs            # 装配入口（幂等守卫与挂载）
├─ build/
│  ├─ build.mjs             # 注入版本号 + 头部校验 + 禁止项扫描 + vm.Script 语法检查 + 生成 dist（支持 --check）
│  └─ policy.mjs            # build 与 test 共享的策略常量（头部、禁用 API、产物清单）
├─ dist/                    # 交付产物（进 git，方便直接安装/对照哈希）
│  ├─ gemini-focus-local.user.js
│  ├─ gemini-focus-local.meta.js
│  ├─ SHA256SUMS.txt
│  └─ build-info.json
├─ test/
│  ├─ domain.test.mjs       # node:test 纯业务规则单元测试，零依赖，5 条用例
│  ├─ static.test.mjs       # node:test 静态契约测试，零依赖，13 条断言组
│  └─ runtime.test.mjs      # node:test + vm 极简 DOM 桩运行时行为测试，零依赖，14 条用例
├─ tools/
│  ├─ verify.ps1            # 构建一致性 + 静态测试 + 打印哈希
│  ├─ install.ps1           # 校验 → 可选复制到剪贴板 → 打开产物位置 + 手动安装步骤
│  ├─ backup.ps1            # 把当前 dist 快照到 backups/<version>-<时间戳>/
│  └─ restore.ps1           # -List 列出快照；-From <快照> 回滚（先自动备份当前产物）
├─ backups/                 # 本地版本档案（不进 git）
└─ docs/
   ├─ ARCHITECTURE.md       # 运行模型、状态机、性能账、为什么不做某些事
   ├─ INSTALL.md            # 安装 / 更新 / 多浏览器 / 卸载
   ├─ TESTPLAN.md           # 人工验收清单 + 自动化覆盖范围
   ├─ KNOWN-ISSUES.md       # 已知限制与上游页面变化风险
   └─ TESTPLAN.md           # 人工验收清单 + 自动化覆盖范围
```

## 常用命令

```powershell
npm run build     # src -> dist（注入版本号、校验头部与禁止项）
npm run check     # 只校验 dist 是否与 src 同步（CI 用，退出码非 0 表示过期）
npm test          # 静态测试：头部字段、禁止 API、幂等守卫、哈希一致、src/dist 同步
npm run verify    # check + test
npm run backup    # 快照当前产物到 backups/
npm run release   # verify + backup（发版用）
```

PowerShell 包装：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/verify.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File tools/install.ps1 -Clipboard
powershell -NoProfile -ExecutionPolicy Bypass -File tools/restore.ps1 -List
```

## 改代码的标准流程

1. 改 `src/gemini-focus-local.user.js`（不要直接改 `dist/`，它会被覆盖）。
2. 若行为变化，同步升 `VERSION` 和 `package.json` 的 `version`（两者不一致时 `build` 直接失败）。
3. `npm run build` → `npm run verify`。
4. `npm run backup` 留一份快照，再用 `tools/install.ps1` 粘贴进篡改猴。
5. 在 Gemini 页面上点「G → 诊断」，确认 `version` 与 `VERSION` 一致。

## 回滚

```powershell
# 1) 看有哪些快照
powershell -NoProfile -ExecutionPolicy Bypass -File tools/restore.ps1 -List
# 2) 回到某个快照（会先把当前 dist 存成 backups/pre-restore-<时间戳>/）
powershell -NoProfile -ExecutionPolicy Bypass -File tools/restore.ps1 -From '3.0.0-20261219-xxxxxx'
# 3) 重新粘贴到篡改猴
powershell -NoProfile -ExecutionPolicy Bypass -File tools/install.ps1 -NoVerify
```

想连源码一起回到旧版：`git log --oneline -- src/` 找到提交后
`git checkout <commit> -- src/ VERSION package.json`，再 `npm run build`。

## 安全边界（已写进构建校验，违反即构建失败）

| 禁止项 | 原因 |
| --- | --- |
| `fetch(` / `XMLHttpRequest` / `WebSocket` / `EventSource` / `GM_xmlhttpRequest` | 脚本不得有任何网络出口 |
| `eval(` / `new Function` | 不引入动态代码执行 |
| `document.cookie` / `localStorage` / `sessionStorage` / `indexedDB` | 不读不写站点与浏览器存储 |
| `execCommand(` / `.dispatchEvent(` / `navigator.clipboard` | 不干扰输入与页面事件流 |
| 任意 `.value =`（仅面板内诊断 textarea 例外） | 不写页面输入框 |

`@grant none`、`@noframes`、单一 `@match` 也由构建脚本强制检查。
