const path = require('path');
const WebSocket = require('ws');
const ExcelJS = require('exceljs');
const OUT = path.join(process.env.USERPROFILE, 'Desktop', '笔记整理.xlsx');
const ws = new WebSocket('ws://127.0.0.1:18793/devtools/page/1');
let id=0; const pending=new Map();
function send(method, params={}){ return new Promise((resolve,reject)=>{ const mid=++id; pending.set(mid,{resolve,reject}); ws.send(JSON.stringify({id:mid,method,params})); }); }
ws.on('message',(buf)=>{ const msg=JSON.parse(buf.toString()); if(msg.id&&pending.has(msg.id)){ const p=pending.get(msg.id); pending.delete(msg.id); if(msg.error) p.reject(new Error(msg.error.message||JSON.stringify(msg.error))); else p.resolve(msg.result||{}); }});
ws.on('open', async ()=>{
 try {
   await send('Runtime.enable'); await send('Page.enable');
   const expr = `(() => {
     const text = document.body ? document.body.innerText : '';
     const lines = text.split(/\\n+/).map(s => s.trim()).filter(Boolean);
     const selected = [];
     const keywords = ['这个猛','不用再给孩子报课外班了','肯定比课外班老师教的好','这个厉害','AI老师'];
     for (const line of lines) {
       for (const kw of keywords) {
         if (line.includes(kw)) { if (!selected.includes(line)) selected.push(line); break; }
       }
       if (selected.length >= 3) break;
     }
     return {
       title: document.title,
       url: location.href,
       author: lines[6] || '',
       content: lines.slice(8,20).join('\\n'),
       comments: selected.slice(0,3)
     };
   })()`;
   const ret = await send('Runtime.evaluate', {expression: expr, returnByValue:true});
   const data = ret.result.value;
   const wb = new ExcelJS.Workbook();
   const sh = wb.addWorksheet('笔记整理');
   sh.columns = [
     {header:'标题', key:'title', width:50},
     {header:'链接', key:'url', width:60},
     {header:'作者', key:'author', width:20},
     {header:'内容', key:'content', width:100},
     {header:'评论1', key:'comment1', width:40},
     {header:'评论2', key:'comment2', width:40},
     {header:'评论3', key:'comment3', width:40},
   ];
   sh.addRow({title:data.title, url:data.url, author:data.author, content:data.content, comment1:data.comments?.[0]||'', comment2:data.comments?.[1]||'', comment3:data.comments?.[2]||''});
   await wb.xlsx.writeFile(OUT);
   console.log(JSON.stringify({ok:true, out:OUT, data}, null, 2));
 } catch(e){ console.error('ERR', e.message); process.exitCode=1; }
 finally { ws.close(); }
});
ws.on('error',(e)=>{ console.error('WSERR', e.message); process.exit(1);});
