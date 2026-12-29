/* The Parlay Cards deck: one mixed deck with three kinds of card (part 1, 2 or 3 of a parlay). Colors go by result, on every card:
   Touchdown is green (c-td), Field Goal is yellow (c-fg) and Turn Over is orange (c-to). Black goes with all three.
   index.html and print.html both draw their cards from here. */
(function () {
  // Kevin's pictures, each in the color of its card's header (made by tools/trace-pictures.py).
  const RESULTS = {
    td: { name: 'TOUCHDOWN', means: 'touchdown by offense', art: '<img class="a-td" src="./images/card-touchdown.svg" alt="">' },
    fg: { name: 'FIELD GOAL', means: 'field goal attempt', art: '<img class="a-fg" src="./images/card-field-goal.svg" alt="">' },
    to: { name: 'TURN OVER', means: 'no touchdown by offense and no field goal attempt', art: '<img class="a-to" src="./images/card-turn-over.svg" alt="">' },
  };
  // The narrow version of each picture, for the strips on a DETAIL card. cards.css sets the size and place of each one.
  // Only one wide version is used, images/card-pass.svg, in an example on the page.
  const ICONS = Object.fromEntries(['RUN', 'PASS', 'GOOD', 'MISS', 'PUNT', 'OTHER']
    .map(name => [name, `<img class="a-${name.toLowerCase()}" src="./images/card-${name.toLowerCase()}-narrow.svg" alt="">`]));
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
  // The web address printed on the card backs, the rules, the score sheet and the box. Change it only here.
  const ADDRESS = 'thegamebureau.com/parlay-cards';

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
    const worth = n => `${short(n)}<small>${short(n === 1 ? 'POINT' : 'POINTS')}</small>`;
    // The joker is a wild result: whoever plays it declares one of the three.
    if (part === 0) return `<div class="card f1 joker c-no"><div class="face"><div class="top h">${short('JOKER')}<span class="pts">${worth(RESULT)}</span></div><div class="say h">${short('DECLARE')}</div>${Object.keys(RESULTS).map(g => `<div class="pick h c-${g}"><span class="pi">${RESULTS[g].art}</span><span>${short(RESULTS[g].name)}</span></div>`).join('')}<div class="means">${RESULT} ${RESULT === 1 ? 'point' : 'points'} if result of drive is the one you declare</div></div></div>`;
    if (part === 2) {
      const arrow = '<svg viewBox="0 0 30 14" aria-hidden="true"><path d="M0 5h18V0l12 7-12 7V9H0z"/></svg>';
      return `<div class="card f2"><div class="face">${Object.keys(RESULTS).map(g => `<div class="strip c-${g}"><div class="hd h"><span class="how">${short(HOWS[v][g])}</span><span class="pt">${worth('+' + DETAIL)}</span></div><div class="ic">${ICONS[HOWS[v][g]]}</div><div class="is h">${short(COUNTS[g])}${short('IS')}${arrow}</div></div>`).join('')}</div></div>`;
    }
    // The other two have a header with the name on the left and the points on the right. The plus shows that a card adds to the one before it.
    const [color, name, points, body] = part === 1
      ? [v, RESULTS[v].name, RESULT, `<div class="art">${RESULTS[v].art}</div><div class="means">${RESULT} ${RESULT === 1 ? 'point' : 'points'} if result of drive is ${RESULTS[v].means}</div>`]
      : ['no', v.toUpperCase(), '+' + NUMBER, `<div class="dg h ${v}">${full(DIGITS[v])}</div><div class="last h">${short('LAST DIGIT')}</div>`];
    return `<div class="card f${part} c-${color}"><div class="face"><div class="top h">${short(name)}<span class="pts">${worth(points)}</span></div>${body}</div></div>`;
  };
  // Every card has this same back, so nobody can tell what is in a hand or what comes next. It looks the same upside down.
  const end = `<div class="t h">${full('PARLAY CARDS')}</div><div class="more">${ADDRESS}</div>`;
  const back = () => `<div class="card back c-no"><div class="face"><div>${end}</div><img class="logo" src="./images/logo-overlap.svg?v=2" alt=""><div class="flip">${end}</div></div></div>`;

  // A finished parlay reads left to right. Cards 1 and 3 lie on card 2 and cover the strips that don't match.
  // Each strip shows a third of card 2, so it is 2.5 / 3 inches wide (see .f2 in cards.css).
  const STRIP = 2.5 / 3;
  // Leave out the number, or the number and the detail, for a shorter parlay.
  const parlay = (g, how, number) => {
    const cards = [[2, how, 2.5 - STRIP * Object.keys(RESULTS).indexOf(g)], [1, g, 0], [3, number, 2.5 + STRIP]].filter(([, v]) => v !== undefined);
    return `<div class="parlay">${cards.map(([part, v, left]) => `<div style="left:calc(${left.toFixed(4)}*var(--i))">${front({ part, v })}</div>`).join('')}</div>`;
  };

  // 54 cards to play with, 18 of each kind. The jokers (part 0) count as results.
  const times = (n, part, v) => Array(n).fill({ part, v });
  const deck = [...times(5, 1, 'td'), ...times(5, 1, 'fg'), ...times(5, 1, 'to'), ...times(3, 0), ...times(9, 2, 0), ...times(9, 2, 1),
    ...times(8, 3, 'odd'), ...times(8, 3, 'even'), ...times(2, 3, 'any')];

  window.ParlayCards = { RESULTS, HOWS, ICONS, RESULT, DETAIL, NUMBER, ADDRESS, short, front, back, parlay, deck };
})();
