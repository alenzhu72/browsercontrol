const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const OUTDIR = __dirname;
const STATE = path.join(OUTDIR, 'scheduled-publisher-state.json');

function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
class CDP {
  constructor(url){ this.url=url; this.ws=null; this.id=0; this.pending=new Map(); }
  connect(){ return new Promise((resolve,reject)=>{ this.ws=new WebSocket(this.url); this.ws.on('open',resolve); this.ws.on('error',reject); this.ws.on('message',buf=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&this.pending.has(msg.id)){ const p=this.pending.get(msg.id); this.pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); } }); }); }
  send(method, params={}){ return new Promise((resolve,reject)=>{ const id=++this.id; this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params})); }); }
  async eval(expression){ const r = await this.send('Runtime.evaluate',{expression, returnByValue:true, awaitPromise:true}); if(r.exceptionDetails) throw new Error('Runtime.evaluate exception'); return r.result ? r.result.value : undefined; }
  close(){ try{ this.ws && this.ws.close(); }catch(_){} }
}

function loadState(){ try { return JSON.parse(fs.readFileSync(STATE,'utf8')); } catch { return { idx: 0 }; } }
function saveState(s){ fs.writeFileSync(STATE, JSON.stringify(s, null, 2), 'utf8'); }

const articles = [
  {
    title: 'OpenClaw 为什么突然在 Windows 圈火了？',
    body: `这两天我连续看了不少关于 OpenClaw 的内容，发现它突然在 Windows 用户里热起来，不是因为大家突然都懂 Agent 了，而是因为它开始变得“能装、能跑、能用”了。\n\n以前很多 AI 项目一上来就把人劝退：装环境、配依赖、配模型、接各种插件，普通人看两眼就关掉。\n\n但最近关于 OpenClaw 的内容，明显都在往一个方向卷：\n1. Windows 安装教程越来越多\n2. 保姆级部署内容越来越细\n3. 一键配置、整合包、报错修复这类内容明显变多\n4. 不只是“能跑起来”，而是开始讲“怎么接入实际场景”\n\n我觉得这才是它最近火的核心原因。不是技术更炫了，而是门槛开始被真正拉低了。\n\n说白了，用户不怕新技术，用户怕的是：看起来很强，但我装不上。\n\n而从最近这些帖子能看出来，大家最关心的已经不是 OpenClaw 是什么，而是：\n- Windows 到底怎么装\n- 怎么避坑\n- 怎么接微信、飞书、QQ\n- 怎么让它真正变成自己的 AI 助手\n\n这就说明一个信号：OpenClaw 正在从“极客玩具”往“普通人也想试”的阶段走。\n\n#OpenClaw #AI工具 #Windows教程 #AI自动化 #本地部署 #效率工具`,
    desc: `最近集中看了不少 OpenClaw 相关内容，最大的感受是：它开始从极客工具走向普通用户了。尤其在 Windows 场景下，安装、部署、接入微信/飞书这类需求明显越来越多。这篇长文把我最近看到的核心趋势和判断整理了一下。#OpenClaw #AI工具 #Windows教程`
  },
  {
    title: '我看了 15 条 OpenClaw 内容，发现大家最焦虑的根本不是 AI',
    body: `最近在看 OpenClaw 相关内容的时候，我有个很强烈的感觉：\n\n大家讨论得最多的，不是 Agent 理论，不是模型能力，也不是未来有多厉害，而是很现实的一件事：到底怎么装。\n\n你看最近热门内容的关键词，几乎都绕不开这些词：\n- 安装教程\n- Windows 部署\n- 一键配置\n- 保姆级教程\n- 报错修复\n- 整合包\n\n这其实特别真实。\n\n因为大部分人面对一个新工具时，第一层筛选不是“它强不强”，而是：我今天能不能把它跑起来。\n\n跑不起来，后面所有想象都没意义。装不上，Agent 再强也和你没关系。\n\n所以我现在越来越觉得，AI 工具真正的竞争力，不只是效果有多好，而是这三件事：\n1. 安装成本够不够低\n2. 出错以后有没有人能帮你兜底\n3. 第一次跑起来以后能不能马上看到价值\n\nOpenClaw 最近内容变多，恰恰说明它正在经历这个阶段：从“少数人研究”，进入到“越来越多人想真的上手”。\n\n而一旦一个工具开始出现大量小白教程、Windows 教程、插件教程、配置教程，就说明它已经不只是技术圈自嗨了，而是开始往更大众的使用层面扩散。\n\n如果你也在看 OpenClaw，我的建议不是先去追最复杂的玩法，而是先解决一个问题：先让它在你的电脑里真正跑起来。\n\n#OpenClaw #AI教程 #本地AI #Windows安装 #AI助手 #数字效率`,
    desc: `看了最近不少 OpenClaw 相关内容后，我最大的感受是：大家最焦虑的根本不是 AI 本身，而是“能不能装上、能不能跑起来”。这篇把我观察到的核心点整理了一下。#OpenClaw #AI教程 #Windows安装`
  },
  {
    title: '想入门 OpenClaw，先别急着折腾高级玩法',
    body: `最近看到很多人在聊 OpenClaw，也看到越来越多安装教程和部署教程出来。如果你是刚准备入门，我其实不建议你一开始就冲最复杂的玩法。\n\n先把这 4 件事搞明白，效率会高很多。\n\n1）先确认你的目标\n你装 OpenClaw 是为了什么？\n- 想做个人 AI 助手\n- 想接微信/飞书/QQ\n- 想做自动化工作流\n- 想在本地折腾 Agent\n\n目标不同，安装和配置路径也不一样。很多人折腾半天，其实是因为一开始就没想清楚自己要干嘛。\n\n2）优先找 Windows 友好的教程\n如果你本来就在 Windows 环境，不要一上来就照搬一堆 Linux 或 macOS 的步骤。最近已经有不少专门面向 Windows 的 OpenClaw 教程了，这类内容更值得优先看。\n\n3）先跑通，再优化\n第一次安装最重要的不是“最优解”，而是“先成功”。先把环境跑起来，哪怕是最基础版本都行。因为只要你第一次成功了，后面换模型、接插件、做自动化、做消息接入都会顺很多。\n\n4）别低估报错处理的时间\n很多人以为安装 OpenClaw 最大的时间成本在“安装”，其实更大的时间成本在：缺依赖、版本不对、插件冲突、浏览器桥接问题、权限和登录状态问题。\n\n所以新手最好别一口气同时折腾太多模块。先一个一个通，不然很容易被错误信息淹没。\n\n我自己的判断是：OpenClaw 接下来会继续火，但真正能留住人的，不是谁讲得最玄，而是谁能把“安装到跑通”这条路讲得最清楚。\n\n#OpenClaw教程 #AI工具推荐 #Windows部署 #AI自动化 #新手入门 #效率系统`,
    desc: `如果你刚准备入门 OpenClaw，我真不建议一上来就折腾最复杂的玩法。先把目标、安装路径、排错思路理清楚，效率会高很多。这篇就是写给新手看的。#OpenClaw教程 #Windows部署 #新手入门`
  }
];

