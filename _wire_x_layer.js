const fs = require('fs');
const path = require('path');

const target = 'C:\\Users\\AlenZhu\\Documents\\trae_projects\\x-news\\scheduled_xhs_realtime.js';
let code = fs.readFileSync(target, 'utf8');

const insertAfter = "function pickTopic(hot, state) {\n  const webItems = hot.webData.items || [];\n  const history = new Set((state.lastTopics || []).map(x => String(x).toLowerCase()));\n  return webItems.find(x => !history.has(String(x.title).toLowerCase())) || webItems[0] || null;\n}\n";

const helperBlock = `
async function navigateAndWaitLoad(cdp, url, waitMs = 8000) {
  await cdp.send('Page.navigate', { url });
  await sleep(waitMs);
}

async function waitForXArticles(cdp, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const count = await cdp.eval("(() => document.querySelectorAll('article').length)()");
    if (Number(count) > 0) return true;
    await sleep(500);
  }
  return false;
}

function buildXSearchUrl(query) {
  return 'https://x.com/search?q=' + encodeURIComponent(query) + '&src=typed_query&f=live';
}

async function scrapeXSearchTweets(cdp, limit) {
  const data = await cdp.eval(`(() => {
    const articles = [...document.querySelectorAll('article')];
    const out = [];
    for (const article of articles) {
      const statusLink = article.querySelector('a[href*="/status/"]');
      if (!statusLink) continue;
      const url = statusLink.href;
      if (!url || !url.includes('/status/')) continue;
      const path = new URL(url).pathname.split('/').filter(Boolean);
      const handle = path[0] || '';
      const statusId = path[path.length - 1] || '';
      const timeEl = article.querySelector('time');
      const createdAt = timeEl ? timeEl.dateTime || '' : '';
      const textEl = article.querySelector('div[data-testid="tweetText"]');
      const text = textEl ? textEl.innerText : '';
      const nameContainer = article.querySelector('div[data-testid="User-Name"]');
      const authorName = nameContainer ? (nameContainer.innerText.split('\\n')[0] || '') : '';
      out.push({ url, handle, authorName, createdAt, text, statusId });
    }
    const uniq = new Map();
    for (const item of out) {
      if (!item.url) continue;
      if (!uniq.has(item.url)) uniq.set(item.url, item);
    }
    return [...uniq.values()];
  })()`);

  return (Array.isArray(data) ? data : [])
    .filter(x => x && x.url && x.text && x.handle)
    .slice(0, limit);
}

`;

if (!code.includes('async function navigateAndWaitLoad')) {
  code = code.replace(insertAfter, insertAfter + helperBlock);
}

const oldX = "async function collectXData() { return { source: 'x.com', items: [] }; }";
const newX = `async function collectXData() {
  const queries = [
    'OpenClaw',
    'Nano Banana',
    'GitHub AI',
    'AI news',
    'AI agent',
    'AI automation',
    'OpenAI',
    'Claude Gemini'
  ];

  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const all = [];
    for (const q of queries) {
      try {
        await navigateAndWaitLoad(cdp, buildXSearchUrl(q), 7000);
        const ok = await waitForXArticles(cdp, 12000);
        if (!ok) {
          log('collect:x:no_articles', q);
          continue;
        }
        await cdp.eval("(() => { window.scrollBy(0, Math.max(1200, window.innerHeight * 2)); return true; })()");
        await sleep(1500);
        const items = await scrapeXSearchTweets(cdp, 5);
        for (const item of items) all.push({ ...item, query: q });
        log('collect:x:query', q, items.length);
      } catch (err) {
        log('collect:x:error', q, err && err.message ? err.message : String(err));
      }
    }

    const uniq = new Map();
    for (const item of all) {
      const key = String(item.url || '').toLowerCase();
      if (!key) continue;
      if (!uniq.has(key)) uniq.set(key, item);
    }

    return { source: 'x.com', items: [...uniq.values()].slice(0, 20) };
  } catch (err) {
    return { source: 'x.com', items: [], error: err.message || String(err) };
  } finally {
    cdp.close();
  }
}`;

code = code.replace(oldX, newX);
code = code.replace(
  "  const webItems = hot.webData.items || [];\n  const history = new Set((state.lastTopics || []).map(x => String(x).toLowerCase()));\n  return webItems.find(x => !history.has(String(x.title).toLowerCase())) || webItems[0] || null;",
  "  const xItems = hot.xData.items || [];\n  const webItems = hot.webData.items || [];\n  const history = new Set((state.lastTopics || []).map(x => String(x).toLowerCase()));\n  const xCandidate = xItems.find(x => !history.has(String((x.text || x.url || '')).toLowerCase()));\n  if (xCandidate) return { title: xCandidate.text || xCandidate.url, link: xCandidate.url, source: 'x', query: xCandidate.query, raw: xCandidate };\n  return webItems.find(x => !history.has(String(x.title).toLowerCase())) || webItems[0] || null;"
);
code = code.replace(
  "  log('web:items', (webData.items || []).length);\n  if ((webData.items || []).length) log('web:top3', (webData.items || []).slice(0, 3));",
  "  log('x:items', (xData.items || []).length);\n  if ((xData.items || []).length) log('x:top3', (xData.items || []).slice(0, 3));\n  log('web:items', (webData.items || []).length);\n  if ((webData.items || []).length) log('web:top3', (webData.items || []).slice(0, 3));"
);

fs.writeFileSync(target, code, 'utf8');
console.log('x-layer-wired');
