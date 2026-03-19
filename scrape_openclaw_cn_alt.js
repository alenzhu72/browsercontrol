const ExcelJS = require("exceljs");
const crypto = require("crypto");
const WebSocket = require("ws");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, timeoutMs, label) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([
    promise.finally(() => clearTimeout(timeoutId)),
    timeoutPromise,
  ]);
}

function toText(value) {
  if (value == null) return "";
  return String(value).trim();
}

function parseArgs(argv) {
  const args = new Set(argv.slice(2));
  return {
    smoke: args.has("--smoke"),
  };
}

async function resolveCdpWebSocketUrl() {
  if (process.env.CDP_WS_URL) return { wsUrl: process.env.CDP_WS_URL, headers: {} };

  const relayCandidates = process.env.RELAY_HTTP
    ? [process.env.RELAY_HTTP]
    : ["http://127.0.0.1:18792", "http://127.0.0.1:18791"];

  const relayWsFallbackCandidates = process.env.RELAY_WS
    ? [process.env.RELAY_WS]
    : ["ws://127.0.0.1:18792/extension", "ws://127.0.0.1:18791/extension"];

  for (let i = 0; i < relayCandidates.length; i++) {
    const relayHttp = relayCandidates[i];
    const relayWsFallback =
      relayWsFallbackCandidates[i] || relayWsFallbackCandidates[0] || "ws://127.0.0.1:18792/extension";
    const headers = buildRelayHeaders(relayHttp, relayWsFallback);

    try {
      const res = await fetch(`${relayHttp}/json/version`, { method: "GET", headers });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.webSocketDebuggerUrl === "string") {
          return { wsUrl: data.webSocketDebuggerUrl, headers };
        }
      }
    } catch (_) {}

    try {
      const res = await fetch(`${relayHttp}/json/list`, { method: "GET", headers });
      if (res.ok) {
        const targets = await res.json();
        const pageTarget = Array.isArray(targets)
          ? targets.find((t) => t && t.type === "page" && typeof t.webSocketDebuggerUrl === "string")
          : null;
        if (pageTarget?.webSocketDebuggerUrl) return { wsUrl: pageTarget.webSocketDebuggerUrl, headers };
      }
    } catch (_) {}

    return { wsUrl: relayWsFallback, headers };
  }

  return { wsUrl: "ws://127.0.0.1:18792/extension", headers: buildRelayHeaders("http://127.0.0.1:18792", "ws://127.0.0.1:18792/extension") };
}

function getGatewayToken() {
  return (
    process.env.OPENCLAW_GATEWAY_TOKEN ||
    process.env.GATEWAY_TOKEN ||
    process.env.GW_TOKEN ||
    ""
  ).trim();
}

function parsePortFromUrl(urlString, fallbackPort) {
  try {
    const url = new URL(urlString);
    const port = Number(url.port || fallbackPort);
    return Number.isFinite(port) && port > 0 ? port : fallbackPort;
  } catch (_) {
    return fallbackPort;
  }
}

function deriveRelayToken(gatewayToken, port) {
  return crypto
    .createHmac("sha256", gatewayToken)
    .update(`openclaw-extension-relay-v1:${port}`)
    .digest("hex");
}

function buildRelayHeaders(relayHttp, relayWsFallback) {
  const gatewayToken = getGatewayToken();
  const explicitRelayToken = (process.env.OPENCLAW_RELAY_TOKEN || process.env.RELAY_TOKEN || "").trim();

  const port =
    Number(process.env.RELAY_PORT) ||
    parsePortFromUrl(relayHttp, parsePortFromUrl(relayWsFallback, 18792));

  const relayToken =
    explicitRelayToken || (gatewayToken ? deriveRelayToken(gatewayToken, port) : "");

  const headers = {};
  if (gatewayToken) headers.Authorization = `Bearer ${gatewayToken}`;
  if (relayToken) headers["x-openclaw-relay-token"] = relayToken;
  return headers;
}

class CdpClient {
  constructor(wsUrl, headers) {
    this.wsUrl = wsUrl;
    this.headers = headers || {};
    this._ws = null;
    this._nextId = 1;
    this._pending = new Map();
    this._eventHandlers = new Map();
  }

