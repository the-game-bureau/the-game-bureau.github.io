/* DROP WORDS game page (styles in sheet.css). DWSheet.page(opts) returns one Letter page: one game.
   The grid is 8 columns by 6 rows. On a turn you pick a column and write any letter in its lowest
   empty square (the letter "drops" to the bottom). You score the longest word of 3 or more letters
   that runs through your new letter across (read left to right) and the longest down (read top to
   bottom): 1 point a letter. The game ends when all 48 squares are full; most points wins.
   opts: { game: number or text ({{n}} in contents.html), title, url, qr (SVG), inner }.
   Used by the generator here and by the notebook's contents.html and sampler.html. */
(function (root) {
  'use strict';
  var COLS = 8, ROWS = 6, LIST = 14;
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  // A small down arrow over each column: the chute the letter drops through.
  var ARROW = '<svg viewBox="0 0 10 8" width=".13in" height=".1in" aria-hidden="true"><path d="M0 0h10L5 8z" fill="#181a18"/></svg>';
  function grid() {
    var head = '', cells = '';
    for (var c = 1; c <= COLS; c++) head += '<span>' + c + ARROW + '</span>';
    for (var r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) cells += '<i></i>';
    return '<div class="dw-board"><div class="dw-cols">' + head + '</div><div class="dw-grid">' + cells + '</div>' +
      '<p class="dw-floor">Letters drop to the lowest empty square</p></div>';
  }
  // A worked example: a few squares with letters in them; the new letter is circled.
  function mini(letters, newAt, down) {
    return '<div class="dw-mini' + (down ? ' down' : '') + '">' + letters.split('').map(function (l, k) {
      return '<i' + (k === newAt ? ' class="new"' : '') + '>' + l + '</i>';
    }).join('') + '</div>';
  }
  function key() {
    return '<div class="dw-key"><h3>How to play</h3>' +
      '<ol><li><b>Drop.</b> Pick a column. Write any letter in its lowest empty square.</li>' +
      '<li><b>Score</b> the longest word of 3 or more letters through your letter <b>across</b> (left to right) and <b>down</b> (top to bottom). <b>1 point a letter.</b></li>' +
      '<li><b>Mark it.</b> Draw a line through the word and write it in your list.</li></ol>' +
      '<div class="dw-ex"><small>ACROSS</small>' + mini('STARE', 4) + '<em>E drops in after STAR: <b>STARE</b> scores <b>5</b>.</em></div>' +
      '<div class="dw-ex dw-ex-d">' + mini('EAT', 0, true) + '<div><small>DOWN</small><em>E drops on top of A and T: <b>EAT</b> scores <b>3</b>.</em></div></div>' +
      '<p>When all 48 squares are full, add up. <b>Most points wins.</b></p></div>';
  }
  function list(p) {
    var rows = '';
    for (var k = 0; k < LIST; k++) rows += '<tr><td class="w"></td><td class="p"></td></tr>';
    return '<table class="dw-list' + (p === 1 ? ' p1' : '') + '"><colgroup><col><col class="pc"></colgroup><thead><tr><th colspan="2"><div><i' + (p === 1 ? ' class="p1"' : '') + '>' + p + '</i><span></span></div></th></tr>' +
      '<tr class="sub"><th>WORDS</th><th>PTS</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><th>TOTAL</th><td class="p t"></td></tr></tfoot></table>';
  }
  function page(o) {
    // A {{title}} placeholder (contents.html) is filled in later by print.js, so it is left as it is.
    var raw = String(o.title || 'DROP WORDS'), tpl = /\{\{/.test(raw), title = tpl ? raw : raw.toUpperCase();
    var sheet = '<div class="dw-sheet">' +
      '<header class="dw-head"><strong>' + esc(title) + (tpl || /DROP/.test(title) ? '' : ' DROP WORDS') + ' &middot; GAME ' + esc(o.game) + '</strong>' +
      '<span>Take turns dropping one letter into the grid. Score the words it finishes across and down. Most points wins.</span></header>' +
      '<div class="dw-top">' + grid() + key() + '</div>' +
      '<div class="dw-lists">' + list(1) + list(2) + '</div>' +
      '<footer class="dw-foot">' + (o.qr || '') + '<div><p><b>Keep playing online.</b></p><p>Scan the code, or visit ' + esc(o.url || 'thegamebureau.com') + '</p></div></footer>' +
      '</div>';
    // inner: just the sheet, for a notebook page that pads itself (contents.html, sampler.html)
    return o.inner ? sheet : '<section class="bs-page" aria-label="Drop Words game ' + esc(o.game) + '">' + sheet + '</section>';
  }
  root.DWSheet = { page: page, COLS: COLS, ROWS: ROWS };
})(window);
