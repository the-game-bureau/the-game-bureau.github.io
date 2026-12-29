// Runs the parlaycards.net Worker against a stand-in for the site. No network.
//   node parlay-cards/domain/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default;

let asked, reply;
globalThis.fetch = async (url, init) => { asked = { url: String(url), ...init }; return reply(); };
const go = (url, init) => { asked = null; return worker.fetch(new Request(url, init)); };
const moved = async (from, to) => { const r = await go(from); assert.equal(r.status, 302, from); assert.equal(r.headers.get('location'), to, from); assert.equal(asked, null); };

// one address for everything
await moved('http://parlaycards.net/', 'https://parlaycards.net/');
await moved('https://www.parlaycards.net/rule-book?a=1', 'https://parlaycards.net/rule-book?a=1');
await moved('https://parlaycards.net/parlay-cards', 'https://parlaycards.net/');
await moved('https://parlaycards.net/parlay-cards/score-card.pdf', 'https://parlaycards.net/score-card.pdf');
await moved('https://parlaycards.net//evil.example/', 'https://parlaycards.net/evil.example/');
await moved('https://parlaycards.net/parlay-cards//evil.example/', 'https://parlaycards.net/evil.example/');

// the online game has its own address
await moved('http://app.parlaycards.net/?room=ABCD', 'https://app.parlaycards.net/?room=ABCD');
await moved('https://app.parlaycards.net/app/?room=ABCD', 'https://app.parlaycards.net/?room=ABCD');
await moved('https://parlaycards.net/app?room=ABCD', 'https://app.parlaycards.net/?room=ABCD');
await moved('https://parlaycards.net/parlay-cards/app/', 'https://app.parlaycards.net/');
await moved('https://app.parlaycards.net/rule-book/', 'https://parlaycards.net/rule-book/');
await moved('https://app.parlaycards.net//evil.example/', 'https://parlaycards.net/evil.example/');
reply = () => new Response('hi');
for (const [from, to] of [['/?room=ABCD', '/app/?room=ABCD'], ['/cards.css?v=1', '/cards.css?v=1'], ['/app/room.js?v=1', '/app/room.js?v=1'], ['/images/logo-overlap.svg', '/images/logo-overlap.svg']]) {
  assert.equal((await go('https://app.parlaycards.net' + from)).status, 200);
  assert.equal(asked.url, 'https://thegamebureau.com/parlay-cards' + to);
}

// files come from the folder on thegamebureau.com, without the visitor's cookies
reply = () => new Response('hi', { headers: { 'content-type': 'text/html', 'set-cookie': 'a=1', etag: '"x"' } });
let r = await go('https://parlaycards.net/cards.css?v=1', { headers: { cookie: 'c=1', range: 'bytes=0-9' } });
assert.equal(asked.url, 'https://thegamebureau.com/parlay-cards/cards.css?v=1');
assert.equal(asked.headers.get('cookie'), null);
assert.equal(asked.headers.get('range'), 'bytes=0-9');
assert.deepEqual([r.status, await r.text(), r.headers.get('etag'), r.headers.get('set-cookie')], [200, 'hi', '"x"', null]);

// a redirect from GitHub stays on parlaycards.net
reply = () => new Response(null, { status: 301, headers: { location: 'https://thegamebureau.com/parlay-cards/rule-book/' } });
r = await go('https://parlaycards.net/rule-book');
assert.deepEqual([r.status, r.headers.get('location')], [301, 'https://parlaycards.net/rule-book/']);

reply = () => new Response('no', { status: 404 });
assert.equal((await go('https://parlaycards.net/nope')).status, 404);
reply = () => { throw new Error('down'); };
assert.equal((await go('https://parlaycards.net/')).status, 502);
assert.equal((await go('https://parlaycards.net/', { method: 'POST' })).status, 405);
console.log('ok');
