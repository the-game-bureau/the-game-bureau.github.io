/* MISSION CONTROL plays Treasure Island (see /play/director.js): the solo pencil-and-die voyage of the
   /treasure/ notebook, with an on-screen die. The person you picked in Mission Control sails with you as
   your shipmate and calls out what happens; there is nobody to beat but the sea.
   The islands come from the notebook's own map maker (/studio/generators/treasure-island/island.js), so
   they look and play exactly like the printed pages: a fresh voyage gets a fresh seed, and island n is
   TIMap.island(seed + ':' + n, n).
   The rules are the notebook's (treasure/rules.md):
   - Roll the die. Odd moves on a slant, even moves straight. If some direction of that kind makes the
     whole move in a line, you must pick one of those.
   - Keep going in a line; turn only when the next square is sea, a rock or a locked gate, to another
     direction of the same kind; go back only if there is no other way.
   - Everything you cross counts once (caves are the exception: the first one is a must, later ones are up
     to you). Quicksand ends the move.
   - The anchor: sail on when the move ends on it or next to it, or passes over it. Staying is allowed.
   - Leaving: END = START + gained - lost, life capped at max life, gold never below 0. Life below 0 is a
     trip to Davy Jones' locker: 10 life and 0 gold, max life and bought things kept.
   - Ben Gunn's trading post after every 8th island; Flint's treasure after the last.
   Every roll comes from the voyage's seed and a counter, so reloading the page never rerolls a die.
   Progress is kept in this browser (localStorage, per code). */
