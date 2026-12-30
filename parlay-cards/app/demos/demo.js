/* Three demos of the player's screen. The rules are the real ones (../server/game.js), and the other players and the drives are made up.
   ?demo=1 one big card, ?demo=2 cards in your hand, ?demo=3 three questions. Without it, the page to choose from. */
import { act, face, HOWS, join, newRoom, totals, view } from '../server/game.js';
const { RESULTS, ICONS, short, front, back } = window.ParlayCards;
// The card lettering has no question mark yet. This one is from the same font, and moves to letters.js if a demo is picked.
LETTERS['?'] = [39.3, 'M9.7 -30.4Q9.7 -33.9 10.2 -35.9Q10.7 -37.9 11.8 -39Q12.8 -40.2 14.9 -41.4L16.8 -42.5Q19.8 -44.4 20.6 -45.9Q21.5 -47.4 21.5 -51Q21.5 -54 20.6 -55.4Q19.8 -56.8 18.1 -57.2Q16.4 -57.5 12.9 -57.5Q8.2 -57.5 3.1 -56.7V-68Q6.4 -68.7 10.7 -69.2Q15 -69.6 18.3 -69.6Q26.7 -69.6 31 -65.8Q35.3 -62 35.3 -53Q35.3 -48 34.7 -45Q34 -42 32.4 -40Q30.8 -38 27.9 -36.1L26.2 -35.1Q23.7 -33.5 22.9 -32.6Q22 -31.8 21.8 -30.6Q21.5 -29.4 21.5 -26.4V-21.7H9.7ZM8.6 0V-13.2H22.6V0Z'];
const $ = s => document.querySelector(s), app = $('#app'), top_ = $('#top'), box = $('#box');
const which = Number(new URLSearchParams(location.search).get('demo')) || 0, framed = self !== parent;
const T = words => String(words).split(' ').map(w => short([...w].filter(c => c in LETTERS).join(''))).join('');
const big = (words, cls = '') => `<span class="say h ${cls}" role="img" aria-label="${words}">${T(words)}</span>`;
const go = (act, words, cls = '', extra = '') => `<button class="go ${cls}" data-do="${act}" aria-label="${words}" ${extra}>${T(words)}</button>`;
const NAMES = { td: 'Touchdown', fg: 'Field Goal', to: 'Turn Over' }, UNIT = { td: 'jersey', fg: 'yards', to: 'clock' }, nice = w => w[0] + w.slice(1).toLowerCase();
const DEMOS = [, ['One big card', 'Swipe through your cards one at a time, and pick the one you like.'], ['Cards in your hand', 'Hold all six like real cards, and toss them onto the table.'], ['Three questions', 'Answer one question at a time. Every choice is on the screen.']];

