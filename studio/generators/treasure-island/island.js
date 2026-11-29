/* TREASURE ISLAND maps: TIMap.island(code) draws the same island every time for the same text.
   Every printed page has its own code (a pirate word and a digit, like SKULL4) and its own island
   made from it, so Mission Control (thegamebureau.com/play) can show the very island on your page.
   Used by the page generator (sheet.js here), the notebook's contents.html and sampler.html, and
   /play/games/treasure-island.js.
   The map is a 10 x 10 grid: columns A to J left to right, rows 1 to 10 top to bottom. Each square
   is land or sea. Five landmarks from the book (Spyglass Hill, the tall tree, the stockade, Ben Gunn's
   cave and the skeleton) stand on land squares; treasure is never buried on a landmark or in the sea.
   Clues: a dig's distance to the treasure in paces is the larger of the squares across and the squares
   up or down (a diagonal step is one pace). 1 pace HOT, 2 WARM, 3 COOL, 4 or more COLD. */
(function (root) {
  'use strict';
  var N = 10, COLS = 'ABCDEFGHIJ';
  var MARKS = ['hill', 'tree', 'fort', 'cave', 'skull'];
  var MARK_NAMES = { hill: 'Spyglass Hill', tree: 'The tall tree', fort: 'The stockade', cave: "Ben Gunn's cave", skull: 'The skeleton' };
  var NAME_A = ['Skeleton', 'Spyglass', 'Cutlass', 'Parrot', 'Doubloon', 'Mizzen', 'Foremast', 'Gallows', 'Powder', 'Lantern',
    'Anchor', "Flint's", "Kidd's", "Gunn's", 'Haulbowline', 'Whitecap', 'Black Dog', 'Jolly', 'Silver', 'Hispaniola',
    'Rum Barrel', 'Gull', 'Crossbones', 'Marooner', 'Spanish', 'Bosun', 'Compass', 'Long John', 'Pieces of Eight', 'Smugglers'];
  var NAME_B = ['Island', 'Isle', 'Key', 'Cay', 'Rock', 'Atoll'];

  // A string -> 32-bit seed (cyrb53), and a seeded random number maker (mulberry32), as in /play/director.js.
  function hash(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h1 ^ h2) >>> 0;
  }
  function rng(seedText) {
    var a = hash(String(seedText));
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var at = function (c, r) { return r * N + c; };
  var colOf = function (i) { return i % N; }, rowOf = function (i) { return Math.floor(i / N); };
  function name(i) { return COLS[colOf(i)] + (rowOf(i) + 1); }
  // "d7", "D 7" -> the square's index, or -1.
  function parse(text) {
    var m = /^\s*([A-Ja-j])\s*(10|[1-9])\s*$/.exec(String(text || ''));
    return m ? at(COLS.indexOf(m[1].toUpperCase()), Number(m[2]) - 1) : -1;
  }
  function paces(a, b) { return Math.max(Math.abs(colOf(a) - colOf(b)), Math.abs(rowOf(a) - rowOf(b))); }
  // The clue for a dig: 'found', 'hot' (1 pace), 'warm' (2) or 'cold' (3 or more).
  function clue(treasure, dig) { var p = paces(treasure, dig); return p === 0 ? 'found' : p === 1 ? 'hot' : p === 2 ? 'warm' : 'cold'; }
  function nbrs4(i) {
    var c = colOf(i), r = rowOf(i), o = [];
    if (c > 0) o.push(i - 1); if (c < N - 1) o.push(i + 1); if (r > 0) o.push(i - N); if (r < N - 1) o.push(i + N);
    return o;
  }
  // Squares reachable from start through squares where ok(i) is true (4 neighbours).
  function flood(start, ok) {
    var seen = {}, list = [start], out = [];
    seen[start] = 1;
    while (list.length) {
      var i = list.pop(); out.push(i);
      nbrs4(i).forEach(function (j) { if (!seen[j] && ok(j)) { seen[j] = 1; list.push(j); } });
    }
    return out;
  }

  function shape(r) {
    var land = new Array(N * N).fill(false), lobes = [];
    var k = 3 + Math.floor(r() * 3);
    lobes.push({ x: 5 + (r() - .5) * 1.6, y: 5 + (r() - .5) * 1.6, rx: 2.5 + r() * .9, ry: 2.5 + r() * .9 });
    for (var j = 1; j < k; j++) lobes.push({ x: 2 + r() * 6, y: 2 + r() * 6, rx: 1.3 + r() * 1.7, ry: 1.3 + r() * 1.7 });
    for (var i = 0; i < N * N; i++) {
      var x = colOf(i) + .5, y = rowOf(i) + .5;
      land[i] = lobes.some(function (l) { var dx = (x - l.x) / l.rx, dy = (y - l.y) / l.ry; return dx * dx + dy * dy <= 1; });
    }
    // Bays: bite one to three round coves out of the coast.
    var bays = 1 + Math.floor(r() * 3);
    for (j = 0; j < bays; j++) {
      var coast = [];
      for (i = 0; i < N * N; i++) if (land[i] && nbrs4(i).some(function (n) { return !land[n]; })) coast.push(i);
      if (!coast.length) break;
      var b = coast[Math.floor(r() * coast.length)], rad = .8 + r() * .7;
      for (i = 0; i < N * N; i++) if (Math.hypot(colOf(i) - colOf(b), rowOf(i) - rowOf(b)) <= rad) land[i] = false;
    }
    // Keep the biggest piece of land, and fill any lake (sea that can't reach the edge of the map).
    var best = [], seen = {};
    for (i = 0; i < N * N; i++) if (land[i] && !seen[i]) { var part = flood(i, function (q) { return land[q]; }); part.forEach(function (q) { seen[q] = 1; }); if (part.length > best.length) best = part; }
    land.fill(false); best.forEach(function (q) { land[q] = true; });
    var open = {};
    for (i = 0; i < N * N; i++) {
      var c = colOf(i), w = rowOf(i);
      if (!land[i] && !open[i] && (c === 0 || w === 0 || c === N - 1 || w === N - 1)) flood(i, function (q) { return !land[q]; }).forEach(function (q) { open[q] = 1; });
    }
    for (i = 0; i < N * N; i++) if (!land[i] && !open[i]) land[i] = true;
    return land;
  }

  var cache = {};
  function island(code) {
    code = String(code || '').toUpperCase();
    if (cache[code]) return cache[code];
    var r = rng('island:' + code), land;
    for (var t = 0; t < 400; t++) {
      land = shape(r);
      var n = land.filter(Boolean).length, edge = 0;
      for (var i = 0; i < N * N; i++) if (land[i] && (colOf(i) === 0 || rowOf(i) === 0 || colOf(i) === N - 1 || rowOf(i) === N - 1)) edge++;
      if (n >= 46 && n <= 64 && edge <= 4) break;
    }
    // Landmarks: Spyglass Hill on the highest ground (the square with the most land around it), Ben Gunn's
    // cave on the coast, the rest anywhere, and no two closer than 2 paces.
    var cells = [];
    for (i = 0; i < N * N; i++) if (land[i]) cells.push(i);
    var around = function (q) { var s = 0; for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) { var c = colOf(q) + dc, w = rowOf(q) + dr; if (c >= 0 && w >= 0 && c < N && w < N && land[at(c, w)]) s++; } return s; };
    var coastal = function (q) { return around(q) < 9; };
    var marks = {}, placed = [];
    MARKS.forEach(function (m) {
      var pool = cells.filter(function (q) { return placed.every(function (p) { return paces(p, q) >= 2; }); });
      if (m === 'hill') { var top = Math.max.apply(null, pool.map(around)); pool = pool.filter(function (q) { return around(q) === top; }); }
      if (m === 'cave') { var cp = pool.filter(coastal); if (cp.length) pool = cp; }
      if (m !== 'hill' && m !== 'cave') { var inl = pool.filter(function (q) { return !coastal(q); }); if (inl.length > 4) pool = inl; }
      if (!pool.length) return;
      var q = pool[Math.floor(r() * pool.length)];
      marks[q] = m; placed.push(q);
    });
    var spots = cells.filter(function (q) { return !marks[q]; });
    var nm = NAME_A[Math.floor(r() * NAME_A.length)] + ' ' + NAME_B[Math.floor(r() * NAME_B.length)];
    return (cache[code] = { code: code, name: nm, land: land, marks: marks, spots: spots });
  }

  root.TIMap = { N: N, COLS: COLS, MARKS: MARKS, MARK_NAMES: MARK_NAMES, island: island, name: name, parse: parse, paces: paces, clue: clue, rng: rng, hash: hash };
})(typeof window !== 'undefined' ? window : globalThis);