  async connect() {
    const ws = new WebSocket(this.wsUrl, { headers: this.headers });
    this._ws = ws;

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString("utf8"));
      } catch (_) {
        return;
      }

      if (typeof msg?.id === "number") {
        const pending = this._pending.get(msg.id);
        if (!pending) return;
        this._pending.delete(msg.id);
        if (msg.error) pending.reject(new Error(msg.error.message || "CDP error"));
        else pending.resolve(msg.result);
        return;
      }

      if (typeof msg?.method === "string") {
        const handlers = this._eventHandlers.get(msg.method);
        if (!handlers?.length) return;
        for (const handler of handlers) handler(msg.params);
      }
    });

    await withTimeout(
      new Promise((resolve, reject) => {
        ws.once("open", resolve);
        ws.once("error", reject);
      }),
      10_000,
      "CDP websocket connect"
    );
  }

  on(method, handler) {
    const handlers = this._eventHandlers.get(method) || [];
    handlers.push(handler);
    this._eventHandlers.set(method, handlers);
  }

  send(method, params) {
    const id = this._nextId++;
    const payload = { id, method, params };
    const ws = this._ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("CDP websocket not connected"));
    }

    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject });
      ws.send(JSON.stringify(payload), (err) => {
        if (!err) return;
        this._pending.delete(id);
        reject(err);
      });
    });
  }

  async close() {
    const ws = this._ws;
    if (!ws) return;
    await new Promise((resolve) => {
      ws.once("close", resolve);
      ws.close();
    });
  }
}

async function waitFor(conditionFn, timeoutMs, intervalMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await conditionFn();
    if (ok) return;
    await sleep(intervalMs);
  }
  throw new Error(`${label} timed out after ${timeoutMs}ms`);
}

async function cdpEvaluate(cdp, expression, returnByValue = true) {
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue,
    awaitPromise: true,
  });
  if (!result) return undefined;
  if (result.exceptionDetails) {
    throw new Error("Runtime.evaluate exception");
  }
  return result.result?.value;
}

async function navigateAndWait(cdp, url, timeoutMs) {
  const loadEvent = new Promise((resolve) => {
    const handler = () => resolve();
    cdp.on("Page.loadEventFired", handler);
  });

  await cdp.send("Page.navigate", { url });
  await withTimeout(loadEvent, timeoutMs, `Page.loadEventFired (${url})`);
}

async function ensurePageReady(cdp) {
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("DOM.enable");
}

async function waitForArticles(cdp, timeoutMs) {
  await waitFor(
    async () => {
      const count = await cdpEvaluate(
        cdp,
        "(() => document.querySelectorAll('article').length)()"
      );
      return Number(count) > 0;
    },
    timeoutMs,
    500,
    "Wait for articles"
  );
}

async function scrollDown(cdp, steps, delayMs) {
  for (let i = 0; i < steps; i++) {
    await cdpEvaluate(
      cdp,
      "(() => { window.scrollBy(0, Math.max(600, window.innerHeight)); return true; })()"
    );
    await sleep(delayMs);
  }
}

function buildSearchUrl(query) {
  const q = encodeURIComponent(query);
  return `https://x.com/search?q=${q}&src=typed_query&f=live`;
}

async function scrapeSearchTweets(cdp, limit) {
  const data = await cdpEvaluate(
    cdp,
    `(() => {
      const articles = [...document.querySelectorAll("article")];
      const out = [];
      for (const article of articles) {
        const statusLink = article.querySelector('a[href*="/status/"]');
        if (!statusLink) continue;
        const url = statusLink.href;
        if (!url || !url.includes("/status/")) continue;

        const path = new URL(url).pathname.split("/").filter(Boolean);
        const handle = path[0] || "";
        const statusId = path[path.length - 1] || "";

        const timeEl = article.querySelector("time");
        const createdAt = timeEl?.dateTime || "";

        const textEl = article.querySelector('div[data-testid="tweetText"]');
        const text = textEl ? textEl.innerText : "";

        const nameContainer = article.querySelector('div[data-testid="User-Name"]');
        const displayName = nameContainer ? (nameContainer.innerText.split("\\n")[0] || "") : "";

        out.push({ url, handle, displayName, createdAt, text, statusId });
      }

      const uniq = new Map();
      for (const item of out) {
        if (!item.url) continue;
        if (!uniq.has(item.url)) uniq.set(item.url, item);
      }
      return [...uniq.values()];
    })()`,
    true
  );

  const list = Array.isArray(data) ? data : [];
  const filtered = list
    .map((t) => ({
      url: toText(t.url),
      authorHandle: toText(t.handle),
      authorName: toText(t.displayName),
      createdAt: toText(t.createdAt),
      text: toText(t.text),
      statusId: toText(t.statusId),
    }))
    .filter((t) => t.url && t.text && t.authorHandle);

  return filtered.slice(0, limit);
}

