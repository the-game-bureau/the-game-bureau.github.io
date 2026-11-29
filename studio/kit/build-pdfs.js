// Builds a notebook game's PDFs from its HTML. Usage, from the repo root:
//   node studio/kit/build-pdfs.js studio/starter   (one game: its folder from the repo root)
//   node studio/kit/build-pdfs.js --all                 (every folder with a notebook game.json)
// Needs playwright and pdf-lib (the GitHub workflow installs them).
//
// Writes into <game>/pdf/:
//   <slug>-cover.pdf     front/back cover for the printer: one wraparound spread,
//                        back + spine + front, with bleed. Spine width grows with page count.
//   <slug>-contents.pdf  the inside pages for the printer, rules first, at trim size with no bleed
//                        (Amazon KDP's "No bleed" interior), padded with blank pages to a multiple
//                        of print.padTo. Only the cover has bleed. Keep everything inside at least
//                        .25in from the page edge, KDP's minimum outside margin without bleed.
//   <slug>.pdf           print-at-home copy at trim size: front, rules, contents, back.
//   <slug>-kindle.epub   Kindle eBook (EPUB 3, reflowable): cover, rules, a look at a game page and
//                        where to get pages to write on. See epub.js.
//   <slug>-kindle-cover.jpg  the eBook cover, which KDP takes as its own upload.
//   <slug>-sampler.pdf   free sampler at trim size: the parts game.json "sampler" lists, in that order
//                        (picked in the studio's Sampler tab). See SAMPLER_PARTS below.
// The game pages come from game.json "pages": contents.html's game sheet (the default), a link (a PDF,
// Google file or web page, printed print.sheets times) or a generator's saved edition (each sheet once).
// Everything between the covers (rules, scoring and game pages) prints in black and white; see mono.css.
// Everything renders to a temp folder first; pdf/ is only touched when every check passes.
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const { buildEpub } = require('./epub');
const { chromium } = require('playwright');
const { PDFDocument } = require('pdf-lib');

const ROOT = path.resolve(__dirname, '..', '..'); // the repo root, which is the site root
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/markdown',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.woff': 'font/woff', '.otf': 'font/otf', '.ico': 'image/x-icon' };

// The pages use site-root paths (/studio/kit/...), so serve the repo root over http.
function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

const isNotebook = dir => {
  try { const g = JSON.parse(fs.readFileSync(path.join(ROOT, dir, 'game.json'), 'utf8')); return g.kit === 'notebook'; } catch (e) { return false; }
};

// Folders up to 3 levels deep that hold a notebook game.json.
function findGames(rel = '', depth = 0) {
  const out = [];
  for (const d of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.') || d.name.startsWith('_') || ['node_modules', 'mc', 'backups'].includes(d.name)) continue;
    const r = rel ? rel + '/' + d.name : d.name;
    if (isNotebook(r)) out.push(r);
    else if (depth < 2) out.push(...findGames(r, depth + 1));
  }
  return out;
}

// Where the game pages come from: the same rules as NB.pagesSource in kit.js.
function gameSource(g) {
  const p = (g && g.pages) || {};
  if (p.source === 'link') return { source: 'link', link: String(p.link || '').trim() };
  if (p.source === 'generator') return { source: 'generator', generator: String(p.generator || ''), edition: String(p.edition || '') };
  return { source: 'html' };
}

// Game pages print in black and white (Kevin, 2026-11-29), like the notebook's own inside pages:
// generator and linked web pages get mono.css and class pk-mono too. game.json print.color: true opts out.
const MONO_CSS = fs.readFileSync(path.join(__dirname, 'mono.css'), 'utf8');
let MONO = true; // set per notebook in build()

// A page's print output as a PDF, sized by its own @page rule. Waits for data-ready when the page sets it.
async function renderUrl(browser, url, size, ready) {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('  page error in ' + url + ':', e.message));
  await page.emulateMedia({ media: 'print' });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  if (ready) await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 30000 });
  if (MONO) {
    await page.addStyleTag({ content: MONO_CSS });
    await page.evaluate(() => document.documentElement.classList.add('pk-mono'));
  }
  const err = await page.evaluate(() => document.body.dataset.ready === 'error' && (document.body.dataset.error || 'the page could not draw its sheets'));
  if (err) throw new Error(url + ': ' + err);
  const buf = await page.pdf(size ? { width: size[0] + 'in', height: size[1] + 'in', printBackground: true } : { preferCSSPageSize: true, printBackground: true });
  await page.close();
  return buf;
}

