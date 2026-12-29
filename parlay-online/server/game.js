/* The rules of an online Parlay Cards room, with no network and no database, so any host can run them.
   A room is one plain object. Each action checks the rules and changes the room, or throws a Nope with words for the player.
   Only view() decides what a phone gets to see. Everybody can see everybody's cards (Kevin, 2026-12-29), but never what's next in the deck. */

export class Nope extends Error {}
const no = words => { throw new Nope(words); };

// The same deck as parlay-cards/cards.js (test/game.test.mjs checks that they match).
export const HOWS = [{ td: 'RUN', fg: 'GOOD', to: 'PUNT' }, { td: 'PASS', fg: 'MISS', to: 'OTHER' }];
export const POINTS = [1, 2, 3];
const times = (n, part, v) => Array(n).fill({ part, v });
export const DECK = [...times(5, 1, 'td'), ...times(5, 1, 'fg'), ...times(5, 1, 'to'), ...times(3, 0), ...times(9, 2, 0), ...times(9, 2, 1),
  ...times(8, 3, 'odd'), ...times(8, 3, 'even'), ...times(2, 3, 'any')];
export const HAND = 6, PER_DECK = 6, MAX_PLAYERS = 18, MAX_DRIVES = 40;

// A card is a number. The second deck, for 7 or more players, starts at 54, and the third, for 13 or more, at 108.
export const face = id => DECK[id % DECK.length];
const isResult = id => face(id).part < 2;

