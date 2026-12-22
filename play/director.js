/* MISSION CONTROL (it started out as THE DIRECTOR, hence the names here): the solo-play companion at thegamebureau.com/play.
   It takes the second seat in a notebook game, so one person can play alone. It keeps the
   secrets the other player would keep (the hidden number, the hidden ships...) and answers
   the questions the other player would answer.

   Printed pages now carry a word code: a five-letter word from the game's list plus a digit
   (FLOUR7; see wordCode). The word names the game. Baker's Dozen (solo: 'random') deals a fresh
   random game for any of its codes. The kinds below still work for pages printed earlier.

   A game can use one of two kinds of code:
   - A game word, the same on every page (Baker's Dozen: BAKER13; plain BAKER, printed on early pages, still works). The Director then deals
     a fresh random game each time you start, and keeps it in this browser until you start over.
   - A page code, different on every page, like BD-7KQ-2MX. Everything The Director does on that
     page comes from the code alone, so the same page always plays the same way, on any phone,
     with nothing stored on a server. (Built for games that need it later, e.g. Word Fleet.)

   A code is: a game prefix (BD = Baker's Dozen), then five random symbols, then one check
   symbol that catches most typos. Symbols come from ALPHABET (no 0/O, 1/I/L, so they are
   easy to read off paper). Dashes, spaces and lower case are ignored when typed.

   Games plug in from /play/games/<slug>.js. To add one:
     1. add its prefix to GAMES below,
     2. write /play/games/<slug>.js that calls Director.register(prefix, { mount: function (el, code) {...} }),
     3. give its generator a code per page with Director.makeCode(prefix) and print it.

   Used by /play/index.html and by the studio generators (to make and print codes). */
