/* MISSION CONTROL plays Baker's Dozen (see /play/director.js), as the opponent you chose
   (/play/opponents.js; mount gets it as opp, and the game calls them opp.short).
   The printed page is one game of up to eight rounds. The opponent is the HIDER named at the top
   of the page, so they hide in rounds 1, 3, 5 and 7 and seek in rounds 2, 4, 6 and 8 (roles swap
   every round, and the page's left score column is always theirs).
   Every Baker's Dozen code (BAKER13, or a page's word code like FLOUR7) so each game gets a fresh random seed (state.seed),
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

  // The opponent's hidden number in round r (1 to 13).
  function hidden(code, r) { return 1 + Math.floor(Director.rng(code + ':hide:' + r)() * 13); }

  // The order the opponent calls spaces when it seeks in round r: a shuffle weighted to big numbers.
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

  // What the opponent says. They have a little personality. Each line picks one of its versions from
  // the seed, round and mark count, so the same moment always reads the same after a reload.
  var SAY = {
    hiding: ['I have hidden a number. Please find it fast: every miss is points for you. Mark a space on your page, then tap it here.',
      'Number hidden. Find it quickly, I beg you. Every wrong guess pays you. Mark a space, then tap it here.',
      'I have tucked a number somewhere in this pile. The sooner you find it, the happier I am. Mark a space, then tap it here.'],
    miss: ['Not {n}. That is {n} points for you. Ouch.', 'Nope, not {n}. And you just got paid for it. Hurry up.', '{n}? Wrong, and profitable. For you.',
      'Not {n}. Every miss is money in your pocket, and I am not enjoying it.', 'Not {n}. Please find it soon. My points are leaking.', 'No. {n} is just a number I now owe you.'],
    first: ['Where will you look first? Somewhere right, I hope.', 'Go on. Pick the right one.', 'Take your time. Actually, please don\'t.'],
    found: ['You found it. {n}. Early! Everything you did not mark is mine.', 'Found it! {n}. Lovely and quick. The rest of the pile is mine.', 'Yes, {n}. Thank you for being so efficient.'],
    yourTurn: ['Your turn to hide. Pick a number from 1 to 13 and write it down. I will take my sweet time finding it. I won\'t look. I don\'t have eyes.',
      'You hide this time. Pick a number from 1 to 13 and write it down. Then tap READY and I will come find it, slowly and profitably.'],
    call: ['I will take {n}. Please say no.', '{n}, please. Tell me it is not your number.', 'Let\'s try {n}. Hoping to miss.', 'I mark {n}. Be honest, and be wrong.', 'Hmm. {n}. Not {n}, I hope?'],
    gotYou: ['You hid {n}. Found it. I was rather enjoying the misses.', '{n}. Found you. A bit soon for my liking.', 'There it is, {n}. I would have looked a while longer, honestly.']
  };
  // The chosen opponent's own lines (opp.lines in /play/opponents.js) win over these; their hiding
  // and yourTurn lines are pure personality, so the how-to part is added after them.
  var HOW = { hiding: ' Mark a space on your page, then tap it here.',
    yourTurn: ' Pick a number from 1 to 13 and write it down, then tap READY.' };
  var LINES = null;
  // Round 1: the opponent explains the game before the first hunt (Kevin, 2026-11-28).
  var INTRO = 'Here is the game. I hide a number from 1 to 13 in this pile of doughnuts, and you hunt for it one doughnut at a time. ' +
    'Every doughnut you cross out is points for you, and every one you skip is points for me, so I want you to find it fast. ' +
    'Next round we swap: you hide, I hunt. First to 300 wins.';
  function say(key, seed, n) {
    var own = LINES && LINES[key], list = own ? [].concat(own) : SAY[key];
    var line = list[Director.hash(seed + ':' + key) % list.length];
    return String(line).replace(/\{n\}/g, n) + (own && HOW[key] ? HOW[key] : '');
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, ''); }

  var sum = function (a) { return a.reduce(function (s, n) { return s + n; }, 0); };
  var directorHides = function (r) { return r % 2 === 1; };

  function mount(el, pageCode, opp) {
    var OPP = String((opp && opp.short) || 'Mission Control').replace(/[&<>"]/g, '');
    LINES = (opp && opp.lines) || null;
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

    // Where each doughnut sits in the pile (from the printed page's generator), as % of the pile.
    var SPOTS = [[0.4,78.3],[34,78.3],[67.6,78.3],[17.2,58.8],[50.8,58.8],[0.4,39.3],[34,39.3],[67.6,39.3],[17.2,19.8],[50.8,19.8],[0.4,0.3],[34,0.3],[67.6,0.3]];
    function towerHtml(r, x, clickable) {
      var found = x.done ? x.marks[x.marks.length - 1] : 0, s = '';
      for (var n = 1; n <= 13; n++) {
        var marked = x.marks.indexOf(n) >= 0, cls = 'dt-b' + (marked ? (n === found ? ' found' : ' miss') : '');
        var label = n + (marked ? (n === found ? ', found' : ', marked, not it') : '');
        var at = ' style="left:' + SPOTS[n - 1][0] + '%;top:' + SPOTS[n - 1][1] + '%"';
        s += clickable && !marked && !x.done
          ? '<button type="button" class="' + cls + '"' + at + ' data-n="' + n + '" aria-label="Mark ' + n + '"><span>' + n + '</span></button>'
          : '<div class="' + cls + '"' + at + ' aria-label="' + label + '"><span>' + n + '</span>' + (marked && n !== found ? '<i aria-hidden="true">\u2715</i>' : '') + '</div>';
      }
      return '<div class="dt-pile" role="group" aria-label="Doughnuts for round ' + r + '">' + s + '</div>';
    }

    function render() {
      var r = state.round, x = rd(r), won = wonIn(), t = totals(ROUNDS), dh = directorHides(r);
      var body = '';
      if (dh) {
        if (!x.done) {
          body = (r === 1 ? '<p class="dr-intro">' + INTRO + '</p>' : '') + '<p class="dr-say">' + say('hiding', code + r) + '</p>' +
            (x.marks.length ? '<p class="dr-reply no" role="status">' + say('miss', code + r + ':' + x.marks.length, x.marks[x.marks.length - 1]) + '</p>' : '<p class="dr-reply" role="status">' + say('first', code + r) + '</p>');
        } else {
          body = '<p class="dr-say"><b>' + say('found', code + r, hidden(code, r)) + '</b></p>';
        }
      } else {
        var order = seekOrder(code, r), call = order[x.marks.length];
        if (!x.started) {
          body = '<p class="dr-say">' + say('yourTurn', code + r) + '</p>' +
            '<div class="dr-actions"><button type="button" class="nb-btn solid big" data-act="ready">READY</button></div>';
        } else if (!x.done) {
          body = '<p class="dr-say"><b>' + say('call', code + r + ':' + x.marks.length, call) + '</b> Mark it on your page for me.</p>' +
            '<div class="dr-actions"><button type="button" class="nb-btn big" data-act="no">NO</button><button type="button" class="nb-btn solid big" data-act="yes">FOUND IT</button></div>';
        } else {
          body = '<p class="dr-say"><b>' + say('gotYou', code + r, x.marks[x.marks.length - 1]) + '</b></p>';
        }
      }
      if (x.done) {
        var p = points(r), rt = totals(r);
        body += '<div class="dr-points"><p>Write this in round ' + r + ':</p><table><thead><tr><th></th><th>' + OPP + ' (' + (dh ? 'Hider' : 'Seeker') + ')</th><th>You (' + (dh ? 'Seeker' : 'Hider') + ')</th></tr></thead><tbody>' +
          '<tr><th>Points</th><td>' + p.director + '</td><td>' + p.you + '</td></tr>' +
          '<tr><th>Total</th><td>' + rt.director + '</td><td>' + rt.you + '</td></tr></tbody></table>' +
          (dh ? '<p class="dr-small">And ' + hidden(code, r) + ' goes in the HIDDEN NUMBER box.</p>' : '') + '</div>';
        if (won === r) {
          var hi = Math.max(rt.you, rt.director), lo = Math.min(rt.you, rt.director);
          var winner = rt.you > rt.director ? '<b>You win, ' + hi + ' to ' + lo + '.</b> ' + (LINES && LINES.lose ? esc(LINES.lose) : 'Write it down before I ask for a recount.')
            : rt.you < rt.director ? '<b>' + OPP + ' wins, ' + hi + ' to ' + lo + '.</b> ' + (LINES && LINES.win ? esc(LINES.win) : 'Write it down while I take a small bow.')
            : '<b>A tie, ' + hi + ' each.</b> Let\'s call it character building.';
          body += '<div class="dr-win">' + winner + '</div>' +
            '<div class="dr-actions"><button type="button" class="nb-btn solid big" data-act="new">NEW GAME</button></div>';
        } else if (r < ROUNDS) body += '<div class="dr-actions"><button type="button" class="nb-btn solid big" data-act="next">ROUND ' + (r + 1) + '</button></div>';
      }
      var canUndo = x.marks.length && (!won || won === r) && !(r < ROUNDS && rd(r + 1).marks.length) && !(r < ROUNDS && rd(r + 1).started);
      root.innerHTML =
        '<div class="dr-score"><div><span>' + OPP + '</span><b>' + t.director + '</b></div><div><span>You</span><b>' + t.you + '</b></div><p>First to ' + WIN + ' wins. I hide first, you seek, and we swap every round. Write me in as HIDER at the top of your page.</p></div>' +
        '<section class="dr-round"><h2>Round ' + r + ' <small>' + (dh ? OPP + ' hides, you seek' : 'You hide, ' + OPP + ' seeks') + '</small></h2>' +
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
        case 'reset': if (!confirm(WORD ? 'Start a new game? I will forget this one ever happened.' : 'Start this page over from round 1? The scores here will be cleared.')) return; state = fresh(); code = state.seed; break;
        case 'new': state = fresh(); code = state.seed; break;
        default: return;
      }
      save(); render();
      var focus = root.querySelector('.dr-actions .nb-btn.solid, .dt-pile button');
      if (focus && (b.dataset.act || b.dataset.n)) focus.focus({ preventScroll: true });
    });
    render();
  }

  Director.register('BD', { mount: mount, hidden: hidden, seekOrder: seekOrder });
})();
