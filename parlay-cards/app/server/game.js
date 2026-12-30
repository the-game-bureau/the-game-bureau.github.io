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
// The referee only runs the game for now (Kevin, 2026-12-29: "we'll revisit later"). To let the referee play again, make this true.
// Each room keeps what it started with, and rooms from before this have a referee who plays.
export const REFEREE_PLAYS = false;
// Can players take over when the referee is gone? Not for now (Kevin, 2026-12-30: "too confusing", "it may change later"). The referee can still hand
// the job to somebody, and has to before leaving a game that's going. With true, players get a button after 3 minutes, and the job passes on by itself.
export const TAKE_OVER = false;
// Every online room starts with two decks shuffled together (Kevin, 2026-12-29). The printed game keeps one for every 6 players.
export const START_DECKS = 2;
export const HAND = 6, PER_DECK = 6, MAX_PLAYERS = 18, MAX_DRIVES = 40;

// A card is a number. The second deck starts at 54, and the third, for 13 or more players, at 108.
export const face = id => DECK[id % DECK.length];
const isResult = id => face(id).part < 2;
// 1 Result (a wildcard counts), 2 Detail, 3 Number.
const kind = id => face(id).part || 1, KINDS = ['', 'Result', 'Detail', 'Number'];
const has = (cards, k) => cards.some(id => kind(id) === k), only = (p, id) => p.hand.filter(c => kind(c) === kind(id)).length < 2;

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
/* The referee is whoever created the room (Kevin, 2026-12-29). Only they start drives and enter results. If they leave, the player who has been
   there longest is next. They can hand it over, and if their phone drops off, anybody can take over. */
export const adminOf = room => active(room).find(p => p.id === room.admin) ?? (!TAKE_OVER && room.players.find(p => p.id === room.admin)) ?? active(room)[0];
const isHost = (room, p) => adminOf(room) === p;
const plays = (room, p) => !p.left && (room.refPlays !== false || !isHost(room, p)), playing = room => room.players.filter(p => plays(room, p));
const adminOnly = (room, p, what) => isHost(room, p) || no(`Only the referee can ${what}. That's ${adminOf(room).name}.`);
const say = (room, words) => { room.log.push(words); if (room.log.length > 30) room.log.shift(); };

