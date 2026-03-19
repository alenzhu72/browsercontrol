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

    let cards = [];
    for (let round = 0; round < 12 && cards.length < 20; round++) {
      const batch = await cdp.eval(`(() => {
        const anchors = [...document.querySelectorAll('a[href*="/explore/"]')];
        const out = [];
        for (const a of anchors) {
          const href = a.href || '';
          if (!href.includes('/explore/')) continue;
          const card = a.closest('[data-v-0a8ea4b9]') || a.parentElement || document.body;
          const titleEl = card.querySelector('a.title') || card.querySelector('.title') || card.querySelector('span');
          const authorEl = card.querySelector('a.author') || card.querySelector('.author');
          const text = (titleEl?.innerText || '').trim();
          const author = (authorEl?.innerText || '').trim();
          if (!text) continue;
          if (/视频|直播/.test(text)) continue;
          out.push({ url: href, title: text, author });
        }
        const uniq = new Map();
        for (const item of out) if (!uniq.has(item.url)) uniq.set(item.url, item);
        return [...uniq.values()];
      })()`);
      const map = new Map(cards.map(p => [p.url, p]));
      for (const p of (batch || [])) map.set(p.url, p);
      cards = [...map.values()].slice(0, 20);
      await cdp.eval(`(() => { window.scrollBy(0, window.innerHeight * 1.8); return true; })()`);
      await sleep(1800);
    }

    const rows = [];
    for (let i = 0; i < cards.length; i++) {
      const p = cards[i];
      await cdp.send('Page.navigate', { url: p.url });
      await sleep(4500);
      await cdp.eval(`(() => { window.scrollBy(0, 900); return true; })()`);
      await sleep(1500);
      const detail = await cdp.eval(`(() => {
        const lines = (document.body ? document.body.innerText : '').split(/\n+/).map(s => s.trim()).filter(Boolean);
        const clean = lines.filter(x => !/打开小红书|登录|发布|分享|APP|扫码|下载|立即打开/.test(x));
        let likeInfo = '';
        for (const x of lines) { if (/赞|点赞|收藏/.test(x)) { likeInfo = x; break; } }
        const comments = [];
        // 从“评论”之后优先取 5 条
        const start = clean.findIndex(x => /评论/.test(x));
        const pool = start >= 0 ? clean.slice(start + 1) : clean.slice(8);
        for (const line of pool) {
          if (line.length < 2) continue;
          if (/作者|主页|关注|发布于|编辑于|合集|相关搜索|大家都在搜/.test(line)) continue;
          if (!comments.includes(line)) comments.push(line);
          if (comments.length >= 5) break;
        }
        return {
          title: document.title || '',
          url: location.href,
          text: clean.slice(0, 30).join('\\n'),
          likes: likeInfo,
          comments: comments.slice(0,5)
        };
      })()`);
      rows.push({
        序号: i + 1,
        搜索词: SEARCH,
        链接: detail.url || p.url,
        标题: detail.title || p.title,
        作者: p.author || '',
        内容: detail.text || p.title,
        点赞信息: detail.likes || '',
        评论1: detail.comments?.[0] || '',
        评论2: detail.comments?.[1] || '',
        评论3: detail.comments?.[2] || '',
        评论4: detail.comments?.[3] || '',
        评论5: detail.comments?.[4] || '',
      });
    }

    const wb = new ExcelJS.Workbook();
    const sh = wb.addWorksheet('帖子整理');
    sh.columns = [
      { header: '序号', key: '序号', width: 8 },
      { header: '搜索词', key: '搜索词', width: 24 },
      { header: '链接', key: '链接', width: 55 },
      { header: '标题', key: '标题', width: 40 },
      { header: '作者', key: '作者', width: 24 },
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
    console.log(JSON.stringify({ ok:true, out:OUT, cards:cards.length, posts:rows.length }, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { cdp.close(); }
})();
