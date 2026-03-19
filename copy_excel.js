const ExcelJS = require('exceljs');
const path = require('path');
(async () => {
  const src = path.join('C:\\Users\\AlenZhu\\Documents\\trae_projects\\x-news', 'x_ai_posts_20260318_175459.xlsx');
  const out = path.join(process.env.USERPROFILE, 'Desktop', '笔记整理.xlsx');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(src);
  await wb.xlsx.writeFile(out);
  console.log(out);
})().catch(err => { console.error(err.message); process.exit(1); });
