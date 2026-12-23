# 安装 / 更新 / 卸载

## 环境要求

- 浏览器：Chrome / Edge + Tampermonkey（篡改猴）
- 开发/构建（可选，仅运行脚本不需要）：Node.js >= 18

> 篡改猴把脚本存在扩展私有存储中，浏览器运行时会锁定文件。
> **不要**尝试用外部脚本直接改写它，安装与更新请通过浏览器界面或拖拽完成。

## 首次安装

1. （可选）从源码生成并校验产物：

   ```powershell
   npm run build
   npm run verify
   ```

2. 复制到剪贴板并打开产物目录：

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File tools\install.ps1 -Clipboard
   ```

3. 浏览器里点篡改猴图标 → 管理面板 → 「新建用户脚本」。
4. 编辑器全选删除，粘贴剪贴板内容（或将 `dist/gemini-focus-local.user.js` 拖入浏览器窗口），`Ctrl+S` 保存。
5. 打开 <https://gemini.google.com/> 并刷新页面，右侧中部出现圆形半透明触发球即成功。
6. 点开面板 → 「详情」，确认版本与 `VERSION` 一致。

## 更新已有安装

篡改猴里同名脚本（`@name` + `@namespace` 相同）会被识别为同一脚本：

1. `npm run build && npm run verify`
2. `tools\install.ps1 -Clipboard`，粘贴进同一个脚本的编辑器
3. `Ctrl+S`，然后刷新 Gemini 页面
4. 面板 → 「详情」核对版本号

## 停用 / 卸载

| 粒度 | 操作 | 效果 |
| --- | --- | --- |
| 本页 | 面板 →「本页关闭」 | 移除面板、CSS、监听、轮询；刷新后重新生效 |
| 临时 | 篡改猴面板里把该脚本的开关关掉 | 全局不注入，脚本仍保留 |
| 彻底 | 篡改猴面板里删除脚本 | 彻底移除 |

## 与旧版共存

脚本检测到旧版工具栏时会放弃折叠并提示「检测到旧版本，请停用并刷新」。请在篡改猴面板里只保留一份。
