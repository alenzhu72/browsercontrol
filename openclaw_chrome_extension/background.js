function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch (_) {
    return null;
  }
}

function wsUrlFromHttp(httpUrl, path) {
  const url = new URL(httpUrl);
  const host = url.hostname;
  const port = url.port || (url.protocol === "https:" ? "443" : "80");
  return `ws://${host}:${port}${path}`;
}

const STATE_KEY = "xnewsBridgeState";

function getSessionStore() {
  return chrome.storage && chrome.storage.session ? chrome.storage.session : chrome.storage.local;
}

async function getState() {
  const store = getSessionStore();
  const data = await store.get({ [STATE_KEY]: { attached: false, tabId: null } });
  const value = data[STATE_KEY];
  return value && typeof value === "object" ? value : { attached: false, tabId: null };
}

async function setState(nextState) {
  const store = getSessionStore();
  await store.set({ [STATE_KEY]: nextState });
}

async function clearState() {
  const store = getSessionStore();
  await store.remove(STATE_KEY);
}

async function setBadgeOff() {
  await chrome.action.setBadgeBackgroundColor({ color: "#6B7280" });
  await chrome.action.setBadgeText({ text: "OFF" });
  await chrome.action.setTitle({ title: "OFF (click to attach)" });
}

async function setBadgeOn() {
  await chrome.action.setBadgeBackgroundColor({ color: "#16A34A" });
  await chrome.action.setBadgeText({ text: "ON" });
  await chrome.action.setTitle({ title: "ON (click to detach)" });
}

async function setBadgeBusy() {
  await chrome.action.setBadgeBackgroundColor({ color: "#2563EB" });
  await chrome.action.setBadgeText({ text: "..." });
  await chrome.action.setTitle({ title: "Connecting..." });
}

async function setBadgeErr() {
  await chrome.action.setBadgeBackgroundColor({ color: "#DC2626" });
  await chrome.action.setBadgeText({ text: "ERR" });
  await chrome.action.setTitle({ title: "ERR (open Options / check bridge)" });
}

async function getSettings() {
  const defaults = { bridgeHttp: "http://127.0.0.1:18793", token: "" };
  const data = await chrome.storage.sync.get(defaults);
  return { bridgeHttp: String(data.bridgeHttp || defaults.bridgeHttp), token: String(data.token || "") };
}

let current = {
  tabId: null,
  ws: null,
  attached: false,
  settings: null,
};

async function detachIfNeeded() {
  if (current.ws) {
    try {
      current.ws.close();
    } catch (_) {}
    current.ws = null;
  }
  if (current.attached && typeof current.tabId === "number") {
    try {
      await chrome.debugger.detach({ tabId: current.tabId });
    } catch (_) {}
  }
  current = { tabId: null, ws: null, attached: false, settings: null };
  await clearState();
  await setBadgeOff();
}

async function connectBridge(tab) {
  const settings = await getSettings();
  current.settings = settings;

  const wsBase = wsUrlFromHttp(settings.bridgeHttp, "/extension");
  const url = new URL(wsBase);
  if (settings.token) url.searchParams.set("token", settings.token);
  const ws = new WebSocket(url.toString());
  current.ws = ws;

  await new Promise((resolve, reject) => {
    ws.addEventListener("open", () => resolve(), { once: true });
    ws.addEventListener("error", () => reject(new Error("bridge websocket error")), { once: true });
  });

  ws.addEventListener("close", async () => {
    if (!current.attached) return;
    await setBadgeErr();
    await detachIfNeeded();
  });

  ws.addEventListener("message", async (ev) => {
    const msg = safeJsonParse(String(ev.data || ""));
    if (!msg || msg.type !== "cdpCommand") return;
    if (typeof msg.id !== "number" || typeof msg.method !== "string") return;
    if (!current.attached || typeof current.tabId !== "number") return;

    try {
      const result = await chrome.debugger.sendCommand(
        { tabId: current.tabId },
        msg.method,
        msg.params || {}
      );
      ws.send(JSON.stringify({ type: "cdpResult", id: msg.id, result: result || {} }));
    } catch (err) {
      const message = err && typeof err.message === "string" ? err.message : String(err);
      ws.send(JSON.stringify({ type: "cdpError", id: msg.id, error: { message } }));
    }
  });

  const title = tab && typeof tab.title === "string" ? tab.title : "";
  const tabUrl = tab && typeof tab.url === "string" ? tab.url : "";
  ws.send(
    JSON.stringify({
      type: "ready",
      tabId: current.tabId,
      title,
      url: tabUrl,
    })
  );
}

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (!current.attached) return;
  if (typeof current.tabId !== "number") return;
  if (source.tabId !== current.tabId) return;
  if (!current.ws || current.ws.readyState !== WebSocket.OPEN) return;
  current.ws.send(JSON.stringify({ type: "cdpEvent", method, params: params || {} }));
});

chrome.debugger.onDetach.addListener(async (source) => {
  if (typeof current.tabId !== "number") return;
  if (source.tabId !== current.tabId) return;
  if (current.ws && current.ws.readyState === WebSocket.OPEN) {
    current.ws.send(JSON.stringify({ type: "detached", tabId: current.tabId }));
  }
  await detachIfNeeded();
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || typeof tab.id !== "number") return;
  if (current.attached) {
    await detachIfNeeded();
    return;
  }

  await setBadgeBusy();
  current.tabId = tab.id;
  try {
    await chrome.debugger.attach({ tabId: tab.id }, "1.3");
    current.attached = true;
    await setState({ attached: true, tabId: tab.id });
  } catch (_) {
    await setBadgeErr();
    await detachIfNeeded();
    return;
  }

  for (let i = 0; i < 3; i++) {
    try {
      await connectBridge(tab);
      await setBadgeOn();
      return;
    } catch (_) {
      await sleep(250);
    }
  }

  await setBadgeErr();
  await detachIfNeeded();
});

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.sync.set({ bridgeHttp: "http://127.0.0.1:18793", token: "" });
  await clearState();
  await setBadgeOff();
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await getState();
  if (!state.attached || typeof state.tabId !== "number") {
    await clearState();
    await setBadgeOff();
    return;
  }

  try {
    const targets = await chrome.debugger.getTargets();
    const ok = Array.isArray(targets)
      ? targets.some((t) => t && t.attached === true && t.tabId === state.tabId)
      : false;
    if (ok) await setBadgeOn();
    else {
      await clearState();
      await setBadgeOff();
    }
  } catch (_) {
    await setBadgeOff();
  }
});

setBadgeOff().catch(() => {});
