/* MISSION CONTROL plays Drop Words (see /play/director.js), as the opponent you chose
   (/play/opponents.js). It follows play/games/bulls-and-cows.js: the opponent box on the left, the grid
   in the middle, you on the right, then the two word lists, like the printed page.
   - The grid is 8 columns by 6 rows. On a turn you pick a column and type any letter; it drops to the
     lowest empty square. You score the longest word of 3+ letters through it across (left to right)
     and the longest down (top to bottom): 1 point a letter. All 48 squares full ends the game.
   - A coin toss when the game starts decides who is Player 1 and drops first.
   - Words are checked against drop-words.txt: the ENABLE word list (public domain), 3 to 8 letters,
     with rude words taken out. Any of them scores, for you and the opponent.
   - The opponent only aims for common words (the ones marked * in that file, also in SCOWL size 35), so
     it doesn't win with words nobody has heard of. It looks at every column and letter, takes the points
     it can, and tries not to leave you a big word in the square it opens up. Its small random choices come from the game's seed, so a
     reload plays the same way.
   Progress is kept in this browser (localStorage, per code) so a reload picks up where you were. */
(function () {
  'use strict';
  var COLS = 8, ROWS = 6, CELLS = COLS * ROWS;
  var BRAND = { brand: '#3F2A6B', accent: '#F2B53A', paper: '#FBF7EE', ink: '#1C1726' };
  var ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  // How often each letter turns up in English words (rough %), so the opponent's quiet drops look natural.
  var FREQ = { E: 11, A: 8.5, R: 7.6, I: 7.5, O: 7.2, T: 7, N: 6.7, S: 5.7, L: 5.5, C: 4.5, U: 3.6, D: 3.4, P: 3.2, M: 3,
    H: 3, G: 2.5, B: 2.1, F: 1.8, Y: 1.8, W: 1.3, K: 1.1, V: 1, X: .3, Z: .3, J: .2, Q: .2 };

  var dict = null, common = null, dictLoad = null;
  function loadDict() {
    if (!dictLoad) dictLoad = fetch('/play/games/drop-words.txt?v=2').then(function (r) {
      if (!r.ok) throw new Error('word list ' + r.status);
      return r.text();
    }).then(function (t) {
      var all = new Set(), easy = new Set();
      t.toUpperCase().split('\n').forEach(function (w) {
        if (!w || w[0] === '#') return;
        if (w.slice(-1) === '*') { w = w.slice(0, -1); easy.add(w); }
        all.add(w);
      });
      dict = all; common = easy;
      return dict;
    }, function (e) { dictLoad = null; throw e; });
    return dictLoad;
  }

  // The square a letter dropped in column c lands in (row 0 is the top), or -1 if the column is full.
  function landing(cells, c) {
    for (var r = ROWS - 1; r >= 0; r--) if (!cells[r * COLS + c]) return r * COLS + c;
    return -1;
  }
  // The longest word of 3+ letters in one line of squares (idx, in reading order) that uses square at.
  function longest(cells, idx, at, words) {
    var k = idx.indexOf(at), lo = k, hi = k;
    while (lo > 0 && cells[idx[lo - 1]]) lo--;
    while (hi < idx.length - 1 && cells[idx[hi + 1]]) hi++;
    var best = null;
    for (var a = lo; a <= k; a++) for (var b = hi; b >= k; b--) {
      var len = b - a + 1;
      if (len < 3 || (best && len <= best.cells.length)) continue;
      var w = '';
      for (var j = a; j <= b; j++) w += cells[idx[j]];
      if (words.has(w)) best = { w: w, cells: idx.slice(a, b + 1) };
    }
    return best;
  }
  // The words a letter just dropped in square at scores: across, then down.
  function wordsAt(cells, at, words) {
    words = words || dict;
    var r = Math.floor(at / COLS), c = at % COLS, row = [], col = [], out = [];
    for (var j = 0; j < COLS; j++) row.push(r * COLS + j);
    for (j = 0; j < ROWS; j++) col.push(j * COLS + c);
    var a = longest(cells, row, at, words), d = longest(cells, col, at, words);
    if (a) out.push({ w: a.w, p: a.w.length, dir: 'across', cells: a.cells });
    if (d) out.push({ w: d.w, p: d.w.length, dir: 'down', cells: d.cells });
    return out;
  }
  function gain(cells, at, l) {
    cells[at] = l;
    var ws = wordsAt(cells, at, common), p = 0;
    for (var k = 0; k < ws.length; k++) p += ws[k].p;
    cells[at] = '';
    return p;
  }
  // The most points the next player could score with one drop.
  function bestReply(cells) {
    var top = 0;
    for (var c = 0; c < COLS; c++) {
      var at = landing(cells, c);
      if (at < 0) continue;
      for (var k = 0; k < 26; k++) { var g = gain(cells, at, ABC[k]); if (g > top) top = g; }
    }
    return top;
  }
  // The opponent's drop: points now, minus most of what it would hand you next, plus a little seeded noise.
  function botMove(cells, seed, n) {
    var rnd = Director.rng(seed + ':bot:' + n), best = null;
    for (var c = 0; c < COLS; c++) {
      var at = landing(cells, c);
      if (at < 0) continue;
      for (var k = 0; k < 26; k++) {
        var l = ABC[k], g = gain(cells, at, l);
        cells[at] = l;
        var risk = bestReply(cells);
        cells[at] = '';
        var v = g * 1.1 - risk * 0.65 + FREQ[l] / 22 + rnd() * 1.4;
        if (!best || v > best.v) best = { v: v, at: at, l: l };
      }
    }
    return best;
  }

  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function pts(n) { return n + (n === 1 ? ' point' : ' points'); }
  function said(ws) {
    return ws.length ? ws.map(function (x) { return x.w + ' ' + x.dir + ', ' + pts(x.p); }).join(', and ') + '.' : 'No word.';
  }

  // This game's own styles (the shared Mission Control styles are in /play/index.html).
  var CSS = '' +
    '.dw-play{display:grid;justify-items:center;gap:12px}' +
    '.dw-board{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;width:100%;max-width:470px}' +
    '.dw-col{display:grid;grid-template-rows:20px repeat(6,1fr);gap:4px;padding:0;border:0;border-radius:8px;background:none;cursor:pointer;font:inherit;color:inherit}' +
    '.dw-col:disabled{cursor:default}' +
    '.dw-col>b{font:800 12px/20px Arial,sans-serif;color:var(--muted);text-align:center}' +
    '.dw-col.on>b{color:var(--brand)}' +
    '.dw-col:not(:disabled):hover .dw-c.land,.dw-col:focus-visible .dw-c.land{background:color-mix(in srgb,var(--accent) 35%,#fff)}' +
    '.dw-col:focus-visible{outline:3px solid var(--accent);outline-offset:2px}' +
    '.dw-c{display:flex;align-items:center;justify-content:center;aspect-ratio:1;border:1.5px solid #181a18;border-radius:6px;background:#fff;font:700 clamp(17px,4.6vw,26px)/1 Arial,sans-serif;color:#181a18}' +
    '.dw-c.empty{border-color:#cfd2cf;background:#fafaf8}' +
    '.dw-c.land{border:2px dashed var(--accent);background:#fff}' +
    '.dw-col.on .dw-c.land{border-style:solid;box-shadow:0 0 0 3px var(--accent);background:var(--paper);color:var(--brand)}' +
    '.dw-c.word{background:var(--brand);border-color:var(--brand);color:#fff}' +
    '.dw-c.new{box-shadow:0 0 0 3px var(--accent)}' +
    '.dw-c.opp{color:var(--brand)}.dw-c.word.opp{color:#fff}' +
    '.dw-keys{display:grid;gap:6px;width:100%;max-width:470px}' +
    '.dw-keys div{display:flex;justify-content:center;gap:5px}' +
    '.dw-keys button{flex:1 1 0;max-width:42px;min-height:44px;padding:0;border:2px solid var(--brand);border-radius:7px;background:#fff;color:var(--ink);font:700 18px/1 Arial,sans-serif;cursor:pointer}' +
    '.dw-keys button.on{background:var(--accent)}' +
    '.dw-keys button:hover:not(:disabled),.dw-keys button:focus-visible{background:var(--accent);outline:none}' +
    '.dw-keys button:disabled{opacity:.3;cursor:default}' +
    '.dw-tip{margin:0;font:700 13px/1.3 Arial,sans-serif;color:var(--muted);text-align:center}' +
    '.dw-lists{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}' +
    '.dw-list{width:100%;border-collapse:separate;border-spacing:0;border:1.5px solid #181a18;border-radius:8px;overflow:hidden;font:700 14px/1.2 Arial,sans-serif;table-layout:fixed}' +
    '.dw-list th,.dw-list td{padding:6px 10px;border-bottom:1px solid #c9ccc9;text-align:left}' +
    '.dw-list thead th{border-bottom:1.5px solid #181a18;font-size:13px}' +
    '.dw-list thead th div{display:flex;align-items:center;gap:8px;min-width:0}' +
    '.dw-list thead th span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.dw-list td.p,.dw-list th.p{width:58px;border-left:1.5px solid #181a18;text-align:center}' +
    '.dw-list.p1 td.p{background:#e2e2e2}' +
    '.dw-list td small{font-size:11px;font-weight:700;letter-spacing:.05em;color:var(--muted);margin-left:6px;text-transform:uppercase}' +
    '.dw-list tbody td.none{color:var(--muted);font-weight:600}' +
    '.dw-list tfoot th,.dw-list tfoot td{border-bottom:0;border-top:1.5px solid #181a18;font-size:13px;letter-spacing:.06em}' +
    '.dw-list tfoot td.p{font-size:20px}' +
    '.dw-list tfoot th{text-align:right}' +
    '@media (max-width:620px){.dw-lists{grid-template-columns:1fr}.dw-keys div{gap:3px}.dw-keys button{min-height:42px;font-size:16px}.dw-board{gap:3px}.dw-col{gap:3px}}';
  function style() {
    if (document.getElementById('dw-style')) return;
    var st = document.createElement('style'); st.id = 'dw-style'; st.textContent = CSS; document.head.appendChild(st);
  }

  function mount(el, pageCode, opp, opts) {
    style();
    var root = el;
    for (var k in BRAND) root.style.setProperty('--' + k, BRAND[k]);
    if (!dict) {
      root.innerHTML = '<p class="dw-tip">Opening the word list…</p>';
      loadDict().then(function () { if (root.isConnected) mount(el, pageCode, opp, opts); },
        function (e) { root.innerHTML = '<p class="dr-err">Could not load the word list (' + esc(e.message) + '). Reload the page to try again.</p>'; });
      return;
    }
    var OPP = esc((opp && opp.short) || 'Your opponent');
    var RAWNAME = String((opts && opts.name) || '').trim() || 'You';
    var NAME = esc(RAWNAME);
    var KEY = 'director:' + pageCode;
    var WORD = Director.parse(pageCode).word;
    var state;
    function fresh() {
      var seed = WORD ? Director.newSeed() : pageCode;
      return { v: 1, game: 'DW', seed: seed, first: Director.rng(seed + ':first')() < 0.5 ? 'you' : 'opp', cells: Array(CELLS).fill(''), moves: [] };
    }
    try { state = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { state = fresh(); }
    if (state.v !== 1 || state.game !== 'DW' || !Array.isArray(state.cells) || state.cells.length !== CELLS || !Array.isArray(state.moves)) state = fresh();
    function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage is optional */ } }

    var other = function (w) { return w === 'you' ? 'opp' : 'you'; };
    function turn() { return state.moves.length % 2 ? other(state.first) : state.first; }
    function num(w) { return w === state.first ? 1 : 2; }
    function nm(w) { return w === 'you' ? NAME : OPP; }
    function over() { return state.moves.length >= CELLS; }
    function total(w) {
      return state.moves.reduce(function (t, m) { return m.by === w ? t + m.words.reduce(function (s, x) { return s + x.p; }, 0) : t; }, 0);
    }
    function longestWord(w) {
      var b = 0;
      state.moves.forEach(function (m) { if (m.by === w) m.words.forEach(function (x) { b = Math.max(b, x.p); }); });
      return b;
    }
    // Most points wins; a tie goes to the longest single word.
    function winner() {
      var a = total('you'), b = total('opp');
      if (a !== b) return a > b ? 'you' : 'opp';
      var la = longestWord('you'), lb = longestWord('opp');
      return la > lb ? 'you' : lb > la ? 'opp' : '';
    }

    var sel = -1, entry = ''; // the column you picked and the letter you typed (not saved until you drop)

    function drop(at, l, by) {
      state.cells[at] = l;
      var ws = wordsAt(state.cells, at);
      state.moves.push({ at: at, l: l, by: by, words: ws.map(function (x) { return { w: x.w, p: x.p, dir: x.dir, cells: x.cells }; }) });
    }

    function badge(w) { return '<i class="sc-p' + (num(w) === 1 ? ' p1' : '') + '">' + num(w) + '</i>'; }

    function board(yours) {
      var last = state.moves[state.moves.length - 1], lit = {}, by = {};
      if (last) last.words.forEach(function (x) { x.cells.forEach(function (i) { lit[i] = 1; }); });
      state.moves.forEach(function (m) { by[m.at] = m.by; });
      var cols = '';
      for (var c = 0; c < COLS; c++) {
        var land = landing(state.cells, c), cells = '';
        for (var r = 0; r < ROWS; r++) {
          var i = r * COLS + c, v = state.cells[i], cls = 'dw-c';
          if (v) cls += (lit[i] ? ' word' : '') + (last && last.at === i ? ' new' : '') + (by[i] === 'opp' ? ' opp' : '');
          else if (i === land && yours) { cls += ' land'; v = c === sel ? entry : ''; }
          else cls += ' empty';
          cells += '<span class="' + cls + '">' + (v || '') + '</span>';
        }
        var off = !yours || land < 0;
        cols += '<button type="button" class="dw-col' + (c === sel && yours ? ' on' : '') + '" data-col="' + c + '"' + (off ? ' disabled' : '') +
          ' aria-label="Column ' + (c + 1) + (land < 0 ? ', full' : '') + '"><b>' + (c + 1) + '</b>' + cells + '</button>';
      }
      return '<div class="dw-board" role="grid" aria-label="The grid, 8 columns by 6 rows">' + cols + '</div>';
    }
    function keys(on) {
      var rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
      return '<div class="dw-keys">' + rows.map(function (row) {
        return '<div>' + row.split('').map(function (l) {
          return '<button type="button" data-l="' + l + '"' + (l === entry ? ' class="on"' : '') + (on ? '' : ' disabled') + '>' + l + '</button>';
        }).join('') + '</div>';
      }).join('') + '</div>';
    }
    // The word lists, like the printed page: player 1 first.
    function lists() {
      var order = state.first === 'you' ? ['you', 'opp'] : ['opp', 'you'];
      return '<div class="dr-score"><div class="dw-lists">' + order.map(function (w) {
        var rows = '';
        state.moves.forEach(function (m) {
          if (m.by === w) m.words.forEach(function (x) { rows += '<tr><td>' + x.w + '<small>' + x.dir + '</small></td><td class="p">' + x.p + '</td></tr>'; });
        });
        if (!rows) rows = '<tr><td class="none" colspan="2">No words yet</td></tr>';
        return '<table class="dw-list' + (num(w) === 1 ? ' p1' : '') + '"><thead><tr><th><div>' + badge(w) + '<span>' + nm(w) + '</span></div></th><th class="p">PTS</th></tr></thead>' +
          '<tbody>' + rows + '</tbody><tfoot><tr><th>TOTAL</th><td class="p">' + total(w) + '</td></tr></tfoot></table>';
      }).join('') + '</div><p>1 point for every letter of every word you finish. When all 48 squares are full, the most points wins.</p></div>';
    }

    var FULL = esc((opp && opp.name) || OPP), IMG = esc((opp && opp.img) || '');
    function oppBox(line, role) {
      return '<aside class="dr-opp" aria-label="' + FULL + ', ' + role + '">' +
        '<p class="dr-say" aria-live="polite">' + line + '</p>' +
        '<div class="dr-opp-id">' +
        (IMG ? '<button type="button" class="mc-face" id="mc-face" aria-label="About ' + FULL + '"><img src="' + IMG + '" alt="" width="96" height="96"></button>' : '') +
        '<div><span>' + role.toUpperCase() + '</span><b>' + FULL + '</b>' +
        '<small>Player ' + num('opp') + '</small></div></div></aside>';
    }
    function meBox(role) {
      return '<aside class="dr-opp dr-me" aria-label="You, ' + role + '">' +
        '<div class="dr-opp-id"><span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span>' +
        '<div><span>' + role.toUpperCase() + '</span><b>' + NAME + '</b><small>Player ' + num('you') + '</small></div></div></aside>';
    }

    var timer = 0;
    function render() {
      clearTimeout(timer);
      var n = state.moves.length, mine = !over() && turn() === 'you', last = state.moves[n - 1];
      // The opponent's turn: it drops a letter after a moment.
      if (!over() && !mine) timer = setTimeout(function () {
        if (!root.isConnected || over() || turn() !== 'opp' || state.moves.length !== n) return;
        var m = botMove(state.cells, state.seed, n);
        drop(m.at, m.l, 'opp'); save(); render();
      }, 1100);
      var line = '', acts = '', fan = '';
      var col = function (m) { return (m.at % COLS) + 1; };
      if (!n) line = state.first === 'you' ? NAME + ', you won the coin toss, so you drop first.' : 'I won the coin toss, so I drop first.';
      else if (last.by === 'opp') line = 'I dropped ' + last.l + ' in column ' + col(last) + '. ' + said(last.words);
      else line = 'You dropped ' + last.l + ' in column ' + col(last) + '. ' + said(last.words);
      if (over()) {
        var a = total('you'), b = total('opp'), w = winner(), tie = a === b;
        line += ' The grid is full. <b class="dr-win">' + (w === 'you' ? 'Congratulations, you beat me ' + a + ' to ' + b + (tie ? ' with the longest word.' : '.')
          : w === 'opp' ? 'I win! ' + b + ' to ' + a + (tie ? ' with the longest word.' : '.') : 'It\'s a tie at ' + a + '.') + '</b>';
        acts = '<button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>';
        if (!state.ff) fan = fanfare(a, b, w);
      } else if (mine) {
        line += ' <b>' + (sel < 0 && !entry ? 'Your turn: tap a column and pick a letter.' : sel < 0 ? 'Now tap a column for your ' + entry + '.' : !entry ? 'Now pick a letter.' : 'Drop it, or change the letter or column.') + '</b>';
        if (sel >= 0 && entry) acts = '<button type="button" class="nb-btn solid big" data-act="drop">DROP ' + entry + ' IN COLUMN ' + (sel + 1) + '</button>';
      } else line += ' My turn…';
      // Numbers in the bubble are bold, like Baker's Dozen; tags are left alone.
      line = line.replace(/(<[^>]*>)|(\d+)/g, function (m, tag, d) { return tag || '<b>' + d + '</b>'; });
      var body = '<div class="dw-play">' + board(mine) + (over() ? '' : keys(mine)) + '</div>';
      var role = function (w) { return over() ? 'Game over' : turn() === w ? 'Dropping' : 'Waiting'; };
      root.innerHTML = '<div class="dr-stage">' + oppBox(line, role('opp')) +
        '<section class="dr-round"><div class="dr-rhead"><h2>' + (over() ? 'Grid full' : 'Drop ' + (n + 1) + ' of ' + CELLS) + '</h2></div>' + body +
        '<div class="dr-actions">' + (acts || '<span class="nb-btn solid big dr-ghost" aria-hidden="true">&nbsp;</span>') + '</div></section>' +
        meBox(role('you')) + '</div>' + lists() + fan;
      if (fan) { var nb = root.querySelector('.dr-fan [data-act="new"]'); if (nb) nb.focus({ preventScroll: true }); }
    }

    // The end of the game: the same fanfare card as Baker's Dozen.
    function fanfare(a, b, w) {
      var youWon = w === 'you', hi = Math.max(a, b), lo = Math.min(a, b), rain = '';
      if (youWon) {
        var C = ['#E2483D', '#2F8FD8', '#F2C230', '#3BAA5C', '#FFFFFF', BRAND.accent], rnd = Director.rng(state.seed + ':fan');
        for (var i = 0; i < 70; i++) rain += '<i style="left:' + (rnd() * 100).toFixed(1) + '%;background:' + C[i % C.length] +
          ';animation-delay:' + (rnd() * 1.6).toFixed(2) + 's;animation-duration:' + (2.2 + rnd() * 1.8).toFixed(2) + 's;--r:' + Math.round(rnd() * 360) + 'deg"></i>';
      }
      var face = youWon || !w ? '<span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span>' : (IMG ? '<img src="' + IMG + '" alt="">' : '');
      return '<div class="dr-fan' + (youWon ? ' won' : ' lost') + '" role="dialog" aria-modal="true" aria-labelledby="dr-fan-h">' +
        (rain ? '<div class="dr-rain" aria-hidden="true">' + rain + '</div>' : '') +
        '<div class="dr-fan-card">' + face + '<p class="dr-fan-k">GAME OVER</p>' +
        '<h2 id="dr-fan-h">' + (youWon ? 'YOU WIN, ' + esc(RAWNAME.toUpperCase()) + '!' : w ? FULL.toUpperCase() + ' WINS' : 'A TIE!') + '</h2>' +
        '<p class="dr-fan-s"><b>' + hi + '</b> to <b>' + lo + '</b></p>' +
        '<p class="dr-fan-l">' + (youWon ? 'Congratulations, you beat me.' : w ? 'Good game. Rematch?' : 'Dead even. Rematch?') + '</p>' +
        '<div class="dr-fan-b"><button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>' +
        '<button type="button" class="nb-btn" data-act="closeff">SEE THE BOARD</button></div></div></div>';
    }

    function mineNow() { return !over() && turn() === 'you'; }
    function pick(c) {
      if (!mineNow() || c < 0 || c >= COLS || landing(state.cells, c) < 0) return;
      sel = c; render();
    }
    function letter(l) {
      if (!mineNow()) return;
      entry = l; render();
      var b = root.querySelector('.dr-actions .nb-btn.solid:not(.dr-ghost)');
      if (b) b.focus({ preventScroll: true });
    }
    function act(name) {
      switch (name) {
        case 'drop':
          if (!mineNow() || sel < 0 || !entry) return;
          var at = landing(state.cells, sel);
          if (at < 0) return;
          drop(at, entry, 'you'); sel = -1; entry = '';
          break;
        case 'new': state = fresh(); sel = -1; entry = ''; break;
        case 'closeff': state.ff = true; break;
        default: return;
      }
      save(); render();
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.col) return pick(+b.dataset.col);
      if (b.dataset.l) return letter(b.dataset.l);
      if (b.dataset.act) act(b.dataset.act);
    });
    // The keyboard works too: 1 to 8 (or the arrow keys) pick a column, a letter key types it, Enter drops it.
    function onKey(e) {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.target.closest && e.target.closest('input,textarea,dialog[open]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button')) return; // the button handles it
      if (!mineNow()) return;
      if (/^[1-8]$/.test(e.key)) { pick(+e.key - 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        var d = e.key === 'ArrowLeft' ? -1 : 1, c = sel < 0 ? (d > 0 ? -1 : COLS) : sel;
        for (var s = 0; s < COLS; s++) { c = (c + d + COLS) % COLS; if (landing(state.cells, c) >= 0) break; }
        pick(c); e.preventDefault();
      }
      else if (/^[a-z]$/i.test(e.key)) { letter(e.key.toUpperCase()); e.preventDefault(); }
      else if (e.key === 'Backspace' && entry) { entry = ''; render(); e.preventDefault(); }
      else if (e.key === 'Enter' && sel >= 0 && entry) { act('drop'); e.preventDefault(); }
    }
    document.addEventListener('keydown', onKey);
    render();
  }

  Director.register('DW', { mount: mount, wordsAt: wordsAt, botMove: botMove, landing: landing, loadDict: loadDict, brand: BRAND });
})();
