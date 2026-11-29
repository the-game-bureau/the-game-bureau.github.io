/* TREASURE ISLAND game page (styles in sheet.css, maps from island.js). TISheet.page(opts) returns one
   Letter page: one game of four rounds on that page's own island. Roles swap every round: player 1 (who
   won the coin toss) buries the treasure in rounds 1 and 3 and digs in rounds 2 and 4. Up to ten digs a
   round, each answered HOT (1 pace from the treasure), WARM (2) or COLD (3 or more). The burier scores one
   point per dig the digger needs; treasure not found in ten digs scores 12. Most points after round 4 wins.
   opts: { game: number or text ({{n}} in contents.html), code (the page's Mission Control code, which also
   makes its island), title, url, left (a left-hand page), qr (SVG), inner }.
   Used by the generator here and by the notebook's contents.html and sampler.html. */
(function (root) {
  'use strict';
  var ROUNDS = 4, DIGS = 10, MISS = 12;
  var M = root.TIMap, N = M.N, INK = '#181a18', GREY = '#9a9f9a';
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function pc(n) { return n === 1 ? ' class="p1"' : ''; }

  // Landmark pictures, drawn in a 10 x 10 square (line drawings in black, so they print anywhere).
  var ICON = {
    hill: '<path d="M1.2 8.4 4.4 2.4l2 3.6.9-1.5 2.5 3.9Z" fill="#fff"/><path d="m3.3 4.4 1.1.9 1-.8" fill="none"/>',
    tree: '<path d="M5 8.7c.7-1.8.6-3.4 0-5.2" fill="none"/><path d="M5 3.5C3.6 2.4 2.3 2.9 1.6 4.4M5 3.5c1.4-1.1 2.7-.6 3.4.9M5 3.5C4.6 2 3.6 1.4 2.5 1.6M5 3.5c.4-1.5 1.4-2.1 2.5-1.9M3.2 8.7h3.6" fill="none"/>',
    fort: '<path d="M2 8.6V4.6h6v4Z" fill="#fff"/><path d="M2 4.6 2.6 3.8 3.2 4.6 3.8 3.8 4.4 4.6M5.6 4.6 6.2 3.8 6.8 4.6 7.4 3.8 8 4.6M4.4 8.6V6.9h1.2v1.7M5 4.6V1.3l2.4.8L5 2.9" fill="none"/>',
    cave: '<path d="M1.2 8.6C2 3.4 3.6 2 5 2s3 1.4 3.8 6.6Z" fill="#fff"/><path d="M3.5 8.6C3.8 6 4.3 5.1 5 5.1S6.2 6 6.5 8.6Z" fill="' + INK + '"/>',
    skull: '<path d="M2.4 6.6 7.6 9.2M7.6 6.6 2.4 9.2" fill="none"/><path d="M5 1.3c-1.7 0-2.8 1.2-2.8 2.7 0 .9.4 1.5 1 1.9v1h3.6v-1c.6-.4 1-1 1-1.9C7.8 2.5 6.7 1.3 5 1.3Z" fill="#fff"/><circle cx="4" cy="4" r=".6" fill="' + INK + '"/><circle cx="6" cy="4" r=".6" fill="' + INK + '"/>'
  };
  function icon(type, x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ')' + (s && s !== 1 ? ' scale(' + s + ')' : '') + '" stroke="' + INK + '" stroke-width=".62" stroke-linejoin="round" stroke-linecap="round">' + ICON[type] + '</g>';
  }
  function iconSvg(type, label) {
    return '<svg class="ti-ico" viewBox="0 0 10 10" role="img" aria-label="' + esc(label || M.MARK_NAMES[type]) + '">' + icon(type, 0, 0) + '</svg>';
  }

  // The island as an SVG: sea with little waves, white land squares with a thin grid, a bold coastline,
  // the landmarks, and the letters A to J across the top and the numbers 1 to 10 down the side.
  // A square is 10 units; the labels take the first 6. opts.labels false leaves the labels off.
  var G = 6;
  function map(isl, opts) {
    opts = opts || {};
    var g = opts.labels === false ? 0 : G, W = g + N * 10;
    var waves = '', cells = '', coast = '', marks = '', labels = '';
    for (var i = 0; i < N * N; i++) {
      var c = i % N, r = Math.floor(i / N), x = g + c * 10, y = g + r * 10;
      if (!isl.land[i]) {
        var o = (r % 2) * 3;
        waves += 'M' + (x + 1.5 + o) + ' ' + (y + 5.5) + 'q1.1-1.2 2.2 0t2.2 0';
        continue;
      }
      cells += 'M' + x + ' ' + y + 'h10v10h-10Z';
      // the coast: every edge of a land square that meets the sea or the edge of the map
      var land = function (cc, rr) { return cc >= 0 && rr >= 0 && cc < N && rr < N && isl.land[rr * N + cc]; };
      if (!land(c, r - 1)) coast += 'M' + x + ' ' + y + 'h10';
      if (!land(c, r + 1)) coast += 'M' + x + ' ' + (y + 10) + 'h10';
      if (!land(c - 1, r)) coast += 'M' + x + ' ' + y + 'v10';
      if (!land(c + 1, r)) coast += 'M' + (x + 10) + ' ' + y + 'v10';
      if (isl.marks[i]) marks += icon(isl.marks[i], x, y);
    }
    if (g) for (var k = 0; k < N; k++) {
      labels += '<text x="' + (g + k * 10 + 5) + '" y="4.6">' + M.COLS[k] + '</text>';
      labels += '<text x="' + (g / 2) + '" y="' + (g + k * 10 + 6.6) + '">' + (k + 1) + '</text>';
    }
    return '<svg class="ti-map" viewBox="0 0 ' + W + ' ' + W + '" role="img" aria-label="Map of ' + esc(isl.name) + '">' +
      '<rect x="' + g + '" y="' + g + '" width="' + N * 10 + '" height="' + N * 10 + '" fill="#e6e8e6"/>' +
      '<path d="' + waves + '" fill="none" stroke="' + GREY + '" stroke-width=".55" stroke-linecap="round"/>' +
      '<path d="' + cells + '" fill="#fff" stroke="' + GREY + '" stroke-width=".35"/>' +
      '<path d="' + coast + '" fill="none" stroke="' + INK + '" stroke-width="1.15" stroke-linecap="round"/>' + marks +
      '<rect x="' + g + '" y="' + g + '" width="' + N * 10 + '" height="' + N * 10 + '" fill="none" stroke="' + INK + '" stroke-width=".6"/>' +
      (g ? '<g font-family="Arial,sans-serif" font-weight="700" font-size="4.3" text-anchor="middle" fill="' + INK + '">' + labels + '</g>' : '') + '</svg>';
  }

  function round(r, isl) {
    var b = r % 2 ? 1 : 2, d = 3 - b;
    return '<div class="ti-round ti-r' + r + '"><h3>Round ' + r + '<span class="ti-who">Burier <i' + pc(b) + '>' + b + '</i> Digger <i' + pc(d) + '>' + d + '</i></span></h3>' +
      map(isl) +
      '<div class="ti-res"><span>Found in <u></u> digs</span><span>Burier <i' + pc(b) + '>' + b + '</i> scores <u' + (b === 1 ? ' class="p1"' : '') + '></u></span></div></div>';
  }
  // How the burier answers, with the rings around a treasure, and the landmarks.
  function rings() {
    var s = '', n = 7, h = 3;
    for (var i = 0; i < n * n; i++) {
      var c = i % n, r = Math.floor(i / n), p = Math.max(Math.abs(c - h), Math.abs(r - h)), x = c * 10, y = r * 10;
      s += '<rect x="' + x + '" y="' + y + '" width="10" height="10" fill="' + (p === 0 ? '#fff' : p === 1 ? '#c9ccc9' : p === 2 ? '#e6e8e6' : '#fff') + '" stroke="' + GREY + '" stroke-width=".5"/>';
      if (p === 0) s += '<path d="M2.6 2.6l4.8 4.8M7.4 2.6l-4.8 4.8" transform="translate(' + x + ' ' + y + ')" stroke="' + INK + '" stroke-width="1.3" stroke-linecap="round"/>';
      else if (p < 3) s += '<text x="' + (x + 5) + '" y="' + (y + 7.1) + '">' + (p === 1 ? 'H' : 'W') + '</text>';
      else if ((c + r) % 2 === 0) s += '<path d="M3.2 3.2l3.6 3.6M6.8 3.2l-3.6 3.6" transform="translate(' + x + ' ' + y + ')" stroke="' + GREY + '" stroke-width=".8" stroke-linecap="round"/>';
    }
    return '<svg class="ti-rings" viewBox="0 0 70 70" role="img" aria-label="HOT one pace from the treasure, WARM two, COLD three or more"><g font-family="Arial,sans-serif" font-weight="700" font-size="6" text-anchor="middle" fill="' + INK + '">' + s + '</g></svg>';
  }
  function key() {
    var lm = M.MARKS.map(function (m) { return '<li>' + iconSvg(m) + esc(M.MARK_NAMES[m]) + '</li>'; }).join('');
    return '<div class="ti-key"><h3>How to answer</h3>' +
      '<p>Count the <b>paces</b> from the dig to your treasure: squares across or up and down, whichever is more.</p>' +
      rings() +
      '<dl><dt>HOT</dt><dd>1 pace. Write <b>H</b> in the square.</dd><dt>WARM</dt><dd>2 paces. Write <b>W</b>.</dd><dt>COLD</dt><dd>3 or more. Cross it out.</dd><dt>FOUND</dt><dd>Circle it!</dd></dl>' +
      '<p>The burier scores 1 point per dig, or <b>' + MISS + '</b> if the treasure is not found in ' + DIGS + '.</p>' +
      '<h3>Landmarks</h3><ul>' + lm + '</ul><p class="ti-no">No treasure under a landmark or in the sea.</p></div>';
  }
  function secret(game) {
    var rows = '<li class="g">Game ' + esc(game) + '</li>';
    for (var r = 1; r <= ROUNDS; r++) rows += '<li>Round ' + r + '<div><u></u><u></u></div></li>';
    return '<div class="ti-sec"><i class="ti-scissors" aria-hidden="true"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/></svg></i><span class="ti-fold" aria-hidden="true">FOLD</span><h3>Buried at</h3>' +
      '<p>Cut the dotted top. Write the square you bury the treasure in, like D7, then fold the strip behind the page.</p><ol>' + rows + '</ol></div>';
  }
  function run() {
    var head = '<th class="l">Players</th>', rows = '';
    for (var r = 1; r <= ROUNDS; r++) head += '<th>Round ' + r + '</th>';
    head += '<th>Total</th>';
    [1, 2].forEach(function (p) {
      var cells = '';
      for (var r = 1; r <= ROUNDS; r++) cells += (r % 2 ? 1 : 2) === p ? '<td></td>' : '<td class="x"></td>';
      rows += '<tr' + pc(p) + '><th class="l"><div><i' + pc(p) + '>' + p + '</i><span></span></div></th>' + cells + '<td class="t"></td></tr>';
    });
    return '<table class="ti-run"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function page(o) {
    // A {{title}} placeholder (contents.html) is filled in later by print.js, so it is left as it is.
    var raw = String(o.title || 'TREASURE ISLAND'), tpl = /\{\{/.test(raw), title = tpl ? raw : raw.toUpperCase(), cards = '';
    var code = String(o.code || 'ISLAND8').toUpperCase(), isl = M.island(code);
    for (var r = 1; r <= ROUNDS; r++) cards += round(r, isl);
    var sheet = '<div class="ti-sheet' + (o.left ? ' ti-left' : '') + '">' +
      '<header class="ti-head"><strong>' + esc(title) + (tpl || /TREASURE/.test(title) ? '' : ' TREASURE ISLAND') + ' &middot; GAME ' + esc(o.game) + '</strong>' +
      '<em>Map of ' + esc(isl.name) + '</em>' +
      '<span>Bury the treasure on a land square. Dig, and the burier says HOT, WARM or COLD. Swap roles every round. Most points wins.</span></header>' +
      '<div class="ti-rounds">' + cards + '<div class="ti-side">' + key() + secret(o.game) + '</div></div>' +
      '<div class="ti-end">' + run() + '</div>' +
      '<footer class="ti-foot">' + (o.qr || '') + '<div><p><b>Play this map online.</b> Code <b class="ti-code">' + esc(code) + '</b></p><p>Scan the code, or go to thegamebureau.com/play and type ' + esc(code) + '.</p></div></footer>' +
      '</div>';
    // inner: just the sheet, for a notebook page that pads itself (contents.html, sampler.html)
    return o.inner ? sheet : '<section class="bs-page" aria-label="Treasure Island game ' + esc(o.game) + '">' + sheet + '</section>';
  }

  // The page codes of an edition: a pirate word and a digit (Director.GAMES.TI.words), every page a
  // different one, shuffled from the edition's name so a saved edition always has the same codes.
  function codes(seedText, count, words) {
    var all = [];
    words.forEach(function (w) { for (var d = 1; d <= 9; d++) all.push(w + d); });
    var next = M.rng('codes:' + seedText);
    for (var k = all.length - 1; k > 0; k--) { var j = Math.floor(next() * (k + 1)), t = all[k]; all[k] = all[j]; all[j] = t; }
    if (count > all.length) throw new Error('At most ' + all.length + ' pages: there are only that many codes.');
    return all.slice(0, count);
  }

  // The QR code (an inline SVG) for a web address.
  function qr(text) {
    var q = root.qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
    return '<svg viewBox="0 0 ' + n + ' ' + n + '" role="img" aria-label="QR code for ' + esc(text) + '" shape-rendering="crispEdges"><path d="' + d + '" fill="' + INK + '"/></svg>';
  }

  root.TISheet = { page: page, map: map, icon: iconSvg, codes: codes, qr: qr, ROUNDS: ROUNDS, DIGS: DIGS, MISS: MISS };
})(window);
