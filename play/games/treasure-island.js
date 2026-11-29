/* MISSION CONTROL plays Treasure Island (see /play/director.js), as the opponent you chose
   (/play/opponents.js). It follows play/games/bulls-and-cows.js: the opponent box on the left, the round
   in the middle, you on the right, then the BURIED AT strip and the points table, like the printed page.
   - The island: every printed page has its own code (SKULL4...), and the island is made from that code by
     /studio/generators/treasure-island/island.js, so this page shows the very map on your page. The game
     word ISLAND8 (the notebook's PLAY button) makes a new random island every game.
   - The printed page is one game of four rounds. A coin toss decides who is Player 1: Player 1 buries the
     treasure in rounds 1 and 3 and digs in rounds 2 and 4.
   - When the opponent buries, the square comes from the game's seed (state.seed, fresh for every game).
     You tap squares to dig, and the page answers HOT (1 pace), WARM (2) or COLD (3 or more).
   - When you bury, you tap your square first. The page answers the opponent's digs from it; the opponent
     only ever hears the answers. It digs a square that fits every answer so far (at random among them,
     from the seed), one dig a second, the way a careful player would.
   - Ten digs a round. The burier scores 1 point per dig, or 12 if the treasure is not found.
     Most points after round 4 wins; a tie goes to whoever found a treasure in the fewest digs.
   Progress is kept in this browser (localStorage, per code) so a reload picks up where you were. */
