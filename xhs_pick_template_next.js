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

    const pick = await cdp.eval(`(() => {
      const all = [...document.querySelectorAll('div,span,button')].filter(el => el.offsetParent !== null);
      const labels = all.map((el, idx) => ({ idx, text: (el.innerText || '').trim() })).filter(x => x.text);
      const idx = labels.findIndex(x => x.text === '清晰明朗');
      let clicked = null;
      if (idx >= 0 && labels[idx + 1]) {
        const targetText = labels[idx + 1].text;
        const targetEl = all.find(el => (el.innerText || '').trim() === targetText);
        if (targetEl) {
          targetEl.click();
          clicked = targetText;
        }
      }
      return { clicked, nearby: labels.slice(Math.max(0, idx - 3), idx + 8) };
    })()`);
    console.log('PICK', JSON.stringify(pick, null, 2));

    await sleep(3000);

    const next = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '下一步');
      if (btn) { btn.click(); return { clicked: '下一步' }; }
      return { clicked: null, candidates: items.map(el => (el.innerText || '').trim()).filter(Boolean).slice(0,120) };
    })()`);
    console.log('NEXT', JSON.stringify(next, null, 2));

    await sleep(5000);

    const after = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,3000) : '' }))()`);
    console.log('AFTER', JSON.stringify(after, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { cdp.close(); }
})();
