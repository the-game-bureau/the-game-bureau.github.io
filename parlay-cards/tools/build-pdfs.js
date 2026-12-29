// Builds the Parlay Cards PDFs in parlay-cards/pdf/ from print.html. The PDF is sold, so that folder
// is not committed: upload parlay-cards.pdf to the shop (see shop/README.md).
//   parlay-cards.pdf              the one download: 54 cards, Letter, fronts and backs, then the
//                                 rules and the score sheet on two sides of the last sheet (14 pages, flip on long edge)
//   parlay-cards-fronts-only.pdf  54 cards, Letter, no backs (6 pages, not linked)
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
  ['parlay-cards.pdf', 'what=deck&paper=letter', 14],
  ['parlay-cards-fronts-only.pdf', 'what=fronts&paper=letter', 6],
  ['parlay-cards-a4.pdf', 'what=deck&paper=a4', 12],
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
      ...[...document.querySelectorAll('.face,.bd,.rs')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1),
      // the rules sheet has to stop above its bottom margin, where many printers can't print
      ...[...document.querySelectorAll('.rs')].filter(e => e.lastElementChild.getBoundingClientRect().bottom > e.getBoundingClientRect().bottom - parseFloat(getComputedStyle(e).paddingBottom) + 1),
      ...[...document.querySelectorAll('.big,.row,.top')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.offsetWidth > e.parentElement.clientWidth)]
      .map(e => e.innerText.slice(0, 30)));
    if (over.length) throw new Error(`${name}: text overflows: ${over.join(' / ')}`);
    const pdf = await page.pdf({ path: path.join(ROOT, 'pdf', name), preferCSSPageSize: true, printBackground: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
    if (pages !== want) throw new Error(`${name}: ${pages} pages, expected ${want}`);
    console.log(name, pages, 'pages', Math.round(pdf.length / 1024) + ' KB');
  }
  await browser.close();

  // The site is served with a 4-hour cache. Stamp each script and style link in the web pages with a hash of its file,
  // so a change shows up right away.
  for (const page of ['index.html', 'more-information/index.html']) {
    const file = path.join(ROOT, page);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/"(\.\.?\/)([\w-]+\.(?:js|css))(?:\?v=\w+)?"/g, (_, up, f) =>
      `"${up}${f}?v=${crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 8)}"`));
  }
})().catch(e => { console.error(e.message); process.exit(1); });
