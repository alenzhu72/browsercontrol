const fs = require('fs');
const path = require('path');

const content = `const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const BASE_DIR = __dirname;
const LOG_PATH = path.join(BASE_DIR, 'scheduled_xhs_realtime.log');
const STATE_PATH = path.join(BASE_DIR, 'scheduled_xhs_realtime_state.json');

function log(...args) {
  const line = '[' + new Date().toISOString() + '] ' + args.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ');
  console.log(line);
  fs.appendFileSync(LOG_PATH, line + '\n', 'utf8');
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')); }
  catch { return { lastTopics: [], published: [] }; }
}

function saveState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

class CDP {
  constructor(url) {
    this.url = url;
    this.ws = null;
    this.id = 0;
    this.pending = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.on('open', resolve);
      this.ws.on('error', reject);
      this.ws.on('message', (buf) => {
        const msg = JSON.parse(buf.toString());
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else p.resolve(msg.result || {});
        }
      });
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error('Runtime.evaluate exception');
    return r.result ? r.result.value : undefined;
  }
  close() {
    try { this.ws && this.ws.close(); } catch (_) {}
  }
}

async function collectXData() {
  // TODO: 接入 x.com 抓取逻辑
  return { source: 'x.com', items: [] };
}

async function collectXhsData() {
  // TODO: 接入小红书抓取逻辑
  return { source: 'xiaohongshu', items: [] };
}

async function collectWebHotAI() {
  // TODO: 接入联网 AI 热点抓取逻辑
  return { source: 'web', items: [] };
}

function buildArticle(hot) {
  // TODO: 基于实时热点生成标题、正文、描述
  return {
    title: '今日 OpenClaw / AI 热点观察',
    body: '待接入实时热点生成逻辑。',
    desc: '待接入实时热点摘要逻辑。',
    meta: hot,
  };
}

async function publishToXiaohongshu(article) {
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    log('publish:start', article.title);

    // TODO: 复用已验证通过的长文发布流程
    // 当前先保留骨架，避免直接在半成品逻辑上误发

    return { ok: false, stage: 'publish_stub', reason: 'Publishing pipeline not wired yet' };
  } finally {
    cdp.close();
  }
}

async function main() {
  log('run:start');
  const state = loadState();

  const [xData, xhsData, webData] = await Promise.all([
    collectXData(),
    collectXhsData(),
    collectWebHotAI(),
  ]);

  const hot = { xData, xhsData, webData };
  const article = buildArticle(hot);
  const result = await publishToXiaohongshu(article);

  state.lastRun = new Date().toISOString();
  state.lastResult = result;
  state.lastDraft = { title: article.title, desc: article.desc };
  saveState(state);

  log('run:end', result);
}

main().catch((err) => {
  log('run:error', err && err.message ? err.message : String(err));
  process.exit(1);
});
`;

fs.writeFileSync(path.join('C:\\Users\\AlenZhu\\Documents\\trae_projects\\x-news', 'scheduled_xhs_realtime.js'), content, 'utf8');
console.log('rewritten');
