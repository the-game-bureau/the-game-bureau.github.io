/* Notebook kit: make a whole notebook with an AI (the studio's Notebooks tab). Needs kit.js, gh.js and studio.js.
 *
 * Works like "Add a color palette" in the Colors tab (Kevin, 2026-11-28):
 *   1. describe the game idea,
 *   2. COPY PROMPT: everything an AI needs to know about a notebook (the files, every game.json field,
 *      the rules and page formats, cover styles, colour roles, sampler parts, the Mission Control word)
 *      plus Baker's Dozen as a worked example, read fresh from the site,
 *   3. upload the zip the AI made (or paste its answer, for AIs that can't make files).
 * The zip is checked and cleaned, then kept as a saved, unpublished notebook (studio-drafts branch,
 * the same as SAVE), and the editor opens on it, ready to look over and PUBLISH.
 *
 * Everything in the zip is untrusted: no script in it ever runs. HTML is parsed without running it,
 * cleaned to known tags and safe links, and checked again after cleaning; images must really be
 * JPEG, PNG, WebP or GIF; game.json keeps only the fields the kit knows, with their types checked.
 * Nothing replaces an existing notebook without the person saying so.
 */
(function () {
  'use strict';
  const NB = window.NB, GH = window.GH, ST = window.NBStudio, esc = NB.esc;
  const I = (window.NBImport = {});

  // ---------- limits ----------
  const MAX_ZIP = 40 * 1024 * 1024, MAX_ENTRIES = 80, MAX_TEXT = 600 * 1024, MAX_RULES = 120 * 1024;
  const MAX_IMG = 4 * 1024 * 1024, MAX_IMGS = 12, MAX_IMG_TOTAL = 20 * 1024 * 1024;
  const RESERVED = /^(studio|template|mc|game|parlay|drafts|play|games|shell|assets|images|pdf)$/;
  const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
  const SAMPLER_KEYS = ['front', 'rules', 'scoring', 'game', 'sampler', 'back'];
  const STYLE_NOTES = {
    classic: 'main colour with the title at the top and the cover photo filling the rest',
    photo: 'the cover photo full bleed with the title over it',
    bold: 'a huge title in the main colour, no photo needed',
    notebook: 'looks like a school composition notebook',
    split: 'title on one half, photo on the other',
    framed: 'the photo in a frame on paper colour',
    badge: 'a round badge with the title, good without a photo',
    duotone: 'the photo tinted in the main and accent colours',
  };

  // ---------- the prompt ----------
  // Baker's Dozen as the worked example, read from the site so it is always the live version.
  I.examples = async function () {
    const get = f => fetch('/baker13/' + f + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '');
    const [game, rules, contents, sampler] = await Promise.all(['game.json', 'rules.md', 'contents.html', 'sampler.html'].map(get));
    let g = null; try { g = JSON.parse(game); } catch (e) { /* none */ }
    if (g) { // fields the AI should not copy: they belong to that notebook's own history
      delete g.formerAddresses; delete g.setup;
      g.media = [{ type: 'image', src: 'images/doughnuts.jpg', alt: 'A tower of iced doughnuts' }];
      g.coverStyle = 'classic'; g.pages = { source: 'html' };
      g.missionControl = { word: 'BAKER13', words: ['BAKER', 'BREAD', 'CREAM', 'FLOUR', 'SUGAR', 'DOUGH', 'CRUMB', 'HONEY', 'SPICE', 'SCONE'] };
    }
    // Without its notes, and with no scripts: an imported page can't run one, so the score book rows a
    // script would add are written out, the way the AI has to.
    const strip = t => t.replace(/<!--[\s\S]*?-->\n?/g, '').replace(/\n?<script>[\s\S]*?<\/script>\n?/g, '\n')
      .replace(/(<thead><tr>((?:<th[^>]*>[^<]*<\/th>)+)<\/tr><\/thead>\s*)<tbody id="score-rows"><\/tbody>/g, (m, head, ths) => {
        const cols = (ths.match(/<th/g) || []).length - 1;
        let rows = ''; for (let r = 1; r <= 25; r++) rows += '\n      <tr><th class="r">' + r + '</th>' + '<td></td>'.repeat(cols) + '</tr>';
        return head + '<tbody>' + rows + '\n    </tbody>';
      });
    return { game: g ? JSON.stringify(g, null, 2) : '', rules, contents: strip(contents), sampler: strip(sampler) };
  };

  I.prompt = function (idea, ex) {
    ex = ex || {};
    const styles = ST.COVER_STYLES.map(([k, l]) => '  - "' + k + '" (' + l + '): ' + (STYLE_NOTES[k] || '')).join('\n');
    const fence = (lang, t) => '```' + lang + '\n' + String(t || '').trim() + '\n```';
    return [
      'Please make a complete paper notebook game for The Game Bureau (' + GH.SITE + '), as ONE zip file I can download.',
      '',
      'MY GAME IDEA',
      (idea || '').trim() || '[describe your game here]',
      '',
      'WHAT A NOTEBOOK GAME IS',
      'A printed 8.5 x 11 in notebook played with a pencil. Inside, in order: the rules, then a few fixed "scoring" pages (a score book, a tally of wins, reference tables), then many identical game sheets, one per game. The same files also make the game\'s web page (from game.json), its rules page (from rules.md) and a free sampler PDF. My studio builds all of that from the files you make, so follow the formats below exactly.',
      'If my idea is a classic public-domain pencil game, use its traditional rules. Otherwise design rules that are simple, clear and fun, and play-test them in your head: the scoring must add up and every situation must have an answer.',
      '',
      'THE ZIP',
      'Name it after the web address, for example pitch-count.zip. Put these files in it, at the top level or all inside one folder:',
      '  game.json      required: the game\'s details (fields below)',
      '  rules.md       required: the rules, as an HTML fragment',
      '  contents.html  required: every inside page after the rules',
      '  sampler.html   recommended: the free sampler\'s own page(s), usually one game sheet',
      '  images/        optional: photos or art for the web page and the cover, as .jpg, .png or .webp, at most 4 MB each and 12 in all. Only include images you made or that are free to use.',
      'Leave out cover.html (pick "coverStyle" in game.json instead), index.html, rules.html, any pdf/ folder and any .js or .css file: the studio makes those. No scripts anywhere: the studio removes them, so write every row and number out in full.',
      '',
      'game.json',
      'One JSON object. Use these fields (others are ignored):',
      '  "slug": the web address: 2 to 40 lowercase letters, numbers and dashes, e.g. "pitch-count" for ' + GH.SITE + '/pitch-count/',
      '  "title": the game\'s name, short (1 to 3 words). Required.',
      '  "subtitle": a short line under the title, e.g. "THE HIDE AND SEEK NUMBER GAME". Required.',
      '  "kicker": tiny line above the title, usually "The Game Bureau presents"',
      '  "tagline": one sentence that says what the game is and why it is fun',
      '  "shareText": what a shared link says, e.g. "Let\'s play Baker\'s Dozen!"',
      '  "price": "$9.99" unless the idea says otherwise',
      '  "aboutHeading": "What it is"',
      '  "description": an array of 2 to 4 short paragraphs for the web page. A line starting "- " is a bullet point.',
      '  "specs": an array of [LABEL, value] pairs, labels in capitals, e.g. [["PLAYERS", "2 to 4"], ["TIME", "About 20 minutes"], ["AGES", "8+"], ["YOU ALSO NEED", "A pencil"]]',
      '  "stepsHeading": "How it works", and "steps": exactly 3 objects {"title": one word, "text": one sentence}, e.g. Set up / Play / Win',
      '  "rulesBlurb": one sentence shown above the rules link on the web page',
      '  "rulesName": only if the rules should be called something else, e.g. "How to play"',
      '  "brand": the four colours, each a 6-digit hex code (see COLOURS)',
      '  "coverStyle": one of the cover styles below',
      '  "print": {"sheets": how many game sheets the notebook holds, 40 to 100 (72 is usual)}',
      '  "sampler": which parts the free sampler PDF has, in order (see SAMPLER). Usually ["front", "rules", "scoring", "sampler"].',
      '  "scorePage": false only if the game needs no score page after the rules (then contents.html has none and "sampler" leaves out "scoring").',
      '  "samplerQty": optional, how many copies of a part, e.g. {"sampler": 2}',
      '  "media": the pictures for the web page gallery, in order: [{"type": "image", "src": "images/name.jpg", "alt": "what it shows"}]. The first one is also the cover photo. Use [] if you include no images.',
      '  "pages": {"source": "html"} (the game sheets come from contents.html)',
      '  "missionControl": optional, for playing it later on Mission Control (' + GH.SITE + '/play): {"word": the game word printed on every page, a 5-letter word plus a number tied to the game in capitals, like "BAKER13" for Baker\'s Dozen; "words": 30 more 5-letter capital words on the game\'s theme}',
      '',
      'COLOURS ("brand")',
      '  "color" (main): top bar, headings, buttons and the cover. Dark enough that white or paper-coloured text on it is easy to read.',
      '  "accent": highlights, numbers and the order button. Bright, and stands out against main.',
      '  "paper": the web page background and the cover. Very light, close to white. (Inside pages always print on white.)',
      '  "ink": text and lines. Very dark, easy to read on paper.',
      'Pick colours that fit the game\'s theme.',
      '',
      'COVER STYLES ("coverStyle")',
      styles,
      'The cover fills itself in from the title, subtitle, kicker and the first image in "media". With no images, pick "bold", "badge" or "notebook".',
      '',
      'SAMPLER ("sampler") parts: "front" (the front cover with a SAMPLER stamp), "rules", "scoring" (the fixed pages after the rules in contents.html), "game" (one game sheet from contents.html), "sampler" (the pages in sampler.html), "back" (the back cover).',
      '',
      'rules.md',
      'Despite the name, an HTML fragment (no <html>, <head> or <body>). The same text is the rules page on the website and the first printed pages of the notebook, so write it for someone holding the book and a pencil.',
      'Use only: <h1> once at the top, <h2> for sections, <h3> for sub-sections, <p>, <ol>/<ul> with <li>, <strong>, <em>, <a href="https://...">, <hr>, <table> for small reference tables, <p class="rule-specs"> for the players/time/ages line, and <aside class="callout"><p>...</p></aside> for a highlighted tip. No scripts, no style attributes, no images.',
      'Start with <h1>{{title}} rules</h1>, written exactly like that. Then the players, time and ages line, a short paragraph on what the game is and how to win, then sections such as Setting up, Playing a round, Scoring, Winning, Variants. Short numbered steps in the order players do them.',
      '',
      'contents.html',
      'A whole HTML page laid out by the studio\'s print kit. Copy the <head> of the example exactly (the print.css link and the kit.js and print.js script tags), changing only the <style> block.',
      '  - <body data-page="contents">, then <section data-rules></section> first: the rules flow in there.',
      '  - Each <section class="page"> is exactly one printed page, already padded to the safe area (about 7.5 x 10 in of room). Anything that overflows is cut off, so design to fit one page.',
      '  - After the rules: 1 to 4 fixed scoring pages (score book, wins tally, reference cards).',
      '  - Then the game sheet inside <template data-repeat="{{sheets}}">...</template>: it repeats once per game. Inside it, {{n}} is the game number. With data-per="2", {{i}} and {{i+1}} number two games on one page.',
      '  - {{title}} {{subtitle}} {{tagline}} {{url}} {{price}} {{sheets}} are filled in from game.json anywhere on the page.',
      '  - Sizes in inches (in) or points (pt), never px or vw. Colours: var(--brand) var(--accent) var(--paper) var(--ink), plus var(--on-brand) (text on the main colour) and var(--brand-ink). Fonts: "NB Display" for headings and "NB Text" for everything else. Inline <svg> is fine for drawings. No scripts, web fonts, external links or images from other sites.',
      '  - Leave plenty of writing space: players write in it with a pencil.',
      '',
      'sampler.html',
      'The same <head> and styles as contents.html, then <body data-page="contents"> with the sampler\'s own pages: usually the game sheet once, inside <template data-repeat="1">. No <section data-rules> and no scoring pages here: the sampler adds those itself.',
      '',
      'A REAL EXAMPLE: Baker\'s Dozen (' + GH.SITE + '/baker13/)',
      'Follow its structure and quality, but make everything about my game.',
      '',
      'game.json',
      fence('json', ex.game),
      '',
      'rules.md',
      fence('html', ex.rules),
      '',
      'contents.html',
      fence('html', ex.contents),
      '',
      'sampler.html',
      fence('html', ex.sampler),
      '',
      'WHAT TO SEND BACK',
      'The zip file, ready to download. Before you make it, check that game.json is valid JSON and that every image listed in "media" is in images/.',
      'If you can\'t make files, reply instead with each file in its own code block, each right after a line that says FILE: and its name, like this (images can\'t be sent this way):',
      'FILE: game.json',
      fence('json', '{ "slug": "...", "title": "..." }'),
      'FILE: rules.md',
      fence('html', '<h1>{{title}} rules</h1>\n...'),
      '',
    ].join('\n');
  };

  // ---------- reading the zip or the pasted answer ----------
  let zipLib = null;
  function loadZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    return zipLib || (zipLib = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      s.onload = () => window.JSZip ? ok(window.JSZip) : no(new Error('the zip reader did not load'));
      s.onerror = () => { zipLib = null; no(new Error('could not load the zip reader. Check the connection and try again')); };
      document.head.appendChild(s);
    }));
  }
  // A path inside the zip, tidied: forward slashes, no leading "./" or "/". null when it tries to
  // climb out of the folder or is a file to skip (Mac and Windows extras, hidden files).
  function cleanPath(p) {
    p = String(p).replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');
    const parts = p.split('/').filter(Boolean);
    if (!parts.length || parts.some(x => x === '..' || x === '.')) return null;
    if (parts[0] === '__MACOSX' || parts.some(x => x.startsWith('.')) || /^(thumbs\.db|desktop\.ini)$/i.test(parts[parts.length - 1])) return '';
    return parts.join('/');
  }
  // All files in one top folder (pitch-count/game.json ...): drop that folder.
  function dropTopFolder(paths) {
    const tops = new Set(paths.map(p => p.split('/')[0]));
    if (tops.size === 1 && paths.every(p => p.includes('/')) && !paths.some(p => p === 'game.json')) {
      const top = [...tops][0] + '/';
      return p => p.slice(top.length);
    }
    return p => p;
  }
  const TEXT_FILES = ['game.json', 'rules.md', 'contents.html', 'sampler.html', 'cover.html'];
  const IMG_EXT = /\.(jpe?g|png|webp|gif)$/i;
  // Reads a zip into { texts: {name: text}, images: {path: Uint8Array}, skipped: [names] }.
  I.readZip = async function (file) {
    if (!file) throw new Error('Pick the zip file first.');
    if (file.size > MAX_ZIP) throw new Error('That file is ' + mb(file.size) + '. A notebook zip should be under ' + mb(MAX_ZIP) + '.');
    const JSZip = await loadZip();
    let zip;
    try { zip = await JSZip.loadAsync(file); } catch (e) { throw new Error('That isn\'t a zip file the studio can open. Ask the AI for a .zip download, or paste its answer instead.'); }
    const entries = Object.values(zip.files).filter(f => !f.dir);
    if (entries.length > MAX_ENTRIES) throw new Error('The zip has ' + entries.length + ' files. A notebook needs only a handful, so this isn\'t the right zip.');
    const named = entries.map(f => [cleanPath(f.name), f]);
    const bad = named.find(([p]) => p === null);
    if (bad) throw new Error('The zip has a file outside its folder (' + bad[1].name + '), so it was not opened.');
    const keep = named.filter(([p]) => p);
    const rel = dropTopFolder(keep.map(([p]) => p));
    const out = { texts: {}, images: {}, skipped: [] };
    let total = 0;
    for (const [p0, f] of keep) {
      const p = rel(p0);
      const size = f._data && f._data.uncompressedSize; // read before unpacking, so a zip bomb is refused
      if (TEXT_FILES.includes(p)) {
        if (size > MAX_TEXT) throw new Error(p + ' is ' + mb(size) + ', far bigger than a notebook file. Ask the AI to make it again.');
        const t = await f.async('string');
        if (t.length > MAX_TEXT) throw new Error(p + ' is too big for a notebook file. Ask the AI to make it again.');
        out.texts[p] = t;
      } else if (/^images\/[^/]+$/.test(p) && IMG_EXT.test(p)) {
        if (size > MAX_IMG) { out.skipped.push(p + ' (over ' + mb(MAX_IMG) + ')'); continue; }
        const b = await f.async('uint8array');
        if (b.length > MAX_IMG) { out.skipped.push(p + ' (over ' + mb(MAX_IMG) + ')'); continue; }
        total += b.length;
        if (total > MAX_IMG_TOTAL) throw new Error('The images add up to more than ' + mb(MAX_IMG_TOTAL) + '. Ask the AI for smaller ones.');
        out.images[p] = b;
      } else out.skipped.push(p);
    }
    return out;
  };
  // Reads an AI's answer written as "FILE: name" lines each followed by a code block.
  I.readText = function (raw) {
    raw = String(raw || '').replace(/\r\n?/g, '\n');
    const out = { texts: {}, images: {}, skipped: [] };
    const re = /(?:^|\n)[ \t>*#_`]*FILE:?[ \t*_`]*([^\n`*]+?)[ \t*_`]*\n+[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n[ \t]*\2[ \t]*(?=\n|$)/gi;
    let m;
    while ((m = re.exec(raw))) {
      const p = cleanPath(m[1].trim());
      if (!p) continue;
      const name = p.replace(/^.*\//, '');
      const key = TEXT_FILES.includes(p) ? p : TEXT_FILES.includes(name) ? name : '';
      if (key) out.texts[key] = m[3]; else out.skipped.push(p);
    }
    if (!Object.keys(out.texts).length) {
      // Just game.json on its own, perhaps: a lone JSON object.
      const t = raw.trim(); if (/^\{[\s\S]*\}$/.test(t) || /^```json/i.test(t)) out.texts['game.json'] = t.replace(/^```\w*\n?|\n?```$/g, '');
    }
    return out;
  };

  // ---------- cleaning HTML ----------
  // Tags kept in a page (cover, contents, sampler). Anything else is unwrapped (its text stays),
  // except DROP, which goes with everything inside it.
  const PAGE_TAGS = new Set(('html head body meta title link style script template section article header footer main nav aside div span p ' +
    'h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table caption colgroup col thead tbody tfoot tr th td b i u s em strong small mark sup sub br hr wbr ' +
    'img figure figcaption blockquote q cite code pre abbr time label a ' +
    'svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textpath desc clippath mask pattern ' +
    'lineargradient radialgradient stop marker image filter fegaussianblur feoffset feblend fecolormatrix femerge femergenode feflood ' +
    'fecomposite fedropshadow femorphology feturbulence fedisplacementmap').split(/\s+/));
  // The rules: plain words, lists and tables only.
  const RULE_TAGS = new Set('h1 h2 h3 h4 p ol ul li strong em b i u a hr br aside blockquote table caption thead tbody tfoot tr th td span div small sup sub code dl dt dd section'.split(' '));
  const RULE_ATTRS = new Set(['class', 'id', 'href', 'title', 'colspan', 'rowspan', 'start', 'type', 'target']);
  const DROP = new Set(('script noscript iframe frame frameset object embed applet math form input button select textarea option optgroup datalist ' +
    'base audio video source track canvas portal foreignobject animate set animatemotion animatetransform dialog slot xmp plaintext listing ' +
    'noembed noframes param picture meter progress output keygen menu menuitem').split(' '));
  const URL_ATTRS = /^(href|xlink:href|src|srcset|imagesrcset|action|formaction|poster|background|lowsrc|dynsrc|cite|longdesc|manifest|codebase|archive|profile|usemap|ping|data|srcdoc)$/i;
  const hasScheme = u => /^[a-z][a-z0-9+.-]*:/i.test(u);
  const squash = u => String(u || '').replace(/[\u0000- \u007f-\u009f]/g, '');
  // A picture or other file the page loads: only from beside the page, the kit, or a data: image.
  const okRes = u => { const s = squash(u); if (!s) return false; if (/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(s)) return true; return !hasScheme(s) && !s.startsWith('//') && !/^\/(?!studio\/kit\/)/.test(s); };
  // A link someone clicks: the web, email, or a place on the page.
  const okLink = u => { const s = squash(u); return /^(https?:|mailto:)/i.test(s) || s.startsWith('#') || (!hasScheme(s) && !s.startsWith('//')); };
  function cleanCSS(css, n) {
    const out = String(css)
      .replace(/@import[^;]*;?/gi, '')
      .replace(/expression\s*\(/gi, 'x(')
      .replace(/(-moz-binding|behavior)\s*:/gi, 'x-$1:')
      .replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (m, q, u) => (squash(u).startsWith('#') || okRes(u)) ? m : 'none');
    if (out !== css) n.css++;
    return out;
  }
  const KIT = /^\/studio\/kit\/(kit|print)\.js(\?[^"'<>\s]*)?$/;
  // Cleans one tree in place. n counts what was taken out, for the report.
  function clean(root, rules, n) {
    const tags = rules ? RULE_TAGS : PAGE_TAGS;
    const walk = parent => {
      [...parent.childNodes].forEach(el => {
        if (el.nodeType === 8) { if (rules) el.remove(); return; } // comments: kept in pages, dropped from rules
        if (el.nodeType !== 1) return;
        const t = el.localName.toLowerCase();
        if (t === 'script' && !rules && KIT.test(el.getAttribute('src') || '') && !el.textContent.trim() && el.attributes.length === 1) return;
        if (DROP.has(t) || (t === 'style' && rules) || (t === 'link' && (rules || !/^\/studio\/kit\/print\.css(\?[^"'<>\s]*)?$/.test(el.getAttribute('href') || '') || (el.getAttribute('rel') || '').toLowerCase() !== 'stylesheet')) ||
          (t === 'meta' && !(el.hasAttribute('charset') || /^(viewport|robots|description)$/i.test(el.getAttribute('name') || '')))) {
          n[t === 'script' ? 'script' : 'tag']++; el.remove(); return;
        }
        if (!tags.has(t)) { n.tag++; walk(el); el.replaceWith(...el.childNodes); return; }
        [...el.attributes].forEach(a => {
          const k = a.name.toLowerCase(), v = a.value;
          let ok = true;
          if (/^on/.test(k) || !/^[a-z_:][-a-z0-9_:.]*$/.test(k) || k === 'is') ok = false;
          else if (rules && !RULE_ATTRS.has(k)) ok = false;
          else if (k === 'style') { const c = cleanCSS(v, n); if (c !== v) el.setAttribute(a.name, c); }
          else if (URL_ATTRS.test(k)) {
            if (k === 'href' || k === 'xlink:href') ok = t === 'a' ? okLink(v) : t === 'link' ? true : t === 'image' ? okRes(v) : squash(v).startsWith('#');
            else if (k === 'src') ok = t === 'img' ? okRes(v) : t === 'script';
            else ok = false;
          } else if (t === 'meta' && k === 'http-equiv') ok = false;
          if (!ok) { n.attr++; el.removeAttribute(a.name); }
        });
        if (t === 'style') { const c = cleanCSS(el.textContent, n); if (c !== el.textContent) el.textContent = c; }
        if (t === 'a' && el.getAttribute('target')) el.setAttribute('rel', 'noopener');
        if (t === 'template') walk(el.content);
        walk(el);
      });
    };
    walk(root);
  }
  const counts = () => ({ script: 0, tag: 0, attr: 0, css: 0 });
  const removed = n => n.script + n.tag + n.attr + n.css;
  const parse = html => new DOMParser().parseFromString(html, 'text/html');
  // A whole page: cleaned, with the kit's head tags in place. Cleaned twice: the second pass must
  // find nothing, or the markup changes meaning when written out, and the file is refused.
  function cleanPage(name, html, page, warn) {
    const n = counts();
    const doc = parse(html);
    clean(doc.documentElement, false, n);
    const head = doc.head;
    if (!head.querySelector('meta[charset]')) { const cs = doc.createElement('meta'); cs.setAttribute('charset', 'utf-8'); head.prepend(cs); }
    const need = [['link', 'href', '/studio/kit/print.css'], ['script', 'src', '/studio/kit/kit.js'], ['script', 'src', '/studio/kit/print.js']];
    let after = head.querySelector('title') || head.querySelector('meta[name=robots]') || head.querySelector('meta[charset]');
    need.forEach(([t, k, v]) => {
      let el = [...head.querySelectorAll(t)].find(x => (x.getAttribute(k) || '').split('?')[0] === v);
      if (!el) { el = doc.createElement(t); el.setAttribute(k, v); if (t === 'link') el.setAttribute('rel', 'stylesheet'); }
      if (after) after.after(el); else head.prepend(el);
      after = el;
    });
    // Kit scripts belong in the head; any in the body would run twice.
    doc.body.querySelectorAll('script').forEach(s => { s.remove(); n.script++; });
    doc.body.setAttribute('data-page', page);
    const out = '<!doctype html>\n' + doc.documentElement.outerHTML.replace(/<\/html>$/, '\n</html>') + '\n';
    const n2 = counts(); clean(parse(out).documentElement, false, n2);
    if (removed(n2)) throw new Error(name + ' has markup the studio can\'t make safe. Ask the AI to make it again with plain HTML.');
    if (n.script) warn(name + ': took out ' + n.script + ' script' + (n.script === 1 ? '' : 's') + ' (notebook pages can\'t run code). Check the pages look complete.');
    if (n.tag + n.attr + n.css) warn(name + ': took out ' + (n.tag + n.attr + n.css) + ' thing' + (n.tag + n.attr + n.css === 1 ? '' : 's') + ' a printed page can\'t use (outside links, forms, frames or the like).');
    return { html: out, doc };
  }
  function cleanRules(html, warn) {
    const n = counts();
    const doc = parse('<!doctype html><body>' + html);
    clean(doc.body, true, n);
    const out = doc.body.innerHTML.trim() + '\n';
    const n2 = counts(); clean(parse('<!doctype html><body>' + out).body, true, n2);
    if (removed(n2)) throw new Error('rules.md has markup the studio can\'t make safe. Ask the AI to write the rules again with plain HTML.');
    if (removed(n)) warn('rules.md: took out ' + removed(n) + ' thing' + (removed(n) === 1 ? '' : 's') + ' the rules can\'t use (scripts, styles, pictures or outside content).');
    return { html: out, doc };
  }

  // ---------- game.json ----------
  // Words only: no control characters, and no < or > (every page escapes them anyway).
  const str = (v, max) => v == null ? '' : String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const hex = v => { let s = String(v || '').trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s.slice(1).split('').map(c => c + c).join(''); return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : ''; };
  const KNOWN = ['kit', 'layout', 'slug', 'title', 'subtitle', 'kicker', 'tagline', 'shareText', 'announce', 'price', 'currency', 'order', 'media', 'aboutHeading', 'description', 'specs',
    'stepsHeading', 'steps', 'videoHeading', 'rulesBlurb', 'rulesName', 'brand', 'print', 'sampler', 'samplerQty', 'pages', 'coverStyle', 'coverImage', 'missionControl', 'setup', 'url'];
  function cleanGame(raw, base, warn, err) {
    let o;
    const body = String(raw || '').replace(/^﻿/, '');
    const i = body.indexOf('{'), j = body.lastIndexOf('}');
    try { o = JSON.parse(body.slice(i, j + 1).replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')); } catch (e) { err('game.json isn\'t valid JSON, so the studio can\'t read it (' + e.message + '). Ask the AI to fix game.json.'); return null; }
    if (!o || typeof o !== 'object' || Array.isArray(o)) { err('game.json should be one JSON object { ... }.'); return null; }
    const g = JSON.parse(JSON.stringify(base));
    const extra = Object.keys(o).filter(k => !KNOWN.includes(k));
    if (extra.length) warn('game.json: left out fields the studio doesn\'t use: ' + extra.join(', ') + '.');
    g.kit = 'notebook'; g.layout = 'product'; g.setup = {};
    g.title = str(o.title, 60); g.subtitle = str(o.subtitle, 90);
    if (!g.title) err('game.json needs a "title".');
    if (!g.subtitle) err('game.json needs a "subtitle" (a short line under the title).');
    let slug = str(o.slug, 60).toLowerCase();
    if (!SLUG_RE.test(slug)) { const s2 = ST.slugify(slug || g.title); if (slug) warn('The web address "' + slug + '" isn\'t usable, so it is ' + (s2 || 'blank') + ' instead.'); slug = s2; }
    g.slug = slug;
    [['kicker', 80], ['tagline', 240], ['shareText', 200], ['price', 20], ['currency', 3], ['aboutHeading', 60], ['stepsHeading', 60], ['videoHeading', 60], ['rulesBlurb', 300], ['rulesName', 40]].forEach(([k, max]) => {
      if (o[k] != null) { const v = str(o[k], max); if (v || k === 'kicker') g[k] = v; }
    });
    if (g.currency && !/^[A-Z]{3}$/.test(g.currency)) g.currency = 'USD';
    g.shareText = g.shareText || (g.title + (g.tagline ? ': ' + g.tagline : ''));
    g.announce = '';
    if (o.description != null) {
      const d = Array.isArray(o.description) ? o.description : String(o.description).split(/\n+/);
      g.description = d.map(x => str(x, 900)).filter(Boolean).slice(0, 16);
    }
    if (Array.isArray(o.specs)) g.specs = o.specs.map(x => Array.isArray(x) ? [str(x[0], 40).toUpperCase(), str(x[1], 80)] : x && typeof x === 'object' ? [str(x.label || x.name || x[0], 40).toUpperCase(), str(x.value || x.text || x[1], 80)] : null).filter(x => x && x[0] && x[1]).slice(0, 8);
    if (Array.isArray(o.steps)) {
      g.steps = o.steps.map(x => x && typeof x === 'object' ? { title: str(x.title, 40), text: str(x.text, 240) } : null).filter(x => x && (x.title || x.text)).slice(0, 6);
      if (g.steps.length !== 3) warn('game.json has ' + g.steps.length + ' steps under "How it works". The web page is designed for 3.');
    }
    const b = o.brand && typeof o.brand === 'object' ? o.brand : {};
    const brand = { color: hex(b.color || b.main || b.primary), accent: hex(b.accent), paper: hex(b.paper || b.background), ink: hex(b.ink || b.text) };
    const missing = Object.keys(brand).filter(k => !brand[k]);
    if (missing.length) warn('game.json: no usable ' + missing.map(k => k === 'color' ? 'main' : k).join(', ') + ' colour, so the starter\'s is used. Change it on the Colors tab.');
    g.brand = Object.assign({}, base.brand, ...Object.keys(brand).filter(k => brand[k]).map(k => ({ [k]: brand[k] })));
    g.order = { url: '', label: 'ORDER PRINTED NOTEBOOK', shippingNote: (base.order && base.order.shippingNote) || 'Shipping calculated at checkout.' };
    g.print = Object.assign({}, base.print);
    const sheets = o.print && Math.floor(+o.print.sheets);
    g.print.sheets = sheets >= 1 && sheets <= 300 ? sheets : 72;
    if (o.print && o.print.trim && JSON.stringify(o.print.trim) !== JSON.stringify(base.print.trim)) warn('game.json asked for a ' + [].concat(o.print.trim).join(' x ') + ' in page; notebooks are ' + base.print.trim.join(' x ') + ' in, so that was kept.');
    if (Array.isArray(o.sampler)) {
      const s = [...new Set(o.sampler.map(x => String(x).toLowerCase()))].filter(k => SAMPLER_KEYS.includes(k));
      if (s.length) g.sampler = s;
    }
    if (o.samplerQty && typeof o.samplerQty === 'object') {
      const q = {}; Object.keys(o.samplerQty).forEach(k => { const v = Math.floor(+o.samplerQty[k]); if (SAMPLER_KEYS.includes(k) && !/^(front|back)$/.test(k) && v > 1 && v <= 99) q[k] = v; });
      if (Object.keys(q).length) g.samplerQty = q;
    }
    if (o.pages && o.pages.source && o.pages.source !== 'html') warn('Game pages from a ' + str(o.pages.source, 20) + ' can be picked later on the Game tab. For now they come from contents.html.');
    g.pages = { source: 'html' };
    const mc = o.missionControl;
    if (mc && typeof mc === 'object') {
      const word = str(mc.word, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
      const words = Array.isArray(mc.words) ? [...new Set(mc.words.map(w => str(w, 5).toUpperCase()).filter(w => /^[A-Z]{5}$/.test(w)))].slice(0, 60) : [];
      if (/^[A-Z]{5}\d{1,3}$/.test(word)) g.missionControl = { word, words };
      else if (word) warn('The Mission Control word "' + word + '" isn\'t a 5-letter word and a number (like BAKER13), so it was left out.');
    }
    g._coverStyle = str(o.coverStyle, 20).toLowerCase();
    g._media = Array.isArray(o.media) ? o.media : [];
    g._coverImage = o.coverImage;
    return g;
  }

  // ---------- images ----------
  function imageType(b) {
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
    return '';
  }
  function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  const imgName = p => { const m = p.match(/^images\/(.+?)\.([a-z]+)$/i); const base = ST.slugify(m[1]) || 'image'; return 'images/' + base + '.' + m[2].toLowerCase().replace('jpeg', 'jpg'); };

  // ---------- putting it together ----------
  // raw: what readZip or readText gave. Returns { errors, warnings, nb } where nb is the notebook:
  // { game, rules, cover, contents, sampler, files: {images/x.jpg: dataURL}, coverStyle }.
  I.build = async function (raw) {
    const errors = [], warnings = [], err = m => errors.push(m), warn = m => warnings.push(m);
    const T = raw.texts;
    if (!T['game.json']) err('game.json is missing. It holds the title, colours and web page words.');
    if (!T['rules.md']) err('rules.md is missing. It holds the rules.');
    if (!T['contents.html']) err('contents.html is missing. It holds the notebook\'s pages.');
    if (raw.skipped.length) warn('Left out files a notebook doesn\'t take from a zip: ' + raw.skipped.slice(0, 8).join(', ') + (raw.skipped.length > 8 ? ' and ' + (raw.skipped.length - 8) + ' more' : '') + '.');
    if (errors.length) return { errors, warnings };
    const get = async u => { const r = await fetch(u + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('could not load ' + u); return r.text(); };
    const base = JSON.parse(await get('/' + ST.STARTER + '/game.json'));
    const g = cleanGame(T['game.json'], base, warn, err);
    let rules = '', contents = '', sampler = '', cover = '';
    const tryIt = fn => { try { return fn(); } catch (e) { err(e.message); return null; } };
    // Rules
    if (T['rules.md'].length > MAX_RULES) err('rules.md is too long for rules (' + Math.round(T['rules.md'].length / 1024) + ' KB). Ask for shorter rules.');
    else {
      let src = T['rules.md'];
      if (!NB.isHTML(src)) src = NB.mdSource(src); // Markdown still works, as for older notebooks
      const r = tryIt(() => cleanRules(src, warn));
      if (r) {
        rules = r.html;
        if (!r.doc.body.querySelector('h1')) { rules = '<h1>{{title}} rules</h1>\n\n' + rules; warn('rules.md had no <h1> title, so "{{title}} rules" was added at the top.'); }
        if (r.doc.body.textContent.trim().length < 200) err('rules.md has hardly any rules in it. Ask the AI for the full rules.');
      }
    }
    // Inside pages
    const c = tryIt(() => cleanPage('contents.html', T['contents.html'], 'contents', warn));
    if (c) {
      const d = c.doc, inTpl = [...d.querySelectorAll('template')].reduce((a, t) => a + t.content.querySelectorAll('.page').length, 0);
      if (!d.querySelectorAll('section.page').length && !inTpl) err('contents.html has no pages. Each page is a <section class="page">.');
      if (!d.querySelector('section[data-rules]')) {
        d.body.prepend(d.createElement('section'), '\n\n'); d.body.firstChild.setAttribute('data-rules', '');
        warn('contents.html had no <section data-rules>, so the rules were put before its pages.');
      }
      if (!d.querySelector('template[data-repeat]')) warn('contents.html has no repeated game sheet (<template data-repeat="{{sheets}}">), so every page prints once.');
      contents = '<!doctype html>\n' + d.documentElement.outerHTML.replace(/<\/html>$/, '\n</html>') + '\n';
    }
    // Sampler: its own file, or one game sheet from the inside pages.
    if (T['sampler.html']) {
      const s = tryIt(() => cleanPage('sampler.html', T['sampler.html'], 'contents', warn));
      if (s) { s.doc.querySelectorAll('section[data-rules]').forEach(x => x.remove()); sampler = '<!doctype html>\n' + s.doc.documentElement.outerHTML.replace(/<\/html>$/, '\n</html>') + '\n'; }
    } else if (c) {
      const d = parse(contents), t = d.querySelector('template[data-repeat]');
      [...d.body.childNodes].forEach(x => { if (x !== t) x.remove(); });
      if (t) t.setAttribute('data-repeat', '1');
      const ti = d.querySelector('title'); if (ti) ti.textContent = 'Sampler';
      sampler = '<!doctype html>\n' + d.documentElement.outerHTML.replace(/<\/html>$/, '\n</html>') + '\n';
      if (!t) warn('There was no sampler.html and no game sheet to make one from, so the sampler has only the cover, rules and scoring pages.');
    }
    // Images: only real JPEG, PNG, WebP or GIF files, with tidy names.
    const files = {}, rename = {};
    Object.entries(raw.images).slice(0, MAX_IMGS).forEach(([p, bytes]) => {
      const type = imageType(bytes);
      if (!type) { warn(p + ' isn\'t really a picture, so it was left out.'); return; }
      let n = imgName(p), k = 2; while (files[n]) n = n.replace(/(-\d+)?(\.\w+)$/, '-' + (k++) + '$2');
      files[n] = 'data:' + type + ';base64,' + b64(bytes); rename[p] = n;
    });
    if (Object.keys(raw.images).length > MAX_IMGS) warn('Only the first ' + MAX_IMGS + ' images were kept.');
    if (g) {
      // The gallery: the images game.json lists, in its order, then any others in the zip.
      const media = [];
      g._media.forEach(m => {
        const src = m && typeof m === 'object' ? String(m.src || '') : String(m || '');
        const n = rename[cleanPath(src)] || (files[src] ? src : '');
        if (n && !media.some(x => x.src === n)) media.push({ type: 'image', src: n, alt: str(m && m.alt, 200) });
        else if (src) warn('game.json lists ' + src + ' in "media", but the zip has no such picture.');
      });
      Object.values(rename).forEach(n => { if (!media.some(x => x.src === n)) media.push({ type: 'image', src: n, alt: '' }); });
      g.media = media.length ? media : JSON.parse(JSON.stringify(NB.PLACEHOLDER_MEDIA));
      const ci = g._coverImage != null && (rename[cleanPath(String(g._coverImage))] || String(g._coverImage));
      if (ci && media.some(x => x.src === ci)) g.coverImage = ci;
      // Pictures the pages name by their old file names follow the new names.
      Object.entries(rename).forEach(([from, to]) => { if (from !== to) { [rules, contents, sampler] = [rules, contents, sampler].map(t => t.split(from).join(to)); } });
      // Cover: a style from the studio, filled in from the game's details.
      let style = g._coverStyle;
      if (style && !ST.COVER_STYLES.some(x => x[0] === style)) { warn('There is no "' + style + '" cover style, so it uses Classic. Pick another on the Covers tab.'); style = ''; }
      if (!style) style = media.length ? 'classic' : 'bold';
      if (T['cover.html']) warn('The zip\'s own cover.html was not used: the cover is the ' + ST.COVER_STYLES.find(x => x[0] === style)[1] + ' style. Pick another on the Covers tab.');
      try { cover = await get(ST.COVER_STYLES.find(x => x[0] === style)[2]); } catch (e) { err('Could not load the cover style: ' + e.message); }
      delete g._coverStyle; delete g._media; delete g._coverImage;
      return { errors, warnings, nb: errors.length ? null : { game: g, rules, cover, contents, sampler, files, coverStyle: style } };
    }
    return { errors, warnings };
  };

  // ---------- where it goes ----------
  // What thegamebureau.com/<slug>/ is now: 'free', 'saved' (a saved new notebook), 'notebook' (a
  // published one), or 'taken' (some other part of the site). With the published notebook's game.
  I.place = async function (slug) {
    const [files, drafts] = await Promise.all([GH.listFiles(), GH.listDraftKeys()]);
    const paths = files.map(f => f.path.toLowerCase());
    const used = s => RESERVED.test(s) || paths.some(f => f === s || f.startsWith(s + '/')) || drafts.includes(s);
    const free = s => SLUG_RE.test(s) && !used(s);
    let alt = ''; for (let i = 2; i < 200 && !alt; i++) { const s = (slug.slice(0, 36) + '-' + i); if (free(s)) alt = s; }
    if (!SLUG_RE.test(slug)) return { kind: 'bad', alt };
    if (free(slug)) return { kind: 'free', alt };
    const isNotebook = !RESERVED.test(slug) && paths.includes(slug + '/game.json') && !/^(studio|template)$/.test(slug);
    if (isNotebook) {
      let game = null; try { game = JSON.parse(await GH.readText(slug + '/game.json')); } catch (e) { /* unreadable */ }
      return { kind: 'notebook', alt, game, saved: drafts.includes(slug) };
    }
    if (drafts.includes(slug)) { let d = null; try { d = await GH.readDraft(slug); } catch (e) { /* none */ } return { kind: d && d.isNew ? 'saved' : 'taken', alt, game: d && d.game }; }
    return { kind: 'taken', alt };
  };
  // Keeps the notebook as a saved, unpublished copy at `key`. For a new notebook it is a new
  // notebook started from the blank starter; for a published one, saved changes to it.
  I.store = async function (nb, key, existing) {
    const game = JSON.parse(JSON.stringify(nb.game));
    game.slug = key;
    if (existing) {
      // Its own history stays: former addresses, and its photos when the zip brought none.
      if (existing.formerAddresses) game.formerAddresses = existing.formerAddresses;
      if (!Object.keys(nb.files).length && Array.isArray(existing.media) && existing.media.length) { game.media = existing.media; if (existing.coverImage !== undefined) game.coverImage = existing.coverImage; }
    }
    const data = { v: 1, by: await GH.login(), isNew: !existing, start: existing ? undefined : ST.STARTER, at: Date.now(), imported: true,
      game, rules: nb.rules, cover: nb.cover, contents: nb.contents, sampler: nb.sampler, files: nb.files };
    await GH.writeDrafts([{ key, data }], (existing ? 'Load an AI-made version of ' : 'Make the ') + game.title + (existing ? '' : ' notebook') + ' from an AI zip (saved, not published)');
    return existing ? '/studio/?game=' + encodeURIComponent(key) + '#colors' : '/studio/?new&open=' + encodeURIComponent(key) + '#content';
  };

  // ---------- the box on the Notebooks tab ----------
  let idea = '', result = null;
  I.box = function (host) {
    const box = document.createElement('div');
    box.className = 'ad-help-box ad-ai ad-addpal ad-imp';
    box.innerHTML = '<h3>Make a notebook with an AI</h3>' +
      '<ol><li><label for="ad-imp-idea"><b>Describe your game.</b></label> The more you say (how it plays, who it is for, the theme, the colours), the closer the first try.' +
      '<textarea id="ad-imp-idea" rows="3" placeholder="For example: a pencil golf game for 1 to 4 players. Each hole is a grid you draw your shots on, with water and sand traps. Green and white, like a scorecard.">' + esc(idea) + '</textarea></li>' +
      '<li>Click <button type="button" class="nb-btn" id="ad-imp-copy">COPY PROMPT</button> and paste it into your AI of choice (Claude, ChatGPT and so on). It tells the AI everything about how a notebook is made, with Baker\'s Dozen as the example, and asks for one zip file.<span class="ad-pal-note" id="ad-imp-copied"></span></li>' +
      '<li><label for="ad-imp-file"><b>Upload the zip the AI made.</b></label> The studio checks it, then makes the whole notebook: words, colours, rules, cover, pages, sampler and pictures. Nothing goes live until you PUBLISH it.' +
      '<div class="ad-imp-up"><input type="file" id="ad-imp-file" accept=".zip,application/zip,application/x-zip-compressed"></div>' +
      '<details class="ad-imp-alt"><summary>The AI can\'t make a zip? Paste its answer instead</summary><textarea id="ad-imp-paste" rows="5" spellcheck="false" placeholder="FILE: game.json&#10;```json&#10;{ … }&#10;```&#10;FILE: rules.md&#10;…"></textarea>' +
      '<div class="ad-pal-btns"><button type="button" class="nb-btn" id="ad-imp-read">CHECK THE ANSWER</button></div></details>' +
      '<div id="ad-imp-out" role="status"></div></li></ol>';
    host.appendChild(box);
    const $ = s => box.querySelector(s), out = $('#ad-imp-out');
    $('#ad-imp-idea').oninput = e => { idea = e.target.value; };
    $('#ad-imp-copy').onclick = async () => {
      const note = $('#ad-imp-copied');
      if (!idea.trim()) { note.textContent = ' Describe your game first.'; $('#ad-imp-idea').focus(); return; }
      note.textContent = ' Getting the example…';
      const text = I.prompt(idea, await I.examples());
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
        () => { note.textContent = ' Copied. Paste it into your AI chat.'; },
        () => { note.textContent = ' Your browser blocked copying, so here it is to copy yourself:'; note.insertAdjacentHTML('beforeend', '<textarea class="ad-pal-prompt" rows="6" readonly>' + esc(text) + '</textarea>'); });
    };
    const say = (html, kind) => { out.innerHTML = '<p class="ad-pal-msg' + (kind ? ' ' + kind : '') + '">' + html + '</p>'; };
    const run = async read => {
      if (!GH.token()) { say('Making a notebook saves it to GitHub, so connect first: open <a href="#connect">Connect</a>.', 'bad'); return; }
      say('Checking…');
      try {
        const raw = await read();
        const r = await I.build(raw);
        result = r;
        if (!r.nb) { report(r); return; }
        say('Checking thegamebureau.com/' + esc(r.nb.game.slug) + '/ is free…');
        r.place = await I.place(r.nb.game.slug);
        report(r);
      } catch (e) { say(esc(e.message), 'bad'); }
    };
    $('#ad-imp-file').onchange = e => { const f = e.target.files[0]; if (f) run(() => I.readZip(f)); };
    $('#ad-imp-read').onclick = () => run(async () => { const t = $('#ad-imp-paste').value; if (!t.trim()) throw new Error('Paste the AI\'s answer in the box first.'); return I.readText(t); });

    function report(r) {
      const list = (cls, head, items) => items.length ? '<div class="ad-imp-' + cls + '"><b>' + head + '</b><ul>' + items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '';
      if (!r.nb) {
        out.innerHTML = list('errs', 'The notebook can\'t be made from this yet. Ask the AI to fix these, then upload again:', r.errors) + list('warns', 'Also:', r.warnings);
        return;
      }
      const g = r.nb.game, pl = r.place, imgs = Object.keys(r.nb.files).length;
      const sw = ['color', 'accent', 'paper', 'ink'].map(k => '<span style="background:' + esc(g.brand[k]) + '"></span>').join('');
      const pages = (parse(r.nb.contents).querySelectorAll('section.page').length + [...parse(r.nb.contents).querySelectorAll('template')].reduce((a, t) => a + t.content.querySelectorAll('.page').length, 0));
      let where = '';
      const here = s => 'thegamebureau.com/' + esc(s) + '/';
      if (pl.kind === 'free') where = '<p>It will be at <b>' + here(g.slug) + '</b>.</p><div class="ad-pal-btns"><button type="button" class="nb-btn solid" data-go="new" data-key="' + esc(g.slug) + '">MAKE ' + esc(g.title.toUpperCase()) + '</button></div>';
      else {
        const what = pl.kind === 'notebook' ? 'the published notebook <b>' + esc((pl.game && pl.game.title) || g.slug) + '</b>' : pl.kind === 'saved' ? 'the saved, unpublished notebook <b>' + esc((pl.game && pl.game.title) || g.slug) + '</b>' : 'another part of the site';
        where = '<p class="ad-pal-msg bad">' + (pl.kind === 'bad' ? 'The web address isn\'t usable.' : here(g.slug) + ' is already ' + what + '.') + ' Nothing has been changed.</p>' +
          '<label class="ad-field"><span>Make it as a new notebook at</span><span class="st-url"><b>thegamebureau.com/</b><input id="ad-imp-slug" value="' + esc(pl.alt) + '" autocomplete="off" spellcheck="false"></span></label>' +
          '<div class="ad-pal-btns"><button type="button" class="nb-btn solid" data-go="new">MAKE IT AT THIS ADDRESS</button></div>';
        if (pl.kind === 'notebook' || pl.kind === 'saved') {
          where += '<div class="ad-imp-replace"><p>Or ' + (pl.kind === 'notebook' ? 'load it into <b>' + esc((pl.game && pl.game.title) || g.slug) + '</b> as saved changes. The live notebook doesn\'t change until you PUBLISH, and DISCARD puts it back. Any changes to it saved earlier, or not yet saved in this browser, are replaced.' : 'replace the saved notebook <b>' + esc((pl.game && pl.game.title) || g.slug) + '</b> with this one. Its saved copy is gone for every browser.') + '</p>' +
            '<label class="ad-imp-sure"><input type="checkbox" id="ad-imp-sure"> Yes, replace ' + esc((pl.game && pl.game.title) || g.slug) + '</label>' +
            '<div class="ad-pal-btns"><button type="button" class="nb-btn" data-go="replace" data-key="' + esc(g.slug) + '" disabled>REPLACE ' + esc(((pl.game && pl.game.title) || g.slug).toUpperCase()) + '</button></div></div>';
        }
      }
      out.innerHTML = '<div class="ad-imp-card"><div class="ad-imp-sw">' + sw + '</div><div><h4>' + esc(g.title) + '</h4><p class="ad-help">' + esc(g.subtitle) + '</p>' +
        '<p class="ad-help">' + esc(g.tagline || '') + '</p><p class="ad-help">' + pages + ' page design' + (pages === 1 ? '' : 's') + ', ' + g.print.sheets + ' game sheets, the ' + esc(ST.COVER_STYLES.find(x => x[0] === r.nb.coverStyle)[1]) + ' cover, ' + (imgs ? imgs + ' picture' + (imgs === 1 ? '' : 's') : 'no pictures yet') + (g.missionControl ? ', Mission Control word ' + esc(g.missionControl.word) : '') + '.</p></div></div>' +
        list('warns', 'Good to know:', r.warnings) + where + '<p class="ad-pal-msg" id="ad-imp-msg"></p>';
      const sure = out.querySelector('#ad-imp-sure'), rep = out.querySelector('[data-go=replace]');
      if (sure) sure.onchange = () => { rep.disabled = !sure.checked; };
      out.querySelectorAll('[data-go]').forEach(btn => { btn.onclick = () => go(btn); });
    }
    async function go(btn) {
      const r = result, msg = out.querySelector('#ad-imp-msg');
      const replace = btn.dataset.go === 'replace';
      const key = btn.dataset.key || (out.querySelector('#ad-imp-slug') || {}).value.trim().toLowerCase();
      out.querySelectorAll('[data-go]').forEach(b => { b.disabled = true; });
      const fail = t => { msg.textContent = t; msg.className = 'ad-pal-msg bad'; out.querySelectorAll('[data-go]').forEach(b => { b.disabled = b.dataset.go === 'replace' && !(out.querySelector('#ad-imp-sure') || {}).checked; }); };
      try {
        msg.className = 'ad-pal-msg'; msg.textContent = 'Checking thegamebureau.com/' + key + '/…';
        const pl = await I.place(key); // fresh, in case someone else just used it
        if (replace ? !(pl.kind === 'notebook' || pl.kind === 'saved') : pl.kind !== 'free') return fail(pl.kind === 'bad' ? 'Use 2 to 40 lowercase letters, numbers and dashes.' : 'thegamebureau.com/' + key + '/ is already used. Try ' + (pl.alt || 'another address') + '.');
        // A new notebook not yet saved in this browser would be replaced by this one: ask first.
        if (!(replace && pl.kind === 'notebook')) {
          let d = null; try { d = JSON.parse(localStorage.getItem('nb-draft:/studio/new/') || 'null'); } catch (e) { /* none */ }
          if (d && d.game && (d.game.title || '').trim() && !d.savedKey && !confirm('The new notebook "' + d.game.title + '" in this browser isn\'t saved, and opening this one replaces it. Go ahead?')) return fail('Nothing was changed.');
        }
        msg.textContent = 'Making ' + r.nb.game.title + '…';
        const to = await I.store(r.nb, key, replace && pl.kind === 'notebook' ? (pl.game || {}) : null);
        if (replace && pl.kind === 'notebook') { try { localStorage.removeItem(NB.draftKey('/' + key + '/')); } catch (e) { /* blocked */ } }
        else { try { localStorage.removeItem('nb-draft:/studio/new/'); } catch (e) { /* blocked */ } }
        msg.className = 'ad-pal-msg ok'; msg.textContent = 'Made. Opening it…';
        location.href = to;
      } catch (e) { fail('Not made: ' + e.message); }
    }
  };
  const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
})();