// Fair random numbers: no Math.random, and no favoring the low cards.
export function below(n) {
  const top = Math.floor(2 ** 32 / n) * n, box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= top);
  return box[0] % n;
}
export function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) { const j = below(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}

const active = room => room.players.filter(p => !p.left);
const laid = p => p.play ? p.play.cards : [];
const find = (room, pid) => room.players.find(p => p.id === pid && !p.left) || no("You're not in this room.");
/* The admin is whoever created the room (Kevin, 2026-12-29). Only they start drives and enter results. If they leave, the player who has been
   there longest is next. They can hand it over, and if their phone drops off, anybody can take over. */
export const adminOf = room => active(room).find(p => p.id === room.admin) ?? active(room)[0];
const isHost = (room, p) => adminOf(room) === p;
const adminOnly = (room, p, what) => isHost(room, p) || no(`Only the admin can ${what}. That's ${adminOf(room).name}.`);
const say = (room, words) => { room.log.push(words); if (room.log.length > 30) room.log.shift(); };

export function newRoom(code, drives) {
  return { code, phase: 'lobby', drive: 1, drives: cleanDrives(drives ?? 20), players: [], deck: shuffle(DECK.map((_, i) => i)), decks: 1, discard: [], quarter: 1, doubles: false, history: [], log: [] };
}
function cleanDrives(n) {
  n = Number(n);
  return Number.isInteger(n) && n >= 1 && n <= MAX_DRIVES ? n : no(`Pick 1 to ${MAX_DRIVES} drives.`);
}

function draw(room, p, upTo = HAND) {
  while (p.hand.length < upTo) {
    if (!room.deck.length) { if (!room.discard.length) return; room.deck = shuffle(room.discard); room.discard = []; say(room, 'The deck ran out, so the discards were shuffled.'); }
    p.hand.push(room.deck.pop());
  }
}

export function join(room, id, name) {
  name = String(name ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || no('Type your name first.');
  if (active(room).some(p => p.name.toLowerCase() === name.toLowerCase())) no(`Somebody is already called ${name}. Pick another name.`);
  if (active(room).length >= MAX_PLAYERS) no(`This room is full. It holds ${MAX_PLAYERS} players.`);
  if (room.players.length >= 40) no('Too many people have joined this room. Start a new one.');
  if (room.phase === 'over') no('This game is over.');
  const p = { id, name, hand: [], play: null, left: false, drawn: null, tossed: [] };
  room.players.push(p);
  // One deck for every 6 players, like the rule book.
  while (active(room).length > PER_DECK * room.decks) {
    room.deck = shuffle([...room.deck, ...DECK.map((_, i) => i + DECK.length * room.decks)]);
    room.decks++;
    say(room, `More than ${PER_DECK * (room.decks - 1)} players, so another deck was shuffled in.`);
  }
  if (room.phase !== 'lobby') draw(room, p);
  say(room, `${name} joined.`);
  return p;
}

function leave(room, p) {
  p.left = true;
  // Face-up cards stay in the drive's record, and every card goes back so the others can draw it.
  if (room.phase === 'live' && p.play) (room.gone ??= {})[p.id] = record(p);
  room.discard.push(...p.hand); p.hand = []; p.play = null; p.drawn = null; p.tossed = [];
  say(room, `${p.name} left.`);
}

const actions = {
  drives(room, p, { drives }) {
    if (!isHost(room, p)) no('Only the admin can change that.');
    if (room.phase !== 'lobby') no('The game has already started.');
    room.drives = cleanDrives(drives);
  },
  // Fourth quarter doubles are optional (Kevin, 2026-12-29). The starter picks before the deal, and then it stays that way.
  doubles(room, p, { on }) {
    if (!isHost(room, p)) no('Only the admin can change that.');
    if (room.phase !== 'lobby') no('The game has already started.');
    room.doubles = on === true;
  },
  deal(room, p) {
    if (!isHost(room, p)) no('Only the admin can deal.');
    if (room.phase !== 'lobby') return;
    for (const q of active(room)) draw(room, q);
    room.doubles = doublesOn(room);
    room.phase = 'pick';
    say(room, 'The cards are dealt.');
  },

  // Lay down 0 to 3 cards, face up: everybody sees them right away (Kevin, 2026-12-28).
  lay(room, p, { drive, result, call, detail, number, dare }) {
    picking(room, drive);
    if (p.play) no('Your cards are already down.');
    if (p.drawn != null) no('Discard a card first.');
    const cards = [result, detail, number].filter(id => id != null);
    if (new Set(cards).size !== cards.length || cards.some(id => !p.hand.includes(id))) no("Those cards aren't in your hand.");
    if (cards.length && (result == null || !isResult(result))) no('Start with a Result card.');
    if (detail != null && face(detail).part !== 2) no('The second card has to be a Detail card.');
    if (number != null && (detail == null || face(number).part !== 3)) no('A Number card goes on a Detail card.');
    if (dare === true && cards.length < 3) no('You need all three cards to go for it.');
    if (dare === true && dared(room, p, partOf(quarterNow(room)))) no(`You already went for it in ${['', 'this half', 'this half', 'overtime'][partOf(quarterNow(room))]}.`);
    let g = null;
    if (result != null) g = face(result).part === 1 ? face(result).v : Object.hasOwn(HOWS[0], call ?? '') ? call : no('Call your wildcard: Touchdown, Field Goal or Turn Over.');
    p.play = { cards, g, joker: result != null && face(result).part === 0, how: detail != null ? face(detail).v : null, number: number != null ? face(number).v : null, dare: dare === true };
  },
  takeBack(room, p, { drive }) {
    picking(room, drive);
    // Only somebody taking a time out can still change their mind (Kevin, 2026-12-29).
    if (p.play?.cards.length) no("Your cards are down, so you can't change them.");
    p.play = null;
  },

  // No Result card: draw one, discard one, until there's a Result card or wildcard in the hand. All of it is face up,
  // and the first Result card or wildcard drawn is the one they keep (Kevin, 2026-12-29).
  draw(room, p, { drive, away = [] }) {
    picking(room, drive);
    const need = needFor(room, p);
    if (!need) no('You have a Result card already.');
    if (need === 'toss') no('Discard a card first.');
    if (need === 'none') no('There are no Result cards left to draw. Call a time out.');
    const first = drawing(room, p);
    if (first && !away.includes(first.id)) no(`${first.name} is drawing. You're next.`);
    draw(room, p, p.hand.length + 1);
    p.drawn = p.hand.at(-1);
  },
  toss(room, p, { drive, card }) {
    picking(room, drive);
    if (p.drawn == null) no('Draw a card first.');
    if (!p.hand.includes(card)) no("That card isn't in your hand.");
    if (isResult(card)) no('You keep the first Result card or wildcard you draw. Discard another card.');
    toss(room, p, card);
  },

  // The admin says which part of the game it is. It counts for the drive that's about to start.
  quarter(room, p, { drive, quarter }) {
    adminOnly(room, p, 'set the time');
    picking(room, drive);
    quarter = cleanQuarter(quarter);
    if (quarter === quarterNow(room)) return;
    for (const q of active(room)) if (q.play?.dare && dared(room, q, partOf(quarter))) no(`${q.name} already went for it in that part of the game.`);
    room.quarter = quarter;
    say(room, `${p.name} set the game to ${quarter === 5 ? 'overtime' : quarter === 4 ? 'the fourth quarter' : partOf(quarter) === 2 ? 'the second half' : 'the first half'}.${doublesOn(room) && quarter > 3 ? ' Points count double!' : ''}`);
  },

  // The admin starts the drive, and that locks everybody's cards. Whoever hasn't laid cards down sits out.
  kickoff(room, p, { drive }) { adminOnly(room, p, 'start the drive'); picking(room, drive); start(room); },

  // How the drive ended. The admin enters it, and can fix any drive later.
  end(room, p, { drive, g, how, digit }) {
    adminOnly(room, p, 'enter how a drive ended');
    const result = cleanEnd(g, how, digit);
    if (drive === room.drive && room.phase === 'live') {
      const plays = { ...room.gone };
      for (const q of active(room)) if (q.play) plays[q.id] = record(q);
      delete room.gone;
      room.history.push({ n: room.drive, quarter: quarterNow(room), end: result, by: p.name, plays });
      huddle(room);
      if (room.drive >= room.drives) room.phase = 'over'; else { room.drive++; room.phase = 'pick'; }
      return;
    }
    const old = room.history.find(d => d.n === drive) || no("That drive hasn't started yet.");
    // Two people entering the same thing at once is fine. Two different answers: the second one has to fix it on purpose.
    if (old.end.g === result.g && old.end.how === result.how && old.end.digit === result.digit) return;
    no(`${old.by} already entered drive ${drive}. To change it, open the score card and tap that drive.`);
  },
  fix(room, p, { drive, g, how, digit, quarter }) {
    adminOnly(room, p, 'fix a drive');
    const old = room.history.find(d => d.n === drive) || no("That drive isn't over yet.");
    const end = cleanEnd(g, how, digit);
    if (quarter != null && cleanQuarter(quarter) !== (old.quarter ?? 1)) {
      for (const q of room.players) if (old.plays[q.id]?.dare && (dared(room, q, partOf(quarter), old) || (q.play?.dare && partOf(quarterNow(room)) === partOf(quarter)))) no(`${q.name} already went for it in that part of the game.`);
      old.quarter = quarter;
    }
    old.end = end; old.by = p.name;
    say(room, `${p.name} fixed drive ${drive}.`);
  },
  // An extra drive, when the football game goes longer than planned.
  more(room, p) {
    adminOnly(room, p, 'add a drive');
    if (room.phase !== 'over') return;
    if (room.drive >= MAX_DRIVES) no(`${MAX_DRIVES} drives is the most.`);
    room.drives = ++room.drive; room.phase = 'pick';
    say(room, 'One more drive!');
  },
  finish(room, p) {
    if (!isHost(room, p)) no('Only the admin can end the game.');
    if (room.phase === 'lobby') no("The game hasn't started.");
    room.phase = 'over';
    say(room, `${p.name} ended the game.`);
  },
  handOver(room, p, { who }) {
    adminOnly(room, p, 'do that');
    const q = find(room, who);
    room.admin = q.id;
    say(room, `${q.name} is the admin now.`);
  },
  // The away list comes from api.js, never from a phone.
  takeOver(room, p, { away = [] }) {
    if (isHost(room, p)) return;
    if (!away.includes(adminOf(room).id)) no(`${adminOf(room).name} is still here.`);
    room.admin = p.id;
    say(room, `${p.name} is the admin now.`);
  },
  leave(room, p) { leave(room, p); },
  remove(room, p, { who }) {
    if (!isHost(room, p)) no('Only the admin can do that.');
    const q = find(room, who);
    if (q === p) no('Use LEAVE to go yourself.');
    leave(room, q);
  },
};

function toss(room, p, card) {
  p.hand = p.hand.filter(c => c !== card);
  room.discard.push(card);
  (p.tossed ??= []).push(card);
  p.drawn = null;
}
function picking(room, drive) {
  if (room.phase === 'lobby') no("The cards haven't been dealt yet.");
  if (room.phase !== 'pick' || drive !== room.drive) no('Too late! That drive has already started.');
}
function cleanEnd(g, how, digit) {
  if (!Object.hasOwn(HOWS[0], g ?? '')) no('Pick how the drive ended.');
  if (!HOWS.some(h => h[g] === how)) no('Pick how exactly it ended.');
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) no('Pick the last digit.');
  return { g, how, digit };
}
const record = p => ({ g: p.play.g, joker: p.play.joker, how: p.play.how, number: p.play.number, dare: !!p.play.dare });

// Quarters, and 5 is overtime. "Go for it!" is once in each part: first half, second half, overtime (Kevin, 2026-12-29). Rooms from before 2026-12-29 don't have one, so they count as the first.
const quarterNow = room => room.quarter ?? 1, partOf = quarter => quarter > 4 ? 3 : quarter > 2 ? 2 : 1;
// Games dealt before doubles were optional keep the doubles they started with.
const doublesOn = room => room.doubles ?? room.phase !== 'lobby';
const cleanQuarter = n => [1, 2, 3, 4, 5].includes(n) ? n : no('Pick a part of the game.');
// Has this player gone for it in this part of the game, in a drive that's over?
const dared = (room, p, part, except) => room.history.some(d => d !== except && partOf(d.quarter ?? 1) === part && d.plays[p.id]?.dare);

/* What a player has to do before building a parlay: toss (just drew, so discard one), draw (no Result card), none (no Result card, and
   none left in the deck or the discards, so all they can do is take a time out), or null (nothing). Kevin is still thinking about "none". */
function needFor(room, p) {
  if (room.phase !== 'pick' || p.play) return null;
  if (p.drawn != null) return 'toss';
  if (p.hand.some(isResult)) return null;
  return [...room.deck, ...room.discard].some(isResult) ? 'draw' : 'none';
}

// One player finishes looking for a Result card before the next one starts (rule book). This is whoever is in the middle of it.
const drawing = (room, p) => active(room).find(q => q !== p && !q.play && (q.drawn != null || (q.tossed?.length && !q.hand.some(isResult))));
function start(room) {
  for (const p of active(room)) {
    // Caught halfway through a draw: the new card goes, unless it's the Result card they were after.
    if (p.drawn != null) toss(room, p, isResult(p.drawn) ? p.hand.find(c => !isResult(c)) : p.drawn);
    p.play ??= { cards: [], g: null, joker: false, how: null, number: null, dare: false };
  }
  room.phase = 'live';
}

// Between drives: played cards go to the discards, then everyone gets back to 6.
function huddle(room) {
  for (const p of active(room)) {
    const down = laid(p);
    p.hand = p.hand.filter(c => !down.includes(c));
    room.discard.push(...down);
    p.play = null; p.tossed = [];
  }
  for (const p of active(room)) draw(room, p);
}

export function score(play, end) {
  if (!play || play.g !== end.g) return 0;
  if (play.how == null || HOWS[play.how][end.g] !== end.how) return POINTS[0];
  if (play.number == null || (play.number !== 'any' && play.number !== (end.digit % 2 ? 'odd' : 'even'))) return POINTS[0] + POINTS[1];
  return POINTS[0] + POINTS[1] + POINTS[2];
}
/* What a drive is worth to a player (Kevin, 2026-12-29). "Go for it!" is double or nothing: with all three cards down, a perfect parlay is 12 and anything else is 0.
   With fourth quarter doubles on, drives that start in the fourth quarter or overtime count double, on top of that. */
export function worth(play, d, doubles) {
  let n = score(play, d.end);
  if (play?.dare) n = n === 6 ? 12 : 0;
  return doubles && d.quarter > 3 ? n * 2 : n;
}
export function totals(room) {
  return Object.fromEntries(room.players.map(p => {
    const got = room.history.map(d => worth(d.plays[p.id], d, doublesOn(room))), perfect = room.history.filter(d => score(d.plays[p.id], d.end) === 6).length;
    return [p.id, { points: got.reduce((a, b) => a + b, 0), perfect }];
  }));
}

export function act(room, pid, action, body) {
  const p = find(room, pid);
  if (!Object.hasOwn(actions, action)) no("That button doesn't work. Reload the page.");
  actions[action](room, p, body);
}

export function view(room, pid) {
  const me = find(room, pid), sum = totals(room);
  const show = id => ({ id, ...face(id) });
  return {
    code: room.code, phase: room.phase, drive: room.drive, drives: room.drives, deck: room.deck.length, discard: room.discard.length, decks: room.decks, quarter: quarterNow(room), doubles: doublesOn(room),
    me: { id: me.id, host: isHost(room, me), hand: me.hand.map(show), play: me.play, need: needFor(room, me), drawn: me.drawn, wait: room.phase === 'pick' ? drawing(room, me)?.id ?? null : null, canDare: !dared(room, me, partOf(quarterNow(room))) },
    players: room.players.filter(p => !p.left || room.history.some(d => d.plays[p.id])).map(p => ({ id: p.id, name: p.name, left: p.left, host: isHost(room, p), ...sum[p.id], ready: !!p.play, play: p.play ? record(p) : null,
      hand: p.hand.filter(id => !laid(p).includes(id)).map(show), drawn: p.drawn, tossed: (p.tossed ?? []).map(face) })),
    history: room.history.map(d => ({ ...d, quarter: d.quarter ?? 1, points: Object.fromEntries(Object.entries(d.plays).map(([id, play]) => [id, worth(play, d, doublesOn(room))])) })),
    log: room.log.slice(-6),
  };
}