async function scrapeTweetReplies(cdp, postUrl, postStatusId, maxReplies) {
  await waitForArticles(cdp, 20_000);
  await scrollDown(cdp, 6, 900);
  await scrollDown(cdp, 6, 900);

  const data = await cdpEvaluate(
    cdp,
    `(() => {
      const postUrl = ${JSON.stringify(postUrl)};
      const postStatusId = ${JSON.stringify(postStatusId)};
      const articles = [...document.querySelectorAll("article")];
      const replies = [];

      for (const article of articles) {
        const statusLink = article.querySelector('a[href*="/status/"]');
        if (!statusLink) continue;
        const url = statusLink.href;
        if (!url || !url.includes("/status/")) continue;
        if (url === postUrl) continue;

        const path = new URL(url).pathname.split("/").filter(Boolean);
        const handle = path[0] || "";
        const statusId = path[path.length - 1] || "";
        if (!statusId) continue;
        if (statusId === postStatusId) continue;

        const timeEl = article.querySelector("time");
        const createdAt = timeEl?.dateTime || "";

        const textEl = article.querySelector('div[data-testid="tweetText"]');
        const text = textEl ? textEl.innerText : "";

        replies.push({ url, handle, createdAt, text, statusId });
      }

      const uniq = new Map();
      for (const r of replies) {
        if (!r.url || !r.text) continue;
        if (!uniq.has(r.url)) uniq.set(r.url, r);
      }
      return [...uniq.values()];
    })()`,
    true
  );

  const list = Array.isArray(data) ? data : [];
  return list
    .map((r) => ({
      commentUrl: toText(r.url),
      authorHandle: toText(r.handle),
      createdAt: toText(r.createdAt),
      text: toText(r.text),
      statusId: toText(r.statusId),
    }))
    .filter((r) => r.commentUrl && r.text && r.authorHandle)
    .slice(0, maxReplies);
}

async function saveToExcel({ posts, comments, outPath }) {
  const workbook = new ExcelJS.Workbook();
  const postsSheet = workbook.addWorksheet("Posts");
  const commentsSheet = workbook.addWorksheet("Comments");

  postsSheet.columns = [
    { header: "postIndex", key: "postIndex", width: 10 },
    { header: "url", key: "url", width: 45 },
    { header: "authorHandle", key: "authorHandle", width: 18 },
    { header: "authorName", key: "authorName", width: 24 },
    { header: "createdAt", key: "createdAt", width: 24 },
    { header: "text", key: "text", width: 80 },
  ];

  commentsSheet.columns = [
    { header: "postIndex", key: "postIndex", width: 10 },
    { header: "postUrl", key: "postUrl", width: 45 },
    { header: "commentUrl", key: "commentUrl", width: 45 },
    { header: "authorHandle", key: "authorHandle", width: 18 },
    { header: "createdAt", key: "createdAt", width: 24 },
    { header: "text", key: "text", width: 80 },
  ];

  posts.forEach((p, idx) => {
    postsSheet.addRow({
      postIndex: idx + 1,
      url: p.url,
      authorHandle: p.authorHandle,
      authorName: p.authorName,
      createdAt: p.createdAt,
      text: p.text,
    });
  });

  comments.forEach((c) => commentsSheet.addRow(c));

  postsSheet.getRow(1).font = { bold: true };
  commentsSheet.getRow(1).font = { bold: true };

  await workbook.xlsx.writeFile(outPath);
}

