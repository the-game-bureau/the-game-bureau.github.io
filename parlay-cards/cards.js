/* The Parlay Cards deck: three piles, one for each part of a parlay.
   index.html and print.html both draw their cards from here. */
(function () {
  const POST = '<svg viewBox="0 0 96 100" aria-hidden="true" fill="none" stroke="#1B7A33" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="8" d="M6 6v42h84V6M48 48v20"/><path stroke-width="15" d="M48 72v20"/><path stroke="#fff" stroke-width="5" d="M48 73v18"/></svg>';
  const RESULTS = {
    td: { name: 'TOUCHDOWN', points: 6, text: 'Result of the drive is<br>a touchdown by the offense', art: '<img src="./images/result-td.png" alt="">' },
    fg: { name: 'FIELD GOAL', points: 3, text: 'Result of the drive is<br>a field goal attempt', art: POST },
    to: { name: 'TURN OVER', points: 2, text: 'Result of the drive is no<br>touchdown for the offense<br>and no field goal attempt', art: '<img src="./images/result-to.png" alt="">' },
  };
  // A yellow card has one line for each result, so any green, yellow and orange card make a real parlay.
  // A winning parlay scores its green points plus its yellow points. README.md explains the values.
  const HOWS = [
    { td: ['RUN', 8], fg: ['GOOD', 4], to: ['PUNT', 2] },
    { td: ['PASS', 5], fg: ['MISS', 15], to: ['OTHER', 3] },
  ];
  const PILES = { 1: 'RESULT', 2: 'HOW', 3: 'NUMBER' };

  const wrap = (pile, body) => `<div class="card p${pile}"><div class="face"><div class="hd h"><span>${PILES[pile]}</span><span class="no">${pile}</span></div>${body}</div></div>`;
  const front = ({ pile, v }) => {
    if (pile === 1) { const e = RESULTS[v]; return `<div class="card p1"><div class="face"><div class="top h"><span>${e.name}</span><span class="pts">${e.points}<small>POINTS</small></span></div><div class="art">${e.art}</div><div class="ft"><span>${e.text}</span></div></div></div>`; }
    if (pile === 2) return wrap(2, `<div class="bd">${Object.keys(RESULTS).map(g => `<div class="row h"><div><span class="if">${RESULTS[g].name}</span><span class="how">${HOWS[v][g][0]}</span></div><div class="pt">${HOWS[v][g][1]}<small>POINTS</small></div></div>`).join('')}</div>`);
    return wrap(3, `<div class="bd"><div class="big h ${v}">${v.toUpperCase()}</div><div class="dig h">${v === 'odd' ? '1 3 5 7 9' : '0 2 4 6 8'}</div><div class="ft"><b>Last digit of the</b><dl><dt>Touchdown</dt><dd>jersey number</dd><dt>Field goal</dt><dd>kick distance</dd><dt>Turn over</dt><dd>game clock</dd></dl></div></div>`);
  };
  // The top third is the pile's own color and number, and the bottom third is the same upside down.
  // The middle is the same on every card: green, yellow and orange squares between two PARLAY CARDS lines.
  const back = pile => {
    const half = flip => `<div class="half${flip}"><div class="own h"><span class="n">${pile}</span><span class="w">${PILES[pile]}</span></div><div class="t h">PARLAY CARDS</div></div>`;
    return `<div class="card back p${pile}"><div class="face">${half('')}<div class="sq"><i class="p1"></i><i class="p2"></i><i class="p3"></i></div>${half(' flip')}</div></div>`;
  };

  // 12 of each color: exactly enough to build all 12 parlays once.
  const times = (n, pile, vs) => vs.flatMap(v => Array(n).fill({ pile, v }));
  const deck = [...times(4, 1, ['td', 'fg', 'to']), ...times(6, 2, [0, 1]), ...times(6, 3, ['odd', 'even'])];

  window.ParlayCards = { RESULTS, HOWS, front, back, deck };
})();
