const http = require("http");
const { WebSocketServer } = require("ws");

function parseArgs(argv) {
  const args = new Set(argv.slice(2));
  const portFlagIndex = argv.indexOf("--port");
  const port =
    portFlagIndex >= 0 && argv[portFlagIndex + 1]
      ? Number(argv[portFlagIndex + 1])
      : Number(process.env.BRIDGE_PORT || 18793);
  return { smoke: args.has("--smoke"), port };
}

function json(res, statusCode, body) {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(data.length),
    "Cache-Control": "no-store",
  });
  res.end(data);
}

function text(res, statusCode, body) {
  const data = Buffer.from(body);
  res.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": String(data.length),
    "Cache-Control": "no-store",
  });
  res.end(data);
}

function safeJsonParse(str) {
  try {
    return JSON.parse(str);
  } catch (_) {
    return null;
  }
}

function makeWsUrl(hostHeader, port, path) {
  const host = hostHeader && typeof hostHeader === "string" ? hostHeader : `127.0.0.1:${port}`;
  const hostname = host.includes(":") ? host.split(":")[0] : host;
  return `ws://${hostname}:${port}${path}`;
}

function isLocalRequest(req) {
  const ra = req.socket.remoteAddress;
  return ra === "127.0.0.1" || ra === "::1" || ra === "::ffff:127.0.0.1";
}

function getTokenFromRequest(req) {
  const url = new URL(req.url, "http://127.0.0.1");
  const token = (url.searchParams.get("token") || "").trim();
  return token;
}

function requiresToken() {
  const t = (process.env.BRIDGE_TOKEN || "").trim();
  return Boolean(t);
}

function validateToken(token) {
  const expected = (process.env.BRIDGE_TOKEN || "").trim();
  if (!expected) return true;
  return token === expected;
}

