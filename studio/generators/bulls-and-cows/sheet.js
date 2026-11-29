/* BULLS AND COWS game page (styles in sheet.css). BCSheet.page(opts) returns one Letter page:
   one game of four rounds. Roles swap every round: player 1 (who won the coin toss) makes the code in
   rounds 1 and 3 and breaks it in rounds 2 and 4. Up to ten guesses a round. The maker scores one point
   per guess the breaker needs; a code not cracked in ten guesses scores 12. Most points after round 4 wins.
   opts: { game: number or text ({{n}} in contents.html), title, url, left (a left-hand page), qr (SVG), inner }.
   Used by the generator here and by the notebook's contents.html and sampler.html. */
(function (root) {
  'use strict';
  var ROUNDS = 4, GUESSES = 10, MISS = 12;
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function pc(n) { return n === 1 ? ' class="p1"' : ''; }
  function round(r) {
    var m = r % 2 ? 1 : 2, b = 3 - m, rows = '', dig = '';
    for (var d = 0; d <= 9; d++) dig += '<span>' + d + '</span>';
    for (var g = 1; g <= GUESSES; g++) rows += '<tr><td class="n">' + g + '</td><td class="d d1"></td><td class="d"></td><td class="d"></td><td class="d d4"></td><td class="gap"></td><td class="b"></td><td class="c"></td></tr>';
    return '<div class="bc-round bc-r' + r + '"><h3>Round ' + r + '<span class="bc-who">Maker <i' + pc(m) + '>' + m + '</i> Breaker <i' + pc(b) + '>' + b + '</i></span></h3>' +
      '<div class="bc-digits">' + dig + '</div>' +
      '<table class="bc-guess"><colgroup><col style="width:.2in"><col><col><col><col><col style="width:.1in"><col><col></colgroup>' +
      '<thead><tr><th></th><th colspan="4">GUESS</th><th></th><th>BULLS</th><th>COWS</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="bc-res"><span>Cracked in <u></u> guesses</span><span>Maker <i' + pc(m) + '>' + m + '</i> scores <u' + (m === 1 ? ' class="p1"' : '') + '></u></span></div></div>';
  }
  function key() {
    return '<div class="bc-key"><h3>How to answer</h3>' +
      '<p>The maker writes a secret code of <b>4 different digits</b>. For each guess the maker writes how many digits are:</p>' +
      '<p><b>BULLS</b> right digit, right spot<br><b>COWS</b> right digit, wrong spot</p>' +
      '<div class="bc-ex"><small>SECRET</small><code>4071</code><small>GUESS</small><code>1074</code><em><b>2 bulls</b> (0 and 7), <b>2 cows</b> (1 and 4)</em></div>' +
      '<div class="bc-ex"><small>GUESS</small><code>5238</code><em><b>0 bulls, 0 cows</b>: cross out 5, 2, 3 and 8</em></div>' +
      '<p><b>4 bulls</b> cracks it. The maker scores 1 point per guess, or <b>' + MISS + '</b> if it is not cracked in ' + GUESSES + '.</p></div>';
  }
  function secret(game) {
    var rows = '<li class="g">Game ' + esc(game) + '</li>';
    for (var r = 1; r <= ROUNDS; r++) rows += '<li>Round ' + r + '<div><u></u><u></u><u></u><u></u></div></li>';
    return '<div class="bc-sec"><i class="bc-scissors" aria-hidden="true"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/></svg></i><span class="bc-fold" aria-hidden="true">FOLD</span><h3>Secret codes</h3>' +
      '<p>Cut the dotted top, write your code, fold the strip behind the page.</p><ol>' + rows + '</ol></div>';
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
    return '<table class="bc-run"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function page(o) {
    // A {{title}} placeholder (contents.html) is filled in later by print.js, so it is left as it is.
    var raw = String(o.title || 'BULLS AND COWS'), tpl = /\{\{/.test(raw), title = tpl ? raw : raw.toUpperCase(), cards = '';
    for (var r = 1; r <= ROUNDS; r++) cards += round(r);
    var sheet = '<div class="bc-sheet' + (o.left ? ' bc-left' : '') + '">' +
      '<header class="bc-head"><strong>' + esc(title) + (tpl || /BULL/.test(title) ? '' : ' BULLS AND COWS') + ' &middot; GAME ' + esc(o.game) + '</strong>' +
      '<span>Crack the 4-digit code. Bull: right digit, right spot. Cow: right digit, wrong spot. Swap roles every round. Most points wins.</span></header>' +
      '<div class="bc-rounds">' + cards + key() + secret(o.game) + '</div>' +
      '<div class="bc-end">' + run() + '</div>' +
      '<footer class="bc-foot">' + (o.qr || '') + '<div><p><b>Keep playing online.</b></p><p>Scan the code, or visit ' + esc(o.url || 'thegamebureau.com') + '</p></div></footer>' +
      '</div>';
    // inner: just the sheet, for a notebook page that pads itself (contents.html, sampler.html)
    return o.inner ? sheet : '<section class="bs-page" aria-label="Bulls and Cows game ' + esc(o.game) + '">' + sheet + '</section>';
  }
  root.BCSheet = { page: page, ROUNDS: ROUNDS, GUESSES: GUESSES, MISS: MISS };
})(window);
