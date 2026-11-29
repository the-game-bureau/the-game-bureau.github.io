// Builds a Kindle eBook (EPUB 3, reflowable) for a notebook game. build-pdfs.js calls it.
//
// A notebook is a write-in book, and nobody can write on a Kindle, so the eBook doesn't copy the
// printed pages. It holds what reads well on a screen: the cover, the rules as real text that
// reflows at any size, one game page as a picture so readers see what they'd play on, and a last
// page that says where to get pages to write on (the printed notebook, the free sampler, and
// Mission Control when the game has a play code). Amazon KDP takes this EPUB directly as an eBook
// manuscript. KPF files need Amazon's Kindle Create app, so we don't make those (Kevin, 2026-11-29).
const zlib = require('zlib');
const crypto = require('crypto');

// ---------- a small zip writer (EPUB is a zip with "mimetype" first and stored) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(entries) {
  const parts = [], central = []; let off = 0;
  for (const { name, data, store } of entries) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const body = store ? raw : zlib.deflateRawSync(raw, { level: 9 });
    const method = store ? 0 : 8, crc = crc32(raw), nm = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0x21, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nm.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, nm, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0, 8); cen.writeUInt16LE(method, 10);
    cen.writeUInt16LE(0, 12); cen.writeUInt16LE(0x21, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(nm.length, 28); cen.writeUInt32LE(off, 42);
    central.push(cen, nm);
    off += 30 + nm.length + body.length;
  }
  const cdir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdir.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cdir, end]);
}

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const page = (title, body) => '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">\n<head><meta charset="utf-8"/><title>' + esc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n<body>\n' + body + '\n</body>\n</html>\n';
const CSS = 'body{font-family:serif;line-height:1.45;margin:0 4%}h1,h2,h3{font-family:sans-serif;line-height:1.2;page-break-after:avoid}h1{font-size:1.6em;text-transform:uppercase;margin:.6em 0 .3em}h2{font-size:1.25em;margin:1.2em 0 .4em}h3{font-size:1.05em}p{margin:0 0 .7em}' +
  '.specs{font-family:sans-serif;font-size:.9em;color:#555}.callout{border-left:3px solid #999;padding:.2em 0 .2em .8em;margin:1em 0}.fig{text-align:center;margin:1em 0}.fig img{max-width:100%;height:auto}' +
  '.cover{margin:0;padding:0;text-align:center}.cover img{max-width:100%;max-height:100%;height:auto}.center{text-align:center}.small{font-size:.85em;color:#555}dl dt{font-weight:bold;margin-top:.5em}dl dd{margin:0 0 0 1em}';

