/* The Parlay Cards deck: three piles, one for each part of a parlay. Colors go by result, on every card:
   Touchdown is green (c-td), Field Goal is yellow (c-fg) and Turn Over is orange (c-to). Black goes with all three.
   index.html and print.html both draw their cards from here. */
(function () {
  const POST = '<svg viewBox="0 0 96 100" aria-hidden="true" fill="none" stroke="#D39B00" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="8" d="M6 6v42h84V6M48 48v20"/><path stroke-width="15" d="M48 72v20"/><path stroke="#fff" stroke-width="5" d="M48 73v18"/></svg>';
  const RESULTS = {
    td: { name: 'TOUCHDOWN', means: 'touchdown by offense', art: '<img src="./images/icon-td.png" alt="">' },
    fg: { name: 'FIELD GOAL', means: 'field goal attempt', art: POST },
    to: { name: 'TURN OVER', means: 'no touchdown by offense and no field goal attempt', art: '<img src="./images/icon-to-orange.png" alt="">' },
  };
  // One icon for each detail, drawn for this game. They take their color from the strip (see .strip .ic in cards.css).
  const ball = (x, y, turn, size = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><path fill="#fff" stroke-width="${6 / size}" d="M-25 0C-14-17 14-17 25 0C14 17-14 17-25 0Z"/><path stroke-width="${4 / size}" d="${size < .7 ? 'M-9 0H9' : 'M-10 0H10M-6-4v8M0-4v8M6-4v8'}"/></g>`;
  const icon = body => `<svg viewBox="0 0 100 130" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const ICONS = {
    RUN: icon(`<circle cx="64" cy="17" r="11" stroke-width="7"/><path d="M56 40L44 76L68 90L62 121M44 76L33 101L8 104M58 44L76 62L93 52"/><path d="M55 43L31 47L24 62"/>${ball(27, 66, -25, .62)}`),
    PASS: icon(`${ball(60, 47, -40, 1.45)}<path stroke-width="7" d="M8 88L26 73M20 106L42 87M42 116L56 103"/>`),
    GOOD: icon(`<path d="M8 22V84H92V22M50 84V122"/>${ball(50, 44, 90, .95)}`),
    MISS: icon(`<path d="M6 40V88H58V40M32 88V122"/>${ball(82, 30, 70, .95)}<path stroke-width="6" stroke-dasharray="1 13" d="M62 120Q84 100 84 68"/>`),
    PUNT: icon(`<circle cx="28" cy="25" r="11" stroke-width="7"/><path d="M29 48L34 82L26 123M34 82L62 84L88 62M29 52L10 70M29 52L52 60"/>${ball(80, 28, -45, .8)}`),
    OTHER: icon(`<path stroke-width="11" d="M24 38C24 4 76 4 76 38C76 60 50 58 50 82"/>${ball(50, 110, 0, .85)}`),
  };
  // A DETAIL card has one strip for each result, so any three cards from the three piles make a real parlay.
  const HOWS = [
    { td: 'RUN', fg: 'GOOD', to: 'PUNT' },
    { td: 'PASS', fg: 'MISS', to: 'OTHER' },
  ];
  // Each strip also says which number card 3 is about.
  const COUNTS = { td: 'JERSEY', fg: 'YARDS', to: 'CLOCK' };
  // Points match the big number on the card's back: 1 for a result, 2 for any detail, 3 for odd or even.
  // The page, the rules sheet and the score sheet all read these, so change points only here.
  const RESULT = 1, DETAIL = 2, NUMBER = 3;
  // Links to https://thegamebureau.com/parlay-cards/
  const QR = '<svg viewBox="0 0 29 29" role="img" aria-label="QR code for thegamebureau.com/parlay-cards" shape-rendering="crispEdges"><path d="M0 0h7v1h-7zM8 0h3v1h-3zM13 0h2v1h-2zM17 0h2v1h-2zM22 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM12 1h1v1h-1zM14 1h1v1h-1zM17 1h1v1h-1zM22 1h1v1h-1zM28 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h1v1h-1zM11 2h1v1h-1zM13 2h2v1h-2zM16 2h2v1h-2zM22 2h1v1h-1zM24 2h3v1h-3zM28 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM10 3h2v1h-2zM13 3h2v1h-2zM16 3h4v1h-4zM22 3h1v1h-1zM24 3h3v1h-3zM28 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM11 4h3v1h-3zM18 4h1v1h-1zM20 4h1v1h-1zM22 4h1v1h-1zM24 4h3v1h-3zM28 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h2v1h-2zM11 5h1v1h-1zM13 5h1v1h-1zM16 5h3v1h-3zM20 5h1v1h-1zM22 5h1v1h-1zM28 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h7v1h-7zM11 7h2v1h-2zM14 7h1v1h-1zM18 7h1v1h-1zM20 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM6 8h2v1h-2zM9 8h1v1h-1zM11 8h1v1h-1zM14 8h3v1h-3zM19 8h1v1h-1zM23 8h1v1h-1zM26 8h1v1h-1zM28 8h1v1h-1zM3 9h3v1h-3zM7 9h1v1h-1zM11 9h3v1h-3zM15 9h3v1h-3zM19 9h2v1h-2zM22 9h2v1h-2zM27 9h2v1h-2zM1 10h2v1h-2zM4 10h1v1h-1zM6 10h1v1h-1zM9 10h3v1h-3zM15 10h1v1h-1zM17 10h1v1h-1zM19 10h1v1h-1zM21 10h2v1h-2zM25 10h2v1h-2zM28 10h1v1h-1zM1 11h3v1h-3zM7 11h1v1h-1zM11 11h2v1h-2zM14 11h2v1h-2zM18 11h1v1h-1zM21 11h1v1h-1zM23 11h1v1h-1zM25 11h1v1h-1zM0 12h4v1h-4zM6 12h2v1h-2zM11 12h6v1h-6zM18 12h3v1h-3zM22 12h2v1h-2zM28 12h1v1h-1zM0 13h1v1h-1zM3 13h3v1h-3zM8 13h2v1h-2zM15 13h3v1h-3zM19 13h2v1h-2zM22 13h2v1h-2zM27 13h2v1h-2zM0 14h3v1h-3zM4 14h1v1h-1zM6 14h2v1h-2zM9 14h1v1h-1zM11 14h5v1h-5zM19 14h1v1h-1zM24 14h1v1h-1zM28 14h1v1h-1zM1 15h1v1h-1zM4 15h2v1h-2zM7 15h1v1h-1zM11 15h2v1h-2zM16 15h1v1h-1zM18 15h1v1h-1zM20 15h2v1h-2zM23 15h1v1h-1zM3 16h1v1h-1zM6 16h4v1h-4zM11 16h1v1h-1zM13 16h2v1h-2zM16 16h1v1h-1zM19 16h2v1h-2zM22 16h2v1h-2zM28 16h1v1h-1zM1 17h3v1h-3zM7 17h1v1h-1zM10 17h4v1h-4zM15 17h1v1h-1zM18 17h3v1h-3zM22 17h2v1h-2zM26 17h3v1h-3zM0 18h2v1h-2zM3 18h6v1h-6zM10 18h1v1h-1zM15 18h1v1h-1zM17 18h4v1h-4zM22 18h4v1h-4zM28 18h1v1h-1zM4 19h1v1h-1zM10 19h2v1h-2zM13 19h1v1h-1zM19 19h1v1h-1zM21 19h1v1h-1zM24 19h1v1h-1zM0 20h9v1h-9zM13 20h1v1h-1zM19 20h7v1h-7zM27 20h1v1h-1zM8 21h3v1h-3zM12 21h1v1h-1zM15 21h2v1h-2zM19 21h2v1h-2zM24 21h3v1h-3zM28 21h1v1h-1zM0 22h7v1h-7zM8 22h1v1h-1zM10 22h1v1h-1zM12 22h4v1h-4zM17 22h2v1h-2zM20 22h1v1h-1zM22 22h1v1h-1zM24 22h1v1h-1zM28 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM9 23h2v1h-2zM14 23h1v1h-1zM18 23h3v1h-3zM24 23h1v1h-1zM27 23h2v1h-2zM0 24h1v1h-1zM2 24h3v1h-3zM6 24h1v1h-1zM9 24h2v1h-2zM12 24h5v1h-5zM19 24h7v1h-7zM28 24h1v1h-1zM0 25h1v1h-1zM2 25h3v1h-3zM6 25h1v1h-1zM10 25h1v1h-1zM12 25h1v1h-1zM14 25h3v1h-3zM18 25h2v1h-2zM21 25h1v1h-1zM24 25h3v1h-3zM28 25h1v1h-1zM0 26h1v1h-1zM2 26h3v1h-3zM6 26h1v1h-1zM8 26h1v1h-1zM11 26h1v1h-1zM13 26h1v1h-1zM15 26h2v1h-2zM18 26h1v1h-1zM20 26h2v1h-2zM24 26h1v1h-1zM27 26h2v1h-2zM0 27h1v1h-1zM6 27h1v1h-1zM10 27h3v1h-3zM14 27h1v1h-1zM16 27h1v1h-1zM19 27h2v1h-2zM25 27h1v1h-1zM0 28h7v1h-7zM8 28h1v1h-1zM10 28h1v1h-1zM12 28h3v1h-3zM16 28h1v1h-1zM20 28h2v1h-2zM24 28h1v1h-1zM28 28h1v1h-1z"/></svg>';
  const PILES = { 1: 'RESULT', 2: 'DETAIL', 3: 'NUMBER' };

  const front = ({ pile, v }) => {
    if (pile === 0) return `<div class="card p0"><div class="face"><div class="top h">JOKER</div><div class="qr">${QR}</div><div class="jt h">RULES AND SCORE SHEET</div><div class="url">thegamebureau.com/parlay-cards</div><div class="site h">THEGAMEBUREAU.COM</div></div></div>`;
    const worth = n => `${n}<small>${n === 1 ? 'POINT' : 'POINTS'}</small>`;
    if (pile === 2) {
      const arrow = '<svg viewBox="0 0 30 14" aria-hidden="true"><path d="M0 5h18V0l12 7-12 7V9H0z"/></svg>';
      return `<div class="card f2"><div class="face">${Object.keys(RESULTS).map(g => `<div class="strip c-${g}"><div class="hd h"><span class="how">${HOWS[v][g]}</span><span class="pt">${worth('+' + DETAIL)}</span></div><div class="ic">${ICONS[HOWS[v][g]]}</div><div class="is h"><span>${COUNTS[g]}</span><span>IS</span>${arrow}</div></div>`).join('')}</div></div>`;
    }
    // The other two have a header with the name on the left and the points on the right. The plus shows that a card adds to the one before it.
    const [color, name, points, body] = pile === 1
      ? [v, RESULTS[v].name, RESULT, `<div class="art">${RESULTS[v].art}</div><div class="means">${RESULT} ${RESULT === 1 ? 'point' : 'points'} if result of drive is ${RESULTS[v].means}</div>`]
      : ['no', v.toUpperCase(), '+' + NUMBER, `<div class="dg h">${v === 'odd' ? '1 3 5<br>7 9' : '0 2 4<br>6 8'}</div><div class="last">LAST DIGIT</div>`];
    return `<div class="card f${pile} c-${color}"><div class="face"><div class="top h"><span>${name}</span><span class="pts">${worth(points)}</span></div>${body}</div></div>`;
  };
  // The backs are black so they don't look like a result. The top third has the pile's number, and the bottom third is the same upside down.
  // The middle is the same on every card: the logo between two PARLAY CARDS lines. The logo looks the same upside down.
  const back = pile => {
    const half = flip => `<div class="half${flip}"><div class="own h">${pile ? `<span class="n">${pile}</span><span class="w">${PILES[pile]}</span>` : '<span class="j">JOKER</span>'}</div><div class="t h">PARLAY CARDS</div></div>`;
    return `<div class="card back ${pile ? 'c-no' : 'p0'}"><div class="face">${half('')}<img class="logo" src="./images/logo-five.svg" alt="">${half(' flip')}</div></div>`;
  };

  // A finished parlay reads left to right. Cards 1 and 3 lie on card 2 and cover the strips that don't match.
  // Each strip shows a third of card 2, so it is 2.5 / 3 inches wide (see .f2 in cards.css).
  const STRIP = 2.5 / 3;
  const parlay = (g, how, number) => {
    const cards = [[2, how, 2.5 - STRIP * Object.keys(RESULTS).indexOf(g)], [1, g, 0], [3, number, 2.5 + STRIP]];
    return `<div class="parlay">${cards.map(([pile, v, left]) => `<div style="left:calc(${left.toFixed(4)}*var(--i))">${front({ pile, v })}</div>`).join('')}</div>`;
  };

  // 12 in each pile: exactly enough to build all 12 parlays once. The joker (pile 0) isn't played. It tells people where the rules are.
  const times = (n, pile, vs) => vs.flatMap(v => Array(n).fill({ pile, v }));
  const deck = [...times(4, 1, ['td', 'fg', 'to']), ...times(6, 2, [0, 1]), ...times(6, 3, ['odd', 'even']), { pile: 0 }];

  window.ParlayCards = { RESULTS, HOWS, ICONS, RESULT, DETAIL, NUMBER, front, back, parlay, deck };
})();
