---
name: "xnews-bridge"
description: "通过本地 CDP Bridge(127.0.0.1:18793)让 AutoClaw 控制当前 Chrome 标签页。用户要求网页自动化/抓取 x.com/点击输入导航时调用。"
---

# X-News Browser Bridge

## 目标

让 AutoClaw 通过本地 CDP Bridge（http://127.0.0.1:18793）控制用户当前的 Chrome 标签页（依赖自研扩展 + bridge 服务）。

## 使用前检查

1. 确认 bridge 在本机运行：`npm run bridge:start`（在 x-news 项目目录）
2. Chrome 已加载扩展目录：`openclaw_chrome_extension`
3. 用户已打开要操作的页面，并点击扩展按钮完成 Attach（扩展会把该 tab 的 CDP 转发到 bridge）

## 执行策略

- 浏览器相关操作优先使用浏览器工具（Browser tool）进行导航/点击/输入/抓取。
- 如果浏览器工具无法连接或提示没有 tab attached：
  - 让用户先启动 bridge
  - 让用户在目标页面点击扩展图标 Attach
  - 再重试浏览器工具调用

## 常用验证

- 访问 `http://127.0.0.1:18793/json/version` 应返回 `webSocketDebuggerUrl`
- 执行一次浏览器快照/读取页面文本，确认控制链路已通

