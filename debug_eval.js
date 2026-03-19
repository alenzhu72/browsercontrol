const WebSocket = require('ws');
const ws = new WebSocket('ws://127.0.0.1:18793/devtools/page/1');
let id=0; const pending=new Map();
function send(method, params={}){ return new Promise((resolve,reject)=>{ const mid=++id; pending.set(mid,{resolve,reject}); ws.send(JSON.stringify({id:mid,method,params})); }); }
ws.on('message',(buf)=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&pending.has(msg.id)){ const p=pending.get(msg.id); pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); }});
ws.on('open', async ()=>{
 try {
   await send('Runtime.enable'); await send('Page.enable');
   const ret = await send('Runtime.evaluate', {expression:`(() => { const text=document.body?document.body.innerText:''; const lines=text.split(/\n+/).map(s=>s.trim()).filter(Boolean); return { title: document.title, url: location.href, author: lines[6]||'', content: lines.slice(8,20).join('\\n'), comments: lines.filter(x => /这个猛|不用再给孩子报课外班了|肯定比课外班老师教的好|这个厉害|AI老师/.test(x)).slice(0,3) }; })()`, returnByValue:true});
   console.log(JSON.stringify(ret,null,2));
 } catch(e){ console.error('ERR', e.message); }
 finally { ws.close(); }
});
ws.on('error',(e)=>{ console.error('WSERR', e.message); process.exit(1);});