export function newRoom(code, drives, decks = START_DECKS) {
  // Everybody gets cards as they join (Kevin, 2026-12-29), so the first drive is open right away. Rooms from before that start in 'lobby', until the deal.
  return { code, phase: 'pick', drive: 1, drives: cleanDrives(drives ?? 20), players: [], deck: shuffle(Array.from({ length: DECK.length * decks }, (_, i) => i)), decks, discard: [], quarter: 1, doubles: true, refPlays: REFEREE_PLAYS, history: [], log: [] };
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
  name = String(name ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim() || no('Type your name first.');
  if (active(room).some(p => p.name.toLowerCase() === name.toLowerCase())) no(`Somebody in this room is already called ${name}. Pick another name.`);
  if (playing(room).length >= MAX_PLAYERS) no(`This room is full. It holds ${MAX_PLAYERS} players.`);
  if (room.players.length >= 40) no('Too many people have joined this room. Start a new one.');
  if (room.phase === 'over') no('This game is over.');
  const p = { id, name, hand: [], play: null, left: false, drawn: null, tossed: [] };
  room.players.push(p);
  // One deck for every 6 players, like the rule book, but never fewer than the room started with.
  while (playing(room).length > PER_DECK * room.decks) {
    room.deck = shuffle([...room.deck, ...DECK.map((_, i) => i + DECK.length * room.decks)]);
    room.decks++;
    say(room, `More than ${PER_DECK * (room.decks - 1)} players, so another deck was shuffled in.`);
  }
  if (room.phase !== 'lobby' && plays(room, p)) draw(room, p);
  say(room, `${name} joined.`);
  return p;
}

// Face-up cards stay in the drive's record, and every card goes back so the others can draw it.
function giveBack(room, p) {
  if (room.phase === 'live' && p.play) (room.gone ??= {})[p.id] = record(p);
  room.discard.push(...p.hand); p.hand = []; p.play = null; p.picked = null; p.drawn = null; p.tossed = [];
}
function leave(room, p) {
  const next = isHost(room, p) && active(room).find(q => q !== p);
  if (next && !TAKE_OVER && room.phase !== 'over') no('Make somebody else the referee first, or end the game.');
  p.left = true; giveBack(room, p);
  say(room, `${p.name} left.`);
  if (next && TAKE_OVER) referee(room, next);
  else if (!active(room).length) room.admin = null; // nobody's left, so whoever comes in next runs it
}
/* A new referee. When the referee doesn't play, the new one gives their cards back and keeps their points, and a drive that's already going
   still counts for them. The old one gets six cards and plays, from the next drive if one is going. */
function referee(room, p) {
  const old = adminOf(room);
  room.admin = p.id;
  if (room.refPlays === false) {
    giveBack(room, p);
    if (old && old !== p && !old.left && room.phase !== 'lobby') draw(room, old);
  }
  say(room, `${p.name} is the referee now.`);
}

// Checks the cards for a parlay and makes it. It doesn't put anything down.
function parlayOf(room, p, { result, call, detail, number, dare }) {
  const cards = [result, detail, number].filter(id => id != null);
  if (new Set(cards).size !== cards.length || cards.some(id => !p.hand.includes(id))) no("Those cards aren't in your hand.");
  if (cards.length && (result == null || !isResult(result))) no('Start with a Result card.');
  if (detail != null && face(detail).part !== 2) no('The second card has to be a Detail card.');
  if (number != null && (detail == null || face(number).part !== 3)) no('A Number card goes on a Detail card.');
  if (dare === true && cards.length < 3) no('You need all three cards to go for it.');
  if (dare === true && dared(room, p, partOf(quarterNow(room)))) no(`You already went for it ${quarterNow(room) === 5 ? 'in overtime' : 'this quarter'}.`);
  let g = null;
  if (result != null) g = face(result).part === 1 ? face(result).v : Object.hasOwn(HOWS[0], call ?? '') ? call : no('Call your wildcard: Touchdown, Field Goal or Turn Over.');
  return { cards, g, joker: result != null && face(result).part === 0, how: detail != null ? face(detail).v : null, number: number != null ? face(number).v : null, dare: dare === true };
}

const actions = {
  drives(room, p, { drives }) {
    if (!isHost(room, p)) no('Only the referee can change that.');
    if (room.phase === 'over') no('This game is over.');
    drives = cleanDrives(drives);
    if (room.phase !== 'lobby' && drives < room.drive) no(`You're already on drive ${room.drive}.`);
    room.drives = drives;
  },
  deal(room, p) {
    if (!isHost(room, p)) no('Only the referee can deal.');
    if (room.phase !== 'lobby') return;
    if (!playing(room).length) no('There are no players yet. Tap INVITE to get people in.');
    for (const q of playing(room)) draw(room, q);
    room.doubles = true;
    room.phase = 'pick';
    say(room, 'The cards are dealt.');
  },

  // Lay down 0 to 3 cards, face up: everybody sees them right away (Kevin, 2026-12-28).
  lay(room, p, { drive, ...cards }) {
    picking(room, drive);
    if (p.play) no('Your cards are already down.');
    if (p.drawn != null) no('Discard a card first.');
    p.play = parlayOf(room, p, cards); p.picked = null;
  },
  // The cards a player has picked but not locked in. Only they can see it, and it's played as it is when the drive starts (Kevin, 2026-12-30).
  pick(room, p, { drive, result, call, detail, number }) {
    picking(room, drive);
    if (p.play) no('Your cards are already down.');
    parlayOf(room, p, { result, call, detail, number });
    p.picked = result == null ? null : { result, call: call ?? null, detail: detail ?? null, number: number ?? null };
  },
  takeBack(room, p, { drive }) {
    picking(room, drive);
    // Only somebody taking a time out can still change their mind (Kevin, 2026-12-29).
    if (p.play?.cards.length) no("Your cards are down, so you can't change them.");
    p.play = null;
  },

  // Missing a Result, Detail or Number card: draw one, discard one, until there is one (Kevin, 2026-12-29). All of it is face up. Nobody discards
  // their last card of a kind, so the first one drawn is the one they keep. Looking for a Detail or Number card is optional.
  draw(room, p, { drive, away = [] }) {
    picking(room, drive);
    const need = needFor(room, p);
    if (need === 'toss') no('Discard a card first.');
    if (need === 'none') no('There are no Result cards left to draw. Call a time out.');
    if (!missing(room, p).length) no(p.play ? 'Your cards are already down.' : [1, 2, 3].every(k => has(p.hand, k)) ? 'You have all three kinds of cards already.' : 'There are none of those left to draw.');
    const first = drawing(room, p);
    if (first && !away.includes(first.id)) no(`${first.name} is drawing. You're next.`);
    draw(room, p, p.hand.length + 1);
    p.drawn = p.hand.at(-1);
  },
  toss(room, p, { drive, card }) {
    picking(room, drive);
    if (p.drawn == null) no('Draw a card first.');
    if (!p.hand.includes(card)) no("That card isn't in your hand.");
    if (only(p, card)) no(`That's your only ${KINDS[kind(card)]} card. Discard another card.`);
    toss(room, p, card);
  },

  // The referee says which quarter it is. It counts for the drive that's about to start.
  quarter(room, p, { drive, quarter }) {
    adminOnly(room, p, 'set the time');
    picking(room, drive);
    quarter = cleanQuarter(quarter);
    if (quarter === quarterNow(room)) return;
    for (const q of active(room)) if (q.play?.dare && dared(room, q, partOf(quarter))) no(`${q.name} already went for it in that quarter.`);
    room.quarter = quarter;
    say(room, `${p.name} set the game to ${['the first quarter', 'the second quarter', 'the third quarter', 'the fourth quarter', 'overtime'][quarter - 1]}.${doublesOn(room) && quarter > 3 ? ' Points count double!' : ''}`);
  },

  // The referee starts the drive, and that locks everybody's cards. Cards somebody picked but didn't lock in are played, never as a Go for it!. Nothing picked is a time out.
  kickoff(room, p, { drive }) { adminOnly(room, p, 'start the drive'); picking(room, drive);
    if (!playing(room).length) no('There are no players yet. Tap INVITE to get people in.');
    start(room); },

  // How the drive ended. The referee enters it, and can fix any drive later.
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
    if (quarter != null && cleanQuarter(quarter) !== partOf(old.quarter)) {
      for (const q of room.players) if (old.plays[q.id]?.dare && (dared(room, q, partOf(quarter), old) || (q.play?.dare && partOf(quarterNow(room)) === partOf(quarter)))) no(`${q.name} already went for it in that quarter.`);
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
    if (!isHost(room, p)) no('Only the referee can end the game.');
    if (room.phase === 'lobby') no("The game hasn't started.");
    room.phase = 'over';
    say(room, `${p.name} ended the game.`);
  },
  handOver(room, p, { who }) {
    adminOnly(room, p, 'do that');
    const q = find(room, who);
    if (q !== p) referee(room, q);
  },
  // The away list comes from api.js, never from a phone.
  takeOver(room, p, { away = [] }) {
    if (isHost(room, p)) return;
    if (!TAKE_OVER) no(`Only ${adminOf(room).name} can run this game.`);
    if (!away.includes(adminOf(room).id)) no(`${adminOf(room).name} is still here.`);
    referee(room, p);
  },
  leave(room, p) { leave(room, p); },
  remove(room, p, { who }) {
    if (!isHost(room, p)) no('Only the referee can do that.');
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

// Four quarters, and 5 is overtime. "Go for it!" is once in each, so five at most for each player (Kevin, 2026-12-29).
// Rooms from before that can have no quarter, which counts as the first.
const partOf = quarter => quarter ?? 1, quarterNow = room => partOf(room.quarter);
// The fourth quarter and overtime count double in every game. Games dealt while that was optional keep what they started with.
const doublesOn = room => room.phase === 'lobby' || room.doubles !== false;
const cleanQuarter = n => [1, 2, 3, 4, 5].includes(n) ? n : no('Pick a quarter.');
// Has this player gone for it in this quarter, in a drive that's over?
const dared = (room, p, part, except) => room.history.some(d => d !== except && partOf(d.quarter) === part && d.plays[p.id]?.dare);

/* What a player has to do before building a parlay: toss (just drew, so discard one), draw (no Result card), none (no Result card, and
   none left in the deck or the discards, so all they can do is take a time out), or null (nothing). Kevin is still thinking about "none". */
function needFor(room, p) {
  if (room.phase !== 'pick' || p.play) return null;
  if (p.drawn != null) return 'toss';
  if (p.hand.some(isResult)) return null;
  return [...room.deck, ...room.discard].some(isResult) ? 'draw' : 'none';
}

// The kinds of cards a player has none of and can still draw.
function missing(room, p) {
  if (room.phase !== 'pick' || p.play || needFor(room, p) === 'none') return [];
  const left = [...room.deck, ...room.discard];
  return [1, 2, 3].filter(k => !has(p.hand, k) && has(left, k));
}

// One player finishes looking for a Result card before the next one starts (rule book). This is whoever is in the middle of it.
// Looking for the other kinds is optional, so that holds the others up only until the discard.
const drawing = (room, p) => playing(room).find(q => q !== p && !q.play && (q.drawn != null || (q.tossed?.length && !q.hand.some(isResult))));
function start(room) {
  for (const p of playing(room)) {
    // Caught halfway through a draw: the new card goes, unless it's the kind they were after.
    if (p.drawn != null) toss(room, p, only(p, p.drawn) ? p.hand.find(c => !only(p, c) && !Object.values(p.picked ?? {}).includes(c)) ?? p.hand.find(c => !only(p, c)) : p.drawn);
    if (p.play) continue;
    try { p.play = parlayOf(room, p, p.picked ?? {}); } catch { p.play = parlayOf(room, p, {}); }
    p.picked = null;
  }
  room.phase = 'live';
}

// Between drives: played cards go to the discards, then everyone gets back to 6.
function huddle(room) {
  for (const p of active(room)) {
    const down = laid(p);
    p.hand = p.hand.filter(c => !down.includes(c));
    room.discard.push(...down);
    p.play = null; p.picked = null; p.tossed = [];
  }
  for (const p of playing(room)) draw(room, p);
}

export function score(play, end) {
  if (!play || play.g !== end.g) return 0;
  if (play.how == null || HOWS[play.how][end.g] !== end.how) return POINTS[0];
  if (play.number == null || (play.number !== 'any' && play.number !== (end.digit % 2 ? 'odd' : 'even'))) return POINTS[0] + POINTS[1];
  return POINTS[0] + POINTS[1] + POINTS[2];
}
/* What a drive is worth to a player (Kevin, 2026-12-29). "Go for it!" is double or nothing: with all three cards down, a perfect parlay is 12 and anything else is 0.
   Drives that start in the fourth quarter or overtime count double, on top of that. */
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
  if (['lay', 'takeBack', 'draw', 'toss'].includes(action) && !plays(room, p)) no("The referee doesn't play.");
  actions[action](room, p, body);
}

export function view(room, pid) {
  const me = find(room, pid), sum = totals(room);
  const show = id => ({ id, ...face(id) });
  return {
    code: room.code, phase: room.phase, drive: room.drive, drives: room.drives, deck: room.deck.length, discard: room.discard.length, decks: room.decks, quarter: quarterNow(room), doubles: doublesOn(room), takeOver: TAKE_OVER,
    me: { id: me.id, host: isHost(room, me), plays: plays(room, me), hand: me.hand.map(show), play: me.play, picked: me.picked ?? null, need: plays(room, me) ? needFor(room, me) : null, drawn: me.drawn, missing: plays(room, me) ? missing(room, me) : [], wait: room.phase === 'pick' ? drawing(room, me)?.id ?? null : null, canDare: !dared(room, me, partOf(quarterNow(room))) },
    players: room.players.filter(p => !p.left || room.history.some(d => d.plays[p.id])).map(p => ({ id: p.id, name: p.name, left: p.left, host: isHost(room, p), plays: plays(room, p), ...sum[p.id], ready: !!p.play, play: p.play ? record(p) : null,
      hand: p.hand.filter(id => !laid(p).includes(id)).map(show), drawn: p.drawn, tossed: (p.tossed ?? []).map(face) })),
    history: room.history.map(d => ({ ...d, quarter: partOf(d.quarter), points: Object.fromEntries(Object.entries(d.plays).map(([id, play]) => [id, worth(play, d, doublesOn(room))])) })),
    log: room.log.slice(-6),
  };
}
