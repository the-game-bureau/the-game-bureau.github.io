// node --test parlay-cards/app/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, below, DECK, face, HOWS, join, newRoom, Nope, score, totals, view } from '../server/game.js';
import { handle } from '../server/api.js';
import { memory } from './local.mjs';

const start = (n, drives = 20) => { const r = newRoom('BCDF', drives, 1); r.refPlays = true; for (let i = 0; i < n; i++) join(r, 'p' + i, 'P' + i); act(r, 'p0', 'deal', {}); return r; };
const all = r => [...r.deck, ...r.discard, ...r.players.flatMap(p => p.hand)].sort((a, b) => a - b);
const whole = r => assert.deepEqual(all(r), Array.from({ length: 54 * r.decks }, (_, i) => i));
const id = (part, v, skip = 0) => DECK.map((c, i) => [c, i]).filter(([c]) => c.part === part && c.v === v)[skip][1];
// Give players exact hands, and put everything else in the deck.
const rig = (r, hands) => { hands.forEach((h, i) => { r.players[i].hand = [...h]; }); const used = hands.flat(); r.deck = DECK.map((_, i) => i).filter(i => !used.includes(i)); r.discard = []; };
// Swap a Touchdown card into somebody's hand.
const rigOne = (r, pid) => { const p = r.players.find(q => q.id === pid), T = id(1, 'td'), at = r.players.find(q => q.hand.includes(T)); if (at) { const i = at.hand.indexOf(T); [at.hand[i], p.hand[0]] = [p.hand[0], at.hand[i]]; } else { const i = r.deck.indexOf(T); [r.deck[i], p.hand[0]] = [p.hand[0], r.deck[i]]; } };
const nope = (f, words) => assert.throws(f, e => e instanceof Nope && (!words || words.test(e.message)));

test('same deck, details and points as the printed cards', () => {
  globalThis.window = globalThis;
  for (const file of ['letters.js', 'cards.js']) (0, eval)(readFileSync(new URL('../../' + file, import.meta.url), 'utf8'));
  const P = window.ParlayCards;
  assert.deepEqual(JSON.parse(JSON.stringify(DECK)), JSON.parse(JSON.stringify(P.deck)));
  assert.deepEqual(HOWS, P.HOWS);
  assert.deepEqual([P.RESULT, P.DETAIL, P.NUMBER], [1, 2, 3]);
});

test('scoring', () => {
  const end = { g: 'td', how: 'RUN', digit: 1 };
  for (const [play, n] of [[{ g: 'fg', how: 1, number: 'odd' }, 0], [{ g: 'td', how: 1, number: 'any' }, 1], [{ g: 'td', how: 0, number: 'even' }, 3], [{ g: 'td', how: 0, number: 'odd' }, 6], [{ g: 'td', how: 0, number: 'any' }, 6], [{ g: 'td', how: null, number: null }, 1], [{ g: null, how: null, number: null }, 0], [undefined, 0]]) assert.equal(score(play, end), n);
  assert.equal(score({ g: 'td', how: 0, number: 'even' }, { ...end, digit: 0 }), 6);
});

