// Builds the free Parlay Cards PDFs in parlay-cards/v1/pdf/ from print.html.
//   parlay-cards.pdf              18 cards, Letter, fronts and backs (4 pages, flip on long edge)
//   parlay-cards-fronts-only.pdf  18 cards, Letter, no backs (2 pages)
//   parlay-cards-a4.pdf           18 cards, A4, fronts and backs (4 pages)
//   parlay-cards-score-sheet.pdf  one Letter page
// Run after any change to cards.js, cards.css or print.html:
//   node parlay-cards/v1/tools/build-pdfs.js   (needs playwright)
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const JOBS = [
  ['parlay-cards.pdf', 'what=deck&paper=letter', 4],
  ['parlay-cards-fronts-only.pdf', 'what=fronts&paper=letter', 2],
  ['parlay-cards-a4.pdf', 'what=deck&paper=a4', 4],
  ['parlay-cards-score-sheet.pdf', 'what=score&paper=letter', 1],
];

(async () => {
  fs.mkdirSync(path.join(ROOT, 'pdf'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, query, want] of JOBS) {
    await page.goto(pathToFileURL(path.join(ROOT, 'print.html')).href + '?' + query, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // Stop if any card's text no longer fits its card.
    const over = await page.evaluate(() => [...document.querySelectorAll('.face,.bd,.legs')]
      .filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.innerText.slice(0, 30)));
    if (over.length) throw new Error(`${name}: text overflows: ${over.join(' / ')}`);
    const pdf = await page.pdf({ path: path.join(ROOT, 'pdf', name), preferCSSPageSize: true, printBackground: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
    if (pages !== want) throw new Error(`${name}: ${pages} pages, expected ${want}`);
    console.log(name, pages, 'pages', Math.round(pdf.length / 1024) + ' KB');
  }
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
