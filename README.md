# gemini-focus-local

`dist/gemini-focus-local.user.js` 是一个面向 Google Gemini 网页端的 Tampermonkey 用户脚本（当前版本 `v1.4.0`）：通过 `content-visibility: auto` 与滑动窗口收起较早对话轮次，并提供手动「深度释放」移除旧轮 DOM 节点，降低长对话渲染卡顿与界面负担。

> 非官方个人开源脚本，与 Google 无关。基于 `GPL-3.0-or-later` 协议开源。

## 界面预览

![Gemini Focus Local 胶囊与设置面板预览](./docs/assets/ui-preview.png)

上图为 `dist/gemini-focus-local.user.js` 在空白深色画布上的真实 Shadow DOM 渲染输出（含 `G` 触发球、竖向位置轨道、主胶囊与展开后的设置面板）。

## 快速开始

### 1. 直接安装

在已安装 Tampermonkey（Chrome / Edge）的浏览器中打开以下直链，按提示点击「安装」或「更新」：

```text
https://raw.githubusercontent.com/Sorel-Verrieres/gemini-focus-local/main/dist/gemini-focus-local.user.js
```

### 2. 从源码构建与校验

环境要求：Node.js `>= 18`（仅构建与校验需要，运行脚本不需要）。

```powershell
npm run build     # src/ -> dist/
npm run verify    # 构建一致性 + 单元/运行时/静态测试
```

Windows 下可使用 PowerShell 包装脚本（同时检查 `.ps1` 语法并把产物按 UTF-8 复制到剪贴板）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/verify.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File tools/install.ps1 -Clipboard
```

## Non-Goals 与边界

本脚本只做本地显示层精简与按需 DOM 清理，**不承诺**也不做以下事项：

- **无法回收 Angular 框架的 JS 堆内存**：`display: none` 与 `content-visibility: auto` 只降低布局与绘制开销；「深度释放」可移除较早 DOM 节点，但刷新前仍会保留框架自身持有的会话对象。对话过长导致内存过高时，仍需新开会话。
- **零网络、零存储、零输入干扰**：不发起任何网络请求，不读写 `cookie` / `localStorage` / `sessionStorage` / `indexedDB`，不向页面输入框写入内容，不监听全局键盘或 `MutationObserver`。
- **依赖上游 DOM 选择器**：仅识别 `user-query` 与 `model-response`；若 Google 改版更换标签名，脚本会退回待命状态而不隐藏内容。
- **不自动删除对话节点**：「深度释放」仅在用户于扳手设置中手动点击「释放」时触发，刷新页面即可恢复完整历史。

## 使用说明

页面右侧中部出现半透明圆形 **G** 按钮（下方竖向轨道仅在存在被收起轮次时显示，用于提示当前窗口位置）：

- **主胶囊**：状态点 + `精简 / 全部` 分段控件 + 扳手图标。
- **设置面板（点扳手展开）**：模式（`自动` / `手动`）、保留轮数（默认 `2` 轮）、语言（`简体` / `繁體` 香港标准）、`深度释放`（手动移除较早未保护轮次 DOM）、`本页停用` 与版本号。
- **滑动窗口**：上滑接近顶部时窗口前移显示更早一轮并隐藏下方多余最新轮；滑回底部附近时回到最新窗口。

## 基准与验证范围

- 自动化校验环境：Node.js `v22.23.2`、Windows PowerShell 5.1（GitHub Actions 矩阵覆盖 Node 18 / 20 / 22）。
- 性能与内存实测数据：（需作者补充：CPU / 内存 / 浏览器版本与百轮对话实测前后的内存与帧率对比）。

## 架构概览

```mermaid
flowchart LR
  subgraph Build["构建期（零依赖）"]
    SRC["src/*.mjs + header.txt"] --> BUILD["build/build.mjs"]
    POLICY["build/policy.mjs"] --> BUILD
    BUILD --> DIST["dist/gemini-focus-local.user.js"]
  end

  subgraph Runtime["运行期（浏览器本地）"]
    DOM["Gemini DOM / Scroll / Drag"] --> DOMAIN["domain.mjs\n滑动窗口与保护判定"]
    DOMAIN --> CTRL["controller.mjs\n状态、锚点补偿、深度释放"]
    CTRL --> UI["ui.mjs\nShadow DOM 胶囊与设置面板"]
  end
```

## 目录结构

```text
gemini-focus-local/
├─ VERSION                  # 版本号唯一来源（1.4.0）
├─ package.json             # build / check / test / verify / backup / release
├─ src/                     # 零依赖模块化源码
│  ├─ header.txt            # userscript 头部模板
│  ├─ constants.mjs         # 常量与简体 / 香港繁体文案字典
│  ├─ domain.mjs            # 纯业务规则（轮次切分、滑动窗口、保护判定）
│  ├─ controller.mjs        # 状态、滚动锚点补偿、深度释放与副作用协调
│  ├─ ui.mjs                # Shadow DOM 胶囊与行式设置面板
│  └─ index.mjs             # 幂等守卫与挂载入口
├─ build/
│  ├─ build.mjs             # 确定性打包、策略校验与 vm.Script 语法检查
│  └─ policy.mjs            # 构建与测试共享的头部与禁用 API 策略
├─ dist/                    # 交付产物（user.js / meta.js / SHA256SUMS.txt / build-info.json）
├─ test/                    # node:test 零依赖测试（domain / runtime / static）
├─ tools/                   # verify.ps1 / install.ps1 / backup.ps1 / restore.ps1
└─ docs/                    # ARCHITECTURE.md / INSTALL.md / KNOWN-ISSUES.md / TESTPLAN.md / assets/
```

## 安全边界

构建脚本（`build/build.mjs` + `build/policy.mjs`）会阻断以下违规项：

| 类别 | 禁止项 |
| --- | --- |
| 网络与存储 | `fetch(` / `XMLHttpRequest` / `WebSocket` / `EventSource` / `GM_xmlhttpRequest` / `document.cookie` / `localStorage` / `sessionStorage` / `indexedDB` / `chrome.identity` |
| 动态执行 | `eval(` / `new Function` |
| 输入干扰 | `execCommand(` / `.dispatchEvent(` / `ClipboardItem` / `navigator.clipboard` / 任意 `.value =` |

同时强制校验 `@grant none`、`@noframes`、单一 `@match https://gemini.google.com/*` 与幂等守卫。

## 许可证

[GPL-3.0-or-later](./LICENSE) — Copyright (C) 2026 Sorel-Verrieres
