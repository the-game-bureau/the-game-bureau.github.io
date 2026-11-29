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
    hiding: ['I have hidden a number. Please find it fast: every miss is points for you.',
      'Number hidden. Find it quickly, I beg you. Every wrong guess pays you.',
      'I have tucked a number somewhere in this pile. The sooner you find it, the happier I am.'],
    miss: ['Not {n}. That is {n} points for you. Ouch.', 'Nope, not {n}. And you just got paid for it. Hurry up.', '{n}? Wrong, and profitable. For you.',
      'Not {n}. Every miss is money in your pocket, and I am not enjoying it.', 'Not {n}. Please find it soon. My points are leaking.', 'No. {n} is just a number I now owe you.'],
    found: ['You found it. {n}. Early! Everything you did not mark is mine.', 'Found it! {n}. Lovely and quick. The rest of the pile is mine.', 'Yes, {n}. Thank you for being so efficient.'],
    yourTurn: ['Your turn to hide. I will take my sweet time finding it. I won\'t look. I don\'t have eyes.',
      'You hide this time. Then I will come find it, slowly and profitably.'],
    call: ['I will take {n}. Please say no.', '{n}, please. Tell me it is not your number.', 'Let\'s try {n}. Hoping to miss.', 'I mark {n}. Be honest, and be wrong.', 'Hmm. {n}. Not {n}, I hope?'],
    gotYou: ['You hid {n}. Found it. I was rather enjoying the misses.', '{n}. Found you. A bit soon for my liking.', 'There it is, {n}. I would have looked a while longer, honestly.']
  };
  var LINES = null; // the chosen opponent's own lines (opp.lines in /play/opponents.js) win over SAY
  function say(key, seed, n) {
    var own = LINES && LINES[key], list = own ? [].concat(own) : SAY[key];
    return String(list[Director.hash(seed + ':' + key) % list.length]).replace(/\{n\}/g, n);
  }
  // Round 1: the opponent explains the game, and the coin toss, before the first hunt.
  function intro(name, youFirst) {
    return youFirst
      ? name + ', here is the game. I tossed a coin and you won, so you are Player 1 and you hide first. ' +
        'You hide a number from 1 to 13 in this pile of doughnuts and I hunt for it one doughnut at a time. ' +
        'Every doughnut I cross out is points for me and every one I skip is points for you, so you want me to find it fast. Next round we swap. First to 300 wins.'
      : name + ', here is the game. I tossed a coin and I won, so I am Player 1 and I hide first. ' +
        'I hide a number from 1 to 13 in this pile of doughnuts and you hunt for it one doughnut at a time. ' +
        'Every doughnut you cross out is points for you and every one you skip is points for me, so I want you to find it fast. Next round we swap. First to 300 wins.';
  }

  var sum = function (a) { return a.reduce(function (s, n) { return s + n; }, 0); };
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function mount(el, pageCode, opp, opts) {
    var OPP = esc((opp && opp.short) || 'Mission Control');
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
    // Everything the opponent tells you is in the bubble. The button sits in the round card's header.
    function oppBox(line) {
      return '<aside class="dr-opp" aria-label="Your opponent"><div class="dr-opp-id">' +
        (IMG ? '<button type="button" class="mc-face" id="mc-face" aria-label="About ' + FULL + '"><img src="' + IMG + '" alt="" width="96" height="96"></button>' : '') +
        '<div><span>YOUR OPPONENT</span><b>' + FULL + '</b>' + (TAG ? '<small>' + TAG + '</small>' : '') + '</div></div>' +
        '<p class="dr-say" aria-live="polite"><span class="dr-who">' + OPP + ' says</span>' + line + '</p></aside>';
    }
    function render() {
      var r = state.round, x = rd(r), won = wonIn(), h = hider(r), youHide = h === 'you';
      var line = '', acts = '', mode = '';
      var opening = r === 1 && !x.marks.length;
      // Plain game information, no persona flavor (Kevin, 2026-11-29). The opponent's own lines in
      // /play/opponents.js and SAY above are kept for later but not shown.
      if (!youHide) {
        // The opponent hides, you seek: mark a doughnut on paper, then tap it here.
        if (!x.done) {
          mode = 'seek';
          var miss = x.marks[x.marks.length - 1];
          line = opening ? NAME + ', I won the coin toss, so I am Player 1 and I hide first. I have hidden a number from 1 to 13. ' +
              'Find it: mark a doughnut on your page, then tap the same one here. Every doughnut you mark is points for you, and every one you leave is points for me.'
            : x.marks.length ? 'Not ' + miss + '. Mark another doughnut on your page, then tap the same one here.'
            : 'I have hidden a number from 1 to 13. Mark a doughnut on your page, then tap the same one here.';
        } else {
          line = 'Yes, ' + secret(r) + ' was my number. Write ' + secret(r) + ' on your HIDDEN NUMBERS strip and copy the scores from the box below.';
        }
      } else if (!x.hid) {
        // You hide: tell the page your number first.
        mode = 'hide';
        line = (opening ? NAME + ', you won the coin toss, so you are Player 1 and you hide first. Every doughnut I mark is points for me, and every one I leave is points for you. ' : 'Your turn to hide. ') +
          'Pick a number from 1 to 13 and write it on your HIDDEN NUMBERS strip. Tap that doughnut here, then press HIDE IT. ' +
          'This is only for keeping score: I can\'t see your number, and my guesses are random.';
        acts = '<button type="button" class="nb-btn solid big" data-act="hide"' + (pickN ? '' : ' disabled') + '>HIDE IT' + (pickN ? ' (' + pickN + ')' : '') + '</button>';
      } else {
        var last = x.marks[x.marks.length - 1];
        if (!x.done) {
          line = 'I guess ' + last + '. That is not your number, so mark ' + last + ' on your page. Press NEXT GUESS for my next guess.';
          acts = '<button type="button" class="nb-btn solid big" data-act="guess">NEXT GUESS</button>';
        } else {
          line = 'I guess ' + last + '. That is your number. Mark it on your page and copy the scores from the box below.';
        }
      }
      if (x.done) {
        if (won === r) {
          var t = totals(r);
          var sc = t.you >= t.opp ? NAME + ' ' + t.you + ', ' + OPP + ' ' + t.opp : OPP + ' ' + t.opp + ', ' + NAME + ' ' + t.you;
          line += ' <b class="dr-win">Game over. Final score: ' + sc + '.</b>';
          acts = '<button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button>';
        } else if (r < ROUNDS) acts = '<button type="button" class="nb-btn solid big" data-act="next">ROUND ' + (r + 1) + '</button>';
      }
      root.innerHTML = '<div class="dr-stage">' + oppBox(line) +
        '<section class="dr-round"><div class="dr-rhead"><h2>Round ' + r + '</h2>' + (acts ? '<div class="dr-actions">' + acts + '</div>' : '') + '</div>' +
        '<dl class="dr-roles"><dt>Hider</dt><dd>' + badge(h) + '<span>' + nm(h) + '</span></dd>' +
        '<dt>Seeker</dt><dd>' + badge(other(h)) + '<span>' + nm(other(h)) + '</span></dd></dl>' +
        towerHtml(r, x, mode, pickN) + '</section></div>' + strip(r) + scoreBox(r) +
        '<div class="dr-foot"><span></span><button type="button" class="dr-link" data-act="reset">' + (WORD ? 'Start a new game' : 'Start this page over') + '</button></div>';
    }

    // The opponent's next guess when you hide. It comes from seekOrder, never from your number;
    // the number is only checked once the guess is made. The last doughnut left must be it.
    function guess(r) {
      var x = rd(r), g = seekOrder(code, r)[x.marks.length];
      x.marks.push(g);
      if (g === x.hid || x.marks.length === 13) x.done = true;
    }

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
        case 'reset': if (!confirm(WORD ? 'Start a new game? I will forget this one ever happened.' : 'Start this page over from round 1? The scores here will be cleared.')) return; state = fresh(); code = state.seed; pickN = 0; break;
        case 'new': state = fresh(); code = state.seed; pickN = 0; break;
        default: return;
      }
      save(); render();
      var focus = root.querySelector('.dr-actions .nb-btn.solid:not([disabled]), .dt-pile button');
      if (focus && (b.dataset.act || b.dataset.seek)) focus.focus({ preventScroll: true });
    });
    render();
  }

  Director.register('BD', { mount: mount, hidden: hidden, seekOrder: seekOrder });
})();
