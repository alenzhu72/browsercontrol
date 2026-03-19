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
  title: '我看了 15 条 OpenClaw 内容，发现大家最焦虑的根本不是 AI',
  body: `最近在看 OpenClaw 相关内容的时候，我有个很强烈的感觉：\n\n大家讨论得最多的，不是 Agent 理论，不是模型能力，也不是未来有多厉害，而是很现实的一件事：到底怎么装。\n\n你看最近热门内容的关键词，几乎都绕不开这些词：\n- 安装教程\n- Windows 部署\n- 一键配置\n- 保姆级教程\n- 报错修复\n- 整合包\n\n这其实特别真实。\n\n因为大部分人面对一个新工具时，第一层筛选不是“它强不强”，而是：我今天能不能把它跑起来。\n\n跑不起来，后面所有想象都没意义。装不上，Agent 再强也和你没关系。\n\n所以我现在越来越觉得，AI 工具真正的竞争力，不只是效果有多好，而是这三件事：\n1. 安装成本够不够低\n2. 出错以后有没有人能帮你兜底\n3. 第一次跑起来以后能不能马上看到价值\n\nOpenClaw 最近内容变多，恰恰说明它正在经历这个阶段：从“少数人研究”，进入到“越来越多人想真的上手”。\n\n而一旦一个工具开始出现大量小白教程、Windows 教程、插件教程、配置教程，就说明它已经不只是技术圈自嗨了，而是开始往更大众的使用层面扩散。\n\n如果你也在看 OpenClaw，我的建议不是先去追最复杂的玩法，而是先解决一个问题：先让它在你的电脑里真正跑起来。\n\n#OpenClaw #AI教程 #本地AI #Windows安装 #AI助手 #数字效率`,
  desc: `最近看了一圈 OpenClaw 相关内容，我越来越觉得：大家最焦虑的根本不是 AI，而是“能不能装上、能不能跑起来”。这篇把我观察到的几个关键点整理了一下。#OpenClaw #AI教程 #Windows安装`
};
(async()=>{
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // 填标题与正文
    const fill1 = await cdp.eval(`(() => {
      const titleText = ${JSON.stringify(ARTICLE.title)};
      const bodyText = ${JSON.stringify(ARTICLE.body)};
      const titleEl = [...document.querySelectorAll('textarea,input')].find(el => (el.placeholder || '').includes('标题'));
      let titleLen = 0, bodyLen = 0;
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
        try { document.execCommand('selectAll', false, null); } catch (_) {}
        try { document.execCommand('insertText', false, bodyText); } catch (_) {}
        if (!editor.innerText || editor.innerText.trim().length < 50) {
          editor.innerHTML = '';
          const parts = bodyText.split('\\n\\n');
          for (const p of parts) {
            const node = document.createElement('p');
            node.textContent = p;
            editor.appendChild(node);
          }
          editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: bodyText, inputType: 'insertText' }));
          editor.dispatchEvent(new Event('change', { bubbles: true }));
        }
        bodyLen = (editor.innerText || '').length;
      }
      return { titleLen, bodyLen, pageText: document.body ? document.body.innerText.slice(0,2000) : '' };
    })()`);
    console.log('FILL1', JSON.stringify(fill1, null, 2));
    await sleep(4000);

    // 一键排版
    const format = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '一键排版');
      if (btn) { btn.click(); return { clicked:true }; }
      return { clicked:false, items: items.map(el => (el.innerText || '').trim()).filter(Boolean).slice(0,100) };
    })()`);
    console.log('FORMAT', JSON.stringify(format, null, 2));
    await sleep(6000);

    // 模板页：按上次命中的“清晰明朗”点击，再下一步
    const next1 = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '下一步');
      return { hasNext: !!btn, text: document.body ? document.body.innerText.slice(0,2500) : '' };
    })()`);
    console.log('CHECK_TEMPLATE', JSON.stringify(next1, null, 2));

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
    const next2 = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '下一步');
      if (btn) { btn.click(); return { clicked:true }; }
      return { clicked:false, texts: items.map(el => (el.innerText || '').trim()).filter(Boolean).slice(0,120) };
    })()`);
    console.log('NEXT', JSON.stringify(next2, null, 2));
    await sleep(7000);

    // 等图片生成
    for (let i = 0; i < 12; i++) {
      const status = await cdp.eval(`(() => document.body ? document.body.innerText.slice(0,4000) : '')()`);
      if (!String(status).includes('笔记图片生成中，请稍后')) break;
      await sleep(5000);
    }

    // 填描述
    const fillDesc = await cdp.eval(`(() => {
      const descText = ${JSON.stringify(ARTICLE.desc)};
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
      return { done, text: document.body ? document.body.innerText.slice(0,3000) : '' };
    })()`);
    console.log('DESC', JSON.stringify(fillDesc, null, 2));
    await sleep(3000);

    // 发布
    const pub = await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '发布');
      if (btn) { btn.click(); return { clicked:true }; }
      return { clicked:false, texts: items.map(el => (el.innerText || '').trim()).filter(Boolean).slice(0,150) };
    })()`);
    console.log('PUBLISH', JSON.stringify(pub, null, 2));
    await sleep(7000);

    const after = await cdp.eval(`(() => ({ title: document.title, url: location.href, text: document.body ? document.body.innerText.slice(0,4000) : '' }))()`);
    console.log('AFTER', JSON.stringify(after, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { cdp.close(); }
})();
