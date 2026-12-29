// Draws the turf behind the hero and on the share card: thousands of small blades of grass, dark ones first.
// It is our own drawing, not a photo, and it repeats without a seam.
//   images/turf-1.webp   720 x 720, shown at 360 x 360
// Run: node parlay-cards/tools/build-turf.js   (needs Playwright), then tools/build-images.js. The shop uses the picture by name, so keep the name and raise ?v= in index.html.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const url = await page.evaluate(() => {
    const S = 720, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d');
    let seed = 7;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    g.fillStyle = '#0E5D2A'; g.fillRect(0, 0, S, S);
    const N = 9500;
    for (let i = 0; i < N; i++) {
      const depth = i / N, x = rnd() * S, y = rnd() * S;
      const a = -Math.PI / 2 + (rnd() + rnd() - 1) * 1.5, len = 26 + rnd() * 34, w = 2.2 + rnd() * 2.6, bend = (rnd() - .5) * 22;
      const tx = Math.cos(a) * len, ty = Math.sin(a) * len, nx = -Math.sin(a), ny = Math.cos(a);
      const mx = tx * .55 + nx * bend, my = ty * .55 + ny * bend;
      const hue = 137 + rnd() * 8, light = 14 + depth * 10 + rnd() * 6; // the main green, #179B46, is hsl(141 74% 35%)
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const X = x + ox, Y = y + oy;
        if (X < -70 || X > S + 70 || Y < -70 || Y > S + 70) continue;
        const f = g.createLinearGradient(X, Y, X + tx, Y + ty);
        f.addColorStop(0, `hsl(${hue} 74% ${light * .55}%)`); f.addColorStop(1, `hsl(${hue} 74% ${light}%)`);
        g.fillStyle = f; g.beginPath(); g.moveTo(X - nx * w, Y - ny * w);
        g.quadraticCurveTo(X + mx - nx * w, Y + my - ny * w, X + tx, Y + ty);
        g.quadraticCurveTo(X + mx + nx * w, Y + my + ny * w, X + nx * w, Y + ny * w); g.fill();
      }
    }
    return c.toDataURL('image/webp', .5);
  });
  await browser.close();
  const data = Buffer.from(url.split(',')[1], 'base64');
  fs.writeFileSync(path.join(__dirname, '../images/turf-1.webp'), data);
  console.log('images/turf-1.webp', Math.round(data.length / 1024) + ' KB');
})();
