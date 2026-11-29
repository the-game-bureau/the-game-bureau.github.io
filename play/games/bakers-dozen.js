/* MISSION CONTROL plays Baker's Dozen (see /play/director.js), as the opponent you chose
   (/play/opponents.js; mount gets it as opp, and the game calls them opp.short). You told the page
   your name first (opts.name), and the game uses it everywhere.
   The printed page is one game of up to seven rounds. A coin toss when the game starts decides who
   goes first: that player is Player 1, hides in rounds 1, 3, 5 and 7 and seeks in rounds 2, 4, 6
   (roles swap every round; each round says who is HIDER and who is SEEKER, like the printed score box).
   Every Baker's Dozen code (BAKER13, or a page's word code like FLOUR7) gets a fresh random seed per
   game (state.seed), made when the game starts and kept until START A NEW GAME. (A per-page code
   would be used as the seed instead, so that page always plays the same way.)
   - When the opponent hides, its number for round r comes from the seed (Director.rng(seed + ':hide:' + r)).
     You mark a doughnut on paper and tap the same one here.
   - When you hide, you tell this page your number first. It is only kept for the scoring: the
     opponent's guesses come from the seed (seekOrder, leaning towards big numbers the way a greedy
     seeker would) and never look at it. Each guess is checked against your number after it is made.
   - All the scoring sits in the box at the bottom, laid out like the printed page: this round's
     HIDER + SEEKER = 91 box, then a running-total box per player (ROUND n / TOTAL cells, zig-zagging
     with + and =, Player 1 shaded). Then "First to 300 wins." The hidden numbers are kept apart, in a
     HIDDEN NUMBERS strip under the round like the page's fold-back strip (Kevin, 2026-11-28).
   - The opponent says one thing at a time, beside the doughnuts (above them on a phone).
   Progress is kept in this browser (localStorage, per code) so a reload picks up where you were. */
