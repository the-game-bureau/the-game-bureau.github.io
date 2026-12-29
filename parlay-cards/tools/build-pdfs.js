// Builds the Parlay Cards PDFs in parlay-cards/pdf/ from print.html. The PDF is sold, so that folder
// is not committed: upload parlay-cards.pdf to the shop (see shop/README.md).
//   parlay-cards.pdf              the one download: 54 cards, Letter, fronts and backs, then the
//                                 box (its back stays blank) and the score sheet (15 pages, flip on long edge)
//   parlay-cards-fronts-only.pdf  54 cards, Letter, no backs (6 pages, not linked)
//   ../score-sheet.pdf            only the score sheet, 1 page. This one is public: commit it. The rule book links to it
//   parlay-cards-a4.pdf           54 cards, A4, fronts and backs (12 pages, not linked)
// Run after any change to cards.js, cards.css or print.html:
//   node parlay-cards/tools/build-pdfs.js   (needs playwright)
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const JOBS = [
  ['parlay-cards.pdf', 'what=deck&paper=letter', 15],
  ['parlay-cards-fronts-only.pdf', 'what=fronts&paper=letter', 6],
  ['parlay-cards-a4.pdf', 'what=deck&paper=a4', 12],
  ['../score-sheet.pdf', 'what=score&paper=letter', 1],
];

(async () => {
  fs.mkdirSync(path.join(ROOT, 'pdf'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, query, want] of JOBS) {
    await page.goto(pathToFileURL(path.join(ROOT, 'print.html')).href + '?' + query, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // Stop if any card's text no longer fits its card.
    const over = await page.evaluate(() => [
      ...[...document.querySelectorAll('.face,.bd')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1),
      ...[...document.querySelectorAll('.big,.row,.top')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.offsetWidth > e.parentElement.clientWidth)]
      .map(e => e.innerText.slice(0, 30)));
    if (over.length) throw new Error(`${name}: text overflows: ${over.join(' / ')}`);
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
    if (pages !== want) throw new Error(`${name}: ${pages} pages, expected ${want}`);
    // Always the same date, so the file only changes when the page does.
    fs.writeFileSync(path.join(ROOT, 'pdf', name), Buffer.from(pdf.toString('latin1').replace(/D:\d{14}/g, 'D:20260101000000'), 'latin1'));
    console.log(name, pages, 'pages', Math.round(pdf.length / 1024) + ' KB');
  }
  await browser.close();

  // The site is served with a 4-hour cache. Stamp each script, style and PDF link in index.html with a hash of its file,
  // so a change shows up right away.
  const index = path.join(ROOT, 'index.html');
  fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(/"\.\/([\w-]+\.(?:js|css|pdf))(?:\?v=\w+)?"/g, (_, f) =>
    `"./${f}?v=${crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 8)}"`));
})().catch(e => { console.error(e.message); process.exit(1); });
