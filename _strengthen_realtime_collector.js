const fs = require('fs');
const path = require('path');

const target = 'C:\\Users\\AlenZhu\\Documents\\trae_projects\\x-news\\scheduled_xhs_realtime.js';
let code = fs.readFileSync(target, 'utf8');

code = code.replace(
"async function collectXData() { return { source: 'x.com', items: [] }; }",
"async function collectXData() { return { source: 'x.com', items: [] }; }"
);

code = code.replace(
"async function collectXhsData() { return { source: 'xiaohongshu', items: [] }; }",
"async function collectXhsData() { return { source: 'xiaohongshu', items: [] }; }"
);

const start = code.indexOf("async function collectWebHotAI() {");
const end = code.indexOf("function pickTopic", start);
const replacement = `async function collectWebHotAI() {
  const queries = [
    'OpenAI OR Claude OR Gemini OR AI agent',
    'OpenClaw OR AI automation OR local AI',
    'artificial intelligence tools OR AI workflow'
  ];
  const all = [];

  for (const q of queries) {
    try {
      const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=en-US&gl=US&ceid=US:en';
      const raw = execSync('curl.exe -L "' + url + '"', {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: 1024 * 1024 * 5,
      });
      const regex = /<item>[\\s\\S]*?<title><!\\[CDATA\\[(.*?)\\]\\]><\\/title>[\\s\\S]*?<link>(.*?)<\\/link>[\\s\\S]*?<pubDate>(.*?)<\\/pubDate>/g;
      let m;
      while ((m = regex.exec(raw))) {
        const title = (m[1] || '').replace(/\\s+/g, ' ').trim();
        const link = (m[2] || '').trim();
        const pubDate = (m[3] || '').trim();
        if (!title) continue;
        all.push({ title, link, pubDate, query: q });
      }
    } catch (err) {
      log('collect:web:error', q, err && err.message ? err.message : String(err));
    }
  }

  const uniq = new Map();
  for (const item of all) {
    const key = String(item.title || '').toLowerCase();
    if (!key) continue;
    if (!uniq.has(key)) uniq.set(key, item);
  }

  const items = [...uniq.values()].slice(0, 20);
  return { source: 'web', items };
}

`;
code = code.slice(0, start) + replacement + code.slice(end);

code = code.replace(
"  log('web:items', (webData.items || []).length);",
"  log('web:items', (webData.items || []).length);\n  if ((webData.items || []).length) log('web:top3', (webData.items || []).slice(0, 3));"
);

fs.writeFileSync(target, code, 'utf8');
console.log('strengthened-web-collector');