(function () {
  'use strict';
  var ROUNDS = 4, DIGS = 10, MISS = 12;
  var BRAND = { brand: '#14505E', accent: '#E0A526', paper: '#FBF3DF', ink: '#1E1A14' };
  var WORD = { hot: 'HOT', warm: 'WARM', cold: 'COLD', found: 'FOUND' };
  var SRC = ['/studio/generators/treasure-island/island.js', '/studio/generators/treasure-island/sheet.js'];

  // The map maker is shared with the printed pages; load it once.
  var ready = null;
  function loadMaps() {
    if (window.TISheet) return Promise.resolve();
    if (!ready) ready = SRC.reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (ok, bad) {
          var s = document.createElement('script'); s.src = src + '?v=1'; s.onload = ok;
          s.onerror = function () { bad(new Error('Could not load the map. Check your connection and try again.')); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
    return ready;
  }

  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function digs(n) { return n + (n === 1 ? ' dig' : ' digs'); }

  // The opponent's treasure in round r: a land square (not a landmark), from the seed.
  function buryFor(isl, seed, r) { return isl.spots[Math.floor(Director.rng(seed + ':bury:' + r)() * isl.spots.length)]; }
  // The opponent's next dig when you bury: a square that fits every answer so far, at random.
  function botDig(isl, seed, r, history) {
    var dug = {};
    history.forEach(function (h) { dug[h.i] = 1; });
    var fits = isl.spots.filter(function (q) {
      return !dug[q] && history.every(function (h) { return TIMap.clue(q, h.i) === h.k; });
    });
    var list = fits.length ? fits : isl.spots.filter(function (q) { return !dug[q]; });
    return list[Math.floor(Director.rng(seed + ':dig:' + r + ':' + history.length)() * list.length)];
  }

  // This game's own styles (the shared Mission Control styles are in /play/index.html).
  var CSS = '' +
    '.ti-board{position:relative;width:100%;max-width:470px;margin:0 auto;aspect-ratio:1}' +
    '.ti-board>svg{position:absolute;inset:0;width:100%;height:100%}' +
    '.ti-cells{position:absolute;left:5.66%;top:5.66%;right:0;bottom:0;display:grid;grid-template-columns:repeat(10,1fr);grid-template-rows:repeat(10,1fr)}' +
    '.ti-cells>*{display:flex;align-items:center;justify-content:center;margin:0;padding:0;border:0;background:none;font:800 clamp(13px,3.6vw,20px)/1 Arial,sans-serif;color:#181a18;min-width:0;min-height:0}' +
    '.ti-cells button{cursor:pointer;border-radius:3px}' +
    '.ti-cells button:hover,.ti-cells button:focus-visible{background:color-mix(in srgb,var(--accent) 45%,transparent);outline:none}' +
    '.ti-cells .hot{background:#c0392b;color:#fff}' +
    '.ti-cells .warm{background:var(--accent);color:#181a18}' +
    '.ti-cells .cold{color:#7a7f7a;font-weight:400}' +
    '.ti-cells .found,.ti-cells .gold{background:var(--brand);color:#fff;border-radius:50%;box-shadow:0 0 0 3px var(--accent)}' +
    '.ti-cells .pick{background:var(--accent);box-shadow:inset 0 0 0 3px var(--brand)}' +
    '.ti-cells .last{box-shadow:0 0 0 3px var(--brand)}' +
    '.ti-key{display:flex;align-items:center;justify-content:center;gap:6px 14px;flex-wrap:wrap;margin:10px 0 0;font:700 13px/1 Arial,sans-serif;color:var(--muted)}' +
    '.ti-key span{display:inline-flex;align-items:center;gap:5px}' +
    '.ti-key i{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:3px;font:800 12px/1 Arial,sans-serif;font-style:normal;border:1px solid #c9ccc9}' +
    '.ti-key i.hot{background:#c0392b;color:#fff;border-color:#c0392b}.ti-key i.warm{background:var(--accent);border-color:var(--accent);color:#181a18}.ti-key i.cold{color:#7a7f7a}' +
    '.ti-name{margin:0 0 8px;text-align:center;font:800 12px/1.2 Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}' +
    '.ti-mine{display:flex;align-items:center;justify-content:center;margin-top:6px;min-width:64px;height:40px;padding:0 10px;border:2px solid var(--brand);border-radius:6px;background:var(--paper);font:700 20px/1 Arial,sans-serif}' +
    '.ti-strip ol{grid-template-columns:repeat(4,minmax(0,1fr))!important}' +
    '.ti-strip u{width:100%!important;max-width:110px}' +
    '.ti-pts{width:100%;border-collapse:separate;border-spacing:0;border:1.5px solid #181a18;border-radius:8px;overflow:hidden;table-layout:fixed;font:700 11px/1.1 Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase}' +
    '.ti-pts th,.ti-pts td{height:42px;padding:0 4px;border-right:1px solid #181a18;border-bottom:1px solid #181a18;text-align:center}' +
    '.ti-pts tr>:last-child{border-right:0}.ti-pts tbody tr:last-child>*{border-bottom:0}' +
    '.ti-pts thead th{height:24px}.ti-pts thead th.on{background:var(--accent)}' +
    '.ti-pts .l{width:118px;text-align:left}.ti-pts .l div{display:flex;align-items:center;gap:6px}' +
    '.ti-pts .l span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-transform:none;letter-spacing:0;font-size:13px}' +
    '.ti-pts td{font-size:18px;letter-spacing:0}' +
    '.ti-pts tr.p1 td{background:#e2e2e2}' +
    '.ti-pts td.x{background:repeating-linear-gradient(135deg,#fff 0 6px,#d9d9d9 6px 8px)}' +
    '.ti-pts tr.p1 td.x{background:repeating-linear-gradient(135deg,#e2e2e2 0 6px,#c8c8c8 6px 8px)}' +
    '.ti-pts td.t{border-left:2px solid #181a18;font-size:20px}' +
    '@media (max-width:620px){.ti-pts .l{width:78px}.ti-pts .l span{font-size:12px}.ti-wide{display:none}.ti-pts td{font-size:15px}}';
  function style() {
    if (document.getElementById('ti-style')) return;
    var st = document.createElement('style'); st.id = 'ti-style'; st.textContent = CSS; document.head.appendChild(st);
  }

  function mount(el, pageCode, opp, opts) {
    for (var b in BRAND) el.style.setProperty('--' + b, BRAND[b]);
    if (!window.TISheet) {
      el.innerHTML = '<p class="dr-say">Unrolling the map…</p>';
      loadMaps().then(function () { if (el.isConnected) mount(el, pageCode, opp, opts); }, function (e) { el.innerHTML = '<p class="dr-say">' + esc(e.message) + '</p>'; });
      return;
    }
    style();
    var OPP = esc((opp && opp.short) || 'Your opponent');
    var RAWNAME = String((opts && opts.name) || '').trim() || 'You';
    var NAME = esc(RAWNAME);
    var KEY = 'director:' + pageCode;
    var RANDOM = Director.parse(pageCode).word; // the game word: a new island every game
    var state;
    function fresh() {
      var seed = Director.newSeed();
      return { v: 1, game: 'TI', round: 1, rounds: {}, seed: seed, first: Director.rng(seed + ':first')() < 0.5 ? 'you' : 'opp' };
    }
    try { state = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { state = fresh(); }
    if (state.v !== 1 || state.game !== 'TI' || !state.rounds || !state.seed) state = fresh();
    function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage is optional */ } }
    function rd(r) { return state.rounds[r] || (state.rounds[r] = { ds: [], done: false, mine: -1 }); }
    function isl() { return TIMap.island(RANDOM ? 'RANDOM-' + state.seed : pageCode); }

    function maker(r) { return r % 2 ? state.first : (state.first === 'you' ? 'opp' : 'you'); } // the burier
    function num(w) { return w === state.first ? 1 : 2; }
    function nm(w) { return w === 'you' ? NAME : OPP; }
    function treasure(r) { return maker(r) === 'opp' ? buryFor(isl(), state.seed, r) : rd(r).mine; }
    function found(r) { var x = rd(r), l = x.ds[x.ds.length - 1]; return !!l && l.k === 'found'; }
    function points(r) {
      var x = rd(r);
      if (!x.done) return null;
      var p = { you: 0, opp: 0 };
      p[maker(r)] = found(r) ? x.ds.length : MISS;
      return p;
    }
    function totals(upTo) {
      var t = { you: 0, opp: 0 };
      for (var r = 1; r <= upTo; r++) { var p = points(r); if (p) { t.you += p.you; t.opp += p.opp; } }
      return t;
    }
    function best(w) {
      var b = 99;
      for (var r = 1; r <= ROUNDS; r++) if (maker(r) !== w && rd(r).done && found(r)) b = Math.min(b, rd(r).ds.length);
      return b;
    }
    function winner() {
      var t = totals(ROUNDS);
      if (t.you !== t.opp) return t.you > t.opp ? 'you' : 'opp';
      var a = best('you'), c = best('opp');
      return a < c ? 'you' : c < a ? 'opp' : '';
    }

    var root = el;
    var pick = -1; // the square you tapped to bury in, before you confirm

    function badge(w) { return '<i class="sc-p' + (num(w) === 1 ? ' p1' : '') + '">' + num(w) + '</i>'; }

    // The map with a layer of squares on top: buttons where you can dig or bury, the answers where dug.
    // mode: 'dig' (you dig), 'bury' (you pick your square) or '' (watch).
    function board(r, x, mode) {
      var I = isl(), dug = {}, cells = '', reveal = x.done ? treasure(r) : -1;
      x.ds.forEach(function (h, n) { dug[h.i] = { k: h.k, last: n === x.ds.length - 1 }; });
      for (var i = 0; i < 100; i++) {
        var sq = TIMap.name(i), d = dug[i];
        if (d) {
          var txt = d.k === 'hot' ? 'H' : d.k === 'warm' ? 'W' : d.k === 'cold' ? '&#10005;' : 'X';
          cells += '<span class="' + d.k + (d.last && !x.done ? ' last' : '') + '" title="' + sq + ': ' + WORD[d.k] + '">' + txt + '</span>';
        } else if (i === reveal) cells += '<span class="gold" title="The treasure was in ' + sq + '">X</span>';
        else if (mode === 'bury' && i === pick) cells += '<button type="button" class="pick" data-sq="' + i + '" aria-label="' + sq + ', chosen">X</button>';
        else if (mode && I.spots.indexOf(i) >= 0) cells += '<button type="button" data-sq="' + i + '" aria-label="' + (mode === 'dig' ? 'Dig ' : 'Bury in ') + sq + '"></button>';
        else if (mode === '' && i === x.mine && maker(r) === 'you') cells += '<span class="pick" title="Your treasure">X</span>';
        else cells += '<span></span>';
      }
      var key = '<p class="ti-key"><span><i class="hot">H</i> hot, 1 pace</span><span><i class="warm">W</i> warm, 2</span><span><i class="cold">&#10005;</i> cold, 3+</span></p>';
      return '<p class="ti-name">Map of ' + esc(I.name) + '</p><div class="ti-board">' + TISheet.map(I) + '<div class="ti-cells">' + cells + '</div></div>' + key;
    }

    function strip(r) {
      var li = '';
      for (var c = 1; c <= ROUNDS; c++) {
        var x = rd(c), v = x.done ? TIMap.name(treasure(c)) : (maker(c) === 'you' && x.mine >= 0 ? TIMap.name(x.mine) : '');
        li += '<li' + (c === r ? ' class="on"' : '') + '><span><span class="sc-wide">Round </span>' + c + '</span><u>' + v + '</u></li>';
      }
      return '<section class="dr-strip ti-strip"><h3>Buried at</h3><ol>' + li + '</ol></section>';
    }
    function scoreBox(r) {
      var order = state.first === 'you' ? ['you', 'opp'] : ['opp', 'you'];
      var head = '<th class="l">Players</th>';
      for (var c = 1; c <= ROUNDS; c++) head += '<th' + (c === r ? ' class="on"' : '') + '><span class="ti-wide">Round </span>' + c + '</th>';
      head += '<th>Total</th>';
      var rows = order.map(function (w) {
        var cells = '', t = 0;
        for (var c = 1; c <= ROUNDS; c++) {
          var p = points(c);
          if (maker(c) !== w) cells += '<td class="x"></td>';
          else { cells += '<td>' + (p ? p[w] : '') + '</td>'; if (p) t += p[w]; }
        }
        return '<tr' + (num(w) === 1 ? ' class="p1"' : '') + '><th class="l"><div>' + badge(w) + '<span>' + nm(w) + '</span></div></th>' + cells + '<td class="t">' + (rd(1).done ? t : '') + '</td></tr>';
      }).join('');
      return '<div class="dr-score"><table class="ti-pts"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table>' +
        '<p>The burier scores a point for every dig, or ' + MISS + ' if the treasure is not found in ' + DIGS + '. Most points after round ' + ROUNDS + ' wins.</p></div>';
    }

    var FULL = esc((opp && opp.name) || OPP), IMG = esc((opp && opp.img) || '');
    function oppBox(line, role, r) {
      return '<aside class="dr-opp" aria-label="' + FULL + ', ' + role + '">' +
        '<p class="dr-say" aria-live="polite">' + line + '</p>' +
        '<div class="dr-opp-id">' +
        (IMG ? '<button type="button" class="mc-face" id="mc-face" aria-label="About ' + FULL + '"><img src="' + IMG + '" alt="" width="96" height="96"></button>' : '') +
        '<div><span>' + role.toUpperCase() + ' - ROUND ' + r + '</span><b>' + FULL + '</b>' +
        '<small>Player ' + num('opp') + '</small></div></div></aside>';
    }
    function meBox(role, r, sq) {
      return '<aside class="dr-opp dr-me" aria-label="You, ' + role + '">' +
        '<div class="dr-opp-id"><span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span>' +
        '<div><span>' + role.toUpperCase() + ' - ROUND ' + r + '</span><b>' + NAME + '</b><small>Player ' + num('you') + '</small></div></div>' +
        (sq >= 0 ? '<div class="ti-mine" aria-label="Your treasure is in ' + TIMap.name(sq) + '">' + TIMap.name(sq) + '</div>' : '') + '</aside>';
    }

    var timer = 0;
    function render() {
      var r = state.round, x = rd(r), youBury = maker(r) === 'you';
      clearTimeout(timer);
      if (youBury && x.mine >= 0 && !x.done) timer = setTimeout(function () {
        if (!root.isConnected || state.round !== r || rd(r).done) return;
        oppDig(r); save(); render();
      }, 1100);
      var line = '', acts = '', body = '', fan = '';
      var opening = r === 1 && !x.ds.length && x.mine < 0;
      var lead = '';
      if (r > 1) { var so = totals(r - 1); lead = 'Round ' + r + '. ' + (so.you > so.opp ? 'You lead ' + so.you + ' to ' + so.opp : so.opp > so.you ? 'I lead ' + so.opp + ' to ' + so.you : 'We\'re tied at ' + so.you) + '. '; }
      var last = x.ds[x.ds.length - 1];
      if (!youBury) {
        // The opponent buried the treasure; you dig.
        body = board(r, x, x.done ? '' : 'dig');
        if (!x.done) {
          if (opening) line = 'I won the coin toss, so I buried the treasure. You\'re the digger. <b>Tap a square to dig.</b> I\'ll say HOT (1 pace away), WARM (2) or COLD (3 or more). Every dig is a point for me.';
          else if (last) line = TIMap.name(last.i) + ': ' + WORD[last.k] + '. <b>Dig again.</b>' + (x.ds.length === DIGS - 1 ? ' Last dig!' : '');
          else line = lead + 'I buried a new treasure. <b>Tap a square to dig.</b>';
        } else line = found(r) ? 'Yes, I buried it in ' + TIMap.name(treasure(r)) + '. You found it in ' + digs(x.ds.length) + ', so I score ' + x.ds.length + '.'
          : 'Out of digs! The treasure was in ' + TIMap.name(treasure(r)) + ', so I score ' + MISS + '.';
      } else if (x.mine < 0) {
        body = board(r, x, 'bury');
        line = (opening ? NAME + ', you won the coin toss, so you bury the treasure. ' : lead) + '<b>Tap a land square to bury it.</b> Not in the sea or under a landmark. I won\'t peek: I only hear hot, warm or cold.';
        acts = pick >= 0 ? '<button type="button" class="nb-btn solid big" data-act="bury">BURY IT IN ' + TIMap.name(pick) + '</button>' : '';
      } else {
        body = board(r, x, '');
        if (!x.done) line = last ? 'I dug ' + TIMap.name(last.i) + '. ' + WORD[last.k] + '. Thinking…' : 'Your treasure is buried. My first dig is coming…';
        else line = found(r) ? 'Got it! Your treasure was in ' + TIMap.name(x.mine) + '. I found it in ' + digs(x.ds.length) + ', so you score ' + x.ds.length + '.'
          : 'I\'m out of digs. Your treasure was in ' + TIMap.name(x.mine) + ', so you score ' + MISS + '.';
      }
      if (x.done) {
        if (r === ROUNDS) {
          var t = totals(ROUNDS), w = winner(), tie = t.you === t.opp;
          line += ' <b class="dr-win">' + (w === 'you' ? 'Congratulations, you beat me ' + t.you + ' to ' + t.opp + (tie ? ' on the tiebreak.' : '.')
            : w === 'opp' ? 'I win! ' + t.opp + ' to ' + t.you + (tie ? ' on the tiebreak.' : '.') : 'It\'s a tie at ' + t.you + '.') + '</b>';
          acts = '<button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>';
          if (!state.ff) fan = fanfare(t, w);
        } else acts = '<button type="button" class="nb-btn solid big" data-act="next">START ROUND ' + (r + 1) + '</button>';
      }
      // Numbers and square names in the bubble are bold, like Baker's Dozen; tags are left alone.
      line = line.replace(/(<[^>]*>)|\b([A-J](?:10|[1-9])\b|\d+)/g, function (m, tag, d) { return tag || '<b>' + d + '</b>'; });
      root.innerHTML = '<div class="dr-stage">' + oppBox(line, youBury ? 'Digger' : 'Burier', r) +
        '<section class="dr-round"><div class="dr-rhead"><h2>Round ' + r + '</h2></div>' + body +
        '<div class="dr-actions">' + (acts || '<span class="nb-btn solid big dr-ghost" aria-hidden="true">&nbsp;</span>') + '</div></section>' +
        meBox(youBury ? 'Burier' : 'Digger', r, youBury ? x.mine : -1) + '</div>' + strip(r) + scoreBox(r) + fan;
      if (fan) { var nb = root.querySelector('.dr-fan [data-act="new"]'); if (nb) nb.focus({ preventScroll: true }); }
    }

    function fanfare(t, w) {
      var youWon = w === 'you', hi = Math.max(t.you, t.opp), lo = Math.min(t.you, t.opp), rain = '';
      if (youWon) {
        var C = ['#E0A526', '#F2C230', '#FFFFFF', '#14505E', '#c0392b', '#E8A33D'], rnd = Director.rng(state.seed + ':fan');
        for (var i = 0; i < 70; i++) rain += '<i style="left:' + (rnd() * 100).toFixed(1) + '%;background:' + C[i % C.length] +
          ';animation-delay:' + (rnd() * 1.6).toFixed(2) + 's;animation-duration:' + (2.2 + rnd() * 1.8).toFixed(2) + 's;--r:' + Math.round(rnd() * 360) + 'deg"></i>';
      }
      var face = youWon || !w ? '<span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span>' : (IMG ? '<img src="' + IMG + '" alt="">' : '');
      return '<div class="dr-fan' + (youWon ? ' won' : ' lost') + '" role="dialog" aria-modal="true" aria-labelledby="dr-fan-h">' +
        (rain ? '<div class="dr-rain" aria-hidden="true">' + rain + '</div>' : '') +
        '<div class="dr-fan-card">' + face + '<p class="dr-fan-k">GAME OVER</p>' +
        '<h2 id="dr-fan-h">' + (youWon ? 'YOU WIN, ' + esc(RAWNAME.toUpperCase()) + '!' : w ? FULL.toUpperCase() + ' WINS' : 'A TIE!') + '</h2>' +
        '<p class="dr-fan-s"><b>' + hi + '</b> to <b>' + lo + '</b></p>' +
        '<p class="dr-fan-l">' + (youWon ? 'Congratulations, you beat me.' : w ? 'Good game. Rematch?' : 'Nobody dug faster. Rematch?') + '</p>' +
        '<div class="dr-fan-b"><button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>' +
        '<button type="button" class="nb-btn" data-act="closeff">SEE THE MAP</button></div></div></div>';
    }

    function oppDig(r) {
      var x = rd(r), i = botDig(isl(), state.seed, r, x.ds), k = TIMap.clue(x.mine, i);
      x.ds.push({ i: i, k: k });
      if (k === 'found' || x.ds.length >= DIGS) x.done = true;
    }
    function yourDig(r, i) {
      var x = rd(r);
      if (x.ds.some(function (h) { return h.i === i; })) return;
      var k = TIMap.clue(treasure(r), i);
      x.ds.push({ i: i, k: k });
      if (k === 'found' || x.ds.length >= DIGS) x.done = true;
    }
    function act(name) {
      var r = state.round, x = rd(r);
      switch (name) {
        case 'bury': if (pick < 0 || maker(r) !== 'you' || x.mine >= 0) return; x.mine = pick; pick = -1; break;
        case 'next': if (!x.done || r >= ROUNDS) return; state.round = r + 1; pick = -1; break;
        case 'new': state = fresh(); pick = -1; break;
        case 'closeff': state.ff = true; break;
        default: return;
      }
      save(); render();
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.sq) {
        var i = Number(b.dataset.sq), r = state.round, x = rd(r);
        if (x.done) return;
        if (maker(r) === 'opp') { yourDig(r, i); save(); render(); }
        else if (x.mine < 0) { pick = i; render(); var c = root.querySelector('[data-act="bury"]'); if (c) c.focus({ preventScroll: true }); }
        return;
      }
      if (b.dataset.act) { act(b.dataset.act); var f = root.querySelector('.dr-actions .nb-btn.solid:not(.dr-ghost)'); if (f) f.focus({ preventScroll: true }); }
    });
    render();
  }

  Director.register('TI', { mount: mount, buryFor: buryFor, botDig: botDig, brand: BRAND });
})();