// ---------- the pretend game ----------
let R, sel, stop, mode, drew, last = '';
const you = () => R.players.find(p => p.id === 'you'), me = () => view(R, 'you').me, kind = id => face(id).part || 1;
function setHand(kinds, next = []) {
  const p = you(), take = ([part, v]) => R.deck.splice(R.deck.findIndex(id => face(id).part === part && (v === undefined || face(id).v === v)), 1)[0];
  R.deck.unshift(...p.hand); p.hand = kinds.map(take);
  R.deck.push(...next.map(take).reverse());
}
const W = [0], TD = [1, 'td'], FG = [1, 'fg'], TO = [1, 'to'], D0 = [2, 0], D1 = [2, 1], ODD = [3, 'odd'], EVEN = [3, 'even'], ANY = [3, 'any'];
function deal() {
  // Drive 1 has everything, drive 2 has no Number card, and drive 3 has no Result card, so each demo shows the drawing too.
  if (R.drive === 1) setHand([TD, TO, D0, D1, ODD, EVEN]);
  if (R.drive === 2) setHand([FG, W, TD, D0, D1, D1], [D0, EVEN]);
  if (R.drive === 3) setHand([D0, D1, D1, ODD, EVEN, EVEN], [ODD, TO]);
  sel = {}; stop = false; drew = null; mode = 'pick';
}
function fresh() {
  R = newRoom('DEMO', 20, 2); join(R, 'ref', 'Referee');
  for (const [id, name] of [['you', 'You'], ['b1', 'Pat Summerall'], ['b2', 'Al Michaels'], ['b3', 'Keith Jackson']]) join(R, id, name);
  deal();
}
const play = () => { const c = sel.result != null && face(sel.result); return c && { g: c.part ? c.v : sel.call, joker: !c.part, how: sel.detail != null ? face(sel.detail).v : null, number: sel.number != null ? face(sel.number).v : null }; };
const step = () => sel.result == null || !play().g ? 1 : stop ? 4 : sel.detail == null ? 2 : sel.number == null ? 3 : 4;
function others() {
  for (const p of R.players.filter(p => /^b/.test(p.id) && !p.play)) {
    const c = k => p.hand.find(id => kind(id) === k), r = c(1), n = Math.random();
    act(R, p.id, 'lay', { drive: R.drive, ...(r == null ? {} : { result: r, call: 'td', ...(n > .15 && c(2) != null ? { detail: c(2), ...(n > .3 && c(3) != null ? { number: c(3) } : {}) } : {}) }) });
  }
}
function endDrive() {
  const p = you().play, how = n => HOWS[n], pickOne = a => a[Math.floor(Math.random() * a.length)];
  let g = pickOne(['td', 'fg', 'to']), h = pickOne([0, 1]), digit = Math.floor(Math.random() * 10);
  if (p.g && R.drive % 3 !== 0) { // a perfect one first, then a near miss
    g = p.g; h = p.how == null ? h : R.drive % 3 === 1 ? p.how : 1 - p.how;
    if (p.number && p.number !== 'any') digit = digit - digit % 2 + (p.number === 'odd' ? 1 : 0);
  }
  act(R, 'ref', 'end', { drive: R.drive, g, how: how(h)[g], digit }); mode = 'result';
}

// ---------- pieces every demo uses ----------
const Q = () => { const g = play()?.g; return [, ['HOW WILL IT END?', 'Pick how this drive ends. 1 point.'],
  [{ td: 'RUN OR PASS?', fg: 'GOOD OR MISS?', to: 'PUNT OR OTHER?' }[g], { td: 'How will they score it? 2 more points.', fg: 'Will the kick be good? 2 more points.', to: 'How will they lose the ball? 2 more points.' }[g]],
  ['ODD OR EVEN?', { td: "Last digit of the scorer's jersey. 3 more points.", fg: 'Last digit of the kick, in yards. 3 more points.', to: 'Last digit of the game clock. 3 more points.' }[g]],
  ['HAPPY WITH IT', '']][step()]; };