(function () {
  'use strict';
  var ROUNDS = 7, TOTAL = 91, WIN = 300; // a game is always over by round 7
  var BRAND = { brand: '#7A3E1D', accent: '#F2B84B', paper: '#FBF6EC', ink: '#2A1D15' };

  // The opponent's hidden number in round r (1 to 13).
  function hidden(code, r) { return 1 + Math.floor(Director.rng(code + ':hide:' + r)() * 13); }

  // The order the opponent calls spaces when it seeks in round r: a shuffle weighted to big numbers.
  // It never sees your number.
  function seekOrder(code, r) {
    var next = Director.rng(code + ':seek:' + r), left = [], order = [];
    for (var n = 1; n <= 13; n++) left.push(n);
    while (left.length) {
      var w = left.reduce(function (s, n) { return s + n + 4; }, 0), x = next() * w, i = 0;
      for (; i < left.length - 1; i++) { x -= left[i] + 4; if (x < 0) break; }
      order.push(left.splice(i, 1)[0]);
    }
    return order;
  }

  // What the opponent says. Each line picks one of its versions from the seed, round and mark count,
  // so the same moment always reads the same after a reload. The seeker scores the marked numbers and
  // the hider the rest, so a hiding opponent wants you to find it fast and a seeking one hopes to miss.
  var SAY = {
    hiding: ['Number hidden. Find it fast: every miss is points for you.',
      'I hid one. Find it quickly, every wrong guess pays you.',
      'Hidden. The sooner you find it, the happier I am.'],
    miss: ['Not {n}. That is {n} points for you.', 'Nope, not {n}. You just got paid for it.', '{n}? Wrong, and profitable. For you.',
      'Not {n}. My points are leaking.', 'No. {n} is just a number I now owe you.'],
    found: ['You found it: {n}. Everything you did not mark is mine.', 'Found it! {n}. The rest of the pile is mine.', 'Yes, {n}. Thank you for being so efficient.'],
    yourTurn: ['Your turn to hide. I won\'t peek, and my guesses are random.',
      'You hide this time. I won\'t look, my guesses are random.'],
    call: ['I will take {n}. Please say no.', '{n}, please. Tell me it is not your number.', 'Let\'s try {n}. Hoping to miss.', 'I mark {n}. Be honest, and be wrong.'],
    gotYou: ['You hid {n}. Found it. I was enjoying the misses.', '{n}. Found you. A bit soon for my liking.', 'There it is, {n}. I would have looked longer.']
  };
  var LINES = null; // the chosen opponent's own lines (opp.lines in /play/opponents.js) win over SAY
  function say(key, seed, n) {
    var own = LINES && LINES[key], list = own ? [].concat(own) : SAY[key];
    return String(list[Director.hash(seed + ':' + key) % list.length]).replace(/\{n\}/g, n);
  }
  // Round 1: the opponent explains the game, and the coin toss, before the first hunt.
  function intro(name, youFirst) {
    return name + ', I tossed a coin and ' + (youFirst ? 'you won, so you hide first. ' : 'I won, so I hide first. ') +
      'The hidden number is 1 to 13. Each doughnut crossed out scores for the seeker. First to 300 wins.';
  }

  var sum = function (a) { return a.reduce(function (s, n) { return s + n; }, 0); };
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function mount(el, pageCode, opp, opts) {
    var OPP = esc((opp && opp.short) || 'Your opponent');
    var NAME = esc(String((opts && opts.name) || '').trim() || 'You');
    LINES = (opp && opp.lines) || null;
    var KEY = 'director:' + pageCode;
    var WORD = Director.parse(pageCode).word;
    var state, code;
    function fresh() {
      var seed = WORD ? Director.newSeed() : pageCode;
      // The coin toss: who goes first is Player 1 and hides in round 1.
      return { v: 2, round: 1, rounds: {}, seed: seed, first: Director.rng(seed + ':first')() < 0.5 ? 'you' : 'opp' };
    }
    try { state = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { state = fresh(); }
    if (state.v !== 2 || !state.rounds || !state.seed) state = fresh(); // games from before the coin toss start over
    code = state.seed;
    function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage is optional */ } }
    function rd(r) { return state.rounds[r] || (state.rounds[r] = { marks: [], done: false, hid: 0 }); }

    // Who is who: 'you' or 'opp'. Player 1 hides in odd rounds.
    function hider(r) { return r % 2 ? state.first : (state.first === 'you' ? 'opp' : 'you'); }
    function other(w) { return w === 'you' ? 'opp' : 'you'; }
    function num(w) { return w === state.first ? 1 : 2; }
    function nm(w) { return w === 'you' ? NAME : OPP; }
    function secret(r) { return hider(r) === 'opp' ? hidden(code, r) : rd(r).hid; }

    // Points for a finished round: { you, opp, hider, seeker }.
    function points(r) {
      var x = rd(r);
      if (!x.done) return null;
      var seek = sum(x.marks), p = { hider: TOTAL - seek, seeker: seek };
      p[hider(r)] = p.hider; p[other(hider(r))] = p.seeker;
      return p;
    }
    function totals(upTo) {
      var t = { you: 0, opp: 0 };
      for (var r = 1; r <= upTo; r++) { var p = points(r); if (p) { t.you += p.you; t.opp += p.opp; } }
      return t;
    }
    // The round the game was won in, or 0. If both pass 300 in one round, the higher total wins.
    function wonIn() {
      for (var r = 1; r <= ROUNDS; r++) {
        if (!rd(r).done) return 0;
        var t = totals(r);
        if (t.you >= WIN || t.opp >= WIN) return r;
      }
      return 0;
    }

    var root = el;
    for (var k in BRAND) root.style.setProperty('--' + k, BRAND[k]);

    // Where each doughnut sits in the pile, as % of the pile: a wide pile of 4, 5 and 4 (1 at the
    // bottom left, 13 at the top right), so the round card has fewer rows.
    var SPOTS = [[10.0,63.8],[30.1,63.8],[50.2,63.8],[70.3,63.8],[0.0,31.9],[20.1,31.9],[40.2,31.9],[60.2,31.9],[80.3,31.9],[10.0,0.0],[30.1,0.0],[50.2,0.0],[70.3,0.0]];
    // mode: 'seek' (you tap the doughnut you marked), 'hide' (you tap your hidden number), or '' (look only).
    function towerHtml(r, x, mode, pickN) {
      var found = x.done ? x.marks[x.marks.length - 1] : 0, mine = hider(r) === 'you' ? x.hid : 0, s = '';
      for (var n = 1; n <= 13; n++) {
        var marked = x.marks.indexOf(n) >= 0;
        var cls = 'dt-b' + (marked ? (n === found ? ' found' : ' miss') : '') + (n === mine || n === pickN ? ' mine' : '');
        var label = n + (marked ? (n === found ? ', found' : ', marked, not it') : '') + (n === mine ? ', your hidden number' : '');
        var at = ' style="left:' + SPOTS[n - 1][0] + '%;top:' + SPOTS[n - 1][1] + '%"';
        s += (mode === 'seek' && !marked && !x.done) || mode === 'hide'
          ? '<button type="button" class="' + cls + '"' + at + ' data-' + mode + '="' + n + '" aria-label="' + (mode === 'hide' ? 'Hide ' : 'Mark ') + n + '"' + (mode === 'hide' ? ' aria-pressed="' + (n === pickN) + '"' : '') + '><span>' + n + '</span></button>'
          : '<div class="' + cls + '"' + at + ' aria-label="' + label + '"><span>' + n + '</span></div>';
      }
      return '<div class="dt-pile' + (mode ? ' tap' : '') + '" role="group" aria-label="Doughnuts for round ' + r + '">' + s + '</div>';
    }

    function badge(w) { return '<i class="sc-p' + (num(w) === 1 ? ' p1' : '') + '">' + num(w) + '</i>'; }

    // The scoring box, like the printed page: the running totals (ROUND n / TOTAL, zig-zagging,
    // Player 1 shaded).
    function scoreBox(r) {
      // Running totals: one box per player, like the page (the round headings sit on Player 1's box).
      var order = state.first === 'you' ? ['you', 'opp'] : ['opp', 'you'], run = '';
      order.forEach(function (w, at) {
        var head = '<th class="l">Players</th>', cells = '', sumW = 0;
        for (var c = 1; c <= ROUNDS; c++) {
          head += '<th' + (c === r ? ' class="on"' : '') + '><span class="sc-wide">Round </span>' + c + '</th>';
          var pc = points(c), v = pc ? pc[w] : null;
          if (pc) sumW += v;
          // Rounds 3, 5 and 7 flip the cells (TOTAL on top), so the boxes zig-zag along the row.
          var sc = '<span data-w="ROUND ' + c + '" data-s="R' + c + '">' + (pc ? v : '') + '</span>', sb = c > 1 ? '<span data-w="TOTAL" data-s="TOT">' + (pc ? sumW : '') + '</span>' : '', sw = c > 1 && c % 2;
          cells += '<td class="r' + (sw ? ' sw' : '') + (c === r ? ' on' : '') + '"><div class="sc-sp">' + (sw ? sb + sc : sc + sb) + '</div></td>';
        }
        run += '<table class="sc-run' + (num(w) === 1 ? ' p1' : '') + '">' + (at === 0 ? '<thead><tr>' + head + '</tr></thead>' : '') +
          '<tbody><tr><th class="l"><div>' + badge(w) + '<span>' + nm(w) + '</span></div></th>' + cells + '</tr></tbody></table>';
      });
      return '<div class="dr-score"><div class="sc-scroll">' + run + '</div>' +
        '<p>First to ' + WIN + ' wins. Each round has ' + TOTAL + ' points total to share.</p></div>';
    }

    // The old box under the scores (THE GAME BUREAU · MISSION CONTROL · game · CODE) is gone: the page now
    // ends with the game's website footer, the same one every page of its site has (Kevin, 2026-11-29).

    // The HIDDEN NUMBERS strip, set apart from the scores like the fold-back strip on the page.
    function strip(r) {
      var li = '';
      for (var c = 1; c <= ROUNDS; c++) {
        var x = rd(c), n = x.done ? secret(c) : (c === r && hider(c) === 'you' && x.hid ? x.hid : '');
        li += '<li' + (c === r ? ' class="on"' : '') + '><span><span class="sc-wide">Round </span>' + c + '</span><u>' + n + '</u></li>';
      }
      return '<section class="dr-strip"><h3>Hidden numbers</h3><ol>' + li + '</ol></section>';
    }

    var pickN = 0; // the number you tapped to hide, before HIDE IT
    // The opponent's box, to the left of the round: portrait (tap for the bio), name, and what they say now.
    var FULL = esc((opp && opp.name) || OPP), TAG = esc((opp && opp.tag) || ''), IMG = esc((opp && opp.img) || '');
    // Three boxes side by side (Kevin, 2026-11-29): the opponent on the left, the round's doughnuts in the
    // middle, and you on the right. The two player boxes match: a speech bubble on top, its tail pointing
    // down at the portrait, then the role this round, the name and the player number. Everything the
    // opponent tells you is in their bubble. Your box has no bubble; it is smaller and centred, and the
    // buttons (CHOSEN, NEXT GUESS, ROUND n...) sit under the doughnuts (Kevin, 2026-11-29).
    function oppBox(line, role, r) {
      return '<aside class="dr-opp" aria-label="' + FULL + ', ' + role + '">' +
        '<p class="dr-say" aria-live="polite">' + line + '</p>' +
        '<div class="dr-opp-id">' +
        (IMG ? '<button type="button" class="mc-face" id="mc-face" aria-label="About ' + FULL + '"><img src="' + IMG + '" alt="" width="96" height="96"></button>' : '') +
        '<div><span>' + role.toUpperCase() + ' - ROUND ' + r + '</span><b>' + FULL + '</b>' +
        '<small>Player ' + num('opp') + '</small></div></div></aside>';
    }
    function meBox(role, r) {
      return '<aside class="dr-opp dr-me" aria-label="You, ' + role + '">' +
        '<div class="dr-opp-id"><span class="dr-me-face" aria-hidden="true">' + esc((String((opts && opts.name) || '').trim() || 'You').charAt(0).toUpperCase()) + '</span>' +
        '<div><span>' + role.toUpperCase() + ' - ROUND ' + r + '</span><b>' + NAME + '</b><small>Player ' + num('you') + '</small></div></div></aside>';
    }
    var biteTimer = 0;
    function render() {
      var r = state.round, x = rd(r), won = wonIn(), h = hider(r), youHide = h === 'you';
      clearTimeout(biteTimer);
      if (youHide && x.hid && !x.done) biteTimer = setTimeout(function () {
        if (!root.isConnected || state.round !== r || rd(r).done) return;
        guess(r); save(); render();
      }, 1000);
      // When you seek and one doughnut is left, it is bitten for you after a beat (Kevin, 2026-11-29).
      else if (!youHide && !x.done && x.marks.length === 12) biteTimer = setTimeout(function () {
        var y = rd(r);
        if (!root.isConnected || state.round !== r || y.done || y.marks.length !== 12) return;
        for (var n = 1; n <= 13; n++) if (y.marks.indexOf(n) < 0) { y.marks.push(n); if (n === hidden(code, r)) y.done = true; break; }
        save(); render();
      }, 1000);
      var line = '', acts = '', mode = '', fan = '';
      var opening = r === 1 && !x.marks.length;
      // One round-result style for both sides, winner's score first (Kevin, 2026-11-29).
      function result(p) {
        return !p ? '' : p.you > p.opp ? ' You win this round ' + p.you + ' to ' + p.opp + '.'
          : p.opp > p.you ? ' I win this round ' + p.opp + ' to ' + p.you + '.' : ' We tie this round ' + p.you + ' to ' + p.opp + '.';
      }
      function tries(n) { return n + (n === 1 ? ' try' : ' tries'); }
      // Rounds 2 on open with the running score.
      var lead = '';
      if (r > 1) { var so = totals(r - 1); lead = 'Round ' + r + '. ' + (so.you > so.opp ? 'You lead ' + so.you + ' to ' + so.opp : so.opp > so.you ? 'I lead ' + so.opp + ' to ' + so.you : 'We\'re tied at ' + so.you) + '. '; }
      // Plain game information, no persona flavor, kept short so the opening fits a laptop screen
      // (Kevin, 2026-11-29). The opponent's own lines in /play/opponents.js and SAY above are kept for later but not shown.
      if (!youHide) {
        // The opponent hides, you seek: mark a doughnut on paper, then tap it here.
        if (!x.done) {
          mode = 'seek';
          var miss = x.marks[x.marks.length - 1];
          line = opening ? 'I won the coin toss, so I filled a doughnut. You\'re the seeker. <b>Bite doughnuts until you find the one I filled.</b> Each one you bite scores its number for you, filled one included; each one you don\'t bite scores its number for me, so technically, you want to avoid the filled doughnut as long as possible.'
            : x.marks.length ? miss + ' is not the filled doughnut. <b>Keep biting.</b>'
            : lead + 'I filled a doughnut. <b>Take bites until you find it.</b>';
        } else {
          line = 'Yes, I put filling in doughnut ' + secret(r) + ' and you found it in ' + tries(x.marks.length) + '.' + result(points(r));
        }
      } else if (!x.hid) {
        // You hide: tell the page your number first.
        mode = 'hide';
        line = opening ? NAME + ', you won the coin toss, so you\'re the hider. <b>Pick a doughnut to fill.</b> I won\'t peek, and my guesses are random.'
          : lead + '<b>Pick a doughnut to fill.</b> I won\'t peek, and my guesses are random.';
        // The button stays hidden until a doughnut is tapped (Kevin, 2026-11-29).
        acts = pickN ? '<button type="button" class="nb-btn solid big" data-act="hide">HIDE FILLING IN ' + pickN + ', ' + esc((String((opts && opts.name) || '').trim() || 'You').toUpperCase()) + '?</button>' : '';
      } else {
        var last = x.marks[x.marks.length - 1];
        if (!x.done) {
          // No button: the opponent bites the next doughnut every second until it finds the filling (Kevin, 2026-11-29).
          line = 'I bit ' + last + '. No filling.';
        } else {
          line = 'Got it! You filled doughnut ' + last + ' and I found it in ' + tries(x.marks.length) + '.' + result(points(r));
        }
      }
      if (x.done) {
        if (won === r) {
          var t = totals(r);
          // The winner's score first (Kevin, 2026-11-29).
          line += ' <b class="dr-win">' + (t.you > t.opp ? 'Congratulations, you beat me ' + t.you + ' to ' + t.opp + '.' : 'I win! ' + t.opp + ' to ' + t.you + '.') + '</b>';
          acts = '<button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>';
          if (!state.ff) fan = fanfare(t);
        } else if (r < ROUNDS) acts = '<button type="button" class="nb-btn solid big" data-act="next">START ROUND ' + (r + 1) + '</button>';
      }
      // Numbers in the bubble are bold (Kevin, 2026-11-29); tags are left alone.
      line = line.replace(/(<[^>]*>)|(\d+)/g, function (m, tag, d) { return tag || '<b>' + d + '</b>'; });
      root.innerHTML = '<div class="dr-stage">' + oppBox(line, youHide ? 'Seeker' : 'Hider', r) +
        '<section class="dr-round"><div class="dr-rhead"><h2>Round ' + r + '</h2></div>' +
        towerHtml(r, x, mode, pickN) + '<div class="dr-actions">' + (acts || '<span class="nb-btn solid big dr-ghost" aria-hidden="true">&nbsp;</span>') + '</div>' + '</section>' + meBox(youHide ? 'Hider' : 'Seeker', r) + '</div>' + strip(r) + scoreBox(r) + fan;
      if (fan) { var nb = root.querySelector('.dr-fan [data-act="new"]'); if (nb) nb.focus({ preventScroll: true }); }
    }

    // The end of the game gets a fanfare (Kevin, 2026-11-29): a card over the page with the winner, the
    // final score and NEW GAME. A win for you rains sprinkles; a win for the opponent shows their photo.
    // SEE THE BOARD closes it and leaves the finished game on screen.
    function fanfare(t) {
      var youWon = t.you > t.opp, hi = youWon ? t.you : t.opp, lo = youWon ? t.opp : t.you, rain = '';
      if (youWon) {
        var C = ['#E2483D', '#2F8FD8', '#F2C230', '#3BAA5C', '#FFFFFF', '#F4A9C4'], rnd = Director.rng(code + ':fan');
        for (var i = 0; i < 70; i++) rain += '<i style="left:' + (rnd() * 100).toFixed(1) + '%;background:' + C[i % C.length] +
          ';animation-delay:' + (rnd() * 1.6).toFixed(2) + 's;animation-duration:' + (2.2 + rnd() * 1.8).toFixed(2) + 's;--r:' + Math.round(rnd() * 360) + 'deg"></i>';
      }
      var face = youWon ? '<span class="dr-me-face" aria-hidden="true">' + esc((String((opts && opts.name) || '').trim() || 'You').charAt(0).toUpperCase()) + '</span>'
        : (IMG ? '<img src="' + IMG + '" alt="">' : '');
      return '<div class="dr-fan' + (youWon ? ' won' : ' lost') + '" role="dialog" aria-modal="true" aria-labelledby="dr-fan-h">' +
        (rain ? '<div class="dr-rain" aria-hidden="true">' + rain + '</div>' : '') +
        '<div class="dr-fan-card">' + face +
        '<p class="dr-fan-k">GAME OVER</p>' +
        '<h2 id="dr-fan-h">' + (youWon ? 'YOU WIN, ' + esc((String((opts && opts.name) || '').trim() || 'You').toUpperCase()) + '!' : FULL.toUpperCase() + ' WINS') + '</h2>' +
        '<p class="dr-fan-s"><b>' + hi + '</b> to <b>' + lo + '</b></p>' +
        '<p class="dr-fan-l">' + (youWon ? 'Congratulations, you beat me.' : 'Good game. Rematch?') + '</p>' +
        '<div class="dr-fan-b"><button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>' +
        '<button type="button" class="nb-btn" data-act="closeff">SEE THE BOARD</button></div></div></div>';
    }

    // The opponent's next guess when you hide. It comes from seekOrder, never from your number;
    // the number is only checked once the guess is made. The last doughnut left must be it.
    function guess(r) {
      var x = rd(r), g = seekOrder(code, r)[x.marks.length];
      x.marks.push(g);
      if (g === x.hid || x.marks.length === 13) x.done = true;
    }

    // Starts the game over (nothing on the page calls it now; kept for a future NEW GAME button).
    root.newGame = function () {
      if (!confirm(WORD ? 'Start a new game? This one will be forgotten.' : 'Start this page over from round 1? The scores here will be cleared.')) return;
      state = fresh(); code = state.seed; pickN = 0; save(); render();
    };
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      var r = state.round, x = rd(r);
      if (b.dataset.seek) {
        var n = Number(b.dataset.seek);
        x.marks.push(n);
        if (n === hidden(code, r)) x.done = true;
      } else if (b.dataset.hide) { pickN = Number(b.dataset.hide); render(); var hb = root.querySelector('[data-act="hide"]'); if (hb) hb.focus({ preventScroll: true }); return; }
      else switch (b.dataset.act) {
        case 'hide': if (!pickN) return; x.hid = pickN; pickN = 0; guess(r); break;
        case 'guess': guess(r); break;
        case 'next': state.round = r + 1; pickN = 0; break;
        case 'new': state = fresh(); code = state.seed; pickN = 0; break;
        case 'closeff': state.ff = true; break;
        default: return;
      }
      save(); render();
      var focus = root.querySelector('.dr-actions .nb-btn.solid:not([disabled]), .dt-pile button');
      if (focus && (b.dataset.act || b.dataset.seek)) focus.focus({ preventScroll: true });
    });
    render();
  }

  Director.register('BD', { mount: mount, hidden: hidden, seekOrder: seekOrder, brand: BRAND });
})();