async function main() {
  const { port, smoke } = parseArgs(process.argv);

  const state = {
    extension: null,
    clients: new Set(),
    attached: {
      tabId: null,
      title: "",
      url: "",
    },
  };

  const server = http.createServer((req, res) => {
    if (!isLocalRequest(req)) {
      text(res, 403, "forbidden");
      return;
    }

    const url = new URL(req.url, "http://127.0.0.1");
    if (requiresToken()) {
      const token = (url.searchParams.get("token") || "").trim();
      if (!validateToken(token)) {
        text(res, 401, "unauthorized");
        return;
      }
    }

    if (url.pathname === "/" || url.pathname === "/health") {
      text(res, 200, "OK");
      return;
    }

    if (url.pathname === "/status") {
      json(res, 200, {
        nowMs: Date.now(),
        extensionConnected: Boolean(state.extension && state.extension.readyState === state.extension.OPEN),
        attached: {
          tabId: state.attached.tabId,
          title: state.attached.title,
          url: state.attached.url,
        },
        clients: {
          count: state.clients.size,
        },
      });
      return;
    }

    if (url.pathname === "/json/version") {
      const wsUrl = makeWsUrl(req.headers.host, port, "/devtools/page/1");
      json(res, 200, {
        Browser: "browsercontrol-bridge/1.0",
        "Protocol-Version": "1.3",
        webSocketDebuggerUrl: wsUrl,
      });
      return;
    }

    if (url.pathname === "/json" || url.pathname === "/json/list") {
      const wsUrl = makeWsUrl(req.headers.host, port, "/devtools/page/1");
      json(res, 200, [
        {
          id: "1",
          type: "page",
          title: state.attached.title || "attached-tab",
          url: state.attached.url || "about:blank",
          webSocketDebuggerUrl: wsUrl,
        },
      ]);
      return;
    }

    text(res, 404, "not found");
  });

  const wss = new WebSocketServer({ noServer: true });

  function send(ws, obj) {
    ws.send(JSON.stringify(obj));
  }

  function broadcastEvent(method, params) {
    for (const client of state.clients) {
      if (client.readyState !== client.OPEN) continue;
      send(client, { method, params });
    }
  }

  function replyToClient(client, id, result, error) {
    if (client.readyState !== client.OPEN) return;
    if (error) {
      send(client, { id, error });
      return;
    }
    send(client, { id, result });
  }

  function closeWith(ws, code, reason) {
    try {
      ws.close(code, reason);
    } catch (_) {}
  }

  function handleExtensionMessage(ws, msg) {
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "ready") {
      state.extension = ws;
      state.attached.tabId = typeof msg.tabId === "number" ? msg.tabId : null;
      state.attached.title = typeof msg.title === "string" ? msg.title : "";
      state.attached.url = typeof msg.url === "string" ? msg.url : "";
      return;
    }

    if (msg.type === "detached") {
      state.attached.tabId = null;
      state.attached.title = "";
      state.attached.url = "";
      return;
    }

    if (msg.type === "cdpResult" && typeof msg.id === "number") {
      const id = msg.id;
      for (const client of state.clients) {
        const pending = client.__pending?.get(id);
        if (!pending) continue;
        client.__pending.delete(id);
        replyToClient(client, id, msg.result || {}, null);
      }
      return;
    }

    if (msg.type === "cdpError" && typeof msg.id === "number") {
      const id = msg.id;
      const error = msg.error && typeof msg.error === "object" ? msg.error : { message: "CDP error" };
      for (const client of state.clients) {
        const pending = client.__pending?.get(id);
        if (!pending) continue;
        client.__pending.delete(id);
        replyToClient(client, id, null, error);
      }
      return;
    }

    if (msg.type === "cdpEvent" && typeof msg.method === "string") {
      broadcastEvent(msg.method, msg.params || {});
    }
  }

  function handleClientMessage(client, msg) {
    if (!msg || typeof msg !== "object") return;
    if (typeof msg.id !== "number" || typeof msg.method !== "string") return;
    if (!state.extension || state.extension.readyState !== state.extension.OPEN || !state.attached.tabId) {
      replyToClient(client, msg.id, null, { message: "No tab attached by extension" });
      return;
    }

    if (!client.__pending) client.__pending = new Map();
    client.__pending.set(msg.id, true);
    send(state.extension, {
      type: "cdpCommand",
      id: msg.id,
      method: msg.method,
      params: msg.params || {},
    });
  }

  server.on("upgrade", (req, socket, head) => {
    if (!isLocalRequest(req)) {
      socket.destroy();
      return;
    }
    if (requiresToken()) {
      const token = getTokenFromRequest(req);
      if (!validateToken(token)) {
        socket.destroy();
        return;
      }
    }

    const url = new URL(req.url, "http://127.0.0.1");
    const pathname = url.pathname;
    if (pathname !== "/devtools/page/1" && pathname !== "/extension") {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.__role = pathname === "/extension" ? "extension" : "client";
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (ws) => {
    if (ws.__role === "extension") {
      if (state.extension && state.extension.readyState === state.extension.OPEN) {
        closeWith(ws, 1013, "extension already connected");
        return;
      }
      state.extension = ws;
      ws.on("message", (raw) => {
        const msg = safeJsonParse(raw.toString("utf8"));
        handleExtensionMessage(ws, msg);
      });
      ws.on("close", () => {
        if (state.extension === ws) state.extension = null;
        state.attached.tabId = null;
        state.attached.title = "";
        state.attached.url = "";
      });
      return;
    }

    state.clients.add(ws);
    ws.on("message", (raw) => {
      const msg = safeJsonParse(raw.toString("utf8"));
      handleClientMessage(ws, msg);
    });
    ws.on("close", () => {
      state.clients.delete(ws);
    });
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`OK: bridge listening at ${baseUrl}`);
  console.log(`HTTP: ${baseUrl}/json/version`);
  console.log(`WS(client): ws://127.0.0.1:${port}/devtools/page/1`);
  console.log(`WS(extension): ws://127.0.0.1:${port}/extension`);

  if (smoke) {
    server.close();
    wss.close();
  }
}

main().catch((err) => {
  const message = err?.message || String(err);
  if (String(message).includes("EADDRINUSE")) {
    console.error(message);
    process.exitCode = 2;
    return;
  }
  console.error(message);
  process.exitCode = 1;
});
