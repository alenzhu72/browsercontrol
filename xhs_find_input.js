const WebSocket = require('ws');
const ws = new WebSocket('ws://127.0.0.1:18793/devtools/page/1');
let id=0; const pending=new Map();
function send(method, params={}){ return new Promise((resolve,reject)=>{ const mid=++id; pending.set(mid,{resolve,reject}); ws.send(JSON.stringify({id:mid,method,params})); }); }
ws.on('message',(buf)=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&pending.has(msg.id)){ const p=pending.get(msg.id); pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); }});
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
ws.on('open', async ()=>{
 try {
   await send('Runtime.enable'); await send('Page.enable');
   const ret1 = await send('Runtime.evaluate', {expression:`(() => {
     const all = [...document.querySelectorAll('input, textarea')].map(el => ({ph: el.placeholder || '', type: el.type || '', cls: el.className || ''}));
     return all;
   })()`, returnByValue:true});
   console.log('INPUTS', JSON.stringify(ret1.result.value, null, 2));
 } catch(e){ console.error('ERR', e.message); process.exitCode=1; }
 finally { ws.close(); }
});
ws.on('error',(e)=>{ console.error('WSERR', e.message); process.exit(1);});
