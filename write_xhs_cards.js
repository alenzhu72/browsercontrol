const path = require('path');
const ExcelJS = require('exceljs');

const rows = [
  { 搜索词:'openclaw教程windows', 标题:'OpenClaw安装教程：5分钟搭建AI自动化环境', 作者:'小红薯6316782F\n4天前', 链接:'https://www.xiaohongshu.com/explore/69b4f4e800000000230168c6' },
  { 搜索词:'openclaw教程windows', 标题:'OpenClaw多Agent部署教程：组建你的AI团队', 作者:'拉斐尔2077\n3天前', 链接:'https://www.xiaohongshu.com/explore/69b63a8d000000001a021948' },
  { 搜索词:'openclaw教程windows', 标题:'AI助手教程', 作者:'秋红薯\n2天前', 链接:'https://www.xiaohongshu.com/explore/69b7be720000000023024115' },
  { 搜索词:'openclaw教程windows', 标题:'Clawdbot：零基础如何在 Windows 上安裝。', 作者:'悟道哥\n01-28', 链接:'https://www.xiaohongshu.com/explore/69799cd200000000210322cd' },
  { 搜索词:'openclaw教程windows', 标题:'openclaw部署成功！', 作者:'小红薯5CCA95C1\n5天前', 链接:'https://www.xiaohongshu.com/explore/69b2fdd5000000000601fcb6' },
  { 搜索词:'openclaw教程windows', 标题:'一分钟帮你一键配置openclaw', 作者:'数字生命卡兹克\n6天前', 链接:'https://www.xiaohongshu.com/explore/69b19d05000000001d010b89' },
  { 搜索词:'openclaw教程windows', 标题:'OpenClaw官方飞书插件安装教程', 作者:'龙虾生死焗\n6天前', 链接:'https://www.xiaohongshu.com/explore/69b154e8000000001b01db1d' },
  { 搜索词:'openclaw教程windows', 标题:'Openclaw+ClaudeCode打造自己的AI助手', 作者:'香蕉Banana\n02-03', 链接:'https://www.xiaohongshu.com/explore/698219b5000000002103fd7f' },
  { 搜索词:'openclaw教程windows', 标题:'‼️OpenClaw v2026.3.2 紧急修复指南！', 作者:'OpenClaw开源社区\n03-07', 链接:'https://www.xiaohongshu.com/explore/69abde2e000000000e03ed9f' },
  { 搜索词:'openclaw教程windows', 标题:'OpenClaw Windows 版本！一键🤙', 作者:'klko\n03-11', 链接:'https://www.xiaohongshu.com/explore/69886454000000001a03287c' },
  { 搜索词:'openclaw教程windows', 标题:'在windows上安装OpenClaw，让你电脑自动帮', 作者:'澜 瑾\n03-07', 链接:'https://www.xiaohongshu.com/explore/69abde13000000001a02dafa' },
  { 搜索词:'openclaw教程windows', 标题:'【全网首发】基于Windows的OpenClaw整合包', 作者:'OpenClaw开源社区\n1天前', 链接:'https://www.xiaohongshu.com/explore/6981dad5000000001a02d661' },
  { 搜索词:'openclaw教程windows', 标题:'🤫别找了！openclaw安装看这个就够', 作者:'AI创意研究室\n3天前', 链接:'https://www.xiaohongshu.com/explore/69b66b57000000001d01f563' },
  { 搜索词:'openclaw教程windows', 标题:'open claw部署详细教程', 作者:'丽姐的AI悄悄话\n03-04', 链接:'https://www.xiaohongshu.com/explore/69a83427000000002202c3c9' },
  { 搜索词:'openclaw教程windows', 标题:'腾讯放大招QQ-BOT+OpenClaw ，尘封QQ复活！', 作者:'OpenClaw开源社区\n1天前', 链接:'https://www.xiaohongshu.com/explore/69b120e700000000280091ad' },
];

(async () => {
  const out = path.join(process.env.USERPROFILE, 'Desktop', '笔记整理_小红书_openclaw教程windows_结果卡片.xlsx');
  const wb = new ExcelJS.Workbook();
  const sh = wb.addWorksheet('结果卡片');
  sh.columns = [
    { header:'序号', key:'idx', width:8 },
    { header:'搜索词', key:'搜索词', width:24 },
    { header:'标题', key:'标题', width:50 },
    { header:'作者', key:'作者', width:24 },
    { header:'链接', key:'链接', width:60 },
  ];
  rows.forEach((r, i) => sh.addRow({ idx: i + 1, ...r }));
  sh.getRow(1).font = { bold: true };
  await wb.xlsx.writeFile(out);
  console.log(JSON.stringify({ ok:true, out, count: rows.length }, null, 2));
})().catch(err => { console.error(err.message); process.exit(1); });
