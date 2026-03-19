const WebSocket = require('ws');
const ws = new WebSocket('ws://127.0.0.1:18793/devtools/page/1');
let id=0; const pending=new Map();
function send(method, params={}){ return new Promise((resolve,reject)=>{ const mid=++id; pending.set(mid,{resolve,reject}); ws.send(JSON.stringify({id:mid,method,params})); }); }
ws.on('message',(buf)=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&pending.has(msg.id)){ const p=pending.get(msg.id); pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); }});
ws.on('open', async ()=>{
 try {
   await send('Runtime.enable'); await send('Page.enable');
   const ret = await send('Runtime.evaluate', {expression:`(() => {
     const anchors = [...document.querySelectorAll('a')].map(a => ({
       href: a.href || '',
       text: (a.innerText || '').trim(),
       cls: a.className || '',
       html: (a.outerHTML || '').slice(0,300)
     })).filter(x => x.text || x.href);
     const interesting = anchors.filter(x => /explore|discovery|search_result|note|item/.test(x.href) || /openclaw|教程|Windows/i.test(x.text));
     return {
       title: document.title,
       url: location.href,
       totalAnchors: anchors.length,
       interesting: interesting.slice(0,80)
     };
   })()`, returnByValue:true});
   console.log(JSON.stringify(ret.result.value, null, 2));
 } catch(e){ console.error('ERR', e.message); process.exitCode=1; }
 finally { ws.close(); }
});
ws.on('error',(e)=>{ console.error('WSERR', e.message); process.exit(1);});