const NEED = [, 'RESULT', 'DETAIL', 'NUMBER'];
const ask = (words, small) => `<div class="ask2"><h1 aria-label="${words}">${big(words)}</h1>${small ? `<p>${small}</p>` : ''}</div>`;
const cardName = id => { const c = face(id), g = play()?.g; return c.part === 0 ? 'WILDCARD' : c.part === 1 ? RESULTS[c.v].name : c.part === 3 ? c.v.toUpperCase() : g ? HOWS[c.v][g] : `${HOWS[c.v].td} CARD`; };
const cardHtml = id => { const c = face(id), g = play()?.g; return `<div class="${c.part === 2 && g ? `on-${g}` : c.part === 0 && sel.result === id && g ? `call-${g}` : ''}">${front(c)}</div>`; };
const named = id => `style="view-transition-name:c${id}"`;
const ofKind = k => you().hand.filter(id => kind(id) === k);
const once = ids => ids.filter((id, i) => ids.findIndex(x => face(x).part === face(id).part && face(x).v === face(id).v) === i);
const order = id => { const c = face(id); return kind(id) * 10 + (c.part === 0 ? 9 : ['td', 'fg', 'to', 0, 1, 'odd', 'even', 'any'].indexOf(c.v)); };
const canToss = () => you().hand.filter(id => ofKind(kind(id)).length > 1 && !Object.values(sel).includes(id));
const wins = p => {
  const N = p.how == null ? 1 : p.number == null ? 3 : 6;
  const a = { td: 'the offense scores a touchdown', fg: 'they try a field goal', to: 'they give up the ball' }[p.g];
  const b = p.how == null ? '' : { RUN: ' on a run', PASS: ' on a pass', GOOD: " and it's good", MISS: ' and miss', PUNT: ' on a punt', OTHER: ' any way but a punt' }[HOWS[p.how][p.g]];
  const c = !p.number ? '' : p.number === 'any' ? ', with any number' : { td: `, by a player with an ${p.number} number`, fg: `, from an ${p.number} number of yards`, to: `, with the clock on an ${p.number} number` }[p.g];
  return [N, `${a}${b}${c}`];
};
// The parlay as it lies on the table. Each card has its name, so it glides here from wherever it was.
function laid(p, ids = [], cls = '') {
  const S = 2.5 / 3, cards = [p.how != null && [2.5 - S * Object.keys(RESULTS).indexOf(p.g), p.number ? front({ part: 2, v: p.how }) : `<div class="on-${p.g}">${front({ part: 2, v: p.how })}</div>`, ids[1]], [0, p.joker ? `<div class="call-${p.g}">${front({ part: 0 })}</div>` : front({ part: 1, v: p.g }), ids[0]], p.number && [2.5 + S, front({ part: 3, v: p.number }), ids[2]]].filter(Boolean);
  return `<div class="parlay ${p.how == null ? 'n1' : p.number ? '' : 'n2'} ${cls}" aria-hidden="true">${cards.map(([left, html, id]) => `<div style="left:calc(${left.toFixed(4)}*var(--i));${id != null ? `view-transition-name:c${id}` : ''}">${html}</div>`).join('')}</div>`;
}
const mine = () => [sel.result, sel.detail, sel.number];
const ready = () => { const p = play(), [n, words] = wins(p); return `${ask('YOUR PARLAY')}<div class="stage"><button class="bare" data-do="undo" aria-label="Change a card">${laid(p, mine(), 'fill')}</button></div>
  <p class="plain">You get <b>${n} ${n === 1 ? 'point' : 'points'}</b> if ${words}.</p><div class="foot">${go('lay', 'LAY THEM DOWN')}${p.number && me().canDare ? go('dare', 'GO FOR IT', 'orange') : ''}<button class="link" data-do="undo">Change it</button></div>`; };
