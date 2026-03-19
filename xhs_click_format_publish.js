const WebSocket = require('ws');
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
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const before = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,2500) : '' }))()`);
    console.log('BEFORE', JSON.stringify(before, null, 2));

    const formatRes = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '一键排版');
      if (btn) { btn.click(); return { clicked: '一键排版' }; }
      return { clicked: null, candidates: items.map(el => (el.innerText || '').trim()).filter(Boolean).slice(0,120) };
    })()`);
    console.log('FORMAT', JSON.stringify(formatRes, null, 2));

    await sleep(5000);

    const publishRes = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const direct = items.find(el => /^发布$|确认发布|立即发布$/.test((el.innerText || '').trim()));
      if (direct) { direct.click(); return { clicked: (direct.innerText || '').trim(), stage: 'direct' }; }

      const anyPub = items.find(el => /发布/.test((el.innerText || '').trim()) && (el.innerText || '').trim().length <= 10);
      if (anyPub) { anyPub.click(); return { clicked: (anyPub.innerText || '').trim(), stage: 'fuzzy' }; }

      return { clicked: null, candidates: items.map(el => (el.innerText || '').trim()).filter(Boolean).slice(0,160) };
    })()`);
    console.log('PUBLISH', JSON.stringify(publishRes, null, 2));

    await sleep(5000);

    const after = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,3000) : '' }))()`);
    console.log('AFTER', JSON.stringify(after, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { cdp.close(); }
})();