function formatTimestampForFile(date) {
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}${mm}${dd}_${hh}${mi}${ss}`;
}

async function runSmoke() {
  const outPath = `x_ai_posts_${formatTimestampForFile(new Date())}.xlsx`;
  const posts = [
    {
      url: "https://x.com/example/status/1",
      authorHandle: "example",
      authorName: "Example User",
      createdAt: new Date().toISOString(),
      text: "Hello AI world",
    },
  ];
  const comments = [
    {
      postIndex: 1,
      postUrl: posts[0].url,
      commentUrl: "https://x.com/reply/status/2",
      authorHandle: "replyer",
      createdAt: new Date().toISOString(),
      text: "Nice post!",
    },
  ];
  await saveToExcel({ posts, comments, outPath });
  console.log(`OK: wrote ${outPath}`);
}



function hasChinese(text) {
  return /[一-鿿]/.test(String(text || ''));
}

async function saveMergedChineseExcel({ posts, comments, outPath }) {
  const ExcelJS = require('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('笔记整理');
  sheet.columns = [
    { header: '序号', key: 'idx', width: 8 },
    { header: '链接', key: 'url', width: 45 },
    { header: '作者', key: 'author', width: 24 },
    { header: '发布时间', key: 'createdAt', width: 24 },
    { header: '帖子内容', key: 'text', width: 90 },
    { header: '评论1', key: 'c1', width: 50 },
    { header: '评论2', key: 'c2', width: 50 },
    { header: '评论3', key: 'c3', width: 50 },
    { header: '评论4', key: 'c4', width: 50 },
    { header: '评论5', key: 'c5', width: 50 },
  ];
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i];
    const cs = comments.filter(x => x.postIndex === i + 1).slice(0,5);
    sheet.addRow({
      idx: i + 1,
      url: p.url,
      author: p.authorName || p.authorHandle,
      createdAt: p.createdAt,
      text: p.text,
      c1: cs[0]?.text || '',
      c2: cs[1]?.text || '',
      c3: cs[2]?.text || '',
      c4: cs[3]?.text || '',
      c5: cs[4]?.text || '',
    });
  }
  sheet.getRow(1).font = { bold: true };
  await workbook.xlsx.writeFile(outPath);
}

(async function patchedMain(){
  const query = process.env.QUERY || 'openclaw';
  const maxPosts = Number(process.env.MAX_POSTS || 100);
  const maxCommentsPerPost = Number(process.env.MAX_COMMENTS_PER_POST || 5);
  const { wsUrl, headers } = await resolveCdpWebSocketUrl();
  const cdp = new CdpClient(wsUrl, headers);
  try {
    await cdp.connect();
    await ensurePageReady(cdp);
    const searchUrl = buildSearchUrl(query);
    await navigateAndWait(cdp, searchUrl, 30000);
    await waitForArticles(cdp, 30000);
    let posts = [];
    for (let round = 0; round < 20 && posts.length < maxPosts; round++) {
      await scrollDown(cdp, 3, 1200);
      const got = await scrapeSearchTweets(cdp, 300);
      const uniq = new Map(posts.map(p => [p.url, p]));
      for (const p of got) {
        if (hasChinese(p.text)) uniq.set(p.url, p);
      }
      posts = [...uniq.values()].filter(p => hasChinese(p.text)).slice(0, maxPosts);
    }
    if (!posts.length) throw new Error('没有抓到中文帖子');
    const comments = [];
    for (let i = 0; i < posts.length; i++) {
      const post = posts[i];
      await navigateAndWait(cdp, post.url, 30000);
      const replies = await scrapeTweetReplies(cdp, post.url, post.statusId, maxCommentsPerPost * 3);
      const chineseReplies = replies.filter(r => hasChinese(r.text)).slice(0, maxCommentsPerPost);
      for (const r of chineseReplies) {
        comments.push({ postIndex: i + 1, postUrl: post.url, commentUrl: r.commentUrl, authorHandle: r.authorHandle, createdAt: r.createdAt, text: r.text });
      }
    }
    const outPath = require('path').join(process.env.USERPROFILE, 'Desktop', '笔记整理_openclaw_中文_100条.xlsx');
    await saveMergedChineseExcel({ posts, comments, outPath });
    console.log('OK: wrote ' + outPath + ' posts=' + posts.length + ' comments=' + comments.length);
  } finally {
    await cdp.close().catch(() => {});
  }
})().catch(err => { console.error('FAILED:', err?.message || err); process.exitCode = 1; });
