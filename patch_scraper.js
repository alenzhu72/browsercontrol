const fs = require('fs');
const src = fs.readFileSync('scrape_x_ai.js','utf8');
const extra = `

function hasChinese(text) {
  return /[\u4e00-\u9fff]/.test(String(text || ''));
}

async function saveMergedChineseExcel({ posts, comments, outPath }) {
  const ExcelJS = require('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('笔记整理');
  sheet.columns = [
    { header: '序号', key: 'idx', width: 8 },
    { header: '链接', key: 'url', width: 45 },
    { header: '作者', key: 'author', width: 24 },
    { header: '发布时间', key: 'createdAt', width: 24 },
    { header: '帖子内容', key: 'text', width: 90 },
    { header: '评论1', key: 'c1', width: 50 },
    { header: '评论2', key: 'c2', width: 50 },
    { header: '评论3', key: 'c3', width: 50 },
    { header: '评论4', key: 'c4', width: 50 },
    { header: '评论5', key: 'c5', width: 50 },
  ];
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i];
    const cs = comments.filter(x => x.postIndex === i + 1).slice(0,5);
    sheet.addRow({
      idx: i + 1,
      url: p.url,
      author: p.authorName || p.authorHandle,
      createdAt: p.createdAt,
      text: p.text,
      c1: cs[0]?.text || '',
      c2: cs[1]?.text || '',
      c3: cs[2]?.text || '',
      c4: cs[3]?.text || '',
      c5: cs[4]?.text || '',
    });
  }
  sheet.getRow(1).font = { bold: true };
  await workbook.xlsx.writeFile(outPath);
}

(async function patchedMain(){
  const query = process.env.QUERY || 'openclaw';
  const maxPosts = Number(process.env.MAX_POSTS || 100);
  const maxCommentsPerPost = Number(process.env.MAX_COMMENTS_PER_POST || 5);
  const { wsUrl, headers } = await resolveCdpWebSocketUrl();
  const cdp = new CdpClient(wsUrl, headers);
  try {
    await cdp.connect();
    await ensurePageReady(cdp);
    const searchUrl = buildSearchUrl(query);
    await navigateAndWait(cdp, searchUrl, 30000);
    await waitForArticles(cdp, 30000);
    let posts = [];
    for (let round = 0; round < 20 && posts.length < maxPosts; round++) {
      await scrollDown(cdp, 3, 1200);
      const got = await scrapeSearchTweets(cdp, 300);
      const uniq = new Map(posts.map(p => [p.url, p]));
      for (const p of got) {
        if (hasChinese(p.text)) uniq.set(p.url, p);
      }
      posts = [...uniq.values()].filter(p => hasChinese(p.text)).slice(0, maxPosts);
    }
    if (!posts.length) throw new Error('没有抓到中文帖子');
    const comments = [];
    for (let i = 0; i < posts.length; i++) {
      const post = posts[i];
      await navigateAndWait(cdp, post.url, 30000);
      const replies = await scrapeTweetReplies(cdp, post.url, post.statusId, maxCommentsPerPost * 3);
      const chineseReplies = replies.filter(r => hasChinese(r.text)).slice(0, maxCommentsPerPost);
      for (const r of chineseReplies) {
        comments.push({ postIndex: i + 1, postUrl: post.url, commentUrl: r.commentUrl, authorHandle: r.authorHandle, createdAt: r.createdAt, text: r.text });
      }
    }
    const outPath = require('path').join(process.env.USERPROFILE, 'Desktop', '笔记整理.xlsx');
    await saveMergedChineseExcel({ posts, comments, outPath });
    console.log('OK: wrote ' + outPath + ' posts=' + posts.length + ' comments=' + comments.length);
  } finally {
    await cdp.close().catch(() => {});
  }
})().catch(err => { console.error('FAILED:', err?.message || err); process.exitCode = 1; });
`;
const cut = src.indexOf('async function main()');
fs.writeFileSync('scrape_openclaw_cn.js', src.slice(0, cut) + extra, 'utf8');
console.log('patched');