const call = () => `${ask('CALL YOUR WILDCARD', 'It can be any of the three. How will this drive end?')}<div class="calls">${Object.keys(NAMES).map(g => `<button class="call c-${g}" data-do="call" data-id="${g}"><span>${RESULTS[g].art}</span>${T(RESULTS[g].name)}</button>`).join('')}</div>`;
const ball = '<svg viewBox="0 0 64 38" aria-hidden="true"><path d="M2 19C12 2 52 2 62 19 52 36 12 36 2 19z" fill="#FF6700" stroke="#16181A" stroke-width="3"/><path d="M20 19h24M25 14v10M32 13v12M39 14v10" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
function live() {
  const p = you().play, down = mode === 'down';
  return `${p.g ? ask(down ? 'CARDS ARE DOWN' : 'ROOT FOR THIS') : ask(down ? 'TIME OUT' : 'DRIVE UNDERWAY')}<div class="stage">${p.g ? laid(p, p.cards, 'fill') : '<p class="plain">You sit this one out.</p>'}</div>
    ${p.g ? `<p class="plain">${p.dare ? '<b>Double or nothing!</b> 12' : `<b>${wins(p)[0]}</b>`} ${wins(p)[0] === 1 && !p.dare ? 'point' : 'points'} if ${wins(p)[1]}.</p>` : ''}
    <div class="field ${down ? '' : 'moving'}"><i>${ball}</i></div><p class="tip" style="justify-self:center">${down ? 'Waiting for the drive to start.' : 'Drive underway.'}</p>
    <div class="foot">${down ? '<span class="gap"></span>' : '<button class="fake" data-do="end">Demo: end the drive</button>'}</div>`;
}
function hits(d, p, small) {
  const same = p.g === d.end.g, ok = [same, same && HOWS[p.how]?.[p.g] === d.end.how, same && (p.number === 'any' || p.number === (d.end.digit % 2 ? 'odd' : 'even'))], first = ok.indexOf(false);
  const cards = [p.joker ? `<div class="call-${p.g}">${front({ part: 0 })}</div>` : front({ part: 1, v: p.g }), p.how != null && `<div class="on-${p.g}">${front({ part: 2, v: p.how })}</div>`, p.number && front({ part: 3, v: p.number })].filter(Boolean);
  return `<div class="hits ${small ? 'mini2' : 'show'}">${cards.map((html, k) => { const hit = ok[k] && (first < 0 || k < first), late = ok[k] && !hit; return `<div class="${hit ? 'hit' : 'no'}" style="--k:${k}"><div>${html}</div><p><b>${hit ? '✓ HIT' : late ? 'NO POINTS' : '✕ MISS'}</b>${late && !small ? '<small>Right, but the card before it missed</small>' : ''}</p></div>`; }).join('')}</div>`;
}
function result() {
  const v = view(R, 'you'), d = v.history.at(-1), p = d.plays.you, n = d.points.you, all = Object.keys(d.plays).filter(id => id !== 'you').sort((a, b) => d.points[b] - d.points[a]);
  const perfect = n >= 6, cheer = !p.g ? 'TIME OUT' : perfect ? 'PERFECT PARLAY' : n ? `${n} ${n === 1 ? 'POINT' : 'POINTS'}` : 'NO POINTS';
  const bits = perfect ? `<div class="confetti" aria-hidden="true">${Array.from({ length: 46 }, (_, i) => `<i style="--x:${Math.random() * 100}vw;--d:${(2.6 + Math.random() * .9).toFixed(2)}s;--r:${Math.round(Math.random() * 900)}deg;--c:${['#179B46', '#FFCD00', '#FF6700', '#fff'][i % 4]}"></i>`).join('')}</div>` : '';
  return `<div class="res"><div class="banner c-${d.end.g}">${big(RESULTS[d.end.g].name)}<p>${nice(d.end.how)}, ${UNIT[d.end.g]} ends in ${d.end.digit}</p></div>
    ${p.g ? hits(d, p) : ''}<div class="cheer ${p.g ? '' : 'now'}">${big(cheer)}${perfect ? `<b>+${n}</b>` : ''}</div>
    <ul class="shown rest2">${all.map(id => `<li><div class="who"><span>${v.players.find(x => x.id === id).name}</span><span class="got ${d.points[id] ? '' : 'nil'}">${d.points[id]} ${d.points[id] === 1 ? 'point' : 'points'}</span></div>${d.plays[id].g ? hits(d, d.plays[id], true) : '<p>Time out</p>'}</li>`).join('')}</ul></div>
    <div class="foot">${go('next', 'NEXT DRIVE', 'green')}</div>${bits}`;
}

// ---------- the three screens ----------
const missing = () => me().missing.includes(step()) && !ofKind(step()).length;
const lookFor = () => ask(`NO ${NEED[step()]} CARD`, 'Draw one, discard one, until you get it.');
const drewWords = () => { const c = face(drew); return `You drew ${c.part === 0 ? 'a wildcard' : c.part === 1 ? `a ${NAMES[c.v]} card` : c.part === 2 ? `a Detail card` : `an ${nice(c.v.toUpperCase())} card`}. Keep six.`; };
const later = () => step() === 1 ? go('sit', 'TIME OUT', 'plain low') : step() < 4 ? go('skip', 'SKIP', 'plain low') : '';
const so_far = () => sel.result != null && play().g && step() > 1 ? `<button class="sofar" data-do="undo" aria-label="Change the last card">${laid(play(), mine())}</button>` : '';