test('what can be laid down', () => {
  const r = start(2), T = id(1, 'td'), J = id(0), D = id(2, 0), N = id(3, 'odd'), T2 = id(1, 'td', 1);
  rig(r, [[T, J, D, N, T2, id(2, 1)], [id(1, 'fg'), id(1, 'fg', 1), id(1, 'fg', 2), id(3, 'even'), id(3, 'even', 1), id(3, 'even', 2)]]);
  const lay = b => act(r, 'p0', 'lay', { drive: 1, ...b });
  nope(() => lay({ detail: D })); nope(() => lay({ result: T, number: N })); nope(() => lay({ result: D })); nope(() => lay({ result: T, detail: N }));
  nope(() => lay({ result: id(1, 'fg') }), /hand/); nope(() => lay({ result: J }), /wildcard/); nope(() => lay({ result: J, call: 'toString' })); nope(() => lay({ drive: 2, result: T }));
  lay({ result: J, call: 'to', detail: D, number: N });
  assert.deepEqual(view(r, 'p1').players[0].play, { g: 'to', joker: true, how: 0, number: 'odd', dare: false }, 'face up right away');
  assert.deepEqual(view(r, 'p1').players[0].hand.map(c => c.id), [T, T2, id(2, 1)], 'and so is the rest of the hand');
  nope(() => act(r, 'p0', 'takeBack', { drive: 1 }), /can't change/);
  r.players[0].play = null; lay({ result: T2 }); nope(() => act(r, 'p0', 'takeBack', { drive: 1 }), /can't change/);
  r.players[0].play = null; lay({}); act(r, 'p0', 'takeBack', { drive: 1 });
  assert.equal(view(r, 'p1').players[0].play, null); lay({ result: T });
  act(r, 'p1', 'lay', { drive: 1 });
  assert.equal(r.phase, 'pick', 'only the admin starts the drive'); act(r, 'p0', 'kickoff', { drive: 1 });
  assert.equal(r.phase, 'live');
  assert.equal(view(r, 'p1').players[0].play.g, 'td');
  nope(() => lay({}), /late/);
});

test('no Result card: draw one, discard one, until there is one', () => {
  const r = start(2), none = [0, 1, 2, 3, 4, 5].map(k => id(2, 0, k));
  rig(r, [none, [0, 1, 2, 3, 4].map(k => id(1, 'fg', k)).slice(1).concat(id(2, 1), id(3, 'any'))]);
  const T = id(1, 'td'), E = id(3, 'even'); r.deck = [...r.deck.filter(x => x !== T && x !== E), T, E]; // E is on top, then T
  const go = (what, b = {}) => act(r, 'p0', what, { drive: 1, ...b }), need = () => view(r, 'p0').me.need;
  nope(() => act(r, 'p1', 'draw', { drive: 1 }), /already/); nope(() => go('toss', { card: none[0] }), /Draw/);
  assert.equal(need(), 'draw'); go('draw'); assert.equal(need(), 'toss');
  nope(() => go('draw'), /Discard/); nope(() => go('lay'), /Discard/); nope(() => go('toss', { card: T }), /hand/);
  nope(() => go('toss', { card: E }), /only Number/); go('toss', { card: none[1] }); assert.equal(need(), 'draw'); go('draw');
  nope(() => go('toss', { card: T }), /only Result/); go('toss', { card: none[0] });
  const seen = view(r, 'p1').players[0]; assert.deepEqual(seen.tossed, [face(none[1]), face(none[0])], 'discards are face up'); assert.ok(seen.hand.some(c => c.id === T));
  assert.equal(need(), null); assert.equal(r.players[0].hand.length, 6); whole(r); go('lay', { result: T });
});
test('no Detail or Number card: drawing for one is optional, and the last card of a kind stays', () => {
  const r = start(2), td = [0, 1, 2, 3, 4].map(k => id(1, 'td', k)), D = id(2, 0), D2 = id(2, 1), E = id(3, 'even');
  rig(r, [[...td, D], [0, 1, 2, 3].map(k => id(1, 'fg', k)).concat(id(2, 0, 1), id(3, 'any'))]);
  r.deck = [...r.deck.filter(x => x !== D2 && x !== E), E, D2]; // D2 is on top, then E
  const go = (what, b = {}) => act(r, 'p0', what, { drive: 1, ...b }), me = () => view(r, 'p0').me;
  assert.equal(me().need, null); assert.deepEqual(me().missing, [3]); assert.deepEqual(view(r, 'p1').me.missing, []);
  go('draw'); nope(() => go('lay', { result: td[0] }), /Discard/); go('toss', { card: D2 }); assert.deepEqual(me().missing, [3]);
  assert.equal(view(r, 'p1').me.wait, null, 'nobody waits for somebody who may have stopped');
  go('draw'); nope(() => go('toss', { card: E }), /only Number/); nope(() => go('toss', { card: D }), /only Detail/); go('toss', { card: td[4] });
  assert.deepEqual(me().missing, []); nope(() => go('draw'), /all three/); whole(r);
  go('lay', { result: td[0], detail: D, number: E }); nope(() => go('draw'), /already down/); assert.deepEqual(me().missing, []);
  // No Number card left anywhere: no drawing for one.
  const q = start(1); rig(q, [[...td, D]]); q.deck = q.deck.filter(x => face(x).part !== 3); assert.deepEqual(view(q, 'p0').me.missing, []); nope(() => act(q, 'p0', 'draw', { drive: 1 }), /none of those/);
});
test('the deck runs out: shuffle the discards, and sit out if no Result card is left', () => {
  const r = start(1), hand = [0, 1, 2, 3, 4, 5].map(k => id(2, 0, k)); rig(r, [hand]);
  r.discard = r.deck; r.deck = [];
  act(r, 'p0', 'draw', { drive: 1 }); assert.equal(r.players[0].hand.length, 7); whole(r);
  rig(r, [hand]); r.players[0].drawn = null; r.deck = r.deck.filter(x => face(x).part > 1);
  assert.equal(view(r, 'p0').me.need, 'none'); nope(() => act(r, 'p0', 'draw', { drive: 1 }), /no Result/);
  act(r, 'p0', 'lay', { drive: 1 }); act(r, 'p0', 'kickoff', { drive: 1 }); assert.equal(r.phase, 'live');
});
test('kickoff in the middle of a draw', () => {
  for (const top of [id(1, 'td'), id(3, 'even'), id(2, 1)]) {
    const r = start(2), none = [0, 1, 2, 3, 4, 5].map(k => id(2, 0, k)); rig(r, [none, [0, 1, 2, 3, 4].map(k => id(1, 'fg', k)).concat(id(3, 'any'))]);
    r.deck = [...r.deck.filter(x => x !== top), top];
    act(r, 'p0', 'draw', { drive: 1 }); act(r, 'p0', 'kickoff', { drive: 1 });
    assert.equal(r.players[0].hand.length, 6); assert.equal(r.players[0].hand.includes(top), top !== id(2, 1)); whole(r);
  }
});

test('fixing a drive changes the scores, and double entries are safe', () => {
  const r = start(2, 2), T = id(1, 'td'), D = id(2, 0);
  rig(r, [[T, D, ...[1, 2, 3, 4].map(k => id(2, 0, k))], [0, 1, 2, 3, 4].map(k => id(1, 'fg', k)).concat(id(3, 'any'))]);
  act(r, 'p0', 'lay', { drive: 1, result: T, detail: D }); act(r, 'p0', 'kickoff', { drive: 1 });
  const td = { drive: 1, g: 'td', how: 'PASS', digit: 8 };
  act(r, 'p0', 'end', td); act(r, 'p0', 'end', td);
  assert.equal(r.drive, 2); assert.equal(totals(r).p0.points, 1);
  nope(() => act(r, 'p0', 'end', { ...td, how: 'RUN' }), /already/);
  act(r, 'p0', 'fix', { ...td, how: 'RUN' }); assert.equal(totals(r).p0.points, 3);
  nope(() => act(r, 'p0', 'fix', { ...td, how: 'PUNT' })); nope(() => act(r, 'p0', 'fix', { ...td, digit: 10 }));
});

test('"Go for it!" is 12 or 0, once a quarter, and the fourth quarter and overtime double', () => {
  const r = start(2, 12), T = id(1, 'td'), D = id(2, 0), O = id(3, 'odd'), sure = [T, D, O, id(2, 0, 1), id(2, 0, 2), id(2, 0, 3)], other = [0, 1, 2, 3, 4].map(k => id(1, 'fg', k)).concat(id(3, 'any'));
  const lay = b => { rig(r, [sure, other]); act(r, 'p0', 'lay', { drive: r.drive, result: T, detail: D, number: O, ...b }); };
  const end = digit => { act(r, 'p0', 'kickoff', { drive: r.drive }); act(r, 'p0', 'end', { drive: r.drive, g: 'td', how: 'RUN', digit }); return view(r, 'p0').history.at(-1).points.p0; };
  const quarter = n => act(r, 'p0', 'quarter', { drive: r.drive, quarter: n });
  nope(() => lay({ dare: true, number: null }), /all three/); nope(() => lay({ dare: true, detail: null, number: null }), /all three/);
  lay({ dare: true }); assert.equal(end(1), 12); assert.equal(view(r, 'p0').me.canDare, false); assert.equal(view(r, 'p1').me.canDare, true);
  nope(() => lay({ dare: true }), /already/); nope(() => quarter(6)); nope(() => quarter('3')); lay({}); assert.equal(end(1), 6);
  quarter(2); lay({ dare: true }); nope(() => quarter(1), /already/); assert.equal(end(2), 0, 'one wrong card is 0, not 3');
  quarter(3); lay({ dare: true }); assert.equal(end(1), 12);
  quarter(4); lay({ dare: true }); assert.equal(end(1), 24); nope(() => lay({ dare: true }), /already/); lay({}); assert.equal(end(1), 12); lay({}); assert.equal(end(2), 6);
  assert.deepEqual(totals(r).p0, { points: 72, perfect: 5 });
  const fix = b => act(r, 'p0', 'fix', { drive: 3, g: 'td', how: 'RUN', digit: 1, ...b });
  nope(() => fix({ quarter: 1 }), /already/); assert.equal(totals(r).p0.points, 72, 'a refused fix changes nothing');
  fix({}); assert.equal(view(r, 'p0').history[2].points.p0, 12); assert.equal(view(r, 'p0').history[2].quarter, 2);
  r.doubles = false; assert.equal(view(r, 'p0').history[4].points.p0, 12, 'a game dealt with doubles off keeps its scoring');
  r.doubles = true; quarter(5); lay({ dare: true }); assert.equal(end(1), 24, 'overtime has its own'); nope(() => lay({ dare: true }), /overtime/);
});
test('one deck of 54 for every 6 players', () => {
  for (const [n, decks] of [[1, 1], [6, 1], [7, 2], [12, 2], [13, 3], [18, 3]]) { const r = start(n), v = view(r, 'p0'); assert.equal(v.decks, decks); assert.equal(v.deck, 54 * decks - 6 * n); whole(r); }
  nope(() => join(start(18), 'x', 'X'), /full/);
});
test('one player at a time looks for a Result card', () => {
  const r = start(2), none = k => [0, 1, 2, 3, 4, 5].map(i => id(2, k, i)), E = id(3, 'even'), b = { drive: 1 }; rig(r, [none(0), none(1)]); r.deck = [...r.deck.filter(x => x !== E), E];
  act(r, 'p0', 'draw', b); nope(() => act(r, 'p1', 'draw', b), /P0 is drawing/); act(r, 'p0', 'toss', { ...b, card: r.players[0].hand.find(x => face(x).part === 2) }); assert.equal(view(r, 'p1').me.wait, 'p0');
  nope(() => act(r, 'p1', 'draw', b), /next/); act(r, 'p1', 'draw', { ...b, away: ['p0'] }); r.deck.push(r.players[1].hand.pop()); r.players[1].drawn = null;
  act(r, 'p0', 'lay', b); assert.equal(view(r, 'p1').me.wait, null); act(r, 'p1', 'draw', b);
});
test('the referee runs the game', () => {
  const r = start(3), end = { drive: 1, g: 'td', how: 'RUN', digit: 1 }, b = { drive: 1 };
  for (const p of ['p0', 'p1', 'p2']) act(r, p, 'lay', b);
  assert.equal(r.phase, 'pick'); nope(() => act(r, 'p1', 'kickoff', b), /referee.*P0/); nope(() => act(r, 'p1', 'quarter', { drive: 1, quarter: 2 }), /referee/);
  act(r, 'p0', 'kickoff', b); nope(() => act(r, 'p1', 'takeBack', b), /late/); nope(() => act(r, 'p1', 'end', end), /referee/); act(r, 'p0', 'end', end);
  nope(() => act(r, 'p1', 'fix', end), /referee/); nope(() => act(r, 'p1', 'handOver', { who: 'p1' }), /referee/); nope(() => act(r, 'p1', 'takeOver', { away: ['p0'] }), /Only P0/);
  act(r, 'p0', 'handOver', { who: 'p2' }); assert.equal(view(r, 'p2').me.host, true); assert.equal(view(r, 'p0').me.host, false); nope(() => act(r, 'p0', 'fix', end), /referee/);
  nope(() => act(r, 'p2', 'leave', {}), /somebody else the referee/); act(r, 'p2', 'handOver', { who: 'p0' }); act(r, 'p1', 'leave', {}); assert.equal(view(r, 'p0').me.host, true);
  act(r, 'p0', 'finish', {}); nope(() => act(r, 'p2', 'more', {}), /referee/); act(r, 'p0', 'more', {}); assert.equal(r.phase, 'pick');
  act(r, 'p0', 'finish', {}); act(r, 'p0', 'leave', {}); assert.equal(view(r, 'p2').me.host, false, 'the job never passes to a player by itself');
  const solo = newRoom('BCDG', 20); join(solo, 'a', 'A'); act(solo, 'a', 'leave', {}); join(solo, 'b', 'B'); assert.equal(view(solo, 'b').me.host, true);
});
test('cards that are picked but not locked in are played when the drive starts', () => {
  const r = start(4), b = { drive: 1 }, who = id => r.players.find(p => p.id === id), of = (p, k) => p.hand.find(c => (face(c).part || 1) === k);
  for (const id of ['p1', 'p2']) { const i = r.deck.findIndex(c => face(c).part === 1), p = who(id); [r.deck[i], p.hand[0]] = [p.hand[0], r.deck[i]]; }
  const c = who('p1').hand.find(c => face(c).part === 1); act(r, 'p1', 'pick', { ...b, result: c });
  assert.equal(view(r, 'p1').me.picked.result, c); assert.ok(!JSON.stringify(view(r, 'p2')).includes('"picked":{'), 'nobody else sees it'); assert.equal(who('p1').play, null);
  assert.equal(view(r, 'p2').players.find(p => p.id === 'p1').ready, false);
  const d = who('p2').hand.find(c => face(c).part === 1); act(r, 'p2', 'pick', { ...b, result: d }); act(r, 'p2', 'pick', b); // changed their mind
  nope(() => act(r, 'p3', 'pick', { ...b, result: c })); nope(() => act(r, 'p3', 'pick', { ...b, detail: of(who('p3'), 2) ?? 0 }));
  act(r, 'p0', 'kickoff', b);
  assert.deepEqual([who('p1').play.cards, who('p1').play.dare, who('p2').play.cards, who('p3').play.cards], [[c], false, [], []]);
  nope(() => act(r, 'p1', 'pick', b), /late/);
});
test('a referee who only runs the game', () => {
  const r = newRoom('BCDF', 20); join(r, 'ref', 'Ref'); assert.equal(r.decks, 2, 'two decks from the start'); nope(() => act(r, 'ref', 'kickoff', { drive: 1 }), /no players/);
  for (let i = 0; i < 18; i++) join(r, 'p' + i, 'P' + i);
  assert.equal(r.decks, 3, 'the referee is not counted'); nope(() => join(r, 'x', 'X'), /full/);
  whole(r); // six cards each as they joined, with no deal
  const who = id => r.players.find(p => p.id === id);
  assert.equal(who('ref').hand.length, 0); assert.equal(who('p17').hand.length, 6);
  assert.deepEqual([view(r, 'ref').me.plays, view(r, 'ref').me.need, view(r, 'p0').players[0].plays], [false, null, false]);
  for (const a of ['lay', 'draw', 'takeBack', 'toss']) nope(() => act(r, 'ref', a, { drive: 1 }), /doesn't play/);
  act(r, 'ref', 'drives', { drives: 3 }); nope(() => act(r, 'ref', 'drives', { drives: 0 }));
  rigOne(r, 'p0'); act(r, 'p0', 'lay', { drive: 1, result: who('p0').hand[0] });
  act(r, 'ref', 'kickoff', { drive: 1 }); assert.equal(who('ref').play, null);
  // Handing over in the middle of a drive: the new referee's cards still count for it, then they stop playing.
  act(r, 'ref', 'handOver', { who: 'p0' }); whole(r);
  assert.deepEqual([who('p0').hand.length, who('ref').hand.length, who('ref').play], [0, 6, null]);
  nope(() => act(r, 'ref', 'end', { drive: 1, g: 'td', how: 'RUN', digit: 1 }), /Only the referee/);
  act(r, 'p0', 'end', { drive: 1, g: 'td', how: 'RUN', digit: 1 }); whole(r);
  assert.equal(totals(r).p0.points, 1); assert.equal(r.history[0].plays.ref, undefined); assert.equal(who('p0').hand.length, 0);
  nope(() => act(r, 'p0', 'drives', { drives: 1 }), /already on drive 2/);
  nope(() => act(r, 'p0', 'leave'), /somebody else the referee/); act(r, 'p0', 'handOver', { who: 'ref' }); act(r, 'p0', 'leave'); whole(r); assert.equal(view(r, 'ref').me.host, true); assert.equal(who('ref').hand.length, 0);
  nope(() => act(r, 'p1', 'takeOver', { away: ['ref'] }), /Only Ref/); act(r, 'ref', 'handOver', { who: 'p1' }); whole(r); assert.deepEqual([who('p1').hand.length, who('ref').hand.length], [0, 6]);
  act(r, 'p1', 'handOver', { who: 'p1' }); assert.equal(who('p1').hand.length, 0);
});

test('a room from before quarters still works', () => {
  const r = start(1); delete r.quarter; act(r, 'p0', 'kickoff', { drive: 1 }); act(r, 'p0', 'end', { drive: 1, g: 'td', how: 'RUN', digit: 1 });
  delete r.history[0].quarter; assert.equal(view(r, 'p0').quarter, 1); assert.equal(view(r, 'p0').history[0].quarter, 1);
});
test('coming late and leaving early', () => {
  const r = start(2), T = id(1, 'td'); rig(r, [[T, ...[0, 1, 2, 3, 4].map(k => id(2, 0, k))], [0, 1, 2, 3, 4].map(k => id(1, 'fg', k)).concat(id(3, 'any'))]);
  act(r, 'p0', 'lay', { drive: 1, result: T }); act(r, 'p0', 'kickoff', { drive: 1 }); act(r, 'p0', 'end', { drive: 1, g: 'td', how: 'RUN', digit: 1 });
  join(r, 'late', 'Late'); assert.equal(r.players[2].hand.length, 6); assert.equal(totals(r).late.points, 0);
  const gone = [...r.players[1].hand]; act(r, 'p1', 'leave', {});
  assert.ok(gone.every(c => r.discard.includes(c))); assert.equal(r.players[1].hand.length, 0); whole(r);
});

test('1000 random games never lose, copy or leak a card', () => {
  for (let game = 0; game < 1000; game++) {
    const n = 1 + below(18), r = start(n, 6); let extra = n;
    for (let step = 0; step < 400 && r.phase !== 'over'; step++) {
      const on = r.players.filter(p => !p.left); if (!on.length) break;
      const p = on[below(on.length)], b = { drive: r.drive };
      try {
        const roll = below(40), f = view(r, p.id).me.need;
        if (roll === 0) act(r, p.id, 'leave', b);
        else if (roll === 1) join(r, 'p' + extra, 'P' + extra++);
        else if (r.phase === 'live') { const g = ['td', 'fg', 'to'][below(3)]; act(r, p.id, 'end', { ...b, g, how: HOWS[below(2)][g], digit: below(10) }); }
        else if (roll === 2) act(r, p.id, 'kickoff', b);
        else if (f === 'draw') act(r, p.id, 'draw', b);
        else if (f === 'toss') act(r, p.id, 'toss', { ...b, card: p.hand.find(x => p.hand.filter(y => (face(y).part || 1) === (face(x).part || 1)).length > 1) });
        else if (view(r, p.id).me.missing.length && roll % 2) act(r, p.id, 'draw', b);
        else { const c = k => p.hand.find(x => k(face(x).part)), x = c(q => q < 2); act(r, p.id, 'lay', x == null ? b : { ...b, result: x, call: 'td', detail: c(q => q === 2) }); }
      } catch (e) { if (!(e instanceof Nope)) throw e; }
      whole(r);
      for (const q of r.players.filter(q => !q.left)) assert.equal(q.hand.length, q.drawn == null ? 6 : 7);
    }
  }
});

test('the server: keys, open hands, a secret deck and everybody tapping at once', async () => {
  const store = memory(), ask = b => handle(b, store);
  const a = (await ask({ do: 'create', name: 'Ann' })).body, code = a.view.code;
  const js = await Promise.all(['Bob', 'Cal', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal'].map(name => ask({ do: 'join', code: code.toLowerCase(), name })));
  assert.ok(js.every(j => j.status === 200));
  assert.equal((await ask({ do: 'join', code, name: 'ann' })).status, 400);
  assert.deepEqual((await ask({ do: 'names', code })).body.names.sort(), ['Ann', 'Bob', 'Cal', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal']); // the page asks, so it never suggests a taken name
  assert.equal((await ask({ do: 'look', code, key: 'x' })).status, 403);
  assert.equal((await ask({ do: 'look', code: 'ZZZZ', key: a.key })).status, 404);
  const keys = [a.key, ...js.map(j => j.body.key)];
  const views = await Promise.all(keys.map(key => ask({ do: 'look', code, key })));
  const seen = views.flatMap(v => v.body.view.me.hand.map(c => c.id));
  assert.equal(new Set(seen).size, 42, 'the referee has no cards');
  assert.equal(views[0].body.view.decks, 2, '7 or more players use two decks');
  for (const v of views) { const text = JSON.stringify(v.body); assert.ok(!text.includes('keys')); assert.ok(v.body.view.players.every(p => p.hand.length === (p.plays ? 6 : 0))); assert.equal(typeof v.body.view.deck, 'number'); assert.equal(typeof v.body.view.discard, 'number'); }
  const laid = await Promise.all(keys.slice(1).map(key => ask({ do: 'lay', drive: 1, code, key })));
  assert.ok(laid.every(l => l.status === 200));
  assert.equal((await ask({ do: 'kickoff', drive: 1, code, key: a.key })).body.view.phase, 'live');
  assert.equal((await ask({ do: 'takeOver', code, key: js[0].body.key, away: [a.view.me.id] })).status, 400, "a phone can't claim the admin is away");
  const v = (await ask({ do: 'look', code, key: a.key })).body.version;
  assert.equal((await ask({ do: 'look', code, key: a.key, version: v })).body.view, undefined);
});