// The game pages behind a link: a PDF, a Google Doc/Sheet/Slides (its PDF export), a Google Drive
// file, or any web page (printed at the notebook's trim size).
async function linkPdf(browser, base, link, W, H) {
  if (!/^(https:\/\/|\/)/.test(link)) throw new Error('Game pages: the link "' + link + '" is not a web address');
  let u = link, m;
  if ((m = u.match(/^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]+)/)) && m[2] !== 'e') u = 'https://docs.google.com/' + m[1] + '/d/' + m[2] + '/export' + (m[1] === 'presentation' ? '/pdf' : '?format=pdf');
  else if ((m = u.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/))) u = 'https://drive.google.com/uc?export=download&id=' + m[1];
  if (u.startsWith('/')) {
    const file = path.join(ROOT, decodeURIComponent(u.split(/[?#]/)[0]));
    if (/\.pdf$/i.test(file) && file.startsWith(ROOT) && fs.existsSync(file)) return fs.readFileSync(file);
    return renderUrl(browser, base + u, [W, H]);
  }
  const r = await fetch(u, { redirect: 'follow' }).catch(e => { throw new Error('Game pages: could not reach ' + link + ' (' + ((e.cause && e.cause.code) || e.message) + ')'); });
  if (!r.ok) throw new Error('Game pages: ' + link + ' answered ' + r.status + '. For a Google file, set sharing to Anyone with the link.');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.slice(0, 5).toString() === '%PDF-') return buf;
  return renderUrl(browser, link, [W, H]);
}

// Adds every page of pdf (copies times over) to doc, each on a page of the notebook's size
// (trim + bleed), scaled to fit the trim and centred on it.
async function place(doc, pdf, W, H, bleed, copies) {
  const src = await PDFDocument.load(pdf);
  const pages = await doc.embedPdf(src, src.getPageIndices());
  if (!pages.length) throw new Error('Game pages: the source has no pages');
  const PW = (W + 2 * bleed) * 72, PH = (H + 2 * bleed) * 72;
  for (let c = 0; c < copies; c++) for (const ep of pages) {
    const k = Math.min(W * 72 / ep.width, H * 72 / ep.height);
    const w = ep.width * k, h = ep.height * k;
    doc.addPage([PW, PH]).drawPage(ep, { x: (PW - w) / 2, y: (PH - h) / 2, width: w, height: h });
  }
}

async function build(browser, base, folder) {
  const dir = path.join(ROOT, folder);
  const slug = path.basename(folder);
  const g = JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8'));
  if (g.slug !== slug) throw new Error(folder + '/game.json has slug "' + g.slug + '"; it must match the folder name');
  // Spine width per page is Amazon KDP's figure for the paper: game.json print.paper "white" (the
  // default, black and white ink), "cream", or "color" (premium color). print.spinePerPage still wins.
  const PAPER = { white: 0.002252, cream: 0.0025, color: 0.002347 };
  const P = Object.assign({ trim: [8.5, 11], bleed: 0.125, paper: 'white', padTo: 2 }, g.print || {});
  if (!PAPER[P.paper]) P.paper = 'white';
  if (P.spinePerPage == null) P.spinePerPage = PAPER[P.paper];
  const [W, H] = P.trim;
  MONO = P.color !== true;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-' + slug + '-'));

  async function render(file, query) {
    const page = await browser.newPage();
    page.on('pageerror', e => console.error('  page error in ' + file + ':', e.message));
    await page.emulateMedia({ media: 'print' });
    await page.goto(base + '/' + folder + '/' + file + '?pdf=1&' + query, { waitUntil: 'load' });
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 30000 });
    const err = await page.evaluate(() => document.body.dataset.ready === 'error' && document.body.dataset.error);
    if (err) throw new Error(file + ': ' + err);
    const buf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    await page.close();
    return buf;
  }
  const load = b => PDFDocument.load(b);

  console.log('Building ' + slug + ' (' + W + ' x ' + H + ' in, bleed ' + P.bleed + ' in)');

  // Two-sided game pages (game.json print.duplexGames, the studio's Game tab; Kevin, 2026-11-29, for
  // Baker's Dozen): odd games print on the front of a sheet and even games on its back. So in every
  // PDF Game 1 lands on an odd (right-hand, front) page, with a blank page put in before it if needed.
  const duplex = !!P.duplexGames;
  const before = (await load(await render('contents.html', 'bleed=0&only=rules,scoring'))).getPageCount();
  const lead = duplex && before % 2 ? 1 : 0; // blank page between the rules/scoring pages and Game 1

  // The game pages: contents.html's own game sheet (html), or pages from a link or a generator's
  // saved edition (game.json "pages"). Those are placed on notebook-size pages after the scoring pages.
  const src = gameSource(g);
  let gamePdf = null; // the source's pages as a PDF, at whatever size it made them
  if (src.source === 'link') gamePdf = await linkPdf(browser, base, src.link, W, H);
  if (src.source === 'generator') {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(src.generator) || !fs.existsSync(path.join(ROOT, 'studio/generators', src.generator, 'index.html'))) throw new Error('Game pages: there is no generator "' + src.generator + '"');
    let ed = String(src.edition).replace(/^\/+/, '');
    // After the notebook moved to a new address, an edition saved under its old folder lives in this one.
    const here = folder + '/pages/' + path.basename(ed);
    if (ed && !fs.existsSync(path.join(ROOT, ed)) && /^[\w.-]+\.json$/.test(path.basename(ed)) && fs.existsSync(path.join(ROOT, here))) {
      console.log('  ' + ed + ' is not on the site; using ' + here + ' (the notebook has moved).');
      ed = here;
    }
    // A new notebook can only save an edition once it is published, so until one is picked
    // the notebook prints its own HTML game sheet instead of failing the build.
    if (!ed) console.log('  No saved edition picked yet for the ' + src.generator + ' generator, so the HTML game sheet is used for now.');
    else if (!/^[a-z0-9][a-z0-9/-]*\/pages\/[\w.-]+\.json$/.test(ed) || !fs.existsSync(path.join(ROOT, ed))) throw new Error('Game pages: the saved edition ' + (ed || '(none chosen)') + ' is not on the site');
    if (ed) {
      // The notebook page number Game 1 lands on (after the rules and scoring pages), so a generator
      // can tell left-hand pages from right-hand ones (Baker's Dozen mirrors its fold-back strip).
      const first = before + lead + 1;
      gamePdf = await renderUrl(browser, base + '/studio/generators/' + src.generator + '/?pdf=1&first=' + first + '&edition=' + encodeURIComponent(ed), null, true);
    }
  }
  const copies = src.source === 'link' ? Math.max(1, +P.sheets || 1) : 1;
  // contents.html as a PDF, with the game pages from the source when there is one.
  async function inside(bleed) {
    const own = await render('contents.html', 'bleed=' + bleed + (gamePdf || lead ? '&only=rules,scoring' : ''));
    if (!gamePdf && !lead) return own;
    const doc = await load(own);
    const b = bleed ? P.bleed : 0;
    if (lead) doc.addPage([(W + 2 * b) * 72, (H + 2 * b) * 72]);
    if (gamePdf) await place(doc, gamePdf, W, H, b, copies);
    else { const gs = await load(await render('contents.html', 'bleed=' + bleed + '&only=game')); (await doc.copyPages(gs, gs.getPageIndices())).forEach(pg => doc.addPage(pg)); }
    return doc.save();
  }

  // Contents for the printer, padded with blanks. No bleed (Kevin, 2026-11-29: "make studio work for
  // Amazon"): KDP takes an interior at exactly trim size, or trim plus bleed on three sides only, and
  // nothing inside our notebooks runs to the edge, so trim size is the one that fits every notebook.
  const contentsDoc = await load(await inside(0));
  const pad = Math.max(1, P.padTo | 0);
  const [cw, ch] = [W * 72, H * 72];
  let blanks = 0;
  while (contentsDoc.getPageCount() % pad) { contentsDoc.addPage([cw, ch]); blanks++; }
  const pages = contentsDoc.getPageCount();
  contentsDoc.setTitle(g.title + ' notebook, contents'); contentsDoc.setAuthor(P.author || 'The Game Bureau');
  const contents = await contentsDoc.save();

  // Cover spread, with a spine sized for that page count.
  const spine = P.spine != null ? +P.spine : +(pages * P.spinePerPage).toFixed(3);
  const coverDoc = await load(await render('cover.html', 'layout=spread&spine=' + spine));
  // Chrome rounds page sizes to whole pixels; set the boxes to the exact size.
  const CW = (2 * W + spine + 2 * P.bleed) * 72, CH = (H + 2 * P.bleed) * 72;
  coverDoc.getPages().forEach(pg => { const h = pg.getHeight(); pg.setMediaBox(0, h - CH, CW, CH); pg.setCropBox(0, h - CH, CW, CH); });
  coverDoc.setTitle(g.title + ' notebook, cover'); coverDoc.setAuthor(P.author || 'The Game Bureau');
  const cover = await coverDoc.save();

  // Print-at-home copy: front + inside (no bleed) + back.
  const front = await render('cover.html', 'layout=front');
  const back = await render('cover.html', 'layout=back');
  const inner = await inside(0);
  // The free sampler is the parts game.json "sampler" lists, in that order, picked and ordered in the
  // studio's Sampler tab (Kevin, 2026-11-28). Without a list it is the old fixed sampler:
  // front cover with the SAMPLER stamp, rules, scoring pages, then sampler.html's sample game sheet.
  const SAMPLER_PARTS = {
    front: ['cover.html', 'layout=front&stamp=sampler', '.pk-cover'],
    rules: ['contents.html', 'bleed=0&only=rules', '.flow'],
    scoring: ['contents.html', 'bleed=0&only=scoring', '.page'],
    game: ['contents.html', 'bleed=0&only=game&repeat=1', '.page'], // one game sheet (or the first page of a link or edition)
    sampler: ['sampler.html', 'bleed=0&part=sampler', '.flow, .page'],
    back: ['cover.html', 'layout=back', '.pk-cover'],
  };
  // A notebook without a score page (game.json "scorePage": false) never puts one in the sampler.
  const noScore = g.scorePage === false;
  const picked = (Array.isArray(g.sampler) ? [...new Set(g.sampler)].filter(k => SAMPLER_PARTS[k]) : ['front', 'rules', 'scoring', 'sampler'])
    .filter(k => !(noScore && k === 'scoring'));
  if (!picked.length) throw new Error('The sampler has nothing in it. Pick at least one part in the studio\'s Sampler tab.');
  if (picked.includes('sampler') && !fs.existsSync(path.join(dir, 'sampler.html'))) throw new Error(folder + ' has no sampler.html (the sample game sheet). Open it in the studio and publish to make one, or untick it in the Sampler tab.');
  // How many of each non-cover part (game.json "samplerQty", the Sampler tab's quantity boxes).
  // Game page and sample sheet print that many numbered sheets; rules and scoring repeat whole.
  const qty = k => /^(front|back)$/.test(k) ? 1 : Math.max(1, Math.min(99, Math.floor(+((g.samplerQty || {})[k]) || 1)));
  async function gameSheet(n) {
    if (!gamePdf) return render(SAMPLER_PARTS.game[0], 'bleed=0&only=game&repeat=' + n);
    const s = await load(gamePdf), some = await PDFDocument.create();
    const idx = Array.from({ length: n }, (_, i) => i % s.getPageCount()); // the first n pages, from the start again if fewer
    (await some.copyPages(s, idx)).forEach(pg => some.addPage(pg));
    const doc = await PDFDocument.create();
    await place(doc, await some.save(), W, H, 0, 1);
    return doc.save();
  }
  const samplerParts = [];
  let samplerPages = 0;
  const blank = async () => { const d = await PDFDocument.create(); d.addPage([W * 72, H * 72]); return d.save(); };
  for (const k of picked) {
    const n = qty(k);
    // Two-sided game pages: the first game sheet goes on an odd page (the front of a sheet).
    if (duplex && /^(game|sampler)$/.test(k) && samplerPages % 2) { samplerParts.push(await blank()); samplerPages++; }
    const had = samplerParts.length;
    if (k === 'game') samplerParts.push(await gameSheet(n));
    else if (k === 'sampler') samplerParts.push(await render('sampler.html', 'bleed=0&part=sampler&repeat=' + n));
    else { const buf = await render(...SAMPLER_PARTS[k].slice(0, 2)); for (let i = 0; i < n; i++) samplerParts.push(buf); }
    for (const buf of samplerParts.slice(had)) samplerPages += (await load(buf)).getPageCount();
  }
  async function combine(parts, title) {
    const doc = await PDFDocument.create();
    doc.setTitle(title); doc.setAuthor(P.author || 'The Game Bureau');
    for (const buf of parts) { const src = await load(buf); (await doc.copyPages(src, src.getPageIndices())).forEach(p => doc.addPage(p)); }
    return doc.save();
  }
  // Two-sided game pages: a blank inside of the front cover keeps Game 1 on an odd page here too.
  const full = await combine(duplex ? [front, await blank(), inner, back] : [front, inner, back], g.title + ' notebook');
  const sampler = await combine(samplerParts, g.title + ' free sampler');

  // Checks: page sizes in inches and page counts. A failure stops here and keeps the old PDFs.
  const sizes = async b => (await load(b)).getPages().map(p => [p.getWidth() / 72, p.getHeight() / 72]);
  const expect = async (label, b, w, h, tol = 0.02) => {
    const bad = (await sizes(b)).filter(([pw, ph]) => Math.abs(pw - w) > tol || Math.abs(ph - h) > tol);
    if (bad.length) throw new Error(label + ': ' + bad.length + ' page(s) are not ' + w.toFixed(3) + ' x ' + h.toFixed(3) + ' in (got ' + bad[0].map(n => n.toFixed(3)).join(' x ') + ')');
  };
  await expect('Cover', cover, 2 * W + spine + 2 * P.bleed, H + 2 * P.bleed, 0.001);
  await expect('Contents', contents, W, H);
  await expect('Print-at-home', full, W, H);
  await expect('Sampler', sampler, W, H);
  if ((await load(cover)).getPageCount() !== 1) throw new Error('Cover should be 1 page. Check cover.html for content that spills over.');
  if ((await load(front)).getPageCount() !== 1 || (await load(back)).getPageCount() !== 1) throw new Error('Front and back should be 1 page each. Check cover.html for content that spills over.');
  const fullCount = (await load(full)).getPageCount(), samplerCount = (await load(sampler)).getPageCount();
  if (samplerCount >= fullCount) throw new Error('Sampler (' + samplerCount + ' pages) is not shorter than the full notebook (' + fullCount + ').');

  // Product pictures for the public page, used until real photos are added:
  // the front cover, then the rules and scoring pages (the inside pages of the sampler).
  const shots = [];
  async function shoot(file, query, selector, count, opts = {}) {
    const list = opts.list || shots, dir = opts.dir || tmp, prefix = opts.prefix || 'preview-';
    const page = await browser.newPage({ viewport: { width: 2200, height: 1300 }, deviceScaleFactor: opts.scale || 1.4 });
    await page.goto(base + '/' + folder + '/' + file + '?pdf=1&' + query, { waitUntil: 'load' });
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 30000 });
    for (const el of (await page.$$(selector)).slice(0, count)) {
      const box = await el.boundingBox();
      if (!box) continue;
      const name = prefix + (list.length + 1) + '.jpg';
      const tall = opts.spread ? box.height : Math.min(box.height, box.width * H / W);
      await page.screenshot({ path: path.join(dir, name), type: 'jpeg', quality: opts.quality || 82, fullPage: true, clip: { x: box.x, y: box.y, width: box.width, height: tall } });
      list.push(name);
    }
    await page.close();
  }
  await shoot('cover.html', 'layout=front', '.pk-cover', 1);
  await shoot('contents.html', 'bleed=0&only=rules', '.flow', 1);
  if (!noScore) await shoot('contents.html', 'bleed=0&only=scoring', '.page', 2);

  // Small pictures of the first pages of each PDF, for the studio's Bundle tab.
  const tdir = path.join(tmp, 'thumbs');
  fs.mkdirSync(tdir);
  const thumbs = {};
  for (const [key, parts] of Object.entries({
    cover: [['cover.html', 'layout=spread&spine=' + spine, '.pk-cover', 1, true]],
    contents: [['contents.html', 'bleed=1', '.flow, .page', 3]],
    print: [['cover.html', 'layout=front', '.pk-cover', 1], ['contents.html', 'bleed=0', '.flow, .page', 2]],
    // The game sheet from a link or an edition is not an HTML page here, so it has no thumbnail.
    sampler: picked.filter(k => !(k === 'game' && gamePdf)).map(k => SAMPLER_PARTS[k].concat(1)),
  })) {
    const list = [];
    for (const [file, query, sel, n, spread] of parts) await shoot(file, query, sel, n, { list, dir: tdir, prefix: key + '-', scale: 0.35, quality: 70, spread });
    thumbs[key] = list.map(f => 'pdf/thumbs/' + f);
  }

  // Kindle eBook (EPUB 3): cover, rules as reflowing text, a game page to look at, and where to get
  // pages to write on. See epub.js.
  const sheetSrc = src.source === 'generator' && src.edition
    ? { url: base + '/studio/generators/' + src.generator + '/?pdf=1&first=' + (before + lead + 1) + '&edition=' + encodeURIComponent(String(src.edition).replace(/^\/+/, '')), selector: '.bs-page' }
    : src.source === 'html' ? { url: base + '/' + folder + '/contents.html?pdf=1&bleed=0&only=game&repeat=1', selector: '.page' } : null;
  const kindle = await buildEpub({ browser, base, folder, g, site: 'thegamebureau.com/' + slug, sheet: sheetSrc, playCode: g.play || '' });

  const out = path.join(dir, 'pdf');
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (/^preview-\d+\.jpg$/.test(f)) fs.unlinkSync(path.join(out, f));
  shots.forEach(f => fs.copyFileSync(path.join(tmp, f), path.join(out, f)));
  fs.rmSync(path.join(out, 'thumbs'), { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'thumbs'));
  for (const f of fs.readdirSync(tdir)) fs.copyFileSync(path.join(tdir, f), path.join(out, 'thumbs', f));
  fs.writeFileSync(path.join(out, slug + '-cover.pdf'), cover);
  fs.writeFileSync(path.join(out, slug + '-contents.pdf'), contents);
  fs.writeFileSync(path.join(out, slug + '.pdf'), full);
  fs.writeFileSync(path.join(out, slug + '-sampler.pdf'), sampler);
  fs.writeFileSync(path.join(out, slug + '-kindle.epub'), kindle.epub);
  fs.writeFileSync(path.join(out, slug + '-kindle-cover.jpg'), kindle.cover);
  // A small record the admin page reads to show what was built.
  fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify({
    built: new Date().toISOString(), trim: [W, H], bleed: P.bleed, interiorBleed: 0, paper: P.paper, spine,
    pages: { contents: pages, blanksAdded: blanks, printAtHome: fullCount, sampler: samplerCount },
    kindle: { epub: slug + '-kindle.epub', cover: slug + '-kindle-cover.jpg' },
    previews: shots.map(f => 'pdf/' + f),
    thumbs,
  }, null, 2) + '\n');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('  contents ' + pages + ' pages (' + blanks + ' blank added), cover ' + (2 * W + spine + 2 * P.bleed).toFixed(3) + ' x ' + (H + 2 * P.bleed).toFixed(3) + ' in, spine ' + spine + ' in');
  console.log('  print-at-home ' + fullCount + ' pages, sampler ' + samplerCount + ' pages -> ' + path.relative(ROOT, out) + '/');
}

(async () => {
  const args = process.argv.slice(2);
  let games = args.includes('--all')
    ? findGames()
    : args.filter(a => !a.startsWith('-')).map(a => a.replace(/^\.?\/+|\/+$/g, ''));
  if (!games.length) { console.error('Usage: node studio/kit/build-pdfs.js <game-folder> [...] | --all'); process.exit(2); }
  for (const s of games) {
    if (!/^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)*$/.test(s) || !isNotebook(s)) { console.error('"' + s + '" is not a notebook game folder (needs game.json with "kit": "notebook")'); process.exit(2); }
  }
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  let failed = 0;
  for (const s of games) {
    try { await build(browser, base, s); } catch (e) { failed++; console.error('FAILED ' + s + ': ' + e.message); }
  }
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
