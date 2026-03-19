const fs = require('fs');
const path = require('path');

const target = 'C:\\Users\\AlenZhu\\Documents\\trae_projects\\x-news\\scheduled_xhs_realtime.js';
const code = String.raw`const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const { execSync } = require('child_process');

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
  return { source: 'x.com', items: [] };
}

async function collectXhsData() {
  return { source: 'xiaohongshu', items: [] };
}

async function collectWebHotAI() {
  try {
    const raw = execSync('curl.exe -L "https://news.google.com/rss/search?q=AI+OR+OpenAI+OR+Claude+OR+Gemini+OR+OpenClaw&hl=en-US&gl=US&ceid=US:en"', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 1024 * 1024 * 5,
    });
    const items = [];
    const regex = /<item>[\s\S]*?<title><!\[CDATA\[(.*?)\]\]><\/title>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<pubDate>(.*?)<\/pubDate>/g;
    let m;
    while ((m = regex.exec(raw)) && items.length < 15) {
      const title = (m[1] || '').replace(/\s+/g, ' ').trim();
      const link = (m[2] || '').trim();
      const pubDate = (m[3] || '').trim();
      if (!title) continue;
      items.push({ title, link, pubDate });
    }
    return { source: 'web', items };
  } catch (err) {
    return { source: 'web', items: [], error: err.message || String(err) };
  }
}

function pickTopic(hot, state) {
  const webItems = hot.webData.items || [];
  const history = new Set((state.lastTopics || []).map(x => String(x).toLowerCase()));
  const candidate = webItems.find(x => !history.has(String(x.title).toLowerCase())) || webItems[0] || null;
  return candidate;
}

function buildArticle(hot, state) {
  const topic = pickTopic(hot, state);
  if (!topic) {
    return {
      title: '今日 AI / OpenClaw 观察：自动化工具为什么越来越像数字同事',
      body: '今天没有抓到稳定的热点源，我先从一个更长期的趋势切入：AI 工具正在从单点回答走向持续协作。OpenClaw 这类本地 AI coworker 之所以越来越被讨论，本质上不是因为模型更会聊天，而是因为它开始真正接近工作流。\n\n无论是消息处理、文档整理、定时任务，还是浏览器自动化，用户真正关心的已经不是它聪不聪明，而是它能不能替我持续完成事情。\n\n这也是为什么 OpenClaw 和 Agent 类工具会持续升温：大家开始不满足于一个只会回答问题的 AI，而是希望它能参与执行。\n\n#OpenClaw #AI热点 #AI自动化 #Agent #效率工具',
      desc: '今天没选单一热点，而是写一个更长期的观察：为什么越来越多 AI 工具开始从聊天助手变成数字同事。#OpenClaw #AI热点',
      meta: { fallback: true }
    };
  }
  const sourceTitle = topic.title;
  return {
    title: '今日 AI 热点：' + sourceTitle.slice(0, 24),
    body: '今天看到一条值得关注的 AI 热点：\n\n' + sourceTitle + '\n\n它之所以值得看，不只是因为新闻本身，而是因为这类变化会很快影响到 OpenClaw / Agent / 自动化工作流的使用方式。\n\n我自己的判断是，接下来真正重要的不是又出了一个新模型，而是这些能力如何更快地进入具体流程：\n1. 内容生产\n2. 消息协作\n3. 浏览器自动化\n4. 定时任务与长期执行\n\n如果一个热点最后只能停留在讨论层面，它的价值其实有限；但如果它能被接进你的日常系统，那它才真正开始产生杠杆。\n\n从 OpenClaw 的角度看，这类热点最值得关注的是：它会不会降低门槛、提高执行稳定性、或者打开新的接入场景。\n\n所以与其只追新闻，不如多想一步：这条变化能不能被你真的用起来？\n\n原始新闻链接：' + topic.link + '\n\n#OpenClaw #AI热点 #AI自动化 #Agent #效率工具',
    desc: '今天抓到的一条 AI 热点，我更关心的不是它本身有多热，而是它会怎么影响 OpenClaw / Agent / 自动化工作流。#OpenClaw #AI热点',
    meta: { topic }
  };
}

async function publishToXiaohongshu(article) {
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    log('publish:start', article.title);

    await cdp.send('Page.navigate', { url: 'https://creator.xiaohongshu.com/publish/publish?from=menu&target=article' });
    await sleep(7000);

    const clickText = async (txt) => cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span,a')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === ${JSON.stringify(txt)});
      if (btn) { btn.click(); return true; }
      return false;
    })()`);

    await clickText('发布笔记');
    await sleep(2000);
    await clickText('写长文');
    await sleep(3000);
    await clickText('新的创作');
    await sleep(5000);

    const fillRes = await cdp.eval(`(() => {
      const titleText = ${JSON.stringify(article.title)};
      const bodyText = ${JSON.stringify(article.body)};
      const titleEl = [...document.querySelectorAll('textarea,input')].find(el => (el.placeholder || '').includes('标题'));
      let titleLen = 0;
      let bodyLen = 0;
      if (titleEl) {
        titleEl.focus();
        titleEl.value = titleText;
        titleEl.dispatchEvent(new Event('input', { bubbles: true }));
        titleEl.dispatchEvent(new Event('change', { bubbles: true }));
        titleLen = (titleEl.value || '').length;
      }
      const editor = document.querySelector('.tiptap.ProseMirror,[contenteditable="true"]');
      if (editor) {
        editor.focus();
        editor.innerHTML = '';
        const parts = bodyText.split('\\n\\n');
        for (const p of parts) {
          const node = document.createElement('p');
          node.textContent = p;
          editor.appendChild(node);
        }
        editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: bodyText, inputType: 'insertText' }));
        editor.dispatchEvent(new Event('change', { bubbles: true }));
        bodyLen = (editor.innerText || '').length;
      }
      return { titleLen, bodyLen, text: document.body ? document.body.innerText.slice(0,2000) : '' };
    })()`);
    log('publish:fill', fillRes);
    await sleep(4000);

    await clickText('一键排版');
    await sleep(6000);

    await cdp.eval(`(() => {
      const all = [...document.querySelectorAll('div,span,button')].filter(el => el.offsetParent !== null);
      const labels = all.map((el, idx) => ({ idx, text: (el.innerText || '').trim() })).filter(x => x.text);
      const idx = labels.findIndex(x => x.text === '清晰明朗');
      if (idx >= 0) {
        const candidate = labels.slice(idx + 1).find(x => x.text && x.text !== '清晰明朗');
        const targetText = candidate ? candidate.text : '黑白极简';
        const targetEl = all.find(el => (el.innerText || '').trim() === targetText);
        if (targetEl) targetEl.click();
      }
      return true;
    })()`);
    await sleep(2500);
    await clickText('下一步');
    await sleep(7000);

    for (let i = 0; i < 12; i++) {
      const status = await cdp.eval(`(() => document.body ? document.body.innerText.slice(0,4000) : '')()`);
      if (!String(status).includes('笔记图片生成中，请稍后')) break;
      await sleep(5000);
    }

    const descRes = await cdp.eval(`(() => {
      const descText = ${JSON.stringify(article.desc)};
      const editors = [...document.querySelectorAll('textarea,input,[contenteditable="true"],div[role="textbox"]')];
      let done = false;
      for (const el of editors) {
        const hint = [el.placeholder || '', el.getAttribute('aria-label') || '', el.getAttribute('data-placeholder') || '', el.className || '', el.innerText || ''].join(' ');
        if (/填写标题会有更多赞哦|添加正文|描述|摘要|说点什么|分享/.test(hint) || (el.isContentEditable && (el.innerText || '').length < 30)) {
          el.focus();
          if ('value' in el) {
            if ((el.value || '').length < 10) {
              el.value = descText;
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            }
          } else if ((el.innerText || '').length < 10) {
            el.innerText = descText;
            el.dispatchEvent(new InputEvent('input', { bubbles: true, data: descText }));
          }
          done = true;
          break;
        }
      }
      return { done, text: document.body ? document.body.innerText.slice(0,2500) : '' };
    })()`);
    log('publish:desc', descRes);
    await sleep(3000);

    await clickText('发布');
    await sleep(7000);

    const after = await cdp.eval(`(() => ({ url: location.href, text: document.body ? document.body.innerText.slice(0,3000) : '' }))()`);
    const ok = String(after.url || '').includes('published=true') || String(after.text || '').includes('发布成功');
    return { ok, stage: ok ? 'published' : 'unknown_after_publish', after, title: article.title };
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
  const article = buildArticle(hot, state);
  const result = await publishToXiaohongshu(article);

  state.lastRun = new Date().toISOString();
  state.lastResult = result;
  state.lastDraft = { title: article.title, desc: article.desc, meta: article.meta };
  state.lastTopics = [article.meta && article.meta.topic ? article.meta.topic.title : article.title].concat(state.lastTopics || []).slice(0, 20);
  if (result.ok) {
    state.published = [{ time: state.lastRun, title: article.title, meta: article.meta }].concat(state.published || []).slice(0, 50);
  }
  saveState(state);

  log('draft:title', article.title);
  log('draft:desc', article.desc);
  log('web:items', (webData.items || []).length);
  log('run:end', result);
}

main().catch((err) => {
  log('run:error', err && err.message ? err.message : String(err));
  process.exit(1);
});
`;

fs.writeFileSync(target, code, 'utf8');
console.log('realtime-step3-wired');
