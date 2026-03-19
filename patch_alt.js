const fs = require('fs');
const src = fs.readFileSync('scrape_openclaw_cn.js','utf8');
const patched = src.replace(/const outPath = require\('path'\)\.join\(process\.env\.USERPROFILE, 'Desktop', '笔记整理\.xlsx'\);/, "const outPath = require('path').join(process.env.USERPROFILE, 'Desktop', '笔记整理_openclaw_中文_100条.xlsx');");
fs.writeFileSync('scrape_openclaw_cn_alt.js', patched, 'utf8');
console.log('patched-alt');
