/* The Parlay Cards deck: one mixed deck with three kinds of card (part 1, 2 or 3 of a parlay). Colors go by result, on every card:
   Touchdown is green (c-td), Field Goal is yellow (c-fg) and Turn Over is orange (c-to). Black goes with all three.
   index.html and print.html both draw their cards from here. */
(function () {
  const POST = '<svg viewBox="0 0 96 100" aria-hidden="true" fill="none" stroke="#16181A" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="8" d="M6 6v42h84V6M48 48v20"/><path stroke-width="15" d="M48 72v20"/><path stroke="var(--c)" stroke-width="5" d="M48 73v18"/></svg>';
  const RESULTS = {
    td: { name: 'TOUCHDOWN', means: 'touchdown by offense', art: '<img src="./images/result-touchdown.svg" alt="">' },
    fg: { name: 'FIELD GOAL', means: 'field goal attempt', art: POST },
    to: { name: 'TURN OVER', means: 'no touchdown by offense and no field goal attempt', art: '<img src="./images/result-turn-over.svg" alt="">' },
  };
  // Kevin's icon for each detail, in black, for the colored panel behind it. The second value is its width in inches,
  // set by eye so that all six look the same size.
  const ICONS = Object.fromEntries(Object.entries({ RUN: .54, PASS: .56, GOOD: .54, MISS: .66, PUNT: .57, OTHER: .4 })
    .map(([name, width]) => [name, `<img src="./images/detail-${name.toLowerCase()}.svg" alt="" style="width:calc(${width}*var(--i))">`]));
  // A DETAIL card has one strip for each result, so any result, detail and number make a real parlay.
  const HOWS = [
    { td: 'RUN', fg: 'GOOD', to: 'PUNT' },
    { td: 'PASS', fg: 'MISS', to: 'OTHER' },
  ];
  // Each strip also says which number card 3 is about.
  const COUNTS = { td: 'JERSEY', fg: 'YARDS', to: 'CLOCK' };
  // 1 for a result, 2 for any detail, 3 for a number.
  // The page, the rules sheet and the score sheet all read these, so change points only here.
  const RESULT = 1, DETAIL = 2, NUMBER = 3;
  // Links to https://thegamebureau.com/parlay-cards/
  const QR = '<svg viewBox="0 0 29 29" role="img" aria-label="QR code for thegamebureau.com/parlay-cards" shape-rendering="crispEdges"><path d="M0 0h7v1h-7zM8 0h3v1h-3zM13 0h2v1h-2zM17 0h2v1h-2zM22 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM12 1h1v1h-1zM14 1h1v1h-1zM17 1h1v1h-1zM22 1h1v1h-1zM28 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h1v1h-1zM11 2h1v1h-1zM13 2h2v1h-2zM16 2h2v1h-2zM22 2h1v1h-1zM24 2h3v1h-3zM28 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM10 3h2v1h-2zM13 3h2v1h-2zM16 3h4v1h-4zM22 3h1v1h-1zM24 3h3v1h-3zM28 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM11 4h3v1h-3zM18 4h1v1h-1zM20 4h1v1h-1zM22 4h1v1h-1zM24 4h3v1h-3zM28 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h2v1h-2zM11 5h1v1h-1zM13 5h1v1h-1zM16 5h3v1h-3zM20 5h1v1h-1zM22 5h1v1h-1zM28 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h7v1h-7zM11 7h2v1h-2zM14 7h1v1h-1zM18 7h1v1h-1zM20 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM6 8h2v1h-2zM9 8h1v1h-1zM11 8h1v1h-1zM14 8h3v1h-3zM19 8h1v1h-1zM23 8h1v1h-1zM26 8h1v1h-1zM28 8h1v1h-1zM3 9h3v1h-3zM7 9h1v1h-1zM11 9h3v1h-3zM15 9h3v1h-3zM19 9h2v1h-2zM22 9h2v1h-2zM27 9h2v1h-2zM1 10h2v1h-2zM4 10h1v1h-1zM6 10h1v1h-1zM9 10h3v1h-3zM15 10h1v1h-1zM17 10h1v1h-1zM19 10h1v1h-1zM21 10h2v1h-2zM25 10h2v1h-2zM28 10h1v1h-1zM1 11h3v1h-3zM7 11h1v1h-1zM11 11h2v1h-2zM14 11h2v1h-2zM18 11h1v1h-1zM21 11h1v1h-1zM23 11h1v1h-1zM25 11h1v1h-1zM0 12h4v1h-4zM6 12h2v1h-2zM11 12h6v1h-6zM18 12h3v1h-3zM22 12h2v1h-2zM28 12h1v1h-1zM0 13h1v1h-1zM3 13h3v1h-3zM8 13h2v1h-2zM15 13h3v1h-3zM19 13h2v1h-2zM22 13h2v1h-2zM27 13h2v1h-2zM0 14h3v1h-3zM4 14h1v1h-1zM6 14h2v1h-2zM9 14h1v1h-1zM11 14h5v1h-5zM19 14h1v1h-1zM24 14h1v1h-1zM28 14h1v1h-1zM1 15h1v1h-1zM4 15h2v1h-2zM7 15h1v1h-1zM11 15h2v1h-2zM16 15h1v1h-1zM18 15h1v1h-1zM20 15h2v1h-2zM23 15h1v1h-1zM3 16h1v1h-1zM6 16h4v1h-4zM11 16h1v1h-1zM13 16h2v1h-2zM16 16h1v1h-1zM19 16h2v1h-2zM22 16h2v1h-2zM28 16h1v1h-1zM1 17h3v1h-3zM7 17h1v1h-1zM10 17h4v1h-4zM15 17h1v1h-1zM18 17h3v1h-3zM22 17h2v1h-2zM26 17h3v1h-3zM0 18h2v1h-2zM3 18h6v1h-6zM10 18h1v1h-1zM15 18h1v1h-1zM17 18h4v1h-4zM22 18h4v1h-4zM28 18h1v1h-1zM4 19h1v1h-1zM10 19h2v1h-2zM13 19h1v1h-1zM19 19h1v1h-1zM21 19h1v1h-1zM24 19h1v1h-1zM0 20h9v1h-9zM13 20h1v1h-1zM19 20h7v1h-7zM27 20h1v1h-1zM8 21h3v1h-3zM12 21h1v1h-1zM15 21h2v1h-2zM19 21h2v1h-2zM24 21h3v1h-3zM28 21h1v1h-1zM0 22h7v1h-7zM8 22h1v1h-1zM10 22h1v1h-1zM12 22h4v1h-4zM17 22h2v1h-2zM20 22h1v1h-1zM22 22h1v1h-1zM24 22h1v1h-1zM28 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM9 23h2v1h-2zM14 23h1v1h-1zM18 23h3v1h-3zM24 23h1v1h-1zM27 23h2v1h-2zM0 24h1v1h-1zM2 24h3v1h-3zM6 24h1v1h-1zM9 24h2v1h-2zM12 24h5v1h-5zM19 24h7v1h-7zM28 24h1v1h-1zM0 25h1v1h-1zM2 25h3v1h-3zM6 25h1v1h-1zM10 25h1v1h-1zM12 25h1v1h-1zM14 25h3v1h-3zM18 25h2v1h-2zM21 25h1v1h-1zM24 25h3v1h-3zM28 25h1v1h-1zM0 26h1v1h-1zM2 26h3v1h-3zM6 26h1v1h-1zM8 26h1v1h-1zM11 26h1v1h-1zM13 26h1v1h-1zM15 26h2v1h-2zM18 26h1v1h-1zM20 26h2v1h-2zM24 26h1v1h-1zM27 26h2v1h-2zM0 27h1v1h-1zM6 27h1v1h-1zM10 27h3v1h-3zM14 27h1v1h-1zM16 27h1v1h-1zM19 27h2v1h-2zM25 27h1v1h-1zM0 28h7v1h-7zM8 28h1v1h-1zM10 28h1v1h-1zM12 28h3v1h-3zM16 28h1v1h-1zM20 28h2v1h-2zM24 28h1v1h-1zM28 28h1v1h-1z"/></svg>';

  // ANY is right whether the number is odd or even.
  const DIGITS = { odd: '1 3 5<br>7 9', even: '0 2 4<br>6 8', any: '0 1 2<br>3 4 5 6<br>7 8 9' };

  // The lettering (see README.md), drawn from the outlines in letters.js. Full Deck has a white border and a thin edge around each
  // letter, and Short Stack has one white edge. The size comes from the font-size around it, and <br> starts a new line.
  const letter = (kind, pad, gap, layers) => text => String(text).split('<br>').map(t => {
    let x = pad;
    const row = [...t].map(c => { const [width, d] = LETTERS[c], at = x; x += width + gap; return d && `<path transform="translate(${at.toFixed(1)} ${pad + 69})" d="${d}"/>`; }).join('');
    const w = x - gap + pad, h = 69 + 2 * pad;
    return `<svg class="${kind}" viewBox="0 0 ${w.toFixed(1)} ${h}" style="width:${(w / 100).toFixed(3)}em;height:${h / 100}em" role="img" aria-label="${t}">${layers.map(l => `<g class="${l}">${row}</g>`).join('')}</svg>`;
  }).join('');
  const full = letter('fd', 9, 12, ['edge', 'rim', 'ink']);
  const short = letter('sd', 5, 4, ['rim', 'ink']);

  const front = ({ part, v }) => {
    // Not in the deck or the PDFs for now (Kevin). Kept for a later card with the rules, score sheet and QR code.
    if (part === 'rules') return `<div class="card p0"><div class="face"><div class="top h">RULES</div><div class="qr">${QR}</div><div class="jt h">RULES AND SCORE SHEET</div><div class="url">thegamebureau.com/parlay-cards</div><div class="site h">THEGAMEBUREAU.COM</div></div></div>`;
    const worth = n => `${short(n)}<small>${short(n === 1 ? 'POINT' : 'POINTS')}</small>`;
    // The joker is a wild result: whoever plays it declares one of the three.
    if (part === 0) return `<div class="card f1 joker c-no"><div class="face"><div class="top h">${full('JOKER')}<span class="pts">${worth(RESULT)}</span></div><div class="say h">${short('DECLARE')}</div>${Object.keys(RESULTS).map(g => `<div class="pick h c-${g}"><span class="pi">${RESULTS[g].art}</span><span>${short(RESULTS[g].name)}</span></div>`).join('')}<div class="means">${RESULT} ${RESULT === 1 ? 'point' : 'points'} if result of drive is the one you declare</div></div></div>`;
    if (part === 2) {
      const arrow = '<svg viewBox="0 0 30 14" aria-hidden="true"><path d="M0 5h18V0l12 7-12 7V9H0z"/></svg>';
      return `<div class="card f2"><div class="face">${Object.keys(RESULTS).map(g => `<div class="strip c-${g}"><div class="hd h"><span class="how">${short(HOWS[v][g])}</span><span class="pt">${worth('+' + DETAIL)}</span></div><div class="ic">${ICONS[HOWS[v][g]]}</div><div class="is h">${short(COUNTS[g])}${short('IS')}${arrow}</div></div>`).join('')}</div></div>`;
    }
    // The other two have a header with the name on the left and the points on the right. The plus shows that a card adds to the one before it.
    const [color, name, points, body] = part === 1
      ? [v, RESULTS[v].name, RESULT, `<div class="art">${RESULTS[v].art}</div><div class="means">${RESULT} ${RESULT === 1 ? 'point' : 'points'} if result of drive is ${RESULTS[v].means}</div>`]
      : ['no', v.toUpperCase(), '+' + NUMBER, `<div class="dg h ${v}">${full(DIGITS[v])}</div><div class="last h">${short('LAST DIGIT')}</div>`];
    return `<div class="card f${part} c-${color}"><div class="face"><div class="top h">${part === 3 ? full(name) : short(name)}<span class="pts">${worth(points)}</span></div>${body}</div></div>`;
  };
  // Every card has this same back, so nobody can tell what is in a hand or what comes next. It looks the same upside down.
  const back = () => `<div class="card back c-no"><div class="face"><div class="t h">${full('PARLAY CARDS')}</div><img class="logo" src="./images/logo-overlap.svg" alt=""><div class="t flip h">${full('PARLAY CARDS')}</div></div></div>`;

  // A finished parlay reads left to right. Cards 1 and 3 lie on card 2 and cover the strips that don't match.
  // Each strip shows a third of card 2, so it is 2.5 / 3 inches wide (see .f2 in cards.css).
  const STRIP = 2.5 / 3;
  // Leave out the number, or the number and the detail, for a shorter parlay. With joker, the joker stands in for the result.
  const parlay = (g, how, number, joker) => {
    const cards = [[2, how, 2.5 - STRIP * Object.keys(RESULTS).indexOf(g)], [joker ? 0 : 1, g, 0], [3, number, 2.5 + STRIP]].filter(([, v]) => v !== undefined);
    return `<div class="parlay">${cards.map(([part, v, left]) => `<div class="p${part || 1}" style="left:calc(${left.toFixed(4)}*var(--i))">${front({ part, v })}</div>`).join('')}</div>`;
  };

  // 54 cards to play with, 18 of each kind. The jokers (part 0) count as results.
  const times = (n, part, v) => Array(n).fill({ part, v });
  const deck = [...times(5, 1, 'td'), ...times(5, 1, 'fg'), ...times(5, 1, 'to'), ...times(3, 0), ...times(9, 2, 0), ...times(9, 2, 1),
    ...times(8, 3, 'odd'), ...times(8, 3, 'even'), ...times(2, 3, 'any')];

  window.ParlayCards = { RESULTS, HOWS, ICONS, RESULT, DETAIL, NUMBER, front, back, parlay, deck };
})();
