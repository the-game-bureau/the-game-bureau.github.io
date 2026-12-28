// Makes the pictures that stand for the game outside the page, all from the logo:
//   images/share.png            1200 x 630, shown when the link is texted or posted
//   images/apple-touch-icon.png  180 x 180, the iPhone and iPad home screen icon
//   favicon.ico                  16, 32 and 48 px, from images/tab-icon-overlap.svg
// Run: node parlay-cards/tools/build-images.js   (needs Playwright). Rename a picture when it changes, or phones keep the old one.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const uri = (f, type) => `data:${type};base64,` + fs.readFileSync(path.join(ROOT, f)).toString('base64');
const field = 'repeating-linear-gradient(135deg,#2E6B3A 0 34px,#38784A 34px 68px)';

// The home screen icon is nearly square, so its five cards overlap more than in the wide logo.
const card = (x, color) => `<rect x="${x}" y="0" width="250" height="350" rx="24" fill="#fff" stroke="#16181A" stroke-width="9"/><rect x="${x + 21}" y="21" width="208" height="308" rx="9" fill="${color}"/>`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -5 560 360" width="156">${card(0, '#FF6B1A')}${card(300, '#FF6B1A')}${card(75, '#FFCC00')}${card(225, '#FFCC00')}${card(150, '#2BB24C')}</svg>`;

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
  save('images/share.png', await shot(1200, 630, `<style>body{background:${field}}</style><img src="${uri('images/logo-overlap.svg', 'image/svg+xml')}" width="640"><div style="font-size:136px;line-height:1;letter-spacing:.05em;margin:30px 0 6px">PARLAY CARDS</div><div style="font-size:46px;line-height:1.1;letter-spacing:.02em;color:#FFCC00">A free card game to play while you watch American football.</div>`));
  save('images/apple-touch-icon.png', await shot(180, 180, `<style>body{background:#2E6B3A}</style>${icon}`));
  const sizes = [];
  for (const s of [16, 32, 48]) sizes.push([s, await shot(s, s, `<img src="${uri('images/tab-icon-overlap.svg', 'image/svg+xml')}" width="${s}" height="${s}">`, true)]);
  save('favicon.ico', ico(sizes));
  await browser.close();
})();
