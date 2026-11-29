/* MISSION CONTROL plays Bulls and Cows (see /play/director.js), as the opponent you chose
   (/play/opponents.js). It follows play/games/bakers-dozen.js: the opponent box on the left, the round
   in the middle, you on the right, then the SECRET CODES strip and the points table, like the printed page.
   The printed page is one game of four rounds. A coin toss when the game starts decides who is Player 1:
   Player 1 makes the code in rounds 1 and 3 and breaks it in rounds 2 and 4.
   - When the opponent makes the code, it comes from the game's seed (state.seed, fresh for every game).
     You type guesses on the keypad (or the keyboard) and the page answers in bulls and cows.
   - When you make the code, you type it first. The page answers the opponent's guesses from it; the
     opponent only ever sees those answers. It guesses a code that fits every answer so far (picked at
     random among them, from the seed), one guess a second, the way a careful player would.
   - Ten guesses a round. The maker scores 1 point per guess, or 12 if the code is not cracked.
     Most points after round 4 wins; a tie goes to whoever cracked a code in the fewest guesses.
   Progress is kept in this browser (localStorage, per code) so a reload picks up where you were. */
(function () {
  'use strict';
  var ROUNDS = 4, GUESSES = 10, MISS = 12;
  var BRAND = { brand: '#1F3A5F', accent: '#E8A33D', paper: '#FBF6EC', ink: '#1B1F24' };

  // Every code of four different digits, 0123 to 9876 (5,040 of them).
  var ALL = [];
  for (var i = 0; i < 10000; i++) { var s = String(i).padStart(4, '0'); if (new Set(s).size === 4) ALL.push(s); }

  // The answer to a guess: bulls (right digit, right spot) and cows (right digit, wrong spot).
  function score(secret, guess) {
    var b = 0, c = 0;
    for (var k = 0; k < 4; k++) { if (guess[k] === secret[k]) b++; else if (secret.indexOf(guess[k]) >= 0) c++; }
    return { b: b, c: c };
  }
  // The opponent's secret code in round r: four different digits, shuffled from the seed.
  function makeCode(seed, r) {
    var next = Director.rng(seed + ':code:' + r), d = '0123456789'.split('');
    for (var k = 9; k > 0; k--) { var j = Math.floor(next() * (k + 1)), t = d[k]; d[k] = d[j]; d[j] = t; }
    return d.slice(0, 4).join('');
  }
  // The opponent's next guess when you make the code: one that fits every answer so far, at random.
  function botGuess(seed, r, history) {
    var fits = ALL.filter(function (code) {
      return history.every(function (h) { var a = score(code, h.g); return a.b === h.b && a.c === h.c; });
    });
    var list = fits.length ? fits : ALL;
    return list[Math.floor(Director.rng(seed + ':guess:' + r + ':' + history.length)() * list.length)];
  }

  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function bc(a) {
    return a.b === 0 && a.c === 0 ? 'no bulls, no cows' :
      a.b + (a.b === 1 ? ' bull' : ' bulls') + ', ' + a.c + (a.c === 1 ? ' cow' : ' cows');
  }
  function guesses(n) { return n + (n === 1 ? ' guess' : ' guesses'); }

  // This game's own styles (the shared Mission Control styles are in /play/index.html).
  var CSS = '' +
    '.bc-grid{display:grid;gap:6px;margin:0 auto;max-width:420px}' +
    '.bc-row{display:grid;grid-template-columns:26px repeat(4,minmax(0,1fr)) 10px repeat(2,minmax(0,1fr));gap:5px;align-items:center}' +
    '.bc-row>b{font:700 13px/1 Arial,sans-serif;color:var(--muted);text-align:right;padding-right:4px}' +
    '.bc-row.hd span{font:800 11px/1 Arial,sans-serif;letter-spacing:.08em;text-align:center;color:var(--muted)}' +
    '.bc-row.hd .g{grid-column:2/6}.bc-row.hd .b{grid-column:7}' +
    '.bc-d,.bc-a{display:flex;align-items:center;justify-content:center;height:38px;border:1.5px solid #181a18;border-radius:6px;background:#fff;font:700 22px/1 Arial,sans-serif;color:#181a18}' +
    '.bc-a{border-color:var(--brand);font-size:20px}' +
    '.bc-a.b{background:var(--brand);color:#fff}.bc-a.c{background:var(--accent);border-color:var(--accent);color:#181a18}' +
    '.bc-a.zero{background:#fff;color:#8a8f8a;border-color:#c9ccc9}' +
    '.bc-row.now .bc-d{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}' +
    '.bc-row.empty .bc-d,.bc-row.empty .bc-a{border-color:#d4d6d4;background:transparent}' +
    '.bc-row.win .bc-d{background:var(--brand);border-color:var(--brand);color:#fff}' +
    '.bc-d.bull{background:var(--brand);border-color:var(--brand);color:#fff}' +
    '.bc-d.cow{background:var(--accent);border-color:var(--accent);color:#181a18}' +
    '.bc-d.none{color:#9aa0a8;border-color:#d4d6d4}' +
    '.bc-key{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin:10px 0 0;font:700 13px/1 Arial,sans-serif;color:var(--muted)}' +
    '.bc-key .bc-d{display:inline-flex;width:26px;height:26px;font-size:13px;margin-left:8px}' +
    '.bc-pad{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;max-width:420px;margin:16px auto 0}' +
    '.bc-pad button{min-height:48px;border:2px solid var(--brand);border-radius:8px;background:#fff;color:var(--ink);font:700 22px/1 Arial,sans-serif;cursor:pointer}' +
    '.bc-pad button:hover:not(:disabled),.bc-pad button:focus-visible{background:var(--accent);outline:none}' +
    '.bc-pad button:disabled{opacity:.3;cursor:default}' +
    '.bc-pad .bc-del{grid-column:span 5;font-size:14px;letter-spacing:.08em;min-height:40px}' +
    '.bc-mine{display:flex;gap:6px;justify-content:center;margin-top:6px}' +
    '.bc-mine span{display:flex;align-items:center;justify-content:center;width:34px;height:38px;border:2px solid var(--brand);border-radius:6px;background:var(--paper);font:700 20px/1 Arial,sans-serif}' +
    '.bc-strip ol{grid-template-columns:repeat(4,minmax(0,1fr))!important}' +
    '.bc-strip u{width:100%!important;max-width:110px;letter-spacing:.12em}' +
    '.bc-code{display:grid;justify-items:center;gap:10px;margin:8px 0 0}' +
    '.bc-code p{margin:0;font:800 12px/1 Arial,sans-serif;letter-spacing:.1em;color:var(--muted)}' +
    '.bc-code div{display:flex;gap:10px}' +
    '.bc-code span{display:flex;align-items:center;justify-content:center;width:64px;height:76px;border:2px solid var(--brand);border-radius:10px;background:#fff;font:700 40px/1 Arial,sans-serif}' +
    '.bc-code span.now{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent)}' +
    '.bc-pts{width:100%;border-collapse:separate;border-spacing:0;border:1.5px solid #181a18;border-radius:8px;overflow:hidden;table-layout:fixed;font:700 11px/1.1 Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase}' +
    '.bc-pts th,.bc-pts td{height:42px;padding:0 4px;border-right:1px solid #181a18;border-bottom:1px solid #181a18;text-align:center}' +
    '.bc-pts tr>:last-child{border-right:0}.bc-pts tbody tr:last-child>*{border-bottom:0}' +
    '.bc-pts thead th{height:24px}.bc-pts thead th.on{background:var(--accent)}' +
    '.bc-pts .l{width:118px;text-align:left}.bc-pts .l div{display:flex;align-items:center;gap:6px}' +
    '.bc-pts .l span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-transform:none;letter-spacing:0;font-size:13px}' +
    '.bc-pts td{font-size:18px;letter-spacing:0}' +
    '.bc-pts tr.p1 td{background:#e2e2e2}' +
    '.bc-pts td.x{background:repeating-linear-gradient(135deg,#fff 0 6px,#d9d9d9 6px 8px)}' +
    '.bc-pts tr.p1 td.x{background:repeating-linear-gradient(135deg,#e2e2e2 0 6px,#c8c8c8 6px 8px)}' +
    '.bc-pts td.t{border-left:2px solid #181a18;font-size:20px}' +
    '@media (max-width:620px){.bc-row.empty{display:none}.bc-code span{width:54px;height:64px;font-size:32px}.bc-d,.bc-a{height:34px;font-size:19px}.bc-pad{gap:6px}.bc-pad button{min-height:44px}.bc-pts .l{width:78px}.bc-pts .l span{font-size:12px}.bc-wide{display:none}.bc-pts td{font-size:15px}}';
  function style() {
    if (document.getElementById('bc-style')) return;
    var st = document.createElement('style'); st.id = 'bc-style'; st.textContent = CSS; document.head.appendChild(st);
  }

  function mount(el, pageCode, opp, opts) {
    style();
    var OPP = esc((opp && opp.short) || 'Your opponent');
    var RAWNAME = String((opts && opts.name) || '').trim() || 'You';
    var NAME = esc(RAWNAME);
    var KEY = 'director:' + pageCode;
    var WORD = Director.parse(pageCode).word;
    var state;
    function fresh() {
      var seed = WORD ? Director.newSeed() : pageCode;
      return { v: 1, game: 'BC', round: 1, rounds: {}, seed: seed, first: Director.rng(seed + ':first')() < 0.5 ? 'you' : 'opp' };
    }
    try { state = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { state = fresh(); }
    if (state.v !== 1 || state.game !== 'BC' || !state.rounds || !state.seed) state = fresh();
    function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage is optional */ } }
    function rd(r) { return state.rounds[r] || (state.rounds[r] = { gs: [], done: false, mine: '' }); }

    // Who is who: 'you' or 'opp'. Player 1 makes the code in odd rounds.
    function maker(r) { return r % 2 ? state.first : (state.first === 'you' ? 'opp' : 'you'); }
    function num(w) { return w === state.first ? 1 : 2; }
    function nm(w) { return w === 'you' ? NAME : OPP; }
    function secret(r) { return maker(r) === 'opp' ? makeCode(state.seed, r) : rd(r).mine; }
    function cracked(r) { var x = rd(r), l = x.gs[x.gs.length - 1]; return !!l && l.b === 4; }
    // The maker's points for a finished round: the guesses, or 12 when the code held.
    function points(r) {
      var x = rd(r);
      if (!x.done) return null;
      var p = { you: 0, opp: 0 };
      p[maker(r)] = cracked(r) ? x.gs.length : MISS;
      return p;
    }
    function totals(upTo) {
      var t = { you: 0, opp: 0 };
      for (var r = 1; r <= upTo; r++) { var p = points(r); if (p) { t.you += p.you; t.opp += p.opp; } }
      return t;
    }
    // A tie goes to whoever cracked a code in the fewest guesses.
    function best(w) {
      var b = 99;
      for (var r = 1; r <= ROUNDS; r++) if (maker(r) !== w && rd(r).done && cracked(r)) b = Math.min(b, rd(r).gs.length);
      return b;
    }
    function winner() {
      var t = totals(ROUNDS);
      if (t.you !== t.opp) return t.you > t.opp ? 'you' : 'opp';
      var a = best('you'), b = best('opp');
      return a < b ? 'you' : b < a ? 'opp' : '';
    }
    function over() { return rd(ROUNDS).done; }

    var root = el;
    for (var k in BRAND) root.style.setProperty('--' + k, BRAND[k]);

    var entry = ''; // the digits typed so far (a guess, or your secret code)

    function badge(w) { return '<i class="sc-p' + (num(w) === 1 ? ' p1' : '') + '">' + num(w) + '</i>'; }

    // The guesses so far, then the one being typed, then empty rows up to ten.
    // code: the round's secret, passed only once the round is over, to mark each digit.
    function grid(r, x, typing, code) {
      var rows = '<div class="bc-row hd"><span></span><span class="g">GUESS</span><span class="b">BULLS</span><span>COWS</span></div>';
      for (var n = 1; n <= GUESSES; n++) {
        var h = x.gs[n - 1], cls = 'bc-row', cells = '', ans = '';
        if (h) {
          // Once the round is over, each digit shows what it was: bull, cow or neither (Kevin, 2026-11-29).
          for (var k = 0; k < 4; k++) {
            var mark = !code ? '' : h.g[k] === code[k] ? ' bull' : code.indexOf(h.g[k]) >= 0 ? ' cow' : ' none';
            cells += '<span class="bc-d' + mark + '"' + (mark ? ' title="' + mark.trim() + '"' : '') + '>' + h.g[k] + '</span>';
          }
          ans = '<span class="bc-a b' + (h.b ? '' : ' zero') + '">' + h.b + '</span><span class="bc-a c' + (h.c ? '' : ' zero') + '">' + h.c + '</span>';
          if (h.b === 4) cls += ' win';
        } else if (typing && n === x.gs.length + 1) {
          cls += ' now';
          for (k = 0; k < 4; k++) cells += '<span class="bc-d">' + (entry[k] || '') + '</span>';
          ans = '<span class="bc-a zero"></span><span class="bc-a zero"></span>';
        } else {
          cls += ' empty';
          for (k = 0; k < 4; k++) cells += '<span class="bc-d"></span>';
          ans = '<span class="bc-a"></span><span class="bc-a"></span>';
        }
        rows += '<div class="' + cls + '"><b>' + n + '</b>' + cells + '<span></span>' + ans + '</div>';
      }
      var key = code ? '<p class="bc-key"><span class="bc-d bull">B</span> bull <span class="bc-d cow">C</span> cow <span class="bc-d none">&nbsp;</span> not in the code</p>' : '';
      return '<div class="bc-grid' + (code ? ' shown' : '') + '" role="table" aria-label="Guesses for round ' + r + '">' + rows + '</div>' + key;
    }
    // The keypad: a digit already typed can't be typed again (codes have four different digits).
    function pad() {
      var s = '';
      for (var d = 1; d <= 10; d++) { var c = String(d % 10); s += '<button type="button" data-d="' + c + '"' + (entry.indexOf(c) >= 0 || entry.length === 4 ? ' disabled' : '') + ' aria-label="' + c + '">' + c + '</button>'; }
      return '<div class="bc-pad">' + s + '<button type="button" class="bc-del" data-act="del"' + (entry ? '' : ' disabled') + '>DELETE</button></div>';
    }

    // The SECRET CODES strip: each round's code once the round is over (and yours while you make it).
    function strip(r) {
      var li = '';
      for (var c = 1; c <= ROUNDS; c++) {
        var x = rd(c), v = x.done ? secret(c) : (maker(c) === 'you' && x.mine ? x.mine : '');
        li += '<li' + (c === r ? ' class="on"' : '') + '><span><span class="sc-wide">Round </span>' + c + '</span><u>' + v + '</u></li>';
      }
      return '<section class="dr-strip bc-strip"><h3>Secret codes</h3><ol>' + li + '</ol></section>';
    }
    // The points table, like the page: only the maker scores in a round, so the breaker's box is struck.
    function scoreBox(r) {
      var order = state.first === 'you' ? ['you', 'opp'] : ['opp', 'you'];
      var head = '<th class="l">Players</th>';
      for (var c = 1; c <= ROUNDS; c++) head += '<th' + (c === r ? ' class="on"' : '') + '><span class="bc-wide">Round </span>' + c + '</th>';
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
      return '<div class="dr-score"><table class="bc-pts"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table>' +
        '<p>The maker scores a point for every guess, or ' + MISS + ' if the code holds for ' + GUESSES + ' guesses. Most points after round ' + ROUNDS + ' wins.</p></div>';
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
    function meBox(role, r, code) {
      return '<aside class="dr-opp dr-me" aria-label="You, ' + role + '">' +
        '<div class="dr-opp-id"><span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span>' +
        '<div><span>' + role.toUpperCase() + ' - ROUND ' + r + '</span><b>' + NAME + '</b><small>Player ' + num('you') + '</small></div></div>' +
        (code ? '<div class="bc-mine" aria-label="Your code ' + code + '">' + code.split('').map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>' : '') + '</aside>';
    }

    var timer = 0;
    function render() {
      var r = state.round, x = rd(r), youMake = maker(r) === 'you';
      clearTimeout(timer);
      // You made the code: the opponent guesses once a second until it cracks it or runs out.
      if (youMake && x.mine && !x.done) timer = setTimeout(function () {
        if (!root.isConnected || state.round !== r || rd(r).done) return;
        oppGuess(r); save(); render();
      }, 1100);
      var line = '', acts = '', body = '', fan = '';
      var opening = r === 1 && !x.gs.length && !x.mine;
      var lead = '';
      if (r > 1) { var so = totals(r - 1); lead = 'Round ' + r + '. ' + (so.you > so.opp ? 'You lead ' + so.you + ' to ' + so.opp : so.opp > so.you ? 'I lead ' + so.opp + ' to ' + so.you : 'We\'re tied at ' + so.you) + '. '; }
      var last = x.gs[x.gs.length - 1];
      if (!youMake) {
        // The opponent made the code; you break it.
        if (!x.done) {
          body = grid(r, x, true) + pad();
          if (opening) line = 'I won the coin toss, so I made a code: four different digits. You\'re the breaker. <b>Type a guess.</b> I\'ll answer in bulls (right digit, right spot) and cows (right digit, wrong spot). Every guess you need is a point for me.';
          else if (last) line = last.g + ': ' + bc(last) + '.' + (last.b + last.c === 0 ? ' Cross those four digits out.' : '') + ' <b>Guess again.</b>' + (x.gs.length === GUESSES - 1 ? ' Last guess!' : '');
          else line = lead + 'I made a new code. <b>Type a guess.</b>';
          acts = entry.length === 4 ? '<button type="button" class="nb-btn solid big" data-act="guess">GUESS ' + entry + '</button>' : '';
        } else {
          body = grid(r, x, false, x.done ? secret(r) : '');
          line = cracked(r) ? 'Yes, my code was ' + secret(r) + '. You cracked it in ' + guesses(x.gs.length) + ', so I score ' + x.gs.length + '.'
            : 'Out of guesses! My code was ' + secret(r) + ', so I score ' + MISS + '.';
        }
      } else if (!x.mine) {
        // You make the code: type it first, in four big boxes (the guesses come once it is locked in).
        var boxes = '';
        for (var q = 0; q < 4; q++) boxes += '<span' + (q === entry.length ? ' class="now"' : '') + '>' + (entry[q] || '') + '</span>';
        body = '<div class="bc-code"><p>YOUR SECRET CODE</p><div>' + boxes + '</div></div>' + pad();
        line = (opening ? NAME + ', you won the coin toss, so you\'re the maker. ' : lead) + '<b>Type a secret code of four different digits.</b> I won\'t peek: I only see the bulls and cows.';
        acts = entry.length === 4 ? '<button type="button" class="nb-btn solid big" data-act="lock">MY CODE IS ' + entry + '</button>' : '';
      } else {
        body = grid(r, x, false, x.done ? secret(r) : '');
        if (!x.done) line = last ? 'I guessed ' + last.g + ': ' + bc(last) + '. Thinking…' : 'Got it, your code is locked in. My first guess is coming…';
        else line = cracked(r) ? 'Got it! Your code is ' + x.mine + '. I cracked it in ' + guesses(x.gs.length) + ', so you score ' + x.gs.length + '.'
          : 'I\'m out of guesses. Your code was ' + x.mine + ', so you score ' + MISS + '.';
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
      // Numbers in the bubble are bold, like Baker's Dozen; tags are left alone.
      line = line.replace(/(<[^>]*>)|(\d+)/g, function (m, tag, d) { return tag || '<b>' + d + '</b>'; });
      root.innerHTML = '<div class="dr-stage">' + oppBox(line, youMake ? 'Breaker' : 'Maker', r) +
        '<section class="dr-round"><div class="dr-rhead"><h2>Round ' + r + '</h2></div>' + body +
        '<div class="dr-actions">' + (acts || '<span class="nb-btn solid big dr-ghost" aria-hidden="true">&nbsp;</span>') + '</div></section>' +
        meBox(youMake ? 'Maker' : 'Breaker', r, youMake ? x.mine : '') + '</div>' + strip(r) + scoreBox(r) + fan;
      if (fan) { var nb = root.querySelector('.dr-fan [data-act="new"]'); if (nb) nb.focus({ preventScroll: true }); }
    }

    // The end of the game: the same fanfare card as Baker's Dozen.
    function fanfare(t, w) {
      var youWon = w === 'you', hi = Math.max(t.you, t.opp), lo = Math.min(t.you, t.opp), rain = '';
      if (youWon) {
        var C = ['#E2483D', '#2F8FD8', '#F2C230', '#3BAA5C', '#FFFFFF', '#E8A33D'], rnd = Director.rng(state.seed + ':fan');
        for (var i = 0; i < 70; i++) rain += '<i style="left:' + (rnd() * 100).toFixed(1) + '%;background:' + C[i % C.length] +
          ';animation-delay:' + (rnd() * 1.6).toFixed(2) + 's;animation-duration:' + (2.2 + rnd() * 1.8).toFixed(2) + 's;--r:' + Math.round(rnd() * 360) + 'deg"></i>';
      }
      var face = youWon || !w ? '<span class="dr-me-face" aria-hidden="true">' + esc(RAWNAME.charAt(0).toUpperCase()) + '</span>' : (IMG ? '<img src="' + IMG + '" alt="">' : '');
      return '<div class="dr-fan' + (youWon ? ' won' : ' lost') + '" role="dialog" aria-modal="true" aria-labelledby="dr-fan-h">' +
        (rain ? '<div class="dr-rain" aria-hidden="true">' + rain + '</div>' : '') +
        '<div class="dr-fan-card">' + face + '<p class="dr-fan-k">GAME OVER</p>' +
        '<h2 id="dr-fan-h">' + (youWon ? 'YOU WIN, ' + esc(RAWNAME.toUpperCase()) + '!' : w ? FULL.toUpperCase() + ' WINS' : 'A TIE!') + '</h2>' +
        '<p class="dr-fan-s"><b>' + hi + '</b> to <b>' + lo + '</b></p>' +
        '<p class="dr-fan-l">' + (youWon ? 'Congratulations, you beat me.' : w ? 'Good game. Rematch?' : 'Nobody cracked it faster. Rematch?') + '</p>' +
        '<div class="dr-fan-b"><button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>' +
        '<button type="button" class="nb-btn" data-act="closeff">SEE THE BOARD</button></div></div></div>';
    }

    function oppGuess(r) {
      var x = rd(r), g = botGuess(state.seed, r, x.gs), a = score(x.mine, g);
      x.gs.push({ g: g, b: a.b, c: a.c });
      if (a.b === 4 || x.gs.length >= GUESSES) x.done = true;
    }
    function yourGuess(r) {
      var x = rd(r), a = score(secret(r), entry);
      x.gs.push({ g: entry, b: a.b, c: a.c });
      if (a.b === 4 || x.gs.length >= GUESSES) x.done = true;
      entry = '';
    }
    function typing() { var r = state.round, x = rd(r); return !x.done && (maker(r) === 'opp' || !x.mine); }
    function act(name) {
      var r = state.round, x = rd(r);
      switch (name) {
        case 'del': entry = entry.slice(0, -1); render(); return;
        case 'guess': if (entry.length !== 4 || maker(r) !== 'opp' || x.done) return; yourGuess(r); break;
        case 'lock': if (entry.length !== 4 || maker(r) !== 'you' || x.mine) return; x.mine = entry; entry = ''; break;
        case 'next': if (!x.done || r >= ROUNDS) return; state.round = r + 1; entry = ''; break;
        case 'new': state = fresh(); entry = ''; break;
        case 'closeff': state.ff = true; break;
        default: return;
      }
      save(); render();
    }
    function digit(d) {
      if (!typing() || entry.length >= 4 || entry.indexOf(d) >= 0) return;
      entry += d; render();
      var b = root.querySelector('.dr-actions .nb-btn.solid:not(.dr-ghost)');
      if (b && entry.length === 4) b.focus({ preventScroll: true });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.d) return digit(b.dataset.d);
      if (b.dataset.act) { act(b.dataset.act); var f = root.querySelector('.dr-actions .nb-btn.solid:not(.dr-ghost), .bc-pad button:not(:disabled)'); if (f && b.dataset.act !== 'del') f.focus({ preventScroll: true }); }
    });
    // The keyboard works too: digits, Backspace, and Enter for the button.
    function onKey(e) {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.target.closest && e.target.closest('input,textarea,dialog[open]')) return;
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button')) return; // the button handles it
      if (/^[0-9]$/.test(e.key)) { digit(e.key); e.preventDefault(); }
      else if (e.key === 'Backspace' && typing() && entry) { act('del'); e.preventDefault(); }
      else if (e.key === 'Enter' && entry.length === 4 && typing()) { act(maker(state.round) === 'opp' ? 'guess' : 'lock'); e.preventDefault(); }
    }
    document.addEventListener('keydown', onKey);
    render();
  }

  Director.register('BC', { mount: mount, score: score, makeCode: makeCode, botGuess: botGuess, brand: BRAND });
})();
