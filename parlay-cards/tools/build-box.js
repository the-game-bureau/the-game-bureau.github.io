// Makes the tuck box files in parlay-cards/pdf/ (not committed) from box.html:
//   box-art.pdf     the flat box, printing only       box-lines.pdf  the same with cut lines (pink) and fold lines (blue)
//   box-at-home.pdf one Letter page to print and fold  box.png        the finished box, front and back
// Run: node parlay-cards/tools/build-box.js   (needs playwright)
const path = require('path'), fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'pdf');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2 });
  for (const [view, name] of [['art', 'box-art.pdf'], ['lines', 'box-lines.pdf'], ['home', 'box-at-home.pdf'], ['3d', 'box.png']]) {
    await page.goto(pathToFileURL(path.join(ROOT, 'box.html')).href + '?view=' + view);
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
    // Stop if anything no longer fits its colored panel.
    const over = await page.evaluate(() => [...document.querySelectorAll('.sheet')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.innerText.slice(0, 30)));
    if (over.length) throw new Error(`${name}: doesn't fit: ${over.join(' / ')}`);
    const file = path.join(OUT, name);
    if (view === '3d') { await page.screenshot({ path: file }); continue; }
    const pdf = await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
    if (pages !== 1) throw new Error(`${name}: ${pages} pages, expected 1`);
    console.log(name, Math.round(pdf.length / 1024) + ' KB');
  }
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
