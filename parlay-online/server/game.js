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
export const HAND = 6, PER_DECK = 6, MAX_PLAYERS = 16, MAX_DRIVES = 40;

// A card is a number. The second deck, for 7 or more players, starts at 54.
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
const isHost = (room, p) => active(room)[0] === p;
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
  if (active(room).length > PER_DECK && room.decks === 1) {
    room.decks = 2;
    room.deck = shuffle([...room.deck, ...DECK.map((_, i) => i + DECK.length)]);
    say(room, 'More than 6 players, so a second deck was shuffled in.');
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
  if (room.phase === 'pick') startIfReady(room);
}

const actions = {
  drives(room, p, { drives }) {
    if (!isHost(room, p)) no('Only the person who started the room can change that.');
    if (room.phase !== 'lobby') no('The game has already started.');
    room.drives = cleanDrives(drives);
  },
  // Fourth quarter doubles are optional (Kevin, 2026-12-29). The starter picks before the deal, and then it stays that way.
  doubles(room, p, { on }) {
    if (!isHost(room, p)) no('Only the person who started the room can change that.');
    if (room.phase !== 'lobby') no('The game has already started.');
    room.doubles = on === true;
  },
  deal(room, p) {
    if (!isHost(room, p)) no('Only the person who started the room can deal.');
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
    if (dare === true && dared(room, p, halfOf(quarterNow(room)))) no('You already went for it this half.');
    let g = null;
    if (result != null) g = face(result).part === 1 ? face(result).v : Object.hasOwn(HOWS[0], call ?? '') ? call : no('Call your wildcard: Touchdown, Field Goal or Turn Over.');
    p.play = { cards, g, joker: result != null && face(result).part === 0, how: detail != null ? face(detail).v : null, number: number != null ? face(number).v : null, dare: dare === true };
    startIfReady(room);
  },
  takeBack(room, p, { drive }) {
    picking(room, drive);
    // Only somebody sitting out can still change their mind (Kevin, 2026-12-29).
    if (p.play?.cards.length) no("Your cards are down, so you can't change them.");
    p.play = null;
  },

  // No Result card: draw one, discard one, until there's a Result card or wildcard in the hand. All of it is face up,
  // and the first Result card or wildcard drawn is the one they keep (Kevin, 2026-12-29).
  draw(room, p, { drive }) {
    picking(room, drive);
    const need = needFor(room, p);
    if (!need) no('You have a Result card already.');
    if (need === 'toss') no('Discard a card first.');
    if (need === 'none') no('There are no Result cards left to draw. Sit this drive out.');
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

  // Anyone can say which quarter it is. 4 also means overtime. It counts for the drive that's about to start.
  quarter(room, p, { drive, quarter }) {
    picking(room, drive);
    quarter = cleanQuarter(quarter);
    if (quarter === quarterNow(room)) return;
    for (const q of active(room)) if (q.play?.dare && dared(room, q, halfOf(quarter))) no(`${q.name} already went for it in that half.`);
    room.quarter = quarter;
    say(room, `${p.name} set the game to ${!doublesOn(room) ? `the ${halfOf(quarter) === 2 ? 'second' : 'first'} half.` : quarter === 4 ? 'the fourth quarter. Points count double!' : `quarter ${quarter}.`}`);
  },

  // Anyone can start the drive when it kicks off. Whoever hasn't laid cards down sits out.
  kickoff(room, p, { drive }) { picking(room, drive); start(room); },

  // How the drive ended. Anyone can enter it, and anyone can fix any drive later.
  end(room, p, { drive, g, how, digit }) {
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
    const old = room.history.find(d => d.n === drive) || no("That drive isn't over yet.");
    const end = cleanEnd(g, how, digit);
    if (quarter != null && cleanQuarter(quarter) !== (old.quarter ?? 1)) {
      for (const q of room.players) if (old.plays[q.id]?.dare && (dared(room, q, halfOf(quarter), old) || (q.play?.dare && halfOf(quarterNow(room)) === halfOf(quarter)))) no(`${q.name} already went for it in that half.`);
      old.quarter = quarter;
    }
    old.end = end; old.by = p.name;
    say(room, `${p.name} fixed drive ${drive}.`);
  },
  // An extra drive, when the football game goes longer than planned.
  more(room) {
    if (room.phase !== 'over') return;
    if (room.drive >= MAX_DRIVES) no(`${MAX_DRIVES} drives is the most.`);
    room.drives = ++room.drive; room.phase = 'pick';
    say(room, 'One more drive!');
  },
  finish(room, p) {
    if (!isHost(room, p)) no('Only the person who started the room can end the game.');
    if (room.phase === 'lobby') no("The game hasn't started.");
    room.phase = 'over';
    say(room, `${p.name} ended the game.`);
  },
  leave(room, p) { leave(room, p); },
  remove(room, p, { who }) {
    if (!isHost(room, p)) no('Only the person who started the room can do that.');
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

// Quarters. Rooms from before 2026-12-29 don't have one, so they count as the first.
const quarterNow = room => room.quarter ?? 1, halfOf = quarter => quarter > 2 ? 2 : 1;
// Games dealt before doubles were optional keep the doubles they started with.
const doublesOn = room => room.doubles ?? room.phase !== 'lobby';
const cleanQuarter = n => [1, 2, 3, 4].includes(n) ? n : no('Pick a quarter.');
// Has this player gone for it in this half, in a drive that's over? "Go for it!" is once each half.
const dared = (room, p, half, except) => room.history.some(d => d !== except && halfOf(d.quarter ?? 1) === half && d.plays[p.id]?.dare);

/* What a player has to do before building a parlay: toss (just drew, so discard one), draw (no Result card), none (no Result card, and
   none left in the deck or the discards, so all they can do is sit out), or null (nothing). Kevin is still thinking about "none". */
function needFor(room, p) {
  if (room.phase !== 'pick' || p.play) return null;
  if (p.drawn != null) return 'toss';
  if (p.hand.some(isResult)) return null;
  return [...room.deck, ...room.discard].some(isResult) ? 'draw' : 'none';
}

function startIfReady(room) { if (active(room).length && active(room).every(p => p.play)) start(room); }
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
  return doubles && d.quarter === 4 ? n * 2 : n;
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
    me: { id: me.id, host: isHost(room, me), hand: me.hand.map(show), play: me.play, need: needFor(room, me), drawn: me.drawn, canDare: !dared(room, me, halfOf(quarterNow(room))) },
    players: room.players.filter(p => !p.left || room.history.some(d => d.plays[p.id])).map(p => ({ id: p.id, name: p.name, left: p.left, host: isHost(room, p), ...sum[p.id], ready: !!p.play, play: p.play ? record(p) : null,
      hand: p.hand.filter(id => !laid(p).includes(id)).map(show), drawn: p.drawn, tossed: (p.tossed ?? []).map(face) })),
    history: room.history.map(d => ({ ...d, quarter: d.quarter ?? 1, points: Object.fromEntries(Object.entries(d.plays).map(([id, play]) => [id, worth(play, d, doublesOn(room))])) })),
    log: room.log.slice(-6),
  };
}
