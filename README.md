# BrowserControl

本项目提供一套“本地浏览器控制”方案：用一个 Chrome Extension（MV3，点击 Attach/Detach）把当前标签页暴露为标准 CDP（Chrome DevTools Protocol）端点，再通过本地 Node Bridge 把 CDP 以 WebSocket/HTTP 的形式提供给上层自动化（例如 OpenClaw / AutoClaw 或你自己的脚本）。

X.com 抓取只是一个示例脚本，核心产物是：
- 本地 Bridge（HTTP /json/version + WS CDP 转发）
- Chrome Extension（Attach/Detach + ON/OFF 状态显示）

## 架构

- Bridge（Node）：本地监听 `127.0.0.1:18793`
  - `GET /json/version` 返回 `webSocketDebuggerUrl`
  - `GET /json/list` 返回 targets 列表
  - `WS /devtools/page/1`：标准 CDP 命令与事件
  - `WS /extension`：扩展与 bridge 的内部通道
- Extension（Chrome MV3）
  - 点击图标：Attach/Detach 当前 tab（使用 `chrome.debugger`）
  - Badge 显示：OFF / ... / ON / ERR
  - 把 CDP 命令通过 WebSocket 转发给 Bridge

## 快速开始

### 1) 安装依赖

```bash
npm install
```

### 2) 启动 Bridge

```bash
npm run bridge:start
```

默认端口是 `18793`，也可用环境变量修改：

```bash
set BRIDGE_PORT=18793
npm run bridge:start
```

### 3) 加载 Chrome Extension

1. 打开 `chrome://extensions`
2. 打开“开发者模式”
3. 点击“加载已解压的扩展程序”
4. 选择目录：`openclaw_chrome_extension`
5. 打开一个你要控制的网页，点击扩展图标，看到 Badge 变为 ON

### 4) 连接 CDP

你可以用任意 CDP 客户端连接：
- HTTP 发现：`http://127.0.0.1:18793/json/version`
- 直接 WS：`ws://127.0.0.1:18793/devtools/page/1`

最小验证（读取页面标题）：

```bash
node -e "const WebSocket=require('ws');const ws=new WebSocket('ws://127.0.0.1:18793/devtools/page/1');let id=0;ws.on('open',()=>{ws.send(JSON.stringify({id:++id,method:'Runtime.enable'}));ws.send(JSON.stringify({id:++id,method:'Runtime.evaluate',params:{expression:'document.title',returnByValue:true}}));});ws.on('message',(d)=>{const m=JSON.parse(d);if(m.id===2){console.log(m.result.result.value);process.exit(0);}});ws.on('error',(e)=>{console.error(e);process.exit(1);});"
```

## 示例：抓取 X.com（案例）

示例脚本：[scrape_x_ai.js](./scrape_x_ai.js)

默认会优先尝试连接本项目 Bridge（`http://127.0.0.1:18793`）。如果 Bridge 不可用，会回退去尝试 OpenClaw Browser Relay（18792/18791）。

运行：

```bash
npm run example:x
```

可选参数（环境变量）：
- `QUERY`：搜索关键词（默认 `AI`）
- `MAX_POSTS`：帖子数（默认 `5`）
- `MAX_COMMENTS_PER_POST`：每条评论数（默认 `5`）
- `BRIDGE_HTTP`：指定 bridge HTTP（默认 `http://127.0.0.1:18793`）
- `CDP_WS_URL`：直接指定 CDP websocket（将覆盖其他发现逻辑）

注意：抓取行为需遵守网站条款、地区与账号风控限制。脚本仅做技术演示。

## 目录

- `openclaw_chrome_bridge.js`：本地 Bridge 实现
- `openclaw_chrome_extension/`：Chrome Extension（MV3）
- `openclaw_skills/`：示例 skill（可选）
- `scrape_x_ai.js`：X.com 抓取示例

