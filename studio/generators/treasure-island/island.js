/* TREASURE ISLAND maps: TIMap.island(seed, level) draws the same island every time for the same seed.
   Every island page of the notebook has its own seed (from the saved edition), so every page is a
   different island. level is the island's number in the voyage (1, 2, 3...): later islands have more
   pirates, and from island 3 on, caves and locked gates turn up.
   Used by the page generator (sheet.js here) and the notebook's contents.html and sampler.html.

   The map is a grid of N x N squares. Each square is sea, rock (both block you) or land. On the land:
     boat   where you land (you start here)
     ship   the Hispaniola's anchorage: land on it or next to it to sail on to the next island
     coin   a piece of eight: +1 gold
     chest  a sea chest: roll the die, + that much gold
     pirate a pirate with a strength (v) or a die (v = 0: roll for its strength): - that much life
     food   ship's biscuit with a number (v) or a die (v = 0: roll): + that much life
     sand   quicksand: your move stops here, and you roll to see how much gold sinks
     key / gate   a gate can't be passed until you have picked up the key on the same island
     cave   two caves (A and A) are joined by a tunnel: go in one, come out of the other */
(function (root) {
  'use strict';
  var N = 13;
  var NAME_A = ['Skeleton', 'Spyglass', 'Cutlass', 'Parrot', 'Doubloon', 'Mizzen', 'Foremast', 'Gallows', 'Powder', 'Lantern',
    'Anchor', "Flint's", "Kidd's", "Gunn's", 'Haulbowline', 'Whitecap', 'Black Dog', 'Jolly', 'Silver', 'Hispaniola',
    'Rum Barrel', 'Gull', 'Crossbones', 'Marooner', 'Spanish', 'Bosun', 'Compass', 'Long John', 'Hardtack', 'Smugglers',
    'Blind Pew', 'Admiral Benbow', 'Coxswain', 'Mainsail', 'Grog', 'Squall', 'Driftwood', 'Barnacle', 'Cannonball', 'Gunpowder'];
  var NAME_B = ['Island', 'Isle', 'Key', 'Cay', 'Rock', 'Atoll', 'Reef', 'Point'];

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

  var colOf = function (i) { return i % N; }, rowOf = function (i) { return Math.floor(i / N); };
  var at = function (c, r) { return r * N + c; };
  function nbrs4(i) {
    var c = colOf(i), r = rowOf(i), o = [];
    if (c > 0) o.push(i - 1); if (c < N - 1) o.push(i + 1); if (r > 0) o.push(i - N); if (r < N - 1) o.push(i + N);
    return o;
  }
  function nbrs8(i) {
    var c = colOf(i), r = rowOf(i), o = [];
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      var cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < N && rr < N) o.push(at(cc, rr));
    }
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
  // Steps (4 neighbours) from start to every square where ok(i) is true.
  function dist(start, ok) {
    var d = {}, list = [start];
    d[start] = 0;
    for (var k = 0; k < list.length; k++) nbrs4(list[k]).forEach(function (j) { if (d[j] == null && ok(j)) { d[j] = d[list[k]] + 1; list.push(j); } });
    return d;
  }

  function shape(r) {
    var land = new Array(N * N).fill(false), lobes = [], m = N / 2;
    var k = 4 + Math.floor(r() * 3);
    lobes.push({ x: m + (r() - .5) * 2, y: m + (r() - .5) * 2, rx: 3.6 + r() * 1.4, ry: 3.6 + r() * 1.4 });
    for (var j = 1; j < k; j++) lobes.push({ x: 2.4 + r() * (N - 4.8), y: 2.4 + r() * (N - 4.8), rx: 1.8 + r() * 2.2, ry: 1.8 + r() * 2.2 });
    for (var i = 0; i < N * N; i++) {
      var x = colOf(i) + .5, y = rowOf(i) + .5;
      land[i] = lobes.some(function (l) { var dx = (x - l.x) / l.rx, dy = (y - l.y) / l.ry; return dx * dx + dy * dy <= 1; });
    }
    var bays = 2 + Math.floor(r() * 3);
    for (j = 0; j < bays; j++) {
      var coast = [];
      for (i = 0; i < N * N; i++) if (land[i] && nbrs4(i).some(function (n) { return !land[n]; })) coast.push(i);
      if (!coast.length) break;
      var b = coast[Math.floor(r() * coast.length)], rad = .9 + r() * .9;
      for (i = 0; i < N * N; i++) if (Math.hypot(colOf(i) - colOf(b), rowOf(i) - rowOf(b)) <= rad) land[i] = false;
    }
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
  function island(seed, level) {
    level = Math.max(1, Number(level) || 1);
    var key = seed + '|' + level;
    if (cache[key]) return cache[key];
    var r = rng('island:' + seed), land, n, edge;
    for (var t = 0; t < 400; t++) {
      land = shape(r);
      n = land.filter(Boolean).length; edge = 0;
      for (var i = 0; i < N * N; i++) if (land[i] && (colOf(i) === 0 || rowOf(i) === 0 || colOf(i) === N - 1 || rowOf(i) === N - 1)) edge++;
      if (n >= 88 && n <= 118 && edge <= 6) break;
    }
    // Rocks: a few blocking squares inland, never cutting the island in two.
    var rock = {}, open = function (q) { return land[q] && !rock[q]; };
    var cells = [];
    for (i = 0; i < N * N; i++) if (land[i]) cells.push(i);
    var want = 10 + Math.floor(r() * 7);
    for (t = 0; t < 200 && Object.keys(rock).length < want; t++) {
      var q = cells[Math.floor(r() * cells.length)];
      if (rock[q]) continue;
      rock[q] = 1;
      var free = cells.filter(open);
      if (flood(free[0], open).length !== free.length) delete rock[q];
    }
    var free = cells.filter(open);
    var coastal = function (q) { return nbrs8(q).length < 8 || nbrs8(q).some(function (j) { return !land[j]; }); };
    var things = {}, used = {};
    var take = function (q, obj) { things[q] = obj; used[q] = 1; };
    // Landing boat on the coast, the ship's anchorage as far from it as the island allows.
    var shore = free.filter(coastal), boat = shore[Math.floor(r() * shore.length)];
    take(boat, { t: 'boat' });
    var d = dist(boat, open), far = Math.max.apply(null, free.map(function (q) { return d[q] || 0; }));
    var ends = shore.filter(function (q) { return (d[q] || 0) >= far - 2; });
    if (!ends.length) ends = free.filter(function (q) { return (d[q] || 0) >= far - 1; });
    take(ends[Math.floor(r() * ends.length)], { t: 'ship' });
    // Everything else on free squares, not touching the boat, and things spread out a little.
    var near = function (q, a) { return nbrs8(q).indexOf(a) >= 0; };
    function spot() {
      for (var k = 0; k < 200; k++) {
        var q = free[Math.floor(r() * free.length)];
        if (used[q] || near(q, boat)) continue;
        if (k < 120 && nbrs8(q).some(function (j) { return things[j] && things[j].t !== 'coin'; })) continue;
        return q;
      }
      return -1;
    }
    var put = function (obj) { var q = spot(); if (q >= 0) take(q, obj); };
    var hard = Math.min(level, 40), top = level < 6 ? 3 : level < 16 ? 4 : 5;
    var count = function (lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); };
    for (var p = count(3, 4) + Math.floor(hard / 12); p > 0; p--) put({ t: 'pirate', v: 1 + Math.floor(r() * top) });
    for (p = count(1, 2) + (level > 10 ? 1 : 0); p > 0; p--) put({ t: 'pirate', v: 0 });
    for (p = count(2, 3) + Math.floor(hard / 15); p > 0; p--) put({ t: 'food', v: 1 + Math.floor(r() * 3) });
    for (p = count(0, 1) + (level > 10 ? 1 : 0); p > 0; p--) put({ t: 'food', v: 0 });
    for (p = count(1, 2); p > 0; p--) put({ t: 'chest' });
    for (p = count(1, 2); p > 0; p--) put({ t: 'sand' });
    if (level >= 3 && r() < .55) { put({ t: 'cave', v: 'A' }); put({ t: 'cave', v: 'A' }); }
    if (level >= 4 && r() < .5) {
      // The gate stands next to the anchorage or a sea chest, so the key is worth fetching.
      var ship = +Object.keys(things).filter(function (q) { return things[q].t === 'ship'; })[0];
      var by = nbrs8(ship).filter(function (q) { return open(q) && !used[q]; });
      if (by.length) { take(by[Math.floor(r() * by.length)], { t: 'gate' }); put({ t: 'key' }); }
    }
    for (p = count(7, 10); p > 0; p--) put({ t: 'coin' });
    var nm = NAME_A[Math.floor(r() * NAME_A.length)] + ' ' + NAME_B[Math.floor(r() * NAME_B.length)];
    return (cache[key] = { seed: seed, level: level, name: nm, land: land, rock: rock, things: things });
  }

  root.TIMap = { N: N, island: island, rng: rng, hash: hash, nbrs8: nbrs8, colOf: colOf, rowOf: rowOf, at: at };
})(typeof window !== 'undefined' ? window : globalThis);
