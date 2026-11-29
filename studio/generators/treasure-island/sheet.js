/* TREASURE ISLAND notebook pages (styles in sheet.css, islands from island.js). A solo pencil-and-die voyage:
   every island page is a different island to cross, from the landing boat to the ship's anchorage, picking up
   gold and ship's biscuit and running into pirates on the way.
   TISheet.page(sheet, opts) returns one Letter page for one sheet of a saved edition:
     { kind: 'hero' }                      sign the ship's articles: draw and name your sailor
     { kind: 'island', n, seed }           island n of the voyage, made from seed
     { kind: 'shop', n }                   Ben Gunn's trading post (spend gold between islands)
     { kind: 'hoard' }                     Flint's treasure, the end of the voyage
     { kind: 'log' }                       the ship's log: Davy Jones' locker tally and final totals
   opts: { title, url, inner (just the sheet, for a notebook page that pads itself) }.
   Every picture here is drawn for this notebook, in black and greys, so it prints on any printer. */
(function (root) {
  'use strict';
  var M = root.TIMap, N = M.N, INK = '#181a18', GREY = '#9a9f9a', START_LIFE = 10;
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var T = function (x, y, s, size, fill) { return '<text x="' + x + '" y="' + y + '" font-size="' + (size || 4.4) + '" fill="' + (fill || INK) + '" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle">' + esc(s) + '</text>'; };
  // Three pips on a slant: "roll the die".
  var PIPS = function (cx, cy, fill) { return '<g fill="' + fill + '"><circle cx="' + (cx - 1.3) + '" cy="' + (cy - 1.3) + '" r=".62"/><circle cx="' + cx + '" cy="' + cy + '" r=".62"/><circle cx="' + (cx + 1.3) + '" cy="' + (cy + 1.3) + '" r=".62"/></g>'; };

  // ---------- pictures, each in a 10 x 10 square ----------
  var ICON = {
    boat: function () {
      return '<path d="M1.6 5.6h6.8L7.2 8H2.8Z" fill="' + INK + '"/><path d="M2.4 3.2 4.4 6M7.6 3.2 5.6 6" stroke="' + INK + '" stroke-width=".7" stroke-linecap="round"/>' +
        '<path d="M1 9.1q1-.7 2 0t2 0 2 0 2 0" fill="none" stroke="' + GREY + '" stroke-width=".55" stroke-linecap="round"/>';
    },
    ship: function () {
      return '<g fill="none" stroke="' + INK + '" stroke-width=".85" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="2.1" r=".95"/><path d="M5 3.05V8.7M3.3 4.4h3.4M1.9 6.3q.4 2.4 3.1 2.4t3.1-2.4"/><path d="M1.3 6.9l.6-.7.7.6M8.7 6.9l-.6-.7-.7.6"/></g>';
    },
    coin: function () {
      return '<circle cx="5" cy="5" r="3.3" fill="#fff" stroke="' + INK + '" stroke-width=".8"/><circle cx="5" cy="5" r="2.45" fill="none" stroke="' + INK + '" stroke-width=".35"/>' + T(5, 6.45, '8', 3.9);
    },
    chest: function () {
      return '<g stroke="' + INK + '" stroke-width=".7" stroke-linejoin="round"><path d="M1.6 4.6h6.8v3.9H1.6Z" fill="#fff"/><path d="M1.6 4.6V3.9c0-1.4 1.5-2.2 3.4-2.2s3.4.8 3.4 2.2v.7Z" fill="#d6d8d6"/>' +
        '<path d="M3.2 1.9v6.6M6.8 1.9v6.6" fill="none"/></g><rect x="4.35" y="4.1" width="1.3" height="1.6" rx=".2" fill="' + INK + '"/>';
    },
    pirate: function (v) {
      return '<path d="M2 1.2v8" stroke="' + INK + '" stroke-width=".7" stroke-linecap="round"/><path d="M2.1 1.5h6.6q-.9 1.2 0 2.5t0 2.5H2.1Z" fill="' + INK + '"/>' +
        (v ? T(5.1, 5.55, v, 4.2, '#fff') : PIPS(5.1, 4, '#fff'));
    },
    // a barrel of provisions: + life (a number, a die to roll, or plain for the ledger)
    food: function (v) {
      return '<path d="M2.6 1.4h4.8q1.1 3.6 0 7.2H2.6q-1.1-3.6 0-7.2Z" fill="#fff" stroke="' + INK + '" stroke-width=".75" stroke-linejoin="round"/>' +
        '<path d="M2.1 2.9h5.8M2.1 7.1h5.8" stroke="' + INK + '" stroke-width=".55"/>' +
        (v === -1 ? '' : v ? T(5, 6.5, v, 3.9) : PIPS(5, 5, INK));
    },
    sand: function () {
      return '<g fill="none" stroke="' + INK + '" stroke-width=".6" stroke-linecap="round"><ellipse cx="5" cy="6.6" rx="3.8" ry="1.7" stroke-dasharray="1 .8"/><ellipse cx="5" cy="6.6" rx="2.2" ry=".9"/><path d="M5 1.4v3.6M3.7 3.8 5 5.1l1.3-1.3"/></g>';
    },
    key: function () {
      return '<g fill="none" stroke="' + INK + '" stroke-width=".85" stroke-linecap="round" stroke-linejoin="round"><circle cx="3" cy="5" r="1.6"/><path d="M4.6 5h4M7.4 5v1.5M8.6 5v1.2"/></g>';
    },
    gate: function () {
      return '<g stroke="' + INK + '" stroke-width=".6" stroke-linejoin="round" fill="#fff"><path d="M1.5 8.8V3l.9-1.3.9 1.3v5.8ZM4.55 8.8V3l.9-1.3.9 1.3v5.8ZM7.6 8.8V3l.9-1.3.9 1.3v5.8Z" transform="translate(-.4 0)"/><path d="M1 4.4h8M1 7.3h8" fill="none"/></g>' +
        '<path d="M4.2 5.2v-.6a.8.8 0 0 1 1.6 0v.6" fill="none" stroke="' + INK + '" stroke-width=".5"/><rect x="3.8" y="5.1" width="2.4" height="1.9" rx=".3" fill="' + INK + '"/>';
    },
    cave: function (v) {
      return '<path d="M1.2 8.7C1.8 3.6 3.4 1.7 5 1.7s3.2 1.9 3.8 7Z" fill="#fff" stroke="' + INK + '" stroke-width=".75" stroke-linejoin="round"/><path d="M3.1 8.7C3.3 5.6 4 4.4 5 4.4s1.7 1.2 1.9 4.3Z" fill="' + INK + '"/>' + T(5, 7.9, v || 'A', 2.9, '#fff');
    },
    rock: function () {
      return '<path d="M1.4 8.4 2 5.2l2-2.4 2.6.4 2 2.2.4 3Z" fill="#c3c6c3" stroke="' + INK + '" stroke-width=".7" stroke-linejoin="round"/><path d="M4 2.8 4.6 5.4 6.6 6.2M4.6 5.4 3.4 7" fill="none" stroke="' + INK + '" stroke-width=".4"/>';
    },
    // shop goods
    cheese: function () {
      return '<path d="M1.4 7.6V4.8l6-2.4 1.2 2.4v2.8Z" fill="#fff" stroke="' + INK + '" stroke-width=".7" stroke-linejoin="round"/><path d="M1.4 4.8h7.2" stroke="' + INK + '" stroke-width=".6"/><g fill="' + INK + '"><circle cx="3.4" cy="6.2" r=".55"/><circle cx="6.4" cy="6.6" r=".4"/><circle cx="5.2" cy="3.9" r=".35"/></g>';
    },
    boots: function () {
      return '<path d="M3 1.6h3v4.6l2.6 1.1q.6.3.6 1v.9H2.6l.4-2.6Z" fill="#fff" stroke="' + INK + '" stroke-width=".7" stroke-linejoin="round"/><path d="M3 3.2h3" stroke="' + INK + '" stroke-width=".6"/>';
    },
    cutlass: function () {
      return '<path d="M2.6 7.4C5 6.6 7.2 4.6 8.6 1.4 6.4 3.4 4.4 5 2 5.8Z" fill="#fff" stroke="' + INK + '" stroke-width=".65" stroke-linejoin="round"/><path d="M1.2 5.4 3.4 8.2" stroke="' + INK + '" stroke-width=".8" stroke-linecap="round"/><path d="M1.5 7.2 1 9" stroke="' + INK + '" stroke-width="1.1" stroke-linecap="round"/>';
    },
    spyglass: function () {
      return '<g stroke="' + INK + '" stroke-width=".65" stroke-linejoin="round"><path d="M1.2 6.4 6.6 2l1.6 2-5.4 4.4Z" fill="#fff"/><path d="M6.4 1.4l1.2-1 2.2 2.8-1.2 1Z" fill="' + INK + '"/><path d="M3.4 4.6 5 6.6" fill="none"/></g>';
    },
    compass: function () {
      return '<circle cx="5" cy="5" r="3.7" fill="#fff" stroke="' + INK + '" stroke-width=".75"/><path d="M5 1.9 6 5 5 8.1 4 5Z" fill="' + INK + '"/><path d="M1.9 5 5 4.2 8.1 5 5 5.8Z" fill="#c3c6c3" stroke="' + INK + '" stroke-width=".3"/>';
    },
    shovel: function () {
      return '<path d="M7.6 1.4 4.4 5.6" stroke="' + INK + '" stroke-width=".8" stroke-linecap="round"/><path d="M6.8 1.2h2v.8" fill="none" stroke="' + INK + '" stroke-width=".7" stroke-linecap="round"/><path d="M4.9 5.2 2.4 4 1.2 6.4q-.4 1.6.4 2.2t2.2.2l1.4-2.4Z" fill="#fff" stroke="' + INK + '" stroke-width=".7" stroke-linejoin="round"/>';
    },
    parrot: function () {
      return '<path d="M4.6 1.6q2.4-.2 2.8 2 .2 1.4-.6 2.6l-.4 3.2-1.6-1.2-1.4.6.4-2.8Q3 4.6 3.4 3 3.8 1.7 4.6 1.6Z" fill="#fff" stroke="' + INK + '" stroke-width=".65" stroke-linejoin="round"/><path d="M6.9 2.4q1.4.1 1.4 1.4l-.9-.2" fill="' + INK + '" stroke="' + INK + '" stroke-width=".4"/><circle cx="5.7" cy="2.9" r=".38" fill="' + INK + '"/><path d="M4.4 4.6q.9 1.3 2 1" fill="none" stroke="' + INK + '" stroke-width=".45"/>';
    }
  };
  function icon(type, v, cls) {
    return '<svg class="' + (cls || 'ti-ico') + '" viewBox="0 0 10 10" aria-hidden="true">' + ICON[type](v) + '</svg>';
  }

  // ---------- an island page ----------
  // The island as an SVG: sea with waves, white land squares with a grid, a bold coast, rocks and the things.
  function map(isl) {
    var S = 10, W = N * S, waves = '', cells = '', coast = '', marks = '';
    var land = function (c, r) { return c >= 0 && r >= 0 && c < N && r < N && isl.land[r * N + c]; };
    for (var i = 0; i < N * N; i++) {
      var c = i % N, r = Math.floor(i / N), x = c * S, y = r * S;
      if (!isl.land[i]) { waves += 'M' + (x + 2 + (r % 2) * 2.5) + ' ' + (y + 5.5) + 'q1.1-1.2 2.2 0t2.2 0'; continue; }
      cells += 'M' + x + ' ' + y + 'h10v10h-10Z';
      if (!land(c, r - 1)) coast += 'M' + x + ' ' + y + 'h10';
      if (!land(c, r + 1)) coast += 'M' + x + ' ' + (y + 10) + 'h10';
      if (!land(c - 1, r)) coast += 'M' + x + ' ' + y + 'v10';
      if (!land(c + 1, r)) coast += 'M' + (x + 10) + ' ' + y + 'v10';
      var t = isl.rock[i] ? { t: 'rock' } : isl.things[i];
      if (t) marks += '<g transform="translate(' + x + ' ' + y + ')">' + ICON[t.t](t.v) + '</g>';
    }
    return '<svg class="ti-map" viewBox="-1 -1 ' + (W + 2) + ' ' + (W + 2) + '" role="img" aria-label="Map of ' + esc(isl.name) + '">' +
      '<rect x="0" y="0" width="' + W + '" height="' + W + '" fill="#e6e8e6"/>' +
      '<path d="' + waves + '" fill="none" stroke="' + GREY + '" stroke-width=".5" stroke-linecap="round"/>' +
      '<path d="' + cells + '" fill="#fff" stroke="#b5b9b5" stroke-width=".3"/>' + marks +
      '<path d="' + coast + '" fill="none" stroke="' + INK + '" stroke-width="1" stroke-linecap="round"/>' +
      '<rect x="0" y="0" width="' + W + '" height="' + W + '" fill="none" stroke="' + INK + '" stroke-width=".5"/></svg>';
  }
  // How the die moves you: odd on a slant, even straight.
  function dice() {
    var pip = function (n) {
      var P = { 1: [[5, 5]], 2: [[3, 3], [7, 7]], 3: [[3, 3], [5, 5], [7, 7]], 4: [[3, 3], [7, 3], [3, 7], [7, 7]], 5: [[3, 3], [7, 3], [5, 5], [3, 7], [7, 7]], 6: [[3, 2.6], [7, 2.6], [3, 5], [7, 5], [3, 7.4], [7, 7.4]] }[n];
      return '<svg class="ti-die" viewBox="0 0 10 10" aria-label="' + n + '"><rect x=".6" y=".6" width="8.8" height="8.8" rx="1.8" fill="#fff" stroke="' + INK + '" stroke-width=".8"/>' +
        P.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r=".95" fill="' + INK + '"/>'; }).join('') + '</svg>';
    };
    var arrows = function (slant) {
      var d = slant ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]], s = '';
      d.forEach(function (v) { var x = 5 + v[0] * 4.2, y = 5 + v[1] * 4.2, a = Math.atan2(v[1], v[0]); s += '<path d="M' + (5 + v[0] * 1.6) + ' ' + (5 + v[1] * 1.6) + 'L' + x + ' ' + y + '" /><path d="M' + x + ' ' + y + 'l' + (-1.3 * Math.cos(a - .5)).toFixed(2) + ' ' + (-1.3 * Math.sin(a - .5)).toFixed(2) + 'M' + x + ' ' + y + 'l' + (-1.3 * Math.cos(a + .5)).toFixed(2) + ' ' + (-1.3 * Math.sin(a + .5)).toFixed(2) + '"/>'; });
      return '<svg class="ti-arrows" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="1.1" fill="' + INK + '"/><g fill="none" stroke="' + INK + '" stroke-width=".7" stroke-linecap="round">' + s + '</g></svg>';
    };
    return '<div class="ti-dice"><span>' + pip(1) + pip(3) + pip(5) + '<b>slant</b>' + arrows(true) + '</span><span>' + pip(2) + pip(4) + pip(6) + '<b>straight</b>' + arrows(false) + '</span></div>';
  }
  var LEGEND = [['boat', 0, 'Land here'], ['ship', 0, 'Sail on'], ['coin', 0, '+1 gold'], ['chest', 0, '+roll gold'], ['food', 2, '+life'],
    ['pirate', 3, '−life'], ['pirate', 0, 'Roll'], ['sand', 0, 'Stop, −roll gold'], ['key', 0, 'Opens'], ['gate', 0, 'the gate'], ['cave', 'A', 'Tunnel'], ['rock', 0, 'Blocked']];
  function legend() {
    return '<ul class="ti-legend">' + LEGEND.map(function (l) { return '<li>' + icon(l[0], l[1]) + '<span>' + l[2] + '</span></li>'; }).join('') + '</ul>';
  }
  function ledger(rows, note) {
    var body = rows.map(function (r) {
      return '<tr><th>' + icon(r[0], r[1], 'ti-ico') + r[2] + '</th><td class="s"></td><td class="p"></td><td class="m"></td><td class="e"></td></tr>';
    }).join('');
    return '<table class="ti-ledger"><thead><tr><th></th><th>Start</th><th>+ Gained</th><th>− Lost</th><th>End</th></tr></thead><tbody>' + body + '</tbody></table>' + (note ? '<p class="ti-note">' + note + '</p>' : '');
  }
  var LIFE_GOLD = [['food', -1, 'Life'], ['coin', 0, 'Gold']];
  function head(o, title, sub, line) {
    return '<header class="ti-head"><strong>' + title + '</strong>' + (sub ? '<em>' + sub + '</em>' : '') + (line ? '<span>' + line + '</span>' : '') + '</header>';
  }
  function name(o) {
    var raw = String(o.title || 'TREASURE ISLAND');
    return /\{\{/.test(raw) ? raw : esc(raw.toUpperCase());
  }
  function islandPage(s, o) {
    var isl = M.island(s.seed, s.n);
    return '<div class="ti-sheet ti-island">' +
      head(o, name(o) + ' &middot; ISLAND ' + esc(s.n), esc(isl.name), 'Roll, then move that many squares in one line. Hit the sea or a rock? Turn. Everything you cross counts.') +
      '<div class="ti-mapbox">' + map(isl) + '</div>' +
      '<div class="ti-keys">' + dice() + legend() + '</div>' +
      '<div class="ti-foot">' + ledger(LIFE_GOLD, 'Max life <u></u> &nbsp; Life ends above max? Lower it to max. Gold below 0? Write 0. Life below 0? Davy Jones: see the log page.') + '</div></div>';
  }

  // ---------- the other pages ----------
  function heroPage(s, o) {
    return '<div class="ti-sheet ti-hero">' + head(o, 'SIGN THE ARTICLES', name(o), 'Every sailor on the voyage signs on. Draw yourself, then name your sailor and your ship.') +
      '<div class="ti-frame"><span>Your sailor</span></div>' +
      '<dl class="ti-lines"><dt>Name</dt><dd></dd><dt>Ship</dt><dd></dd><dt>Set sail on</dt><dd></dd><dt>Signed</dt><dd></dd></dl>' +
      '<div class="ti-start"><p>You set sail with <b>' + START_LIFE + ' life</b>, a <b>max life of ' + START_LIFE + '</b> and <b>0 gold</b>. Write them in the START column of Island 1.</p>' +
      '<p>You need this notebook, a pencil and one six-sided die.</p></div></div>';
  }
  var GOODS = [
    ['food', -1, 'Provisions', 3, 'A barrel of salt pork and biscuit: +3 life. Buy as many as you like.', 'tally'],
    ['cheese', 0, 'Toasted cheese', 5, "+6 life. Ben Gunn's own, and he hates to part with it.", 'tally'],
    ['boots', 0, 'Sea boots', 10, 'Your max life goes up by 2 for the rest of the voyage.', 'tally'],
    ['cutlass', 0, 'Cutlass', 12, 'Every pirate you meet takes 1 less life from you (never below 0). Keep it all voyage.', 'own'],
    ['spyglass', 0, 'Spyglass', 6, 'Once: roll twice before a move and pick which roll to use.', 'once'],
    ['compass', 0, 'Compass', 6, 'Once: move straight or on a slant, whatever you rolled.', 'once'],
    ['shovel', 0, 'Shovel', 4, 'Once: open a sea chest with two rolls and keep the higher.', 'once'],
    ['parrot', 0, 'Parrot', 8, 'Once: fly over one pirate or one patch of quicksand as if it were not there.', 'once']
  ];
  function shopPage(s, o) {
    var goods = GOODS.map(function (g) {
      var box = g[5] === 'tally' ? '<span class="ti-tally">Bought</span>' : g[5] === 'own' ? '<span class="ti-box"><i></i>Bought</span>' : '<span class="ti-box"><i></i>Bought</span><span class="ti-box"><i></i>Used</span>';
      return '<li>' + icon(g[0], g[1], 'ti-good') + '<div><h3>' + g[2] + '<b>' + g[3] + ' gold</b></h3><p>' + g[4] + '</p><div class="ti-boxes">' + box + '</div></div></li>';
    }).join('');
    return '<div class="ti-sheet ti-shop">' + head(o, "BEN GUNN'S TRADING POST", 'Stop ' + esc(s.n), 'Marooned for three years, Ben Gunn will trade his goods for your gold. Spend what you like, then sail on.') +
      '<ul class="ti-goods">' + goods + '</ul>' +
      '<div class="ti-foot">' + ledger(LIFE_GOLD, 'Carry your END life and gold from the last island into START. Write what you spend in − Lost gold, and the life you buy in + Gained life. Carry the END totals to the next island.') + '</div></div>';
  }
  function hoardPage(s, o) {
    var coins = '', rnd = M.rng('hoard');
    // a heap of coins spilling over the top of the chest, and a few on the ground in front
    for (var i = 0; i < 22; i++) { var hx = rnd(); coins += '<g transform="translate(' + (12 + hx * 48).toFixed(1) + ' ' + (25 - Math.sin(hx * Math.PI) * 9 + rnd() * 5).toFixed(1) + ') scale(.8)">' + ICON.coin() + '</g>'; }
    var ground = '';
    for (i = 0; i < 9; i++) ground += '<g transform="translate(' + (2 + i * 8.4 + rnd() * 2).toFixed(1) + ' ' + (55 + rnd() * 2).toFixed(1) + ') scale(.7)">' + ICON.coin() + '</g>';
    return '<div class="ti-sheet ti-hoard">' + head(o, "FLINT'S TREASURE", name(o), 'You made it. Captain Flint\'s hoard is yours. Colour it in!') +
      '<svg class="ti-hoardpic" viewBox="0 0 80 64" role="img" aria-label="An open treasure chest heaped with gold">' +
      '<g stroke="' + INK + '" stroke-width=".9" stroke-linejoin="round"><path d="M14 30 L18 8 Q40 2 62 8 L66 30Z" fill="#fff"/><path d="M18 8 Q40 2 62 8 M16 19 Q40 13 64 19" fill="none"/>' +
      '</g>' + coins + '<g stroke="' + INK + '" stroke-width=".9" stroke-linejoin="round"><path d="M10 30h60v26H10Z" fill="#fff"/><path d="M10 38h60M24 30v26M56 30v26" fill="none"/><rect x="36" y="34" width="8" height="10" rx="1.4" fill="' + INK + '"/></g>' +
      ground + '</svg>' +
      '<dl class="ti-lines"><dt>Found on</dt><dd></dd><dt>Gold in your purse</dt><dd></dd><dt>Called it</dt><dd></dd></dl></div>';
  }
  function logPage(s, o) {
    return '<div class="ti-sheet ti-log">' + head(o, "SHIP'S LOG", name(o), 'Fill this in at the end of the voyage.') +
      '<section class="ti-locker"><h3>Davy Jones\' locker</h3><p>Each time your life ends an island below 0, make a mark here, then start the next island with ' + START_LIFE + ' life and 0 gold. Your max life stays as it was.</p><div class="ti-marks"></div></section>' +
      '<dl class="ti-lines"><dt>Islands crossed</dt><dd></dd><dt>Trips to the locker</dt><dd></dd><dt>Final gold</dt><dd></dd><dt>Final life</dt><dd></dd><dt>Set sail on</dt><dd></dd><dt>Home on</dt><dd></dd><dt>Captain\'s signature</dt><dd></dd></dl></div>';
  }

  function page(s, o) {
    o = o || {};
    var fn = { hero: heroPage, island: islandPage, shop: shopPage, hoard: hoardPage, log: logPage }[s.kind] || islandPage;
    var sheet = fn(s, o);
    return o.inner ? sheet : '<section class="bs-page" aria-label="Treasure Island page ' + esc(s.game) + '">' + sheet + '</section>';
  }

  // An edition's sheets: the articles, then the islands with Ben Gunn's trading post after every 8th,
  // then Flint's treasure and the log. Island seeds come from seedText, so every island is different.
  var SHOP_EVERY = 8;
  function sheets(islands, seedText) {
    var out = [{ kind: 'hero' }], shop = 0;
    for (var n = 1; n <= islands; n++) {
      out.push({ kind: 'island', n: n, seed: seedText + ':' + n });
      if (n % SHOP_EVERY === 0 && n < islands) out.push({ kind: 'shop', n: ++shop });
    }
    out.push({ kind: 'hoard' }, { kind: 'log' });
    return out.map(function (x, k) { x.game = k + 1; return x; });
  }

  root.TISheet = { page: page, map: map, icon: icon, sheets: sheets, GOODS: GOODS, START_LIFE: START_LIFE, SHOP_EVERY: SHOP_EVERY };
})(window);
