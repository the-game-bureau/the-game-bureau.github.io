// Makes the pictures that stand for the game outside the page, from the logo and the cards:
//   images/share-10.jpg         1200 x 630, shown when the link is texted or posted
//   images/apple-touch-icon.png  180 x 180, the iPhone and iPad home screen icon
//   images/admin-touch-icon.png  180 x 180, the same icon with ADMIN under it, for the private admin page (parlay-cards/admin)
//   favicon.ico                  16, 32 and 48 px, from images/tab-icon-overlap.svg
// Run: node parlay-cards/tools/build-images.js   (needs Playwright). Rename a picture when it changes, or phones keep the old one.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const uri = (f, type) => `data:${type};base64,` + fs.readFileSync(path.join(ROOT, f)).toString('base64');

// The home screen icon is nearly square, so its five cards overlap more than in the wide logo.
const card = (x, color) => `<rect x="${x}" y="0" width="250" height="350" rx="24" fill="#fff" stroke="#16181A" stroke-width="9"/><rect x="${x + 21}" y="21" width="208" height="308" rx="9" fill="${color}"/>`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -5 560 360" width="156">${card(0, '#FF6700')}${card(300, '#FF6700')}${card(75, '#FFCD00')}${card(225, '#FFCD00')}${card(150, '#179B46')}</svg>`;

// An .ico file is a small header, a 16-byte entry for each size, and then the PNGs.
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let at = head.length;
  pngs.forEach(([size, png], i) => {
    const e = 6 + 16 * i;
    head[e] = size; head[e + 1] = size; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(at, e + 12); at += png.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p[1])]);
}

(async () => {
  const browser = await chromium.launch();
  const shot = async (width, height, body, omitBackground = false) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<style>@font-face{font-family:Head;src:url(${uri('fonts/SairaCondensed-Bold.ttf', 'font/ttf')})}body{margin:0;width:${width}px;height:${height}px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Head;color:#fff}img,svg{display:block}</style>${body}`);
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ omitBackground });
    await page.close();
    return png;
  };
  const save = (f, data) => { fs.writeFileSync(path.join(ROOT, f), data); console.log(f, Math.round(data.length / 1024) + ' KB'); };
  // The share picture is made on the real page, so it is the hero without the buttons and the small words. It is a JPEG because of the turf photo.
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.addStyleTag({ content: `
    body{width:1200px;height:630px;overflow:hidden}.guide,footer,.btns,.words>:not(.tag){display:none}
    .hero p{font-weight:400}
    .hero{height:630px;align-content:center;gap:44px 20px;padding-top:0;padding-bottom:0}.hero .tag{font-size:60px;line-height:1.12;margin:0}
` });
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].filter(i => i.loading !== 'lazy').map(i => i.decode())]));
  save('images/share-10.jpg', await page.screenshot({ type: 'jpeg', quality: 85 }));
  save('images/apple-touch-icon.png', await shot(180, 180, `<style>body{background:#179B46}</style>${icon}`));
  // ADMIN is in Short Stack: white with one black edge, because it's on green.
  save('images/admin-touch-icon.png', await shot(180, 180, `<style>body{background:#179B46;gap:14px}text{font:400 100px Head;letter-spacing:3px;fill:#fff;stroke:#16181A;stroke-width:15;paint-order:stroke;stroke-linejoin:round}</style>${icon.replace('width="156"', 'width="136"')}<svg viewBox="0 0 250 86" width="128" style="overflow:visible"><text x="126.5" y="79" text-anchor="middle">ADMIN</text></svg>`));
  const sizes = [];
  for (const s of [16, 32, 48]) sizes.push([s, await shot(s, s, `<img src="${uri('images/tab-icon-overlap.svg', 'image/svg+xml')}" width="${s}" height="${s}">`, true)]);
  save('favicon.ico', ico(sizes));
  await browser.close();
})();
