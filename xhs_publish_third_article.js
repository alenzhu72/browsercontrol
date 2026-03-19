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
  title: '想入门 OpenClaw，先别急着折腾高级玩法',
  body: `最近看到很多人在聊 OpenClaw，也看到越来越多安装教程和部署教程出来。如果你是刚准备入门，我其实不建议你一开始就冲最复杂的玩法。\n\n先把这 4 件事搞明白，效率会高很多。\n\n1）先确认你的目标\n你装 OpenClaw 是为了什么？\n- 想做个人 AI 助手\n- 想接微信/飞书/QQ\n- 想做自动化工作流\n- 想在本地折腾 Agent\n\n目标不同，安装和配置路径也不一样。很多人折腾半天，其实是因为一开始就没想清楚自己要干嘛。\n\n2）优先找 Windows 友好的教程\n如果你本来就在 Windows 环境，不要一上来就照搬一堆 Linux 或 macOS 的步骤。最近已经有不少专门面向 Windows 的 OpenClaw 教程了，这类内容更值得优先看。\n\n3）先跑通，再优化\n第一次安装最重要的不是“最优解”，而是“先成功”。先把环境跑起来，哪怕是最基础版本都行。因为只要你第一次成功了，后面换模型、接插件、做自动化、做消息接入都会顺很多。\n\n4）别低估报错处理的时间\n很多人以为安装 OpenClaw 最大的时间成本在“安装”，其实更大的时间成本在：缺依赖、版本不对、插件冲突、浏览器桥接问题、权限和登录状态问题。\n\n所以新手最好别一口气同时折腾太多模块。先一个一个通，不然很容易被错误信息淹没。\n\n我自己的判断是：OpenClaw 接下来会继续火，但真正能留住人的，不是谁讲得最玄，而是谁能把“安装到跑通”这条路讲得最清楚。\n\n#OpenClaw教程 #AI工具推荐 #Windows部署 #AI自动化 #新手入门 #效率系统`,
  desc: `如果你刚准备入门 OpenClaw，我真不建议一上来就折腾最复杂的玩法。先把目标、安装路径、排错思路理清楚，效率会高很多。这篇就是写给新手看的。#OpenClaw教程 #Windows部署 #新手入门`
};
(async()=>{
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // 进入：发布笔记 -> 写长文 -> 新的创作
    await cdp.eval(`(() => {
      const clickText = (txt) => {
        const items = [...document.querySelectorAll('button,div,span,a')].filter(el => el.offsetParent !== null);
        const btn = items.find(el => (el.innerText || '').trim() === txt);
        if (btn) { btn.click(); return true; }
        return false;
      };
      clickText('发布笔记');
      return true;
    })()`);
    await sleep(2500);
    await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span,a')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '写长文');
      if (btn) btn.click();
      return true;
    })()`);
    await sleep(3500);
    await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span,a')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '新的创作');
      if (btn) btn.click();
      return true;
    })()`);
    await sleep(5000);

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
      return { titleLen, bodyLen, pageText: document.body ? document.body.innerText.slice(0,1800) : '' };
    })()`);
    console.log('FILL1', JSON.stringify(fill1, null, 2));
    await sleep(4000);

    // 一键排版
    await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '一键排版');
      if (btn) btn.click();
      return true;
    })()`);
    await sleep(6000);

    const checkTemplate = await cdp.eval(`(() => ({ text: document.body ? document.body.innerText.slice(0,2600) : '' }))()`);
    console.log('CHECK_TEMPLATE', JSON.stringify(checkTemplate, null, 2));

    // 选模板并下一步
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
    await cdp.eval(`(() => {
      const items = [...document.querySelectorAll('button,div,span')].filter(el => el.offsetParent !== null);
      const btn = items.find(el => (el.innerText || '').trim() === '下一步');
      if (btn) btn.click();
      return true;
    })()`);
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
