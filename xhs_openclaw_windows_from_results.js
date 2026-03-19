const path = require('path');
const WebSocket = require('ws');
const ExcelJS = require('exceljs');
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
class CDP {
  constructor(url){ this.url=url; this.ws=null; this.id=0; this.pending=new Map(); }
  connect(){ return new Promise((resolve,reject)=>{ this.ws=new WebSocket(this.url); this.ws.on('open',resolve); this.ws.on('error',reject); this.ws.on('message',buf=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&this.pending.has(msg.id)){ const p=this.pending.get(msg.id); this.pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); } }); }); }
  send(method, params={}){ return new Promise((resolve,reject)=>{ const id=++this.id; this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); }); }
  async eval(expression){ const r = await this.send('Runtime.evaluate',{expression, returnByValue:true, awaitPromise:true}); if(r.exceptionDetails) throw new Error('Runtime.evaluate exception'); return r.result ? r.result.value : undefined; }
  close(){ try{ this.ws && this.ws.close(); }catch(_){} }
}
(async()=>{
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  const OUT = path.join(process.env.USERPROFILE, 'Desktop', '笔记整理_小红书_openclaw教程windows_20条.xlsx');
  const SEARCH = 'openclaw教程windows';
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const pageInfo = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,1200) : '' }))()`);

    let suggestions = await cdp.eval(`(() => {
      const texts = [...document.querySelectorAll('div,span,a,li')].map(el => (el.innerText || '').trim()).filter(Boolean);
      const out = [];
      for (const t of texts) {
        if (/openclaw|教程|windows/i.test(t) && t.length <= 40 && !out.includes(t)) out.push(t);
        if (out.length >= 20) break;
      }
      return out;
    })()`);

    let posts = [];
    for (let round = 0; round < 18 && posts.length < 20; round++) {
      const batch = await cdp.eval(`(() => {
        const links = [...document.querySelectorAll('a[href*="/explore/"], a[href*="/discovery/item/"]')];
        const out = [];
        for (const a of links) {
          const href = a.href;
          const text = (a.innerText || '').trim();
          if (!href || !text) continue;
          if (/视频|直播/.test(text)) continue;
          out.push({ url: href, title: text.split('\\n')[0] || text, raw: text });
        }
        const uniq = new Map();
        for (const item of out) if (!uniq.has(item.url)) uniq.set(item.url, item);
        return [...uniq.values()];
      })()`);
      const map = new Map(posts.map(p => [p.url, p]));
      for (const p of (batch || [])) map.set(p.url, p);
      posts = [...map.values()].slice(0, 20);
      await cdp.eval(`(() => { window.scrollBy(0, window.innerHeight * 1.8); return true; })()`);
      await sleep(2200);
    }

    const rows = [];
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      await cdp.send('Page.navigate', { url: p.url });
      await sleep(5000);
      await cdp.eval(`(() => { window.scrollBy(0, 700); return true; })()`);
      await sleep(1800);
      const detail = await cdp.eval(`(() => {
        const lines = (document.body ? document.body.innerText : '').split(/\n+/).map(s => s.trim()).filter(Boolean);
        const filtered = lines.filter(x => !/打开小红书|登录|发布|赞|收藏|分享|APP|扫码/.test(x));
        const comments = [];
        for (const line of filtered) {
          if (line.length >= 4 && !comments.includes(line)) comments.push(line);
          if (comments.length >= 5) break;
        }
        const likeInfo = lines.find(x => /赞|点赞|收藏/.test(x)) || '';
        return {
          title: document.title || '',
          url: location.href,
          text: filtered.slice(0, 35).join('\\n'),
          likes: likeInfo,
          comments: comments.slice(0,5)
        };
      })()`);
      rows.push({
        序号: i + 1,
        搜索词: SEARCH,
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
    const sh1 = wb.addWorksheet('搜索词');
    sh1.columns = [
      { header: '序号', key: 'idx', width: 8 },
      { header: '来源关键词', key: 'src', width: 24 },
      { header: '搜索建议词', key: 'kw', width: 40 },
    ];
    (suggestions || []).forEach((s, i) => sh1.addRow({ idx: i + 1, src: SEARCH, kw: s }));
    if ((suggestions || []).length === 0) sh1.addRow({ idx: 1, src: SEARCH, kw: SEARCH });
    sh1.getRow(1).font = { bold: true };

    const sh2 = wb.addWorksheet('帖子整理');
    sh2.columns = [
      { header: '序号', key: '序号', width: 8 },
      { header: '搜索词', key: '搜索词', width: 24 },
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
    rows.forEach(r => sh2.addRow(r));
    sh2.getRow(1).font = { bold: true };

    await wb.xlsx.writeFile(OUT);
    console.log(JSON.stringify({ ok:true, out:OUT, pageInfo, suggestions:(suggestions||[]).length, posts:rows.length }, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally {
    cdp.close();
  }
})();
