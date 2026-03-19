const path = require('path');
const WebSocket = require('ws');
const ExcelJS = require('exceljs');

const TARGET_URL = 'https://www.xiaohongshu.com/explore';
const KEYWORD = 'open claw';
const MAX_POSTS = 20;
const MAX_COMMENTS = 5;
const OUT = path.join(process.env.USERPROFILE, 'Desktop', '笔记整理_小红书_openclaw_20条.xlsx');

class CDP {
  constructor(url){ this.url=url; this.ws=null; this.id=0; this.pending=new Map(); }
  connect(){ return new Promise((resolve,reject)=>{ this.ws=new WebSocket(this.url); this.ws.on('open',resolve); this.ws.on('error',reject); this.ws.on('message',buf=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&this.pending.has(msg.id)){ const p=this.pending.get(msg.id); this.pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); } }); }); }
  send(method, params={}){ return new Promise((resolve,reject)=>{ const id=++this.id; this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); }); }
  async eval(expression){ const r = await this.send('Runtime.evaluate',{expression, returnByValue:true, awaitPromise:true}); if(r.exceptionDetails) throw new Error('Runtime.evaluate exception'); return r.result ? r.result.value : undefined; }
  async close(){ if(this.ws) this.ws.close(); }
}

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

(async () => {
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    await cdp.send('Page.navigate', { url: TARGET_URL });
    await sleep(5000);

    // 输入搜索词并回车
    await cdp.eval(`(async () => {
      const input = document.querySelector('input[placeholder*="搜索"], input[placeholder*="小红书"], input');
      if (!input) return 'NO_INPUT';
      input.focus();
      input.value = ${JSON.stringify(KEYWORD)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
      return 'OK';
    })()`);

    await sleep(6000);

    let posts = [];
    for (let round = 0; round < 12 && posts.length < MAX_POSTS; round++) {
      const batch = await cdp.eval(`(() => {
        const links = [...document.querySelectorAll('a[href*="/explore/"], a[href*="/discovery/item/"]')];
        const out = [];
        for (const a of links) {
          const href = a.href;
          const titleEl = a.querySelector('*') || a;
          const text = (a.innerText || '').trim();
          if (!href) continue;
          if (!text) continue;
          out.push({ url: href, title: text.split('\n')[0] || text, raw: text });
        }
        const uniq = new Map();
        for (const item of out) if (!uniq.has(item.url)) uniq.set(item.url, item);
        return [...uniq.values()];
      })()`);
      const map = new Map(posts.map(p => [p.url, p]));
      for (const p of (batch || [])) map.set(p.url, p);
      posts = [...map.values()].slice(0, MAX_POSTS);
      await cdp.eval(`(() => { window.scrollBy(0, window.innerHeight * 1.6); return true; })()`);
      await sleep(2000);
    }

    posts = posts.slice(0, MAX_POSTS);
    const rows = [];

    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      await cdp.send('Page.navigate', { url: p.url });
      await sleep(5000);
      await cdp.eval(`(() => { window.scrollBy(0, 600); return true; })()`);
      await sleep(1500);

      const detail = await cdp.eval(`(() => {
        const txt = document.body ? document.body.innerText : '';
        const lines = txt.split(/\n+/).map(s => s.trim()).filter(Boolean);
        const title = document.title || '';
        const likes = lines.find(x => /点赞|赞|收藏/.test(x)) || '';
        const comments = [];
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (line.length >= 4 && !comments.includes(line)) {
            if (!/登录|打开小红书|发布|分享|收藏|点赞|评论/.test(line)) comments.push(line);
          }
          if (comments.length >= 5) break;
        }
        return { title, text: lines.slice(0, 30).join('\n'), likes, comments: comments.slice(0,5), url: location.href };
      })()`);

      rows.push({
        序号: i + 1,
        链接: detail.url || p.url,
        标题: detail.title || p.title,
        内容: detail.text || p.raw || '',
        点赞信息: detail.likes || '',
        评论1: detail.comments?.[0] || '',
        评论2: detail.comments?.[1] || '',
        评论3: detail.comments?.[2] || '',
        评论4: detail.comments?.[3] || '',
        评论5: detail.comments?.[4] || '',
      });
    }

    const wb = new ExcelJS.Workbook();
    const sh = wb.addWorksheet('笔记整理');
    sh.columns = [
      { header: '序号', key: '序号', width: 8 },
      { header: '链接', key: '链接', width: 55 },
      { header: '标题', key: '标题', width: 40 },
      { header: '内容', key: '内容', width: 100 },
      { header: '点赞信息', key: '点赞信息', width: 20 },
      { header: '评论1', key: '评论1', width: 35 },
      { header: '评论2', key: '评论2', width: 35 },
      { header: '评论3', key: '评论3', width: 35 },
      { header: '评论4', key: '评论4', width: 35 },
      { header: '评论5', key: '评论5', width: 35 },
    ];
    rows.forEach(r => sh.addRow(r));
    sh.getRow(1).font = { bold: true };
    await wb.xlsx.writeFile(OUT);
    console.log(JSON.stringify({ ok:true, out:OUT, count:rows.length }, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  }
})();