async function main(){
  const state = loadState();
  const article = articles[state.idx % articles.length];
  state.idx += 1;
  saveState(state);

  const cdp = new CDP('ws://127.0.0.1:18793/devtools/page/1');
  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    await cdp.send('Page.navigate', { url: 'https://creator.xiaohongshu.com/publish/publish?from=menu&target=article' });
    await sleep(7000);

    const clickText = async (txt) => cdp.eval(`(() => { const items=[...document.querySelectorAll('button,div,span,a')].filter(el=>el.offsetParent!==null); const btn=items.find(el=>(el.innerText||'').trim()===${JSON.stringify(txt)}); if(btn){btn.click(); return true;} return false; })()`);
    await clickText('发布笔记'); await sleep(2000);
    await clickText('写长文'); await sleep(3000);
    await clickText('新的创作'); await sleep(5000);

    await cdp.eval(`(() => {
      const titleText = ${JSON.stringify(article.title)};
      const bodyText = ${JSON.stringify(article.body)};
      const titleEl = [...document.querySelectorAll('textarea,input')].find(el => (el.placeholder || '').includes('标题'));
      if (titleEl) {
        titleEl.focus(); titleEl.value = titleText;
        titleEl.dispatchEvent(new Event('input', { bubbles: true }));
        titleEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const editor = document.querySelector('.tiptap.ProseMirror,[contenteditable="true"]');
      if (editor) {
        editor.focus(); editor.innerHTML = '';
        const parts = bodyText.split('\\n\\n');
        for (const p of parts) { const node = document.createElement('p'); node.textContent = p; editor.appendChild(node); }
        editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: bodyText, inputType: 'insertText' }));
        editor.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    })()`);
    await sleep(4000);

    await clickText('一键排版'); await sleep(6000);
    await cdp.eval(`(() => { const all=[...document.querySelectorAll('div,span,button')].filter(el=>el.offsetParent!==null); const labels=all.map((el,idx)=>({idx,text:(el.innerText||'').trim()})).filter(x=>x.text); const idx=labels.findIndex(x=>x.text==='清晰明朗'); if(idx>=0){ const candidate=labels.slice(idx+1).find(x=>x.text&&x.text!=='清晰明朗'); const targetText=candidate?candidate.text:'黑白极简'; const targetEl=all.find(el=>(el.innerText||'').trim()===targetText); if(targetEl) targetEl.click(); } return true; })()`);
    await sleep(2500);
    await clickText('下一步'); await sleep(7000);

    for (let i=0;i<12;i++) { const status = await cdp.eval(`(() => document.body ? document.body.innerText.slice(0,4000) : '')()`); if (!String(status).includes('笔记图片生成中，请稍后')) break; await sleep(5000); }

    await cdp.eval(`(() => {
      const descText = ${JSON.stringify(article.desc)};
      const editors = [...document.querySelectorAll('textarea,input,[contenteditable="true"],div[role="textbox"]')];
      for (const el of editors) {
        const hint = [el.placeholder || '', el.getAttribute('aria-label') || '', el.getAttribute('data-placeholder') || '', el.className || '', el.innerText || ''].join(' ');
        if (/填写标题会有更多赞哦|添加正文|描述|摘要|说点什么|分享/.test(hint) || (el.isContentEditable && (el.innerText || '').length < 30)) {
          el.focus();
          if ('value' in el) {
            if ((el.value || '').length < 10) { el.value = descText; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
          } else if ((el.innerText || '').length < 10) { el.innerText = descText; el.dispatchEvent(new InputEvent('input', { bubbles: true, data: descText })); }
          break;
        }
      }
      return true;
    })()`);
    await sleep(3000);

    await clickText('发布');
    await sleep(7000);
    const after = await cdp.eval(`(() => ({ url: location.href, text: document.body ? document.body.innerText.slice(0,2000) : '' }))()`);
    console.log(JSON.stringify({ ok: true, article: article.title, after }, null, 2));
  } finally {
    cdp.close();
  }
}

main().catch(err => { console.error('FAILED:', err?.message || err); process.exit(1); });