const SCREENS = [,
  // 1. One card fills the screen. Swipe for the next one. One button, and it says what it does.
  () => {
    const toss = me().need === 'toss', ids = toss ? once(canToss().sort((a, b) => order(a) - order(b))) : once(ofKind(step()).sort((a, b) => order(a) - order(b)));
    if (!toss && missing()) return `${lookFor()}${so_far()}<div class="stage one"><button class="bare deck" data-do="draw" aria-label="Draw a card">${back()}</button></div><div class="foot"><div class="two">${go('draw', 'DRAW')}${later()}</div></div>`;
    const [q, small] = toss ? ['DISCARD ONE', drewWords()] : Q();
    return `${ask(q, small)}${so_far()}<div class="stage one"><div class="reel" data-act="${toss ? 'toss' : 'pick'}">${ids.map((id, i) => `<button class="bare" data-do="reel" data-id="${id}" data-n="${i}" ${named(id)} aria-label="${cardName(id)}">${cardHtml(id)}</button>`).join('')}</div></div>
      ${ids.length > 1 ? `<div class="dots" aria-hidden="true">${ids.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}<div class="foot"><div class="two"><div id="main">${mainButton(ids[0], toss)}</div>${toss ? '' : later()}</div></div>`;
  },
  // 2. The table on top, your hand at the bottom. The cards you can use now stand up.
  () => {
    const toss = me().need === 'toss', s = step(), hand = you().hand.filter(id => !mine().includes(id)).sort((a, b) => order(a) - order(b)), ok = toss ? canToss() : missing() ? [] : ofKind(s);
    const [q, small] = toss ? ['DISCARD ONE', drewWords()] : missing() ? [`NO ${NEED[s]} CARD`, 'Draw one, discard one, until you get it.'] : Q();
    const slots = [1, 2, 3].map(k => { const id = mine()[k - 1]; return `<div class="spot ${!toss && k === s ? 'now' : ''}">${id != null ? `<button class="bare" data-do="undo" data-k="${k}" ${named(id)} aria-label="Take back ${cardName(id)}">${cardHtml(id)}</button>` : !toss && k === s && missing() ? `<button class="bare deck" data-do="draw" aria-label="Draw a card">${back()}<span class="go">${T('DRAW')}</span></button>` : `<span class="num">${k}</span>`}</div>`; }).join('');
    const n = hand.length, gap = hand.map((id, i) => i && (ok.includes(hand[i - 1]) ? 2.6 : 1)), wide = gap.reduce((a, b) => a + b, 0) || 1; // more of a card shows when it can be used
    let x = 0;
    return `${ask(q, small)}<div class="spots">${slots}</div><div class="foot thin">${toss ? '<span class="gap"></span>' : later()}</div><div class="stage fan" >${hand.map((id, i) => `<button class="bare ${ok.includes(id) ? 'can' : 'cannot'}" data-do="${toss ? 'toss' : 'pick'}" data-id="${id}" style="--at:${i - (n - 1) / 2};--x:${((x += gap[i]) / wide - .5).toFixed(3)};view-transition-name:c${id}" ${ok.includes(id) ? '' : 'tabindex="-1" aria-hidden="true"'} aria-label="${cardName(id)}">${cardHtml(id)}</button>`).join('')}</div>`;
  },
  // 3. One question, and every answer is a card on the screen.
  () => {
    const toss = me().need === 'toss', s = step(), ids = once((toss ? canToss() : ofKind(s)).sort((a, b) => order(a) - order(b)));
    const p = play(), done = [p?.g && NAMES[p.g], p?.how != null && nice(HOWS[p.how][p.g]), p?.number && nice(p.number.toUpperCase())];
    const steps = `<ol class="steps">${[1, 2, 3].map(k => `<li class="${done[k - 1] ? 'done' : k === s && !toss ? 'now' : ''}">${done[k - 1] ? `<button data-do="undo" data-k="${k}">✓ ${done[k - 1]}</button>` : `<span>${k}</span>`}</li>`).join('')}</ol>`;
    if (!toss && missing()) return `${steps}${lookFor()}<div class="stage grid" style="--cols:1;--rows:1"><button class="bare deck" data-do="draw" aria-label="Draw a card">${back()}<span class="go">${T('DRAW')}</span></button></div><div class="foot">${later()}</div>`;
    const [q, small] = toss ? ['DISCARD ONE', drewWords()] : Q(), n = ids.length, cols = n > 4 ? 3 : n > 1 ? 2 : 1;
    return `${steps}${ask(q, small)}<div class="stage grid" style="--cols:${cols};--rows:${Math.ceil(n / cols)}">${ids.map((id, i) => `<button class="bare tile" data-do="${toss ? 'toss' : 'pick'}" data-id="${id}" style="--k:${i};view-transition-name:c${id}" aria-label="${cardName(id)}">${cardHtml(id)}${toss ? '' : `<span class="lab h">${T(cardName(id))}</span>`}</button>`).join('')}</div><div class="foot">${toss ? '' : later()}</div>`;
  },
];
const mainButton = (id, toss) => go(toss ? 'toss' : 'pick', `${toss ? 'DISCARD' : 'PICK'} ${toss && face(id).part === 2 ? 'THIS CARD' : cardName(id)}`, toss ? 'orange' : '', `data-id="${id}"`);

// ---------- putting it on the screen ----------
function draw() {
  const key = [R.drive, mode, mode === 'pick' ? [step(), me().need, you().hand.length].join() : ''].join(), points = totals(R).you.points;
  const html = mode === 'result' ? result() : mode !== 'pick' ? live() : sel.result != null && !play().g ? call() : me().need !== 'toss' && step() === 4 ? ready() : SCREENS[which]();
  const put = () => {
    top_.innerHTML = `${framed ? '' : `<div class="demo"><a href="./app/demos/">All demos</a><b>${which}. ${DEMOS[which][0]}</b><button data-do="over">Start over</button></div>`}<header class="bar"><div class="in"><img src="./images/logo-overlap.svg" alt=""><div class="now first h"><span role="img" aria-label="Parlay Cards">${T('PARLAY CARDS')}</span><span class="of">Drive ${mode === 'result' ? R.history.length : R.drive} of 20</span></div><div class="now h"><span>${T(points)}</span><span class="of">${points === 1 ? 'point' : 'points'}</span></div><div class="menu">${go('invite', 'INVITE', 'low')}${go('room', 'ROOM', 'plain low')}${go('sheet', 'SCORE CARD', 'plain low wide')}</div></div></header>`;
    app.className = `d${which} ${mode} ${key === last ? '' : 'fresh'}`; app.innerHTML = html; last = key;
    const reel = $('.reel'); if (reel) { reel.scrollLeft = 0; reel.onscroll = () => { const i = middle(reel); if (i !== reel.at) { reel.at = i; document.querySelectorAll('.dots i').forEach((d, k) => d.classList.toggle('on', k === i)); $('#main').innerHTML = mainButton(Number(reel.children[i].dataset.id), reel.dataset.act === 'toss'); } }; }
    scrollTo(0, 0);
  };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches && document.visibilityState === 'visible') { const t = document.startViewTransition(put); for (const x of [t.ready, t.finished]) x.catch(() => {}); } else put();
}
const middle = reel => { const m = reel.scrollLeft + reel.clientWidth / 2; return [...reel.children].reduce((a, c, i) => Math.abs(c.offsetLeft + c.offsetWidth / 2 - m) < Math.abs(reel.children[a].offsetLeft + reel.children[a].offsetWidth / 2 - m) ? i : a, 0); };
const sheet = (words, body) => { box.innerHTML = `<div class="head"><h2 class="title h" style="font-size:27px" aria-label="${words}">${T(words)}</h2><button class="x" data-do="close" aria-label="Close">✕</button></div><div class="in">${body}</div>`; box.showModal(); };
const put = dare => { act(R, 'you', 'lay', { drive: R.drive, result: sel.result, call: sel.call, detail: sel.detail, number: sel.number, dare }); waitForIt(); };
let timer;
function waitForIt() { others(); mode = 'down'; draw(); timer = setTimeout(() => { act(R, 'ref', 'kickoff', { drive: R.drive }); mode = 'live'; draw(); }, 2200); }
let slid = false;
const taps = {
  pick(el) { const id = Number(el.dataset.id), k = kind(id); if (el.classList.contains('cannot') || slid) return; if (k === 1) sel = { result: id, call: null }; else sel[k === 2 ? 'detail' : 'number'] = id; draw(); },
  reel(el) { const reel = el.parentElement, i = Number(el.dataset.n); if (i !== middle(reel)) return reel.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - reel.clientWidth / 2, behavior: 'smooth' }); taps[reel.dataset.act](el); },
  call(el) { sel.call = el.dataset.id; draw(); }, skip() { stop = true; draw(); },
  undo(el) { const k = Number(el.dataset.k) || (sel.number != null ? 3 : sel.detail != null ? 2 : 1); if (!stop || el.dataset.k) { if (k < 4) delete sel.number; if (k < 3) delete sel.detail; if (k < 2) sel = {}; } stop = false; draw(); },
  draw() { act(R, 'you', 'draw', { drive: R.drive }); drew = you().drawn; if (ofKind(kind(drew)).length < 2) { const k = kind(drew); if (k === 1) sel = { result: drew, call: null }; else if (k === step()) sel[k === 2 ? 'detail' : 'number'] = drew; if (face(drew).part === 0) sel = {}; } draw(); },
  toss(el) { if (el.classList.contains('cannot') || slid) return; const id = Number(el.dataset.id); act(R, 'you', 'toss', { drive: R.drive, card: id }); draw(); },
  lay() { put(false); }, dare() { sheet('GO FOR IT', `<p>Double or nothing. Get all three right for <b>12 points</b>. Miss any of them and you get <b>0</b>.</p>${go('dareNow', 'GO FOR IT', 'orange')}${go('close', 'NOT THIS TIME', 'plain low')}`); }, dareNow() { box.close(); put(true); },
  sit() { act(R, 'you', 'lay', { drive: R.drive }); waitForIt(); }, end() { endDrive(); draw(); }, next() { deal(); draw(); }, over() { clearTimeout(timer); fresh(); draw(); }, close() { box.close(); },
  invite() { sheet('INVITE', '<p>Same as in the live game: the QR code and the share buttons.</p>'); },
  room() { sheet('ROOM', `<ul class="people">${R.players.slice(1).map(p => `<li><b>${p.name}</b></li>`).join('')}</ul>`); },
  sheet() { const v = view(R, 'you'), ps = v.players.filter(p => p.plays); sheet('SCORE CARD', `<div class="sheet"><table><thead><tr><th>Drive</th>${ps.map(p => `<th>${p.name}</th>`).join('')}</tr></thead><tbody>${v.history.map(d => `<tr><td>${d.n}. ${NAMES[d.end.g]}, ${nice(d.end.how)}</td>${ps.map(p => `<td>${d.points[p.id] ?? ''}</td>`).join('')}</tr>`).join('')}<tr class="total"><td>Total</td>${ps.map(p => `<td>${p.points}</td>`).join('')}</tr></tbody></table></div>`); },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-do]'); if (el) taps[el.dataset.do](el); });
// Sliding a finger along the hand lifts each card for a closer look. A tap plays it.
let from = null;
const lift = e => { const card = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest('.fan>.can')).find(Boolean); document.querySelectorAll('.fan .up').forEach(x => x !== card && x.classList.remove('up')); card?.classList.add('up'); };
app.addEventListener('pointerdown', e => { slid = false; from = e.target.closest('.fan') && { x: e.clientX }; if (from) { e.target.releasePointerCapture?.(e.pointerId); lift(e); } });
app.addEventListener('pointermove', e => { if (from && Math.abs(e.clientX - from.x) > 14) slid = true; if (from || (e.pointerType === 'mouse' && $('.fan'))) lift(e); });
addEventListener('pointerup', () => { from = null; });

if (which) { document.body.classList.add('play2'); fresh(); draw(); } else {
  document.body.classList.add('pickdemo');
  app.innerHTML = `<h1 aria-label="Player screen demos">${big('PLAYER SCREEN DEMOS')}</h1><p class="plain">Three new ideas for the player's screen. Each one plays a whole drive, over and over, with made-up players. Nothing here changes the live game.</p>
    <ol class="three">${[1, 2, 3].map(n => `<li><a class="card2" href="./app/demos/?demo=${n}"><b>${n}. ${DEMOS[n][0]}</b><span>${DEMOS[n][1]}</span></a>${matchMedia('(min-width:1000px)').matches ? `<iframe src="./app/demos/?demo=${n}" title="${DEMOS[n][0]}"></iframe>` : `<a href="./app/demos/?demo=${n}"><img src="./app/demos/demo-${n}.webp" alt="" width="390" height="700"></a>`}</li>`).join('')}</ol>`;
}