(function () {
  'use strict';
  var BRAND = { brand: '#14505E', accent: '#E0A526', paper: '#FBF3DF', ink: '#1E1A14' };
  var SRC = ['/studio/generators/treasure-island/island.js', '/studio/generators/treasure-island/sheet.js'];
  var LENGTHS = [[8, 'A short voyage'], [24, 'A long voyage'], [40, 'The whole notebook']];
  var STEP_MS = 240;
  var STRAIGHT = [[0, -1], [1, 0], [0, 1], [-1, 0]], SLANT = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
  var DIRNAME = { '0,-1': 'north', '1,0': 'east', '0,1': 'south', '-1,0': 'west', '1,-1': 'north-east', '1,1': 'south-east', '-1,1': 'south-west', '-1,-1': 'north-west' };
  var ARROW = { '-1,-1': '&#8598;', '0,-1': '&#8593;', '1,-1': '&#8599;', '-1,0': '&#8592;', '1,0': '&#8594;', '-1,1': '&#8601;', '0,1': '&#8595;', '1,1': '&#8600;' };

  var ready = null;
  function loadMaps() {
    if (window.TISheet && window.TIMap) return Promise.resolve();
    if (!ready) ready = SRC.reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (ok, bad) {
          var s = document.createElement('script'); s.src = src + '?v=2'; s.onload = ok;
          s.onerror = function () { ready = null; bad(new Error('Could not load the island maps. Check your connection and try again.')); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
    return ready;
  }

  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  var key = function (d) { return d[0] + ',' + d[1]; };
  var slant = function (d) { return Math.abs(d[0]) + Math.abs(d[1]) === 2; };
  var plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };

  // A die face: pips on a rounded square.
  var PIPS = { 1: [[5, 5]], 2: [[3, 3], [7, 7]], 3: [[3, 3], [5, 5], [7, 7]], 4: [[3, 3], [7, 3], [3, 7], [7, 7]], 5: [[3, 3], [7, 3], [5, 5], [3, 7], [7, 7]], 6: [[3, 2.6], [7, 2.6], [3, 5], [7, 5], [3, 7.4], [7, 7.4]] };
  function die(n, cls) {
    var dots = (PIPS[n] || []).map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r=".95"/>'; }).join('');
    return '<svg class="ti-die ' + (cls || '') + '" viewBox="0 0 10 10" aria-label="' + (n ? 'A ' + n : 'The die') + '"><rect x=".5" y=".5" width="9" height="9" rx="2" fill="#fff" stroke="currentColor" stroke-width=".7"/><g fill="currentColor">' + dots + '</g></svg>';
  }

  var CSS = '' +
    '.ti-on .dr-stage{grid-template-columns:minmax(0,.75fr) minmax(0,1.6fr) minmax(0,.65fr)}' +
    '@media (max-width:900px){.ti-on .dr-stage{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}' +
    '@media (max-width:620px){.ti-on .dr-stage{grid-template-columns:1fr}}' +
    '.ti-on .ti-ico{display:inline-block;width:24px;height:24px;vertical-align:middle;flex:none}' +
    '.ti-isl{font:700 12px/1.2 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}' +
    '.ti-board{position:relative;width:100%;max-width:560px;margin:0 auto;aspect-ratio:1}' +
    '.ti-board>svg{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    '.ti-board .ti-ov [data-dir],.ti-board .ti-ov [data-cell]{cursor:pointer}' +
    '.ti-board .ti-ov .hint{fill:var(--accent);fill-opacity:.45;stroke:var(--brand);stroke-width:.8;animation:ti-blink 1.1s ease-in-out infinite alternate}' +
    '@keyframes ti-blink{from{fill-opacity:.25}to{fill-opacity:.65}}' +
    '.ti-ctl{display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap;margin:14px 0 0}' +
    '.ti-dice{display:flex;gap:10px;align-items:center}' +
    '.ti-die{width:64px;height:64px;color:#181a18}' +
    '.ti-die.dim{opacity:.25}' +
    '.ti-die.roll{animation:ti-roll .45s ease-out}' +
    '@keyframes ti-roll{0%{transform:rotate(-200deg) scale(.6)}70%{transform:rotate(12deg) scale(1.08)}100%{transform:none}}' +
    'button.ti-pick{padding:0;border:3px solid transparent;border-radius:14px;background:none;cursor:pointer}' +
    'button.ti-pick:hover,button.ti-pick:focus-visible{border-color:var(--accent);outline:none}' +
    '.ti-pad{display:grid;grid-template-columns:repeat(3,52px);grid-template-rows:repeat(3,52px);gap:6px}' +
    '.ti-pad button,.ti-pad span{display:flex;align-items:center;justify-content:center;border:2px solid var(--brand);border-radius:10px;background:#fff;color:var(--ink);font:700 26px/1 Arial,sans-serif}' +
    '.ti-pad button{cursor:pointer}' +
    '.ti-pad button:hover,.ti-pad button:focus-visible{background:var(--accent);outline:none}' +
    '.ti-pad button.cp{border-style:dashed}' +
    '.ti-pad button:disabled{opacity:.2;cursor:default;background:#fff}' +
    '.ti-pad span{border-color:transparent;background:none}' +
    '.ti-pad span .ti-die{width:44px;height:44px}' +
    '.ti-me{display:grid;gap:8px;margin-top:12px}' +
    '.ti-stat{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1.5px solid #9a9f9a;border-radius:8px;background:#fff;color:#181a18;font:700 12px/1 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase}' +
    '.ti-stat b{font-size:24px;letter-spacing:0}.ti-stat b small{font-size:13px;color:var(--muted)}' +
    '.ti-stat.low b{color:#B3261E}' +
    '.ti-kit{display:flex;flex-wrap:wrap;gap:6px}' +
    '.ti-kit span{display:flex;align-items:center;gap:4px;padding:4px 8px 4px 4px;border:1.5px solid var(--brand);border-radius:20px;background:var(--paper);font:700 11px/1 Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#181a18}' +
    '.ti-kit .ti-ico{width:26px;height:26px}' +
    '.ti-led{width:100%;border-collapse:separate;border-spacing:0;border:1.5px solid #181a18;border-radius:8px;overflow:hidden;table-layout:fixed;font:700 11px/1.15 Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#181a18}' +
    '.ti-led th,.ti-led td{height:40px;padding:2px 6px;border-right:1px solid #181a18;border-bottom:1px solid #181a18;text-align:center}' +
    '.ti-led tr>:last-child{border-right:0}.ti-led tbody tr:last-child>*{border-bottom:0}' +
    '.ti-led thead th{height:24px}' +
    '.ti-led tbody th{width:90px;text-align:left;font-size:13px}' +
    '.ti-led td{font-size:16px;letter-spacing:0;text-transform:none;word-break:break-word}' +
    '.ti-led td.e{border-left:2px solid #181a18;background:#f0f1f0;font-size:20px}' +
    '.ti-led td small{display:block;font-size:11px;color:var(--muted);font-weight:400}' +
    '.ti-shop{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
    '.ti-shop li{display:flex;gap:10px;padding:10px;border:1.5px solid #9a9f9a;border-radius:10px;background:#fff;color:#181a18}' +
    '.ti-shop .ti-good{flex:none;width:56px;height:56px}' +
    '.ti-shop div{display:flex;flex-direction:column;gap:4px;flex:1;min-width:0}' +
    '.ti-shop h3{display:flex;justify-content:space-between;gap:6px;margin:0;font:700 14px/1.15 Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase}' +
    '.ti-shop h3 b{white-space:nowrap}' +
    '.ti-shop p{margin:0;font-size:13px;line-height:1.3}' +
    '.ti-shop .nb-btn{align-self:flex-start;margin-top:auto;min-height:38px;padding:6px 14px;font-size:14px}' +
    '.ti-shop small{font:700 11px/1.2 Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}' +
    '.ti-len{display:grid;gap:10px;max-width:420px;margin:10px auto 0}' +
    '.ti-len .nb-btn{width:100%}' +
    '@media (max-width:620px){.ti-shop{grid-template-columns:1fr}.ti-die{width:54px;height:54px}.ti-pad{grid-template-columns:repeat(3,48px);grid-template-rows:repeat(3,48px)}.ti-led tbody th{width:56px;font-size:11px}.ti-led td{font-size:14px}}';
  function style() {
    if (document.getElementById('ti-style')) return;
    var st = document.createElement('style'); st.id = 'ti-style'; st.textContent = CSS; document.head.appendChild(st);
  }

  function mount(el, pageCode, opp, opts) {
    if (!window.TISheet || !window.TIMap) {
      el.innerHTML = '<p class="dr-say">Unrolling the chart&hellip;</p>';
      loadMaps().then(function () {
        if (!el.isConnected) return;
        if (!window.TISheet || !window.TIMap) { el.innerHTML = '<p class="dr-say">Could not load the island maps. Reload the page to try again.</p>'; return; }
        mount(el, pageCode, opp, opts);
      }, function (e) { el.innerHTML = '<p class="dr-say">' + esc(e.message) + '</p>'; });
      return;
    }
    style();
    var M = window.TIMap, T = window.TISheet, N = M.N, START = T.START_LIFE, SHOP = T.SHOP_EVERY;
    var GOODS = {};
    T.GOODS.forEach(function (g) { GOODS[g[0] === 'food' ? 'provisions' : g[0]] = { icon: g[0], v: g[1], name: g[2], price: g[3], text: g[4], kind: g[5] }; });
    var RAWNAME = String((opts && opts.name) || '').trim() || 'You';
    var NAME = esc(RAWNAME);
    var FULL = esc((opp && opp.name) || 'Your shipmate'), SHORT = esc((opp && opp.short) || 'your shipmate'), IMG = esc((opp && opp.img) || '');
    var KEY = 'director:' + pageCode;
    var S;
    function fresh() {
      return { v: 2, game: 'TI', seed: Director.newSeed(), rc: 0, phase: 'start', len: 0, n: 0,
        life: START, max: START, gold: 0, locker: 0, own: {}, once: {}, bought: {}, hist: [], isl: null };
    }
    try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { S = fresh(); }
    // A save from the old two-player Treasure Island (PR #412, same code ISLAND8) or a broken one starts a new voyage.
    var PHASES = ['start', 'roll', 'spy', 'dir', 'move', 'ask', 'left', 'shop', 'end'];
    if (!S || S.v !== 2 || S.game !== 'TI' || !S.seed || PHASES.indexOf(S.phase) < 0 || (S.phase !== 'start' && !S.isl)) S = fresh();
    function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage is optional */ } }
    function roll() { return 1 + Math.floor(Director.rng(S.seed + ':roll:' + (S.rc++))() * 6); }

    var root = el;
    root.classList.add('ti-on');
    for (var k in BRAND) root.style.setProperty('--' + k, BRAND[k]);

    // ---- the island being crossed ----
    function island() { return M.island(S.seed + ':' + S.n, S.n); }
    function find(isl, t) { return Object.keys(isl.things).map(Number).filter(function (q) { return isl.things[q].t === t; }); }
    function newIsland() {
      var isl = island();
      S.isl = { pos: find(isl, 'boat')[0], used: {}, key: false, cave: false, path: [], stops: [], turns: 0,
        start: { life: S.life, gold: S.gold }, gain: { life: [], gold: [] }, lose: { life: [], gold: [] }, ev: [], wash: !!S.washed };
      S.washed = false;
      S.phase = 'roll'; S.dice = null; S.mv = null; S.ask = null;
    }
    function lifeNow() { var s = S.isl; return s.start.life + sum(s.gain.life) - sum(s.lose.life); }
    function goldNow() { var s = S.isl; return s.start.gold + sum(s.gain.gold) - sum(s.lose.gold); }
    function ok(isl, c, r) {
      if (c < 0 || r < 0 || c >= N || r >= N) return false;
      var q = r * N + c, t = isl.things[q];
      return !!isl.land[q] && !isl.rock[q] && !(t && t.t === 'gate' && !S.isl.key);
    }
    function okFrom(isl, q, d) { return ok(isl, q % N + d[0], Math.floor(q / N) + d[1]); }
    function lineOk(isl, q, d, n) {
      var c = q % N, r = Math.floor(q / N);
      for (var i = 1; i <= n; i++) if (!ok(isl, c + d[0] * i, r + d[1] * i)) return false;
      return true;
    }
    // The directions you may start in after rolling n: the right kind, first square open, and the
    // whole-move-in-a-line ones if there are any. The compass (if you have it) adds the other kind.
    function startDirs(n) {
      var isl = island(), q = S.isl.pos, kind = n % 2 ? SLANT : STRAIGHT;
      var open = kind.filter(function (d) { return okFrom(isl, q, d); });
      var full = open.filter(function (d) { return lineOk(isl, q, d, n); });
      var list = (full.length ? full : open).map(function (d) { return { d: d }; });
      if (S.once.compass === 'b') (n % 2 ? STRAIGHT : SLANT).forEach(function (d) { if (okFrom(isl, q, d)) list.push({ d: d, compass: true }); });
      return { list: list, forced: full.length > 0 && full.length < open.length, kind: n % 2 ? 'slant' : 'straight' };
    }
    function near(a, b) { return Math.max(Math.abs(a % N - b % N), Math.abs(Math.floor(a / N) - Math.floor(b / N))) <= 1; }
    function say(t) { S.isl.ev.push(t); }
    function gain(what, n, why) { S.isl.gain[what].push(n); say(why); }
    function lose(what, n, why) { S.isl.lose[what].push(n); say(why); }

    // One step of the move. Returns false when the move has paused (a question) or ended.
    function step() {
      var isl = island(), mv = S.mv, q = S.isl.pos, d = mv.d;
      if (!okFrom(isl, q, d)) {
        var kind = slant(d) ? SLANT : STRAIGHT;
        var turns = kind.filter(function (e) { return key(e) !== key(d) && !(e[0] === -d[0] && e[1] === -d[1]) && okFrom(isl, q, e); });
        if (turns.length > 1) { S.ask = { t: 'turn', opts: turns }; return false; }
        if (turns.length === 1) mv.d = turns[0];
        else if (okFrom(isl, q, [-d[0], -d[1]])) mv.d = [-d[0], -d[1]];
        else { say('Boxed in, so the move ends here.'); endMove(); return false; }
      }
      return go();
    }
    function go() {
      var mv = S.mv, q = S.isl.pos, to = q + mv.d[1] * N + mv.d[0];
      S.isl.path.push([q, to]); S.isl.pos = to; mv.left--;
      return arrive(to);
    }
    function teleport() {
      var isl = island(), q = S.isl.pos, other = find(isl, 'cave').filter(function (c) { return c !== q; })[0];
      S.isl.path.push([q, other, 1]); S.isl.pos = other; S.isl.cave = true;
      say('Through the tunnel and out of the other cave.');
    }
    // What happens on the square you just reached. Returns false when the move pauses or ends.
    function arrive(q, skip) {
      var isl = island(), t = isl.things[q], s = S.isl;
      if (t && !s.used[q] && skip !== q) {
        switch (t.t) {
          case 'coin': s.used[q] = 1; gain('gold', 1, 'A piece of eight: +1 gold.'); break;
          case 'chest':
            if (S.once.shovel === 'b') { S.ask = { t: 'shovel', q: q }; return false; }
            s.used[q] = 1; var g = roll(); gain('gold', g, 'A sea chest! You rolled a ' + g + ': +' + g + ' gold.'); break;
          case 'food':
            s.used[q] = 1;
            if (t.v > 0) gain('life', t.v, 'A barrel of provisions: +' + t.v + ' life.');
            else { var f = roll(); gain('life', f, 'A barrel of provisions! You rolled a ' + f + ': +' + f + ' life.'); }
            break;
          case 'pirate':
            if (S.once.parrot === 'b') { S.ask = { t: 'parrot', q: q, what: 'pirate' }; return false; }
            pirate(q); break;
          case 'sand':
            if (S.once.parrot === 'b') { S.ask = { t: 'parrot', q: q, what: 'sand' }; return false; }
            s.used[q] = 1; var l = roll();
            lose('gold', l, 'Quicksand! Your move ends, and you rolled a ' + l + ': ' + l + ' gold sinks.');
            S.mv.left = 0; endMove(); return false;
          case 'key': s.used[q] = 1; s.key = true; say('You found the key. The gate will open for you now.'); break;
          case 'cave':
            if (!s.cave) teleport();
            else { S.ask = { t: 'cave', q: q }; return false; }
            break;
          case 'ship':
            if (S.mv.left > 0) { S.ask = { t: 'anchor', mid: true }; return false; }
            break;
        }
      }
      if (S.mv.left <= 0) { endMove(); return false; }
      return true;
    }
    function pirate(q) {
      var t = island().things[q], v = t.v > 0 ? t.v : roll(), cut = S.own.cutlass ? 1 : 0, hit = Math.max(0, v - cut);
      S.isl.used[q] = 1;
      lose('life', hit, (t.v > 0 ? 'A pirate' : 'A pirate! You rolled a ' + v + ', and he') + ' takes ' + hit + ' life' + (cut ? ' (your cutlass saved 1)' : '') + '.');
    }
    function endMove() {
      var isl = island(), s = S.isl, ship = find(isl, 'ship')[0];
      S.mv = null; s.stops.push(s.pos);
      if (near(s.pos, ship)) { S.ask = { t: 'anchor' }; S.phase = 'ask'; return; }
      S.phase = 'roll';
    }
    function leave() {
      var s = S.isl, life = lifeNow(), gold = goldNow(), died = life < 0;
      life = Math.min(life, S.max); gold = Math.max(0, gold);
      if (died) { S.locker++; life = START; gold = 0; S.washed = true; }
      S.hist.push({ n: S.n, name: island().name, life: life, gold: gold, died: died, turns: s.turns });
      s.end = { life: life, gold: gold, died: died };
      S.life = life; S.gold = gold;
      S.phase = 'left'; S.ask = null; S.mv = null;
    }
    function nextStop() {
      if (S.n >= S.len) { S.phase = 'end'; return; }
      if (S.n % SHOP === 0) { S.phase = 'shop'; S.shopLife = S.life; S.shopGold = S.gold; S.cart = []; return; }
      S.n++; newIsland();
    }

    // ---- moving on screen, one square at a time ----
    var timer = 0;
    function tick() {
      clearTimeout(timer);
      if (S.phase !== 'move') return;
      timer = setTimeout(function () {
        if (!root.isConnected || S.phase !== 'move') return;
        var more = step();
        if (!more && S.ask && S.phase === 'move') S.phase = 'ask';
        save(); render();
      }, STEP_MS);
    }
    function startMove(d, n, compass) {
      if (compass) { S.once.compass = 'u'; say('You used the compass.'); }
      S.mv = { d: d, left: n }; S.phase = 'move';
      say('You head ' + DIRNAME[key(d)] + '.');
    }

    // ---- drawing ----
    function cx(q) { return (q % N) * 10 + 5; }
    function cy(q) { return Math.floor(q / N) * 10 + 5; }
    var mapCache = {};
    function colourMap(isl) {
      var id = S.seed + ':' + S.n;
      if (mapCache[id]) return mapCache[id];
      var svg = T.map(isl)
        .replace('fill="#e6e8e6"', 'fill="#BCDCE2"')
        .replace('fill="none" stroke="#9a9f9a" stroke-width=".5"', 'fill="none" stroke="#5A9BAA" stroke-width=".6"')
        .replace('fill="#fff" stroke="#b5b9b5"', 'fill="#F4E4BC" stroke="#D9C38E"');
      return (mapCache[id] = svg);
    }
    function overlay(isl, hints) {
      var s = S.isl, g = '';
      Object.keys(s.used).forEach(function (q) {
        q = +q; var x = cx(q), y = cy(q);
        g += '<path d="M' + (x - 4) + ' ' + (y - 4) + 'L' + (x + 4) + ' ' + (y + 4) + 'M' + (x + 4) + ' ' + (y - 4) + 'L' + (x - 4) + ' ' + (y + 4) + '" stroke="#B3261E" stroke-width="1.1" stroke-linecap="round" opacity=".85"/>';
      });
      var line = '', tun = '';
      s.path.forEach(function (p) {
        var seg = 'M' + cx(p[0]) + ' ' + cy(p[0]) + 'L' + cx(p[1]) + ' ' + cy(p[1]);
        if (p[2]) tun += seg; else line += seg;
      });
      g += '<path d="' + line + '" fill="none" stroke="#1E1A14" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>';
      if (tun) g += '<path d="' + tun + '" fill="none" stroke="#1E1A14" stroke-width=".9" stroke-dasharray="2 2"/>';
      s.stops.forEach(function (q) {
        var x = cx(q), y = cy(q);
        g += '<path d="M' + (x - 2.4) + ' ' + (y - 2.4) + 'L' + (x + 2.4) + ' ' + (y + 2.4) + 'M' + (x + 2.4) + ' ' + (y - 2.4) + 'L' + (x - 2.4) + ' ' + (y + 2.4) + '" stroke="#1E1A14" stroke-width="1.2" stroke-linecap="round"/>';
      });
      (hints || []).forEach(function (h) {
        var q = s.pos + h.d[1] * N + h.d[0];
        g += '<rect class="hint" data-dir="' + key(h.d) + '"' + (h.compass ? ' data-cp="1"' : '') + ' x="' + (q % N * 10 + .6) + '" y="' + (Math.floor(q / N) * 10 + .6) + '" width="8.8" height="8.8" rx="1.6"><title>Go ' + DIRNAME[key(h.d)] + '</title></rect>';
      });
      var px = cx(s.pos), py = cy(s.pos);
      g += '<circle cx="' + px + '" cy="' + py + '" r="3.6" fill="' + BRAND.accent + '" stroke="#1E1A14" stroke-width="1.1"/><circle cx="' + px + '" cy="' + py + '" r="1.2" fill="#1E1A14"/>';
      return '<svg class="ti-ov" viewBox="-1 -1 132 132" aria-hidden="true">' + g + '</svg>';
    }
    function pad(hints, n) {
      var by = {}, b = '';
      (hints || []).forEach(function (h) { by[key(h.d)] = h; });
      for (var r = -1; r <= 1; r++) for (var c = -1; c <= 1; c++) {
        var kk = c + ',' + r;
        if (!r && !c) { b += '<span>' + (n ? die(n) : '') + '</span>'; continue; }
        var h = by[kk];
        b += '<button type="button" data-dir="' + kk + '"' + (h ? (h.compass ? ' class="cp" data-cp="1"' : '') : ' disabled') + ' aria-label="Go ' + DIRNAME[kk] + (h && h.compass ? ' with the compass' : '') + '">' + ARROW[kk] + '</button>';
      }
      return '<div class="ti-pad" role="group" aria-label="Directions">' + b + '</div>';
    }
    function kit() {
      var out = [];
      if (S.own.cutlass) out.push(['cutlass', 'Cutlass']);
      ['spyglass', 'compass', 'shovel', 'parrot'].forEach(function (g) { if (S.once[g] === 'b') out.push([g, GOODS[g].name]); });
      return out.length ? '<div class="ti-kit">' + out.map(function (o) { return '<span>' + T.icon(o[0], 0) + o[1] + '</span>'; }).join('') + '</div>' : '';
    }
    function meBox() {
      var onIsl = S.isl && (S.phase === 'roll' || S.phase === 'dir' || S.phase === 'move' || S.phase === 'ask' || S.phase === 'spy');
      var life = onIsl ? lifeNow() : S.life, gold = onIsl ? goldNow() : S.gold;
      return '<aside class="dr-opp dr-me" aria-label="You">' +
        '<div class="dr-opp-id"><span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span>' +
        '<div><span>SAILOR</span><b>' + NAME + '</b><small>' + (S.len ? 'Island ' + Math.max(1, S.n) + ' of ' + S.len : 'Signing on') + '</small></div></div>' +
        '<div class="ti-me">' +
        '<div class="ti-stat' + (life < 0 ? ' low' : '') + '"><span>Life</span><b>' + life + '<small> / ' + S.max + '</small></b></div>' +
        '<div class="ti-stat"><span>Gold</span><b>' + gold + '</b></div>' +
        (S.locker ? '<div class="ti-stat"><span>Davy Jones</span><b>' + S.locker + '</b></div>' : '') +
        kit() + '</div></aside>';
    }
    function oppBox(line, role) {
      return '<aside class="dr-opp" aria-label="' + FULL + ', ' + role + '">' +
        '<p class="dr-say" aria-live="polite">' + line + '</p>' +
        '<div class="dr-opp-id">' +
        (IMG ? '<button type="button" class="mc-face" id="mc-face" aria-label="About ' + FULL + '"><img src="' + IMG + '" alt="" width="96" height="96"></button>' : '') +
        '<div><span>' + role.toUpperCase() + '</span><b>' + FULL + '</b><small>Keeping the log</small></div></div></aside>';
    }
    function ledger() {
      var s = S.isl; if (!s) return '';
      var cell = function (a) { return a.length ? sum(a) + (a.length > 1 ? '<small>' + a.join(' + ') + '</small>' : '') : ''; };
      var row = function (lab, w) {
        return '<tr><th>' + T.icon(w === 'life' ? 'food' : 'coin', w === 'life' ? -1 : 0) + ' ' + lab + '</th><td>' + s.start[w] + '</td><td>' + cell(s.gain[w]) + '</td><td>' + cell(s.lose[w]) + '</td><td class="e">' + (s.end ? s.end[w] : '') + '</td></tr>';
      };
      return '<div class="dr-score"><table class="ti-led"><thead><tr><th></th><th>Start</th><th>+ Gained</th><th>&minus; Lost</th><th>End</th></tr></thead><tbody>' +
        row('Life', 'life') + row('Gold', 'gold') + '</tbody></table>' +
        '<p>Island ' + S.n + ', like the page in the notebook. Max life ' + S.max + '. Nothing is totted up until you sail on: life is lowered to your max, and gold never goes below 0.' + '</p></div>';
    }
    function bold(line) { return line.replace(/(<[^>]*>)|(\d+)/g, function (m, tag, d) { return tag || '<b>' + d + '</b>'; }); }
    function evs() { return S.isl && S.isl.ev.length ? S.isl.ev.join(' ') + ' ' : ''; }
    var rolled = false; // animate the die only right after a roll

    function render() {
      clearTimeout(timer);
      var line = '', body = '', acts = '', role = 'Shipmate', head = '', fan = '', below = '';
      var isl = S.isl && S.n ? island() : null;
      if (S.phase === 'start') {
        line = 'Welcome aboard, ' + NAME + '. I\'ll sail with you and keep the log. Every island is a new one: land in the boat, cross it with the die and reach the <b>anchor</b> to sail on. You start with ' + START + ' life and 0 gold. <b>How long a voyage?</b>';
        head = '<h2>Sign the articles</h2>';
        body = '<div class="ti-len">' + LENGTHS.map(function (l) { return '<button type="button" class="nb-btn solid big" data-len="' + l[0] + '">' + l[0] + ' ISLANDS</button><p class="ti-isl" style="text-align:center;margin:-4px 0 6px">' + l[1] + (l[0] > SHOP ? ', with Ben Gunn\'s trading post every ' + SHOP : '') + '</p>'; }).join('') + '</div>';
      } else if (S.phase === 'shop') {
        head = '<h2>Ben Gunn\'s trading post</h2><span class="ti-isl">Stop ' + (S.n / SHOP) + '</span>';
        line = 'Ben Gunn hasn\'t seen a soul in three years, and he\'s very glad of your gold. You have ' + S.gold + ' gold and ' + S.life + ' of ' + S.max + ' life. <b>Buy what you like, then set sail.</b>';
        body = shop();
        acts = '<button type="button" class="nb-btn solid big" data-act="sail">SET SAIL FOR ISLAND ' + (S.n + 1) + '</button>';
      } else if (S.phase === 'end') {
        head = '<h2>Flint\'s treasure</h2>';
        line = 'Land ho! After ' + plural(S.len, 'island') + ' we\'ve found Flint\'s treasure. You end the voyage with ' + S.gold + ' gold and ' + S.life + ' life' + (S.locker ? ', after ' + plural(S.locker, 'trip') + ' to Davy Jones\' locker' : ', and never once went to Davy Jones\' locker') + '.';
        body = voyageLog();
        acts = '<button type="button" class="nb-btn solid big" data-act="new">NEW VOYAGE</button>';
        if (!S.ff) fan = fanfare();
      } else {
        var s = S.isl;
        head = '<h2>Island ' + S.n + '</h2><span class="ti-isl">' + esc(isl.name) + '</span>';
        var hints = null, n = S.dice ? S.dice.use : 0, ctl = '';
        if (S.phase === 'roll') {
          var first = !s.path.length;
          line = first ? (s.wash ? 'You washed ashore on ' + esc(isl.name) + ' with ' + START + ' life and 0 gold. ' : S.n === 1 ? 'Here\'s the first island, ' + esc(isl.name) + '. You\'re in the boat. ' : 'Ahoy, ' + esc(isl.name) + '! You\'re in the boat. ') + 'The anchor is the way off. <b>Roll the die.</b>'
            : evs() + '<b>Roll again.</b>';
          var spy = S.once.spyglass === 'b';
          acts = '<button type="button" class="nb-btn solid big" data-act="roll">ROLL THE DIE</button>' +
            (spy ? '<button type="button" class="nb-btn big" data-act="spy">USE THE SPYGLASS: ROLL TWICE</button>' : '') +
            (s.turns >= 40 ? '<button type="button" class="nb-btn" data-act="signal">SIGNAL THE SHIP</button>' : '');
          if (s.turns >= 40) line += ' Stuck? After 40 rolls you can signal the ship to send a boat for you.';
          ctl = '<div class="ti-dice">' + die(n, n ? '' : 'dim') + '</div>';
        } else if (S.phase === 'spy') {
          line = 'Through the spyglass: a ' + S.dice.a + ' and a ' + S.dice.b + '. <b>Tap the roll you want to use.</b>';
          ctl = '<div class="ti-dice"><button type="button" class="ti-pick" data-pick="a">' + die(S.dice.a, 'roll') + '</button><button type="button" class="ti-pick" data-pick="b">' + die(S.dice.b, 'roll') + '</button></div>';
        } else if (S.phase === 'dir') {
          var sd = startDirs(n);
          hints = sd.list;
          line = 'You rolled a ' + n + ': ' + (n % 2 ? 'odd, so you move on a slant' : 'even, so you move straight') + '. ' +
            (sd.forced ? 'Only the lit ways let you go the whole ' + n + ' in a line, so you must take one of those. ' : '') +
            (hints.some(function (h) { return h.compass; }) ? 'The dashed arrows use your compass. ' : '') + '<b>Pick a direction.</b>';
          ctl = pad(hints, n);
        } else if (S.phase === 'move') {
          line = evs() + 'Moving&hellip; ' + plural(S.mv.left, 'square') + ' to go.';
          ctl = '<div class="ti-dice">' + die(n) + '</div>';
          tick();
        } else if (S.phase === 'ask') {
          var a = S.ask;
          if (a.t === 'turn') {
            hints = a.opts.map(function (d) { return { d: d }; });
            line = evs() + 'The way ahead is blocked. ' + plural(S.mv.left, 'square') + ' to go. <b>Pick which way to turn.</b>';
            ctl = pad(hints, n);
          } else if (a.t === 'shovel') {
            line = evs() + 'A sea chest! <b>Dig with the shovel</b> (roll twice, keep the higher), or just roll once?';
            acts = '<button type="button" class="nb-btn solid big" data-ask="yes">USE THE SHOVEL</button><button type="button" class="nb-btn big" data-ask="no">ROLL ONCE</button>';
          } else if (a.t === 'parrot') {
            line = evs() + (a.what === 'pirate' ? 'A pirate blocks the way!' : 'Quicksand ahead!') + ' <b>Send the parrot</b> to fly you over it?';
            acts = '<button type="button" class="nb-btn solid big" data-ask="yes">SEND THE PARROT</button><button type="button" class="nb-btn big" data-ask="no">' + (a.what === 'pirate' ? 'FACE HIM' : 'WADE IN') + '</button>';
          } else if (a.t === 'cave') {
            line = evs() + 'A cave. You\'ve been through the tunnel before, so it\'s up to you. <b>Go through again?</b>';
            acts = '<button type="button" class="nb-btn solid big" data-ask="yes">GO THROUGH</button><button type="button" class="nb-btn big" data-ask="no">WALK ON</button>';
          } else if (a.t === 'anchor') {
            var left = lifeNow();
            line = evs() + (a.mid ? 'You\'re passing the anchor with ' + plural(S.mv.left, 'square') + ' still to go.' : 'You made it to the anchor!') + ' <b>Sail on, or keep exploring?</b>' +
              (left < 0 ? ' Careful: your life is below 0, so sailing now means Davy Jones\' locker.' : '');
            acts = '<button type="button" class="nb-btn solid big" data-ask="yes">SAIL ON</button><button type="button" class="nb-btn big" data-ask="no">' + (a.mid ? 'CARRY ON' : 'KEEP EXPLORING') + '</button>';
          }
          ctl = ctl || '<div class="ti-dice">' + die(n) + '</div>';
        } else if (S.phase === 'left') {
          var e = s.end;
          line = e.died ? 'Your life ran out below 0, and down you went to Davy Jones\' locker. You\'ll wash ashore on the next island with ' + START + ' life and 0 gold. Your max life and your kit are still yours.'
            : 'Anchors aweigh! You left ' + esc(isl.name) + ' in ' + plural(s.turns, 'roll') + ' with ' + e.life + ' life and ' + e.gold + ' gold.';
          var nx = S.n >= S.len ? 'FIND FLINT\'S TREASURE' : S.n % SHOP === 0 ? 'VISIT BEN GUNN' : 'SAIL TO ISLAND ' + (S.n + 1);
          acts = '<button type="button" class="nb-btn solid big" data-act="next">' + nx + '</button>';
        }
        if (n && rolled) ctl = ctl.replace('class="ti-die ', 'class="ti-die roll ');
        body = '<div class="ti-board">' + colourMap(isl) + overlay(isl, hints) + '</div>' + (ctl ? '<div class="ti-ctl">' + ctl + '</div>' : '');
        below = ledger();
      }
      rolled = false;
      root.innerHTML = '<div class="dr-stage">' + oppBox(bold(line), role) +
        '<section class="dr-round"><div class="dr-rhead">' + head + '</div>' + body +
        '<div class="dr-actions">' + (acts || '<span class="nb-btn solid big dr-ghost" aria-hidden="true">&nbsp;</span>') + '</div></section>' +
        meBox() + '</div>' + below + fan;
      if (fan) { var nb = root.querySelector('.dr-fan [data-act="new"]'); if (nb) nb.focus({ preventScroll: true }); }
    }

    function shop() {
      var li = ['provisions', 'cheese', 'boots', 'cutlass', 'spyglass', 'compass', 'shovel', 'parrot'].map(function (id) {
        var g = GOODS[id], why = '';
        if (S.gold < g.price) why = 'Not enough gold';
        else if (g.kind === 'own' && S.own[id]) why = 'Yours already';
        else if (g.kind === 'once' && S.once[id] === 'b') why = 'You have one';
        else if ((id === 'provisions' || id === 'cheese') && S.life >= S.max) why = 'Your life is full';
        var n = (S.cart || []).filter(function (c) { return c === id; }).length;
        return '<li>' + T.icon(g.icon, g.v, 'ti-good') + '<div><h3><span>' + esc(g.name) + '</span><b>' + g.price + ' gold</b></h3><p>' + esc(g.text) + '</p>' +
          (n ? '<small>Bought ' + n + '</small>' : '') +
          (why ? '<small>' + why + '</small>' : '<button type="button" class="nb-btn" data-buy="' + id + '">BUY</button>') + '</div></li>';
      }).join('');
      return '<ul class="ti-shop">' + li + '</ul>';
    }
    function buy(id) {
      var g = GOODS[id];
      if (!g || S.gold < g.price) return;
      if (g.kind === 'own' && S.own[id]) return;
      if (g.kind === 'once' && S.once[id] === 'b') return;
      S.gold -= g.price; S.cart.push(id);
      if (id === 'provisions') S.life = Math.min(S.max, S.life + 3);
      else if (id === 'cheese') S.life = Math.min(S.max, S.life + 6);
      else if (id === 'boots') S.max += 2;
      else if (g.kind === 'own') S.own[id] = 1;
      else S.once[id] = 'b';
    }
    function voyageLog() {
      var rows = S.hist.map(function (h) { return '<tr><th>' + h.n + '</th><td style="text-align:left;font-size:13px">' + esc(h.name) + '</td><td>' + h.turns + '</td><td>' + (h.died ? 'Locker' : h.life) + '</td><td>' + h.gold + '</td></tr>'; }).join('');
      return '<div style="max-height:360px;overflow:auto"><table class="ti-led"><thead><tr><th style="width:44px">#</th><th>Island</th><th>Rolls</th><th>Life</th><th>Gold</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }
    function fanfare() {
      var C = ['#E0A526', '#F2C230', '#FFFFFF', '#E8A33D', '#14505E'], rnd = Director.rng(S.seed + ':fan'), rain = '';
      for (var i = 0; i < 70; i++) rain += '<i style="left:' + (rnd() * 100).toFixed(1) + '%;background:' + C[i % C.length] +
        ';animation-delay:' + (rnd() * 1.6).toFixed(2) + 's;animation-duration:' + (2.2 + rnd() * 1.8).toFixed(2) + 's;--r:' + Math.round(rnd() * 360) + 'deg"></i>';
      return '<div class="dr-fan won" role="dialog" aria-modal="true" aria-labelledby="dr-fan-h">' +
        '<div class="dr-rain" aria-hidden="true">' + rain + '</div>' +
        '<div class="dr-fan-card"><span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span><p class="dr-fan-k">VOYAGE OVER</p>' +
        '<h2 id="dr-fan-h">FLINT\'S GOLD!</h2>' +
        '<p class="dr-fan-s"><b>' + S.gold + '</b> gold</p>' +
        '<p class="dr-fan-l">' + plural(S.len, 'island') + ' crossed, ' + (S.locker ? plural(S.locker, 'trip') + ' to Davy Jones\' locker' : 'never a trip to Davy Jones\' locker') + '. Try to beat it next time.</p>' +
        '<div class="dr-fan-b"><button type="button" class="nb-btn solid big" data-act="new">NEW VOYAGE</button>' +
        '<button type="button" class="nb-btn" data-act="closeff">SEE THE LOG</button></div></div></div>';
    }

    function doRoll(spy) {
      S.isl.turns++; S.isl.ev = []; rolled = true;
      if (spy) { S.once.spyglass = 'u'; S.dice = { a: roll(), b: roll() }; S.phase = 'spy'; return; }
      S.dice = { use: roll() }; afterRoll();
    }
    function afterRoll() {
      var sd = startDirs(S.dice.use);
      if (!sd.list.length) { say('You rolled a ' + S.dice.use + ', but there\'s no way to go ' + sd.kind + ' from here.'); S.phase = 'roll'; return; }
      S.phase = 'dir';
    }
    function chooseDir(dk, cp) {
      var d = dk.split(',').map(Number);
      if (S.phase === 'dir') {
        var h = startDirs(S.dice.use).list.filter(function (x) { return key(x.d) === dk && !!x.compass === !!cp; })[0];
        if (!h) return;
        startMove(d, S.dice.use, h.compass);
      } else if (S.phase === 'ask' && S.ask.t === 'turn') {
        if (!S.ask.opts.some(function (o) { return key(o) === dk; })) return;
        S.mv.d = d; S.ask = null; S.phase = 'move';
        if (!go() && S.ask && S.phase === 'move') S.phase = 'ask';
      }
    }
    function answer(yes) {
      var a = S.ask, s = S.isl; if (!a) return;
      S.ask = null; S.phase = 'move';
      var more = true;
      if (a.t === 'shovel') {
        s.used[a.q] = 1;
        if (yes) { S.once.shovel = 'u'; var r1 = roll(), r2 = roll(), g = Math.max(r1, r2); gain('gold', g, 'You dug with the shovel: a ' + r1 + ' and a ' + r2 + ', so +' + g + ' gold.'); }
        else { var g1 = roll(); gain('gold', g1, 'You rolled a ' + g1 + ': +' + g1 + ' gold.'); }
        more = S.mv.left > 0; if (!more) endMove();
      } else if (a.t === 'parrot') {
        if (yes) { S.once.parrot = 'u'; say('The parrot flew you over it.'); more = S.mv.left > 0; if (!more) endMove(); }
        else if (a.what === 'pirate') { pirate(a.q); more = S.mv.left > 0; if (!more) endMove(); }
        else { s.used[a.q] = 1; var l = roll(); lose('gold', l, 'Your move ends, and you rolled a ' + l + ': ' + l + ' gold sinks.'); S.mv.left = 0; endMove(); more = false; }
      } else if (a.t === 'cave') {
        if (yes) teleport();
        more = S.mv.left > 0; if (!more) endMove();
      } else if (a.t === 'anchor') {
        if (yes) { leave(); return; }
        if (a.mid) { more = S.mv.left > 0; if (!more) { S.mv = null; s.stops.push(s.pos); S.phase = 'roll'; } }
        else { S.phase = 'roll'; return; }
      }
      if (S.ask && S.phase === 'move') S.phase = 'ask';
    }

    function act(name) {
      switch (name) {
        case 'roll': if (S.phase === 'roll') doRoll(false); break;
        case 'spy': if (S.phase === 'roll' && S.once.spyglass === 'b') doRoll(true); break;
        case 'signal': if (S.phase === 'roll' && S.isl.turns >= 40) { say('The ship sent a boat for you.'); leave(); } break;
        case 'next': if (S.phase === 'left') nextStop(); break;
        case 'sail': if (S.phase === 'shop') { S.n++; newIsland(); } break;
        case 'closeff': S.ff = true; break;
        case 'new': S = fresh(); break;
        default: return;
      }
      save(); render();
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button,[data-dir]');
      if (!b || b.disabled) return;
      if (b.dataset.len && S.phase === 'start') { S.len = +b.dataset.len; S.n = 1; newIsland(); save(); render(); return; }
      if (b.dataset.dir) { chooseDir(b.dataset.dir, b.dataset.cp); save(); render(); return; }
      if (b.dataset.pick && S.phase === 'spy') { S.dice = { use: S.dice[b.dataset.pick] }; afterRoll(); save(); render(); return; }
      if (b.dataset.ask) { answer(b.dataset.ask === 'yes'); save(); render(); return; }
      if (b.dataset.buy && S.phase === 'shop') { buy(b.dataset.buy); save(); render(); return; }
      if (b.dataset.act) act(b.dataset.act);
      var f = root.querySelector('.dr-actions .nb-btn.solid:not(.dr-ghost), .ti-pad button:not(:disabled)');
      if (f) f.focus({ preventScroll: true });
    });
    // The keyboard: Enter or space rolls (the focused button handles itself); the arrow keys and the
    // number pad steer when a direction is wanted.
    var KEYS = { ArrowUp: '0,-1', ArrowDown: '0,1', ArrowLeft: '-1,0', ArrowRight: '1,0', 7: '-1,-1', 8: '0,-1', 9: '1,-1', 4: '-1,0', 6: '1,0', 1: '-1,1', 2: '0,1', 3: '1,1' };
    function onKey(e) {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.target.closest && e.target.closest('input,textarea,dialog[open]')) return;
      var onBtn = e.target.closest && e.target.closest('button');
      if ((e.key === ' ' || e.key === 'Enter') && !onBtn && S.phase === 'roll') { act('roll'); e.preventDefault(); return; }
      var d = KEYS[e.key];
      if (d && (S.phase === 'dir' || (S.phase === 'ask' && S.ask.t === 'turn'))) {
        var b = root.querySelector('.ti-pad button[data-dir="' + d + '"]:not(:disabled)');
        if (b) { chooseDir(d, b.dataset.cp); save(); render(); e.preventDefault(); }
      }
    }
    document.addEventListener('keydown', onKey);
    if (S.phase === 'roll' && S.isl && !S.isl.path.length) S.dice = null;
    // If a saved voyage can't be drawn (an old or damaged save), start a new one rather than hang.
    try { render(); } catch (e) { S = fresh(); save(); render(); }
  }

  Director.register('TI', { mount: mount, brand: BRAND });
})();
