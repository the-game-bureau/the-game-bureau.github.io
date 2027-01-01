// Builds the test game with separate Result, Detail and Number decks into parlay-cards/pdf/three-deck/ (not committed, like the other card files).
//   parlay-cards.pdf     14 pages, Letter, flip on long edge: each deck on two sheets with its backs, then the rules and the score card on one sheet
//   backs/*.png          the three backs for MakePlayingCards, 2.74 x 3.74 inches at 600 per inch. The fronts are the same as the
//                        other game's (tools/build-mpc.js): 01 to 18 get the Result back, 19 to 36 Detail, 37 to 54 Number
// Run: node parlay-cards/three-deck/build.js   (needs playwright)
const path = require('path'), fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'pdf', 'three-deck'), PAGES = 14;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'backs'), { recursive: true });
  const browser = await chromium.launch();
  const ready = page => page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));

  // The score card is the other game's, without its QR code and version number: those belong to the other game's rules.
  const other = await browser.newPage();
  await other.goto(pathToFileURL(path.join(ROOT, 'print.html')).href + '?what=score', { waitUntil: 'networkidle' });
  const score = await other.evaluate(() => {
    const field = document.querySelector('.field'), texts = [...field.querySelectorAll('text')];
    const gone = [field.querySelector('image[href*="qr"]'), ...texts.filter(t => t.getAttribute('text-anchor') === 'end' && /^(RULE BOOK \+|SCORE CARD|VERSION .*)$/.test(t.textContent))];
    if (gone.length !== 4 || !gone[0]) throw new Error('The score card changed: check what to take off it');
    gone.forEach(e => e.remove());
    return field.parentElement.outerHTML;
  });

  const page = await browser.newPage({ viewport: { width: 816, height: 1056 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, 'cards.html')).href, { waitUntil: 'networkidle' });
  if (errors.length) throw new Error(errors.join(' / '));
  await page.evaluate(html => document.body.insertAdjacentHTML('beforeend', html), score);
  await ready(page);
  // Stop if any words no longer fit their card or the rules page.
  const over = await page.evaluate(() => [...document.querySelectorAll('.face,.top,.kind,.rules')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.className));
  if (over.length) throw new Error(`doesn't fit: ${over.join(' / ')}`);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  if (pages !== PAGES) throw new Error(`${pages} pages, expected ${PAGES}`);
  fs.writeFileSync(path.join(OUT, 'parlay-cards.pdf'), pdf);

  // One inch is 300 page pixels, doubled by deviceScaleFactor, with a 0.12 inch bleed around the card.
  const cards = await browser.newPage({ viewport: { width: 822, height: 1122 }, deviceScaleFactor: 2 });
  await cards.goto(pathToFileURL(path.join(__dirname, 'cards.html')).href, { waitUntil: 'networkidle' });
  for (const kind of ['RESULT', 'DETAIL', 'NUMBER']) {
    await cards.evaluate(kind => { document.body.innerHTML = `<div style="width:822px;height:1122px;padding:36px;box-sizing:border-box"><style>.card{--i:300px!important}</style>${back(kind)}</div>`; }, kind);
    await ready(cards);
    await cards.screenshot({ path: path.join(OUT, 'backs', `${kind.toLowerCase()}-back.png`) });
  }
  await browser.close();
  console.log(`parlay-cards.pdf (${pages} pages) and 3 backs are in`, OUT);
})().catch(e => { console.error(e.message); process.exit(1); });
