/* WORD BULLS game page (styles in sheet.css). WBSheet.page(opts) returns one Letter page:
   one game of four rounds of Bulls and Cows played with words. Roles swap every round: player 1 (who won
   the coin toss) makes the secret word in rounds 1 and 3 and breaks it in rounds 2 and 4. The secret word
   and every guess are real five-letter words with five different letters. Up to twelve guesses a round.
   The maker scores one point per guess the breaker needs; a word not cracked in twelve guesses scores 15.
   Most points after round 4 wins.
   opts: { game: number or text ({{n}} in contents.html), title, url, left (a left-hand page), qr (SVG), inner }.
   Used by the generator here and by the notebook's contents.html and sampler.html. */
(function (root) {
  'use strict';
  var ROUNDS = 4, GUESSES = 12, MISS = 15, LETTERS = 5;
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function pc(n) { return n === 1 ? ' class="p1"' : ''; }
  function boxes(cls) {
    var s = '';
    for (var k = 1; k <= LETTERS; k++) s += '<td class="d' + (k === 1 ? ' d1' : k === LETTERS ? ' dl' : '') + '"></td>';
    return s;
  }
  function round(r) {
    var m = r % 2 ? 1 : 2, b = 3 - m, rows = '', abc = '';
    for (var a = 0; a < 26; a++) abc += '<span>' + String.fromCharCode(65 + a) + '</span>';
    for (var g = 1; g <= GUESSES; g++) rows += '<tr><td class="n">' + g + '</td>' + boxes() + '<td class="gap"></td><td class="b"></td><td class="c"></td></tr>';
    var cols = '<col style="width:.2in">';
    for (var k = 0; k < LETTERS; k++) cols += '<col>';
    return '<div class="wb-round wb-r' + r + '"><h3>Round ' + r + '<span class="wb-who">Maker <i' + pc(m) + '>' + m + '</i> Breaker <i' + pc(b) + '>' + b + '</i></span></h3>' +
      '<div class="wb-abc">' + abc + '</div>' +
      '<table class="wb-guess"><colgroup>' + cols + '<col style="width:.08in"><col style="width:.34in"><col style="width:.34in"></colgroup>' +
      '<thead><tr><th></th><th colspan="' + LETTERS + '">GUESS</th><th></th><th>BULLS</th><th>COWS</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="wb-res"><span>Cracked in <u></u> guesses</span><span>Maker <i' + pc(m) + '>' + m + '</i> scores <u' + (m === 1 ? ' class="p1"' : '') + '></u></span></div></div>';
  }
  function key() {
    return '<div class="wb-key"><h3>How to answer</h3>' +
      '<p>The secret word and every guess are real words of <b>5 different letters</b>. For each guess the maker says how many letters are:</p>' +
      '<p><b>BULLS</b> in the word, right spot<br><b>COWS</b> in the word, wrong spot</p>' +
      '<div class="wb-ex"><small>SECRET</small><code>PLANT</code><small>GUESS</small><code>SLANG</code><em><b>3 bulls</b> (L, A, N) and <b>0 cows</b></em></div>' +
      '<div class="wb-ex"><small>GUESS</small><code>TRAMP</code><em><b>1 bull</b> (A), <b>2 cows</b> (T, P)</em></div>' +
      '<div class="wb-ex"><small>GUESS</small><code>CHOIR</code><em><b>0 bulls, 0 cows</b>: cross out all five</em></div>' +
      '<p><b>5 bulls</b> cracks it. The maker scores 1 point per guess, or <b>' + MISS + '</b> if it is not cracked in ' + GUESSES + '.</p></div>';
  }
  function secret(game) {
    var rows = '<li class="g">Game ' + esc(game) + '</li>', u = '';
    for (var k = 0; k < LETTERS; k++) u += '<u></u>';
    for (var r = 1; r <= ROUNDS; r++) rows += '<li>Round ' + r + '<div>' + u + '</div></li>';
    return '<div class="wb-sec"><i class="wb-scissors" aria-hidden="true"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/></svg></i><span class="wb-fold" aria-hidden="true">FOLD</span><h3>Secret words</h3>' +
      '<p>Cut the dotted top, write your word, fold the strip behind the page.</p><ol>' + rows + '</ol></div>';
  }
  function run() {
    var head = '<th class="l">Players</th>', rows = '';
    for (var r = 1; r <= ROUNDS; r++) head += '<th>Round ' + r + '</th>';
    head += '<th>Total</th>';
    [1, 2].forEach(function (p) {
      var cells = '';
      for (var r = 1; r <= ROUNDS; r++) cells += (r % 2 ? 1 : 2) === p ? '<td></td>' : '<td class="x"></td>';
      rows += '<tr' + pc(p) + '><th class="l"><div><i' + pc(p) + '>' + p + '</i><span></span></div></th>' + cells + '<td class="t"></td></tr>';
    });
    return '<table class="wb-run"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function page(o) {
    // A {{title}} placeholder (contents.html) is filled in later by print.js, so it is left as it is.
    var raw = String(o.title || 'WORD BULLS'), tpl = /\{\{/.test(raw), title = tpl ? raw : raw.toUpperCase(), cards = '';
    for (var r = 1; r <= ROUNDS; r++) cards += round(r);
    var sheet = '<div class="wb-sheet' + (o.left ? ' wb-left' : '') + '">' +
      '<header class="wb-head"><strong>' + esc(title) + ' &middot; GAME ' + esc(o.game) + '</strong>' +
      '<span>Crack the 5-letter word. Bull: right letter, right spot. Cow: right letter, wrong spot. Swap roles every round. Most points wins.</span></header>' +
      '<div class="wb-rounds">' + cards + key() + secret(o.game) + '</div>' +
      '<div class="wb-end">' + run() + '</div>' +
      '<footer class="wb-foot">' + (o.qr || '') + '<div><p><b>Keep playing online.</b></p><p>Scan the code, or visit ' + esc(o.url || 'thegamebureau.com') + '</p></div></footer>' +
      '</div>';
    // inner: just the sheet, for a notebook page that pads itself (contents.html, sampler.html)
    return o.inner ? sheet : '<section class="bs-page" aria-label="Word Bulls game ' + esc(o.game) + '">' + sheet + '</section>';
  }
  root.WBSheet = { page: page, ROUNDS: ROUNDS, GUESSES: GUESSES, MISS: MISS, LETTERS: LETTERS };
})(window);
