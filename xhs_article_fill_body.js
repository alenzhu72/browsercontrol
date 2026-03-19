const WebSocket = require('ws');
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
class CDP {
  constructor(url){ this.url=url; this.ws=null; this.id=0; this.pending=new Map(); }
  connect(){ return new Promise((resolve,reject)=>{ this.ws=new WebSocket(this.url); this.ws.on('open',resolve); this.ws.on('error',reject); this.ws.on('message',buf=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&this.pending.has(msg.id)){ const p=this.pending.get(msg.id); this.pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); } }); }); }
  send(method, params={}){ return new Promise((resolve,reject)=>{ const id=++this.id; this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); }); }
  async eval(expression){ const r = await this.send('Runtime.evaluate',{expression, returnByValue:true, awaitPromise:true}); if(r.exceptionDetails) throw new Error('Runtime.evaluate exception'); return r.result ? r.result.value : undefined; }
  close(){ try{ this.ws && this.ws.close(); }catch(_){} }
}

const BODY = `这两天我连续看了不少关于 OpenClaw 的内容，发现它突然在 Windows 用户里热起来，不是因为大家突然都懂 Agent 了，而是因为它开始变得“能装、能跑、能用”了。\n\n以前很多 AI 项目一上来就把人劝退：装环境、配依赖、配模型、接各种插件，普通人看两眼就关掉。\n\n但最近关于 OpenClaw 的内容，明显都在往一个方向卷：\n1. Windows 安装教程越来越多\n2. 保姆级部署内容越来越细\n3. 一键配置、整合包、报错修复这类内容明显变多\n4. 不只是“能跑起来”，而是开始讲“怎么接入实际场景”\n\n我觉得这才是它最近火的核心原因。不是技术更炫了，而是门槛开始被真正拉低了。\n\n说白了，用户不怕新技术，用户怕的是：看起来很强，但我装不上。\n\n而从最近这些帖子能看出来，大家最关心的已经不是 OpenClaw 是什么，而是：\n- Windows 到底怎么装\n- 怎么避坑\n- 怎么接微信、飞书、QQ\n- 怎么让它真正变成自己的 AI 助手\n\n这就说明一个信号：OpenClaw 正在从“极客玩具”往“普通人也想试”的阶段走。\n\n#OpenClaw #AI工具 #Windows教程 #AI自动化 #本地部署 #效率工具`;

(async()=>{
  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const result = await cdp.eval(`(() => {
      const bodyText = ${JSON.stringify(BODY)};
      const editor = document.querySelector('.tiptap.ProseMirror,[contenteditable="true"]');
      if (!editor) return { ok:false, reason:'NO_EDITOR' };
      editor.focus();

      // 方法1：execCommand
      try {
        document.execCommand('selectAll', false, null);
      } catch (_) {}
      try {
        document.execCommand('insertText', false, bodyText);
      } catch (_) {}

      // 方法2：直接改 DOM + 触发事件
      if (!editor.innerText || editor.innerText.trim().length < 20) {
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

      // 方法3：模拟粘贴
      if (!editor.innerText || editor.innerText.trim().length < 20) {
        const dt = new DataTransfer();
        dt.setData('text/plain', bodyText);
        editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
      }

      return {
        ok: true,
        editorText: (editor.innerText || '').slice(0,1200),
        editorLen: (editor.innerText || '').length,
        pageText: document.body ? document.body.innerText.slice(0,2000) : ''
      };
    })()`);

    await sleep(3000);
    const after = await cdp.eval(`(() => ({
      text: document.body ? document.body.innerText.slice(0,2500) : '',
      editor: (() => { const e = document.querySelector('.tiptap.ProseMirror,[contenteditable="true"]'); return e ? {txt:(e.innerText||'').slice(0,1500), len:(e.innerText||'').length} : null; })()
    }))()`);

    console.log(JSON.stringify({ result, after }, null, 2));
  } catch (e) {
    console.error('FAILED:', e.message);
    process.exitCode = 1;
  } finally { cdp.close(); }
})();