// opts: { browser, base, folder, g, site, sheet: {url, selector} | null, playCode }
async function buildEpub(opts) {
  const { browser, base, folder, g } = opts;
  const title = g.title || folder, slug = g.slug || folder.split('/').pop();
  const images = []; // {name, data, type}
  const addImage = (name, data, type) => { images.push({ name, data, type }); return 'images/' + name; };

  async function shot(url, selector, ready, scale) {
    const p = await browser.newPage({ viewport: { width: 1300, height: 1700 }, deviceScaleFactor: scale || 2 });
    await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    if (ready) await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 30000 }).catch(() => {});
    const el = await p.$(selector);
    const buf = el ? await el.screenshot({ type: 'jpeg', quality: 88 }) : null;
    await p.close();
    return buf;
  }

  // Cover: the front, as Amazon's eBook cover and as the book's first page.
  const coverJpg = await shot(base + '/' + folder + '/cover.html?pdf=1&layout=front', '.pk-cover', true, 2.4);
  if (!coverJpg) throw new Error('eBook: the front cover did not draw');
  const cover = addImage('cover.jpg', coverJpg, 'image/jpeg');

  // Rules: the same text as the rules page, as plain XHTML that reflows.
  const rp = await browser.newPage();
  await rp.goto(base + '/' + folder + '/contents.html?pdf=1&bleed=0&only=rules', { waitUntil: 'networkidle', timeout: 60000 });
  await rp.waitForFunction(() => document.body.dataset.ready, null, { timeout: 30000 }).catch(() => {});
  const rules = await rp.evaluate(() => {
    const root = document.querySelector('.flow') || document.querySelector('.page') || document.body;
    const keep = new Set(['H1', 'H2', 'H3', 'H4', 'P', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'A', 'IMG', 'ASIDE', 'DL', 'DT', 'DD', 'BR', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'BLOCKQUOTE', 'FIGURE', 'FIGCAPTION', 'SPAN', 'SUP', 'SUB']);
    const imgs = [];
    const walk = n => {
      if (n.nodeType === 3) return n.textContent.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      if (n.nodeType !== 1) return '';
      const tag = n.tagName, inner = () => [...n.childNodes].map(walk).join('');
      if (getComputedStyle(n).display === 'none') return '';
      if (!keep.has(tag)) return inner(); // DIV, SECTION and the like: keep what's inside
      if (tag === 'SPAN') return inner();
      if (tag === 'BR') return '<br/>';
      if (tag === 'IMG') { imgs.push(n.currentSrc || n.src); return '<span class="fig"><img src="@@IMG' + (imgs.length - 1) + '@@" alt="' + (n.alt || '').replace(/"/g, '&quot;') + '"/></span>'; }
      const t = tag.toLowerCase();
      if (t === 'a') { const h = n.getAttribute('href') || ''; return /^https?:/.test(h) ? '<a href="' + h.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '">' + inner() + '</a>' : inner(); }
      if (t === 'aside') return '<div class="callout">' + inner() + '</div>';
      const cls = n.classList.contains('rule-specs') ? ' class="specs"' : '';
      return '<' + t + cls + '>' + inner() + '</' + t + '>';
    };
    return { html: walk(root), imgs };
  });
  await rp.close();
  let rulesHtml = rules.html;
  for (let i = 0; i < rules.imgs.length; i++) {
    let src = rules.imgs[i], name = null;
    try {
      const r = await fetch(src); if (!r.ok) throw new Error(r.status);
      const type = (r.headers.get('content-type') || '').split(';')[0];
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/svg+xml': 'svg' }[type];
      if (ext) name = addImage('rules-' + (i + 1) + '.' + ext, Buffer.from(await r.arrayBuffer()), type);
    } catch (e) { /* leave the picture out */ }
    rulesHtml = rulesHtml.replace('@@IMG' + i + '@@', name || '').replace('<span class="fig"><img src="" alt=""/></span>', '');
  }
  rulesHtml = rulesHtml.replace(/<span class="fig"><img src=""[^>]*\/><\/span>/g, '');
  // Figures sit inside paragraphs as spans; a lone figure gets its own block.
  rulesHtml = rulesHtml.replace(/<p><span class="fig">(<img [^>]*\/>)<\/span><\/p>/g, '<div class="fig">$1</div>');

  // One game page as a picture.
  let sheet = null;
  if (opts.sheet) {
    const buf = await shot(opts.sheet.url, opts.sheet.selector, true, 1.6).catch(() => null);
    if (buf) sheet = addImage('game-page.jpg', buf, 'image/jpeg');
  }

  const site = opts.site;
  const docs = [];
  docs.push(['cover.xhtml', 'Cover', page(title, '<div class="cover"><img src="' + cover + '" alt="' + esc(title) + ' cover"/></div>'), 'cover']);
  docs.push(['title.xhtml', 'Title page', page(title, '<h1 class="center">' + esc(title) + '</h1>' + (g.subtitle ? '<p class="center"><strong>' + esc(g.subtitle) + '</strong></p>' : '') +
    (g.tagline ? '<p class="center">' + esc(g.tagline) + '</p>' : '') + '<p class="center small">' + esc((g.print && g.print.author) || 'The Game Bureau') + '</p>' +
    '<p class="center small">This eBook has the rules. The game is played with a pencil on printed game pages: see <a href="play.xhtml#play">Get game pages</a> at the end.</p>')]);
  docs.push(['rules.xhtml', 'Rules', page(title + ' rules', rulesHtml)]);
  let play = '<h2 id="play">Get game pages</h2><p>' + esc(title) + ' is a pencil game. You play on paper, so here is where to get pages to write on:</p><ul>' +
    '<li><strong>The printed notebook.</strong> Every game page, bound in one book, from Amazon or ' + esc(site) + '.</li>' +
    '<li><strong>The free sampler.</strong> Print a few pages at home from ' + esc(site) + '.</li>' +
    (opts.playCode ? '<li><strong>Play online.</strong> No one to play with? Visit ' + esc(site) + ' and press PLAY, or go to thegamebureau.com/play and type ' + esc(opts.playCode) + '.</li>' : '') + '</ul>';
  if (sheet) play += '<p>This is what a game page looks like:</p><div class="fig"><img src="' + sheet + '" alt="A ' + esc(title) + ' game page"/></div>';
  docs.push(['play.xhtml', 'Get game pages', page('Get game pages', play)]);

  const nav = page('Contents', '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + docs.slice(1).map(([f, t]) => '<li><a href="' + f + '">' + esc(t) + '</a></li>').join('') + '</ol></nav>' +
    '<nav epub:type="landmarks" hidden=""><ol><li><a epub:type="cover" href="cover.xhtml">Cover</a></li><li><a epub:type="bodymatter" href="rules.xhtml">Rules</a></li></ol></nav>');
  const id = 'urn:uuid:' + (() => { const h = crypto.createHash('sha1').update('thegamebureau:' + slug).digest('hex'); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-5' + h.slice(13, 16) + '-a' + h.slice(17, 20) + '-' + h.slice(20, 32); })();
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const opf = '<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">\n<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n' +
    '<dc:identifier id="bookid">' + id + '</dc:identifier><dc:title>' + esc(title + (g.subtitle ? ': ' + g.subtitle : '')) + '</dc:title><dc:language>en</dc:language>' +
    '<dc:creator>' + esc((g.print && g.print.author) || 'The Game Bureau') + '</dc:creator><dc:publisher>The Game Bureau</dc:publisher>' +
    '<meta property="dcterms:modified">' + modified + '</meta><meta name="cover" content="img-cover"/>\n</metadata>\n<manifest>\n' +
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>\n' +
    docs.map(([f], i) => '<item id="doc' + i + '" href="' + f + '" media-type="application/xhtml+xml"/>').join('\n') + '\n' +
    images.map((im, i) => '<item id="' + (im.name === 'cover.jpg' ? 'img-cover' : 'img' + i) + '" href="images/' + im.name + '" media-type="' + im.type + '"' + (im.name === 'cover.jpg' ? ' properties="cover-image"' : '') + '/>').join('\n') +
    '\n</manifest>\n<spine>\n' + docs.map((_, i) => '<itemref idref="doc' + i + '"/>').join('\n') + '\n</spine>\n</package>\n';
  const epub = zip([
    { name: 'mimetype', data: 'application/epub+zip', store: true },
    { name: 'META-INF/container.xml', data: '<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n' },
    { name: 'OEBPS/content.opf', data: opf },
    { name: 'OEBPS/nav.xhtml', data: nav },
    { name: 'OEBPS/style.css', data: CSS },
    ...docs.map(([f, , html]) => ({ name: 'OEBPS/' + f, data: html })),
    ...images.map(im => ({ name: 'OEBPS/images/' + im.name, data: im.data, store: /jpe?g|png|gif/.test(im.type) })),
  ]);
  // KDP also asks for the eBook cover as its own JPG upload.
  return { epub, cover: coverJpg };
}

module.exports = { buildEpub, zip, crc32 };