(function (root) {
  'use strict';
  var ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 31 symbols
  var BODY = 5; // random symbols per code

  // Prefix -> game. slug names /play/games/<slug>.js and the notebook folder.
  // word: the one code printed on every page of that game (optional).
  var GAMES = {
    BD: { slug: 'bakers-dozen', name: "Baker's Dozen", folder: 'baker13', word: 'BAKER13', oldWords: ['BAKER'],
      words: ['BAKER', 'BREAD', 'CREAM', 'FLOUR', 'SUGAR', 'DOUGH', 'CRUMB', 'HONEY', 'SPICE', 'SCONE',
        'TORTE', 'MAPLE', 'LEMON', 'PEACH', 'BERRY', 'GRAIN', 'WHEAT', 'YEAST', 'OVENS', 'TRAYS',
        'BAGEL', 'CANDY', 'FUDGE', 'GLAZE', 'ICING', 'JELLY', 'MANGO', 'PECAN', 'TOAST', 'WAFER'],
      solo: 'random' },
    // Bulls and Cows (play/games/bulls-and-cows.js): one code, BULLS4, on every page; a fresh random game each time.
    BC: { slug: 'bulls-and-cows', name: 'Bulls and Cows', folder: 'bulls', word: 'BULLS4',
      words: ['BULLS', 'HORNS', 'STALL', 'FIELD', 'GRASS', 'RANCH', 'HERDS', 'BARNS', 'FENCE', 'RODEO',
        'STEER', 'WAGON', 'GRAZE', 'CHUTE', 'LASSO', 'HOOFS', 'CLOVE', 'FARMS', 'BELLS', 'PLOWS'],
      solo: 'random' },
    // Word Bulls (play/games/word-bulls.js): Bulls and Cows with five-letter words; WORDS5 on every page, a fresh random game each time.
    WB: { slug: 'word-bulls', name: 'Word Bulls', folder: 'wordbulls', word: 'WORDS5',
      words: ['WORDS', 'SPELL', 'VOWEL', 'NOUNS', 'VERBS', 'QUILL', 'CHALK', 'SLATE', 'BOOKS', 'PROSE',
        'RHYME', 'POEMS', 'LINES', 'TILES', 'GUESS', 'CLUES', 'HINTS', 'ESSAY', 'TALES', 'PUNCH'],
      solo: 'random' },
    // Treasure Island (play/games/treasure-island.js): a solo voyage with an on-screen die; ISLAND8 on every page.
    TI: { slug: 'treasure-island', name: 'Treasure Island', folder: 'treasure', word: 'ISLAND8',
      words: ['ISLES', 'COAST', 'SHORE', 'SANDS', 'CHART', 'SAILS', 'MASTS', 'DECKS', 'COINS', 'CHEST',
        'GUNNS', 'FLINT', 'JOLLY', 'ROGER', 'CORAL', 'REEFS', 'PALMS', 'COVES', 'TIDES', 'WAVES'],
      solo: 'random' },
    // Drop Words (play/games/drop-words.js): one code, DROPS8, on every page; a fresh game each time.
    DW: { slug: 'drop-words', name: 'Drop Words', folder: 'drop', word: 'DROPS8',
      words: ['DROPS', 'WORDS', 'GRIDS', 'SPELL', 'VOWEL', 'TILES', 'RHYME', 'BLOCK', 'STACK', 'FALLS',
        'LINES', 'CROSS', 'QUILL', 'INKED', 'PAGES', 'NOTES', 'CLUES', 'LEARN', 'WRITE', 'SCORE'],
      solo: 'random' }
  };
  // The sample code shown on /play. Typing it opens the first game, so it always works.
  var SAMPLE = 'TRAIN7';

  function checkSymbol(prefix, body) {
    var s = prefix + body, sum = 0;
    for (var i = 0; i < s.length; i++) sum += (i + 1) * (s.charCodeAt(i) + 7);
    return ALPHABET[sum % ALPHABET.length];
  }

  // A string -> 32-bit seed (cyrb53, cut to 32 bits).
  function hash(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h1 ^ h2) >>> 0;
  }

  // A seeded random number maker (mulberry32): rng() gives 0 <= x < 1, the same run every time.
  function rng(seedText) {
    var a = hash(String(seedText));
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Kevin's code style (2026-11-28): a five-letter English word from the game's list, then one
  // digit 1 to 9, like FLOUR7. The word says which game it is. With seedText the code is always the
  // same for that text (a printed page keeps its code); without it, it is random.
  function wordCode(prefix, seedText) {
    var g = GAMES[prefix];
    if (!g) throw new Error('No Director game with prefix ' + prefix);
    var r = seedText == null ? Math.random : rng('word:' + seedText);
    return g.words[Math.floor(r() * g.words.length)] + (1 + Math.floor(r() * 9));
  }

  // The older code style (BD-7KQ-2MX), still read so any page printed with one keeps working.
  function makeCode(prefix, seedText) {
    if (!GAMES[prefix]) throw new Error('No Director game with prefix ' + prefix);
    var r = seedText == null ? function () {
      if (root.crypto && root.crypto.getRandomValues) { var u = new Uint32Array(1); root.crypto.getRandomValues(u); return u[0] / 4294967296; }
      return Math.random();
    } : rng('code:' + seedText);
    var body = '';
    for (var i = 0; i < BODY; i++) body += ALPHABET[Math.floor(r() * ALPHABET.length)];
    return prefix + body + checkSymbol(prefix, body);
  }

  // The compact code (BD7KQ2MX) -> how it is printed (BD-7KQ-2MX). Game words stay as they are.
  function pretty(code) {
    var c = normalize(code);
    if (/^[A-Z]{5}[1-9]$/.test(c)) return c;
    for (var pre in GAMES) if (GAMES[pre].word === c || (GAMES[pre].oldWords || []).indexOf(c) >= 0) return c;
    var m = /^([A-Z]+)(.{3})(.{3})$/.exec(c);
    return m ? m[1] + '-' + m[2] + '-' + m[3] : c;
  }

  // Whatever was typed -> the compact code: upper case, no spaces or dashes.
  function normalize(text) {
    return String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // Check a typed code. Returns { ok, code, prefix, game } or { ok:false, error }.
  function parse(text) {
    var c = normalize(text);
    if (!c) return { ok: false, error: 'Type the code printed on your game page.' };
    for (var pre in GAMES) if (GAMES[pre].word && (GAMES[pre].word === c || (GAMES[pre].oldWords || []).indexOf(c) >= 0)) return { ok: true, code: c, prefix: pre, game: GAMES[pre], word: true };
    var w = /^([A-Z]{5})([1-9])$/.exec(c);
    if (w) {
      for (pre in GAMES) if ((GAMES[pre].words || []).indexOf(w[1]) >= 0) return { ok: true, code: c, prefix: pre, game: GAMES[pre], word: GAMES[pre].solo === 'random' };
      if (c === SAMPLE) for (pre in GAMES) return { ok: true, code: c, prefix: pre, game: GAMES[pre], word: GAMES[pre].solo === 'random' };
      return { ok: false, error: 'We do not know that word. Check the code at the bottom of your game page.' };
    }
    var prefix = c.slice(0, 2), game = GAMES[prefix];
    if (!game) return { ok: false, error: 'A code is a five-letter word and a number, like ' + SAMPLE + '. Check the bottom of your game page.' };
    var body = c.slice(2, 2 + BODY), check = c.slice(2 + BODY);
    if (body.length !== BODY || check.length !== 1) return { ok: false, error: 'A code has ' + (2 + BODY + 1) + ' letters and numbers, like ' + pretty(prefix + '7KQ2M' + checkSymbol(prefix, '7KQ2M')) + '.' };
    for (var i = 0; i < body.length; i++) if (ALPHABET.indexOf(body[i]) < 0) return { ok: false, error: 'Codes never use 0, 1, I, L or O. Check that letter again.' };
    if (checkSymbol(prefix, body) !== check) return { ok: false, error: 'That code does not add up. Check each letter again.' };
    return { ok: true, code: c, prefix: prefix, game: game };
  }

  var registered = {};
  function register(prefix, game) { registered[prefix] = game; }

  // Where a printed page's QR code sends you.
  function playUrl(code) { return 'https://thegamebureau.com/play/?code=' + normalize(code); }

  root.Director = {
    GAMES: GAMES, ALPHABET: ALPHABET,
    SAMPLE: SAMPLE, wordCode: wordCode, makeCode: makeCode, newSeed: function () { return makeCode('BD').slice(2); }, parse: parse, normalize: normalize, pretty: pretty,
    rng: rng, hash: hash, playUrl: playUrl,
    register: register, registered: registered
  };
})(typeof window !== 'undefined' ? window : globalThis);
