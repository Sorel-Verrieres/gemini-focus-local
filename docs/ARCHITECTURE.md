# 架构与运行模型

## 1. 一句话结构

一个 IIFE，插入一个 Shadow DOM 面板 + 一条全局 CSS 规则；每 3 秒用
`setTimeout` 扫描一次 `user-query` / `model-response`，给「最后一轮之前」的节点
加私有属性，由 CSS 负责隐藏。所有改动记录在 `changed` Map 里，随时可以精确还原。

## 2. 元素与标识

| 标识 | 作用 |
| --- | --- |
| `#matrix-gemini-focus-v3` | 面板宿主 `div` 的 id；已存在则直接 `return`，保证重复注入幂等 |
| `#gemini-opt-toolbar` / `#matrix-gemini-safe-v2` | 旧版（v1/v2）工具栏的 id；命中即停止折叠，避免两套逻辑互相打架 |
| token（私有属性名） | 写在 `src` 里的常量，同时用于 CSS 选择器与节点标记；改名即可规避页面冲突 |
| `user-query` / `model-response` | Gemini 的对话节点自定义元素；脚本只认这两个标签 |

token 是脚本唯一的「写入痕迹」。它不进 DOM 属性以外的地方，也不写站点存储。

## 3. 状态机

```
stopped ──(本页完全停用)──> 移除面板/CSS/监听，轮询 clearTimeout
   │
active=true  ──> apply() 每 3 秒 ──> desired 集合 ──> changed Map（node -> 原属性值）
   │                                      │
   └─(恢复历史/异常)── restore() <────────┘   还原原值或 removeAttribute
```

- `changed` 只记录脚本自己加的属性，还原时**先比对当前值仍是 `"hidden"`** 再还原，
  防止把用户/页面后来改过的属性覆盖掉。
- `route` 保存 `location.href`；SPA 路由变化时先 `restore()` 再重新开始，
  避免把新会话的历史误当旧消息。
- 任何异常走 `safeApply()`：`active=false` + `restore()` + 面板提示，不再反复重试。

## 4. 为什么是「3 秒轮询」而不是 MutationObserver

Gemini 生成回答时 DOM 每秒变化成百上千次。MutationObserver 会把每一次文本
token 的插入都送进回调，主线程开销远大于「每 3 秒一次 querySelectorAll」。
本脚本的目标恰恰是**降低**渲染负担，因此选择粗粒度轮询，并且：

- `document.hidden` 时整轮跳过（后台标签不扫描）；
- `activeElement` 是输入框/可编辑区时整轮跳过（打字、长按退格时不扫描）；
- 只在 `changed` 与 `desired` 的差集上动手，稳定状态下几乎零写入。

代价：新消息出现后最多 3 秒才折叠旧消息。这是有意接受的延迟。

## 5. 选择「隐藏」而不是「删除」

- 隐藏只加一个属性 + 一条 CSS 规则，可 100% 还原，不会破坏页面内部状态；
- 删除节点会触发页面自身逻辑（滚动位置、会话计数、懒加载锚点）异常；
- 隐藏不会卸载历史数据，因此**不会**降低模型上下文或提升回答质量——
  面板文案里明确写了这一点，避免误读。

## 6. 安全设计要点

1. 选区保护：如果用户正在选中某个旧消息里的文字，该节点不折叠（否则复制会中断）。
2. 编辑保护：节点内若含 `textarea` / `contenteditable`，不折叠。
3. 焦点保护：`document.activeElement` 在节点内时不折叠。
4. 旧版共存检测：检测到 v1/v2 就停手并提示，不做「清理别人」的动作。
5. 完全卸载路径：「本页完全停用」会移除面板、CSS、事件监听并停轮询，
   页面回到注入前状态。

## 7. 构建期强约束

`build/build.mjs` 在写 `dist/` 之前做完整校验，任何一条不过就直接失败：

- `VERSION` 与 `package.json.version` 必须一致，且形如 `x.y.z`；
- `src` 必须含 `__VERSION__` 占位符（版本号不得硬编码）；
- 头部必须含 `@name` / `@namespace` / `@match https://gemini.google.com/*` /
  `@run-at document-idle` / `@noframes` / `@grant none`；
- 必须含幂等守卫 `if(document.getElementById(id))return;`；
- 禁止项表（见 README）不得出现；
- 花括号必须平衡、文件必须以 `})();` 结尾（防止产物被截断）。

`npm run check` 用同样的生成逻辑与现有 `dist/` 逐字节比较，所以「忘了重新构建」
在 CI 或本地测试里一定会被抓到。

## 8. 当前产物指纹

v3.0.0 产物与交付时的原始脚本**逐字节一致**（`diff` 为空），
即本次工程化没有改变任何运行时行为，只加了构建与校验骨架。
