/* THE DIRECTOR plays Baker's Dozen (see /play/director.js).
   The printed page is one game of up to eight rounds. The Director is Player 1, so it hides in
   rounds 1, 3, 5 and 7 and seeks in rounds 2, 4, 6 and 8 (the rules have Player 1 hide first).
   Every page prints the same code, BAKER, so each game gets a fresh random seed (state.seed),
   made when the game starts and kept until START A NEW GAME. (A per-page code would be used as
   the seed instead, so that page always plays the same way.)
   - When it hides, its hidden number for round r comes from the seed (Director.rng(seed + ':hide:' + r)).
   - When it seeks, it calls spaces in an order that also comes from the seed, leaning towards
     big numbers the way a greedy seeker would. The player answers NO or FOUND IT.
   The player marks the paper as usual; this page only keeps the secret and the sums.
   Progress is kept in this browser (localStorage, per code) so a reload picks up where you were. */
(function () {
  'use strict';
  var ROUNDS = 8, TOTAL = 91, WIN = 300;
  var BRAND = { brand: '#7A3E1D', accent: '#F2B84B', paper: '#FBF6EC', ink: '#2A1D15' };

  // The Director's hidden number in round r (1 to 13).
  function hidden(code, r) { return 1 + Math.floor(Director.rng(code + ':hide:' + r)() * 13); }

  // The order The Director calls spaces when it seeks in round r: a shuffle weighted to big numbers.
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

  var sum = function (a) { return a.reduce(function (s, n) { return s + n; }, 0); };
  var directorHides = function (r) { return r % 2 === 1; };

  function mount(el, pageCode) {
    var KEY = 'director:' + pageCode;
    var WORD = Director.parse(pageCode).word;
    var state, code;
    function fresh() { return { round: 1, rounds: {}, seed: WORD ? Director.newSeed() : pageCode }; }
    try { state = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { state = fresh(); }
    if (!state.rounds || !state.seed) state = fresh();
    code = state.seed;
    function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage is optional */ } }
    function rd(r) { return state.rounds[r] || (state.rounds[r] = { marks: [], done: false, started: false }); }

    // Points for a finished round: { director, you }.
    function points(r) {
      var x = rd(r);
      if (!x.done) return null;
      var seeker = sum(x.marks), hider = TOTAL - seeker;
      return directorHides(r) ? { director: hider, you: seeker } : { director: seeker, you: hider };
    }
    function totals(upTo) {
      var t = { director: 0, you: 0 };
      for (var r = 1; r <= upTo; r++) { var p = points(r); if (p) { t.director += p.director; t.you += p.you; } }
      return t;
    }
    // The round the game was won in, or 0. If both pass 300 in one round, the higher total wins.
    function wonIn() {
      for (var r = 1; r <= ROUNDS; r++) {
        if (!rd(r).done) return 0;
        var t = totals(r);
        if (t.director >= WIN || t.you >= WIN) return r;
      }
      return 0;
    }

    var root = el;
    for (var k in BRAND) root.style.setProperty('--' + k, BRAND[k]);
    var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

    function towerHtml(r, x, clickable) {
      var found = x.done ? x.marks[x.marks.length - 1] : 0, s = '';
      for (var n = 13; n >= 1; n--) {
        var marked = x.marks.indexOf(n) >= 0, cls = 'dt-b' + (n === 13 ? ' top' : '') + (marked ? (n === found ? ' found' : ' miss') : '');
        var label = n + (marked ? (n === found ? ', found' : ', marked, not it') : '');
        s += clickable && !marked && !x.done
          ? '<button type="button" class="' + cls + '" data-n="' + n + '" aria-label="Mark ' + n + '"><span>' + n + '</span></button>'
          : '<div class="' + cls + '" aria-label="' + label + '"><span>' + n + '</span></div>';
      }
      return '<div class="dt-tower" role="group" aria-label="Tower for round ' + r + '">' + s + '</div>';
    }

    function render() {
      var r = state.round, x = rd(r), won = wonIn(), t = totals(ROUNDS), dh = directorHides(r);
      var tabs = '';
      for (var i = 1; i <= ROUNDS; i++) {
        var open = i === 1 || rd(i - 1).done;
        tabs += '<button type="button" class="dr-tab' + (i === r ? ' on' : '') + (rd(i).done ? ' done' : '') + '" data-round="' + i + '"' + (open && (!won || i <= won) ? '' : ' disabled') + ' aria-current="' + (i === r) + '">' + i + '</button>';
      }
      var body = '';
      if (dh) {
        if (!x.done) {
          body = '<p class="dr-say"><b>I have hidden a number in round ' + r + '.</b> You seek. Mark a space on your page, then tap the same space here.</p>' +
            (x.marks.length ? '<p class="dr-reply no" role="status">No, it is not ' + x.marks[x.marks.length - 1] + '. Mark another.</p>' : '<p class="dr-reply" role="status">Which space first?</p>');
        } else {
          body = '<p class="dr-say"><b>Found it! I hid ' + hidden(code, r) + '.</b></p>';
        }
      } else {
        var order = seekOrder(code, r), call = order[x.marks.length];
        if (!x.started) {
          body = '<p class="dr-say"><b>Your turn to hide in round ' + r + '.</b> Pick a number from 1 to 13 and write it in the HIDDEN NUMBER box with your hand over it. Then tap READY and I will start seeking.</p>' +
            '<div class="dr-actions"><button type="button" class="nb-btn solid big" data-act="ready">READY</button></div>';
        } else if (!x.done) {
          body = '<p class="dr-say"><b>I mark ' + call + '.</b> Mark ' + call + ' on your page for me. Is that your number?</p>' +
            '<div class="dr-actions"><button type="button" class="nb-btn big" data-act="no">NO</button><button type="button" class="nb-btn solid big" data-act="yes">FOUND IT</button></div>';
        } else {
          body = '<p class="dr-say"><b>Got it: you hid ' + x.marks[x.marks.length - 1] + '.</b></p>';
        }
      }
      if (x.done) {
        var p = points(r), rt = totals(r);
        body += '<div class="dr-points"><p>Write this in round ' + r + ':</p><table><thead><tr><th></th><th>The Director (P1)</th><th>You (P2)</th></tr></thead><tbody>' +
          '<tr><th>Points</th><td>' + p.director + '</td><td>' + p.you + '</td></tr>' +
          '<tr><th>Total</th><td>' + rt.director + '</td><td>' + rt.you + '</td></tr></tbody></table>' +
          (dh ? '<p class="dr-small">The hidden number is ' + hidden(code, r) + '. Write it in the box.</p>' : '') + '</div>';
        if (won === r) {
          var winner = rt.you > rt.director ? 'You win' : rt.you < rt.director ? 'The Director wins' : 'It is a tie';
          body += '<div class="dr-win"><b>' + winner + ', ' + Math.max(rt.you, rt.director) + ' to ' + Math.min(rt.you, rt.director) + '.</b> Write the winner at the bottom of the page.</div>' +
            '<div class="dr-actions"><button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button></div>';
        } else if (r < ROUNDS) body += '<div class="dr-actions"><button type="button" class="nb-btn solid big" data-act="next">ROUND ' + (r + 1) + '</button></div>';
      }
      var canUndo = x.marks.length && (!won || won === r) && !(r < ROUNDS && rd(r + 1).marks.length) && !(r < ROUNDS && rd(r + 1).started);
      root.innerHTML =
        '<div class="dr-score"><div><span>The Director</span><b>' + t.director + '</b></div><div><span>You</span><b>' + t.you + '</b></div><p>First to ' + WIN + ' wins. The Director is Player 1; write your name as Player 2.</p></div>' +
        '<nav class="dr-tabs" aria-label="Rounds"><span>ROUND</span>' + tabs + '</nav>' +
        '<section class="dr-round"><h2>Round ' + r + ' <small>' + (dh ? 'The Director hides, you seek' : 'You hide, The Director seeks') + '</small></h2>' +
        '<div class="dr-play">' + towerHtml(r, x, dh) + '<div class="dr-talk">' + body + '</div></div>' +
        '<div class="dr-foot">' + (canUndo ? '<button type="button" class="dr-link" data-act="undo">Undo last mark</button>' : '<span></span>') +
        '<button type="button" class="dr-link" data-act="reset">' + (WORD ? 'Start a new game' : 'Start this page over') + '</button></div></section>';
    }

    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      var r = state.round, x = rd(r);
      if (b.dataset.round) { state.round = Number(b.dataset.round); }
      else if (b.dataset.n) {
        var n = Number(b.dataset.n);
        x.marks.push(n);
        if (n === hidden(code, r)) x.done = true;
      } else switch (b.dataset.act) {
        case 'ready': x.started = true; break;
        case 'no': x.marks.push(seekOrder(code, r)[x.marks.length]); if (x.marks.length === 12) { x.marks.push(seekOrder(code, r)[12]); x.done = true; } break; // the last space left must be it
        case 'yes': x.marks.push(seekOrder(code, r)[x.marks.length]); x.done = true; break;
        case 'next': state.round = r + 1; break;
        case 'undo': x.marks.pop(); x.done = false; if (!directorHides(r) && !x.marks.length) x.started = true; break;
        case 'reset': if (!confirm(WORD ? 'Start a new game? This game and its scores will be cleared.' : 'Start this page over from round 1? The scores here will be cleared.')) return; state = fresh(); code = state.seed; break;
        case 'new': state = fresh(); code = state.seed; break;
        default: return;
      }
      save(); render();
      var focus = root.querySelector('.dr-actions .nb-btn.solid, .dt-tower button');
      if (focus && (b.dataset.act || b.dataset.n)) focus.focus({ preventScroll: true });
    });
    render();
  }

  Director.register('BD', { mount: mount, hidden: hidden, seekOrder: seekOrder });
})();
