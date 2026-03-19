const WebSocket = require('ws');
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
class CDP {
  constructor(url){ this.url=url; this.ws=null; this.id=0; this.pending=new Map(); }
  connect(){ return new Promise((resolve,reject)=>{ this.ws=new WebSocket(this.url); this.ws.on('open',resolve); this.ws.on('error',reject); this.ws.on('message',buf=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&this.pending.has(msg.id)){ const p=this.pending.get(msg.id); this.pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); } }); }); }
  send(method, params={}){ return new Promise((resolve,reject)=>{ const id=++this.id; this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); }); }
  async eval(expression){ const r = await this.send('Runtime.evaluate',{expression, returnByValue:true, awaitPromise:true}); if(r.exceptionDetails) throw new Error('Runtime.evaluate exception'); return r.result ? r.result.value : undefined; }
  close(){ try{ this.ws && this.ws.close(); }catch(_){} }
}
const DESC = `最近集中看了不少 OpenClaw 相关内容，最大的感受是：它开始从极客工具走向普通用户了。尤其在 Windows 场景下，安装、部署、接入微信/飞书这类需求明显越来越多。这篇长文把我最近看到的核心趋势和判断整理了一下。#OpenClaw #AI工具 #Windows教程`;
(async()=>{
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // 等待“图片生成中”尽量结束，最多等 60s
    for (let i = 0; i < 12; i++) {
      const status = await cdp.eval(`(() => document.body ? document.body.innerText.slice(0,3000) : '')()`);
      if (!String(status).includes('笔记图片生成中，请稍后')) break;
      await sleep(5000);
    }

    const fill = await cdp.eval(`(() => {
      const descText = ${JSON.stringify(DESC)};
      const editors = [...document.querySelectorAll('textarea,input,[contenteditable="true"],div[role="textbox"]')];
      let done = false;
      const seen = [];
      for (const el of editors) {
        const hint = [el.placeholder || '', el.getAttribute('aria-label') || '', el.getAttribute('data-placeholder') || '', el.className || '', el.innerText || ''].join(' ');
        seen.push({tag: el.tagName, hint: hint.slice(0,160), ce: el.isContentEditable});
        if (/添加正文|描述|摘要|说点什么|输入正文|分享/.test(hint) || (el.isContentEditable && !done)) {
          el.focus();
          if ('value' in el) {
            el.value = descText;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          } else {
            el.innerText = descText;
            el.dispatchEvent(new InputEvent('input', { bubbles: true, data: descText }));
          }
          done = true;
          break;
        }
      }
      return { done, seen };
    })()`);
    console.log('FILL', JSON.stringify(fill, null, 2));

    await sleep(3000);

    const publish = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '发布');
      if (btn) { btn.click(); return { clicked: '发布' }; }
      return { clicked: null, candidates: items.map(el => (el.innerText || '').trim()).filter(Boolean).slice(0,150) };
    })()`);
    console.log('PUBLISH', JSON.stringify(publish, null, 2));

    await sleep(6000);

    const after = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,4000) : '' }))()`);
    console.log('AFTER', JSON.stringify(after, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { cdp.close(); }
})();
