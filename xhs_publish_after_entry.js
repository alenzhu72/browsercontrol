const WebSocket = require('ws');
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
class CDP {
  constructor(url){ this.url=url; this.ws=null; this.id=0; this.pending=new Map(); }
  connect(){ return new Promise((resolve,reject)=>{ this.ws=new WebSocket(this.url); this.ws.on('open',resolve); this.ws.on('error',reject); this.ws.on('message',buf=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&this.pending.has(msg.id)){ const p=this.pending.get(msg.id); this.pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); } }); }); }
  send(method, params={}){ return new Promise((resolve,reject)=>{ const id=++this.id; this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); }); }
  async eval(expression){ const r = await this.send('Runtime.evaluate',{expression, returnByValue:true, awaitPromise:true}); if(r.exceptionDetails) throw new Error('Runtime.evaluate exception'); return r.result ? r.result.value : undefined; }
  close(){ try{ this.ws && this.ws.close(); }catch(_){} }
}

const ARTICLE = {
  title: 'OpenClaw 为什么突然在 Windows 圈火了？',
  body: `这两天我连续看了不少关于 OpenClaw 的内容，发现它突然在 Windows 用户里热起来，不是因为大家突然都懂 Agent 了，而是因为它开始变得“能装、能跑、能用”了。\n\n以前很多 AI 项目一上来就把人劝退：装环境、配依赖、配模型、接各种插件，普通人看两眼就关掉。\n\n但最近关于 OpenClaw 的内容，明显都在往一个方向卷：\n- Windows 安装教程越来越多\n- 保姆级部署内容越来越细\n- 一键配置、整合包、报错修复这类内容明显变多\n- 不只是“能跑起来”，而是开始讲“怎么接入实际场景”\n\n我觉得这才是它最近火的核心原因。不是技术更炫了，而是门槛开始被真正拉低了。\n\n说白了，用户不怕新技术，用户怕的是：看起来很强，但我装不上。\n\n#OpenClaw #AI工具 #Windows教程 #AI自动化 #本地部署 #效率工具`
};

(async()=>{
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const before = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,2500) : '', editors: [...document.querySelectorAll('textarea,input,[contenteditable="true"],div[role="textbox"]')].map(el => ({tag:el.tagName, ph:el.placeholder||'', txt:(el.innerText||'').slice(0,80), ce:el.isContentEditable, cls:el.className||''})) }))()`);
    console.log('BEFORE', JSON.stringify(before, null, 2));

    const fill = await cdp.eval(`(() => {
      const titleText = ${JSON.stringify(ARTICLE.title)};
      const bodyText = ${JSON.stringify(ARTICLE.body)};
      const editors = [...document.querySelectorAll('textarea,input,[contenteditable="true"],div[role="textbox"]')];
      let titleDone = false;
      let bodyDone = false;
      const logs = [];
      for (const el of editors) {
        const hint = [el.placeholder || '', el.getAttribute('aria-label') || '', el.getAttribute('data-placeholder') || '', el.className || '', el.innerText || ''].join(' ');
        logs.push({tag: el.tagName, hint: hint.slice(0,120), ce: el.isContentEditable});
        if (!titleDone && /标题/.test(hint)) {
          el.focus();
          if ('value' in el) { el.value = titleText; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
          else { el.innerText = titleText; el.dispatchEvent(new InputEvent('input', { bubbles: true, data: titleText })); }
          titleDone = true;
          continue;
        }
        if (!bodyDone && (/正文|描述|说点什么|输入正文|内容/.test(hint) || el.isContentEditable)) {
          el.focus();
          if ('value' in el) { el.value = bodyText; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
          else { el.innerText = bodyText; el.dispatchEvent(new InputEvent('input', { bubbles: true, data: bodyText })); }
          bodyDone = true;
        }
      }
      return { titleDone, bodyDone, logs };
    })()`);
    console.log('FILL', JSON.stringify(fill, null, 2));
    await sleep(3000);

    const maybeGenerate = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')];
      const target = items.find(el => /生成图片|开始生成|AI生成|立即生成|文字配图/.test((el.innerText || '').trim()) && (el.offsetParent !== null));
      if (target) { target.click(); return { clicked: (target.innerText || '').trim() }; }
      return { clicked: null };
    })()`);
    console.log('GEN', JSON.stringify(maybeGenerate, null, 2));
    await sleep(10000);

    const publish = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')];
      const target = items.find(el => /^发布$|确认发布|立即发布/.test((el.innerText || '').trim()) && (el.offsetParent !== null));
      if (target) { target.click(); return { clicked: (target.innerText || '').trim() }; }
      return { clicked: null };
    })()`);
    console.log('PUB', JSON.stringify(publish, null, 2));
    await sleep(5000);

    const after = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,2500) : '' }))()`);
    console.log('AFTER', JSON.stringify(after, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { cdp.close(); }
})();
