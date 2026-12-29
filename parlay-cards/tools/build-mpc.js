// Makes the files MakePlayingCards needs for one deck and its box, in parlay-cards/pdf/makeplayingcards/ (not committed: the cards are sold).
//   fronts/01-touchdown.png ... 54-any.png and card-back.png: 2.74 x 3.74 inches, which is a 2.5 x 3.5 card plus their 0.12 inch bleed.
//     They ask for at least 822 x 1122 pixels (300 per inch). These are 1644 x 2244 (600 per inch).
//   box.pdf   the art in place on their 19 x 13 inch box sheet, without lines     box-check.png  the same with their lines, only to look at
// Run: node parlay-cards/tools/build-mpc.js   (needs playwright)
const path = require('path'), fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'pdf', 'makeplayingcards');
const BOX = pathToFileURL(path.join(ROOT, 'box.html')).href;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'fronts'), { recursive: true });
  const browser = await chromium.launch();
  const ready = page => page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));

  // One inch is 300 page pixels, doubled by deviceScaleFactor.
  const cards = await browser.newPage({ viewport: { width: 822, height: 1122 }, deviceScaleFactor: 2 });
  await cards.goto(BOX);
  await cards.evaluate(() => {
    document.body.innerHTML = '<div id="sheet"></div>';
    document.head.insertAdjacentHTML('beforeend', '<style>#sheet{width:822px;height:1122px;padding:36px;box-sizing:border-box;background:#fff}#sheet .card{--i:300px}</style>');
  });
  const draw = async (i, file) => {
    await cards.evaluate(i => { document.getElementById('sheet').innerHTML = i < 0 ? ParlayCards.back() : ParlayCards.front(ParlayCards.deck[i]); }, i);
    await ready(cards);
    // Stop if anything has ink within their 0.12 inch safe edge, or if words don't fit.
    const bad = await cards.evaluate(() => {
      const c = document.querySelector('.card').getBoundingClientRect(), edge = 36;
      return [...document.querySelectorAll('.card .face, .card .face *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < c.left + edge || r.right > c.right - edge || r.top < c.top + edge || r.bottom > c.bottom - edge); })
        .map(e => e.getAttribute('class') || e.tagName);
    });
    if (bad.length) throw new Error(`${file}: too close to the edge: ${bad.join(', ')}`);
    await cards.screenshot({ path: path.join(OUT, file) });
  };
  const names = await cards.evaluate(() => ParlayCards.deck.map(({ part, v }) => part === 0 ? 'wildcard' : part === 1 ? ParlayCards.RESULTS[v].name : part === 2 ? Object.values(ParlayCards.HOWS[v]).join('-') : v));
  if (names.length !== 54) throw new Error(`${names.length} cards, expected 54`);
  for (const [i, name] of names.entries()) await draw(i, `fronts/${String(i + 1).padStart(2, '0')}-${name.toLowerCase().replace(/ /g, '-')}.png`);
  await draw(-1, 'card-back.png');

  const box = await browser.newPage({ viewport: { width: 1824, height: 1248 }, deviceScaleFactor: 2 });
  for (const view of ['mpc', 'mpclines']) {
    await box.goto(BOX + '?view=' + view);
    await ready(box);
    const over = await box.evaluate(() => [...document.querySelectorAll('.area')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.innerText.slice(0, 30)));
    if (over.length) throw new Error(`box: doesn't fit: ${over.join(' / ')}`);
    if (view === 'mpc') await box.pdf({ path: path.join(OUT, 'box.pdf'), preferCSSPageSize: true, printBackground: true });
    else await box.screenshot({ path: path.join(OUT, 'box-check.png') });
  }
  await browser.close();
  console.log('54 fronts, card-back.png, box.pdf and box-check.png are in', OUT);
})().catch(e => { console.error(e.message); process.exit(1); });
