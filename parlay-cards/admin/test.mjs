// Runs the admin page against a stand-in for Stripe, Access and the file store. No keys, no network.
//   node parlay-cards/admin/test.mjs            (add a file name to save the sample page there)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default;
console.error = () => {};

const now = Math.floor(Date.now() / 1000);
let calls = [], sessions = [], noRefunds = false, reads = 0;
globalThis.fetch = async (url, init = {}) => {
  url = new URL(url);
  assert.equal(url.origin + url.pathname, 'https://api.stripe.com/v1/checkout/sessions');
  assert.equal(init.method, undefined); // only ever reads
  calls.push(url.searchParams);
  if (noRefunds && url.searchParams.has('expand[]')) return Response.json({ error: { message: 'no permission' } }, { status: 403 });
  const at = url.searchParams.get('starting_after');
  const from = at ? sessions.findIndex((s) => s.id === at) + 1 : 0;
  return Response.json({ data: sessions.slice(from, from + 100), has_more: sessions.length > from + 100 });
};
const FILES = { get: async (k) => { reads++; assert.equal(k, 'signups.csv'); const t = 'email,signed_up\nfan@example.com,2026-12-29T12:00:00.000Z\n'; return { body: t, text: async () => t }; } };
const env = { ADMIN_EMAIL: 'Owner@example.com', STRIPE_KEY: 'rk_live_x', FILES, LINKS: '[["My folder","https://drive.example/x"],["bad","javascript:alert(1)"]]' };
const as = (email) => ({ access: { aud: 'x', getIdentity: async () => (email === undefined ? undefined : { email }) } });
const go = async (path = '/', ctx = as('owner@example.com'), e = env, init = {}) => { const r = await worker.fetch(new Request('https://admin.example' + path, init), e, ctx); return { status: r.status, h: r.headers, text: await r.text() }; };
const sale = (id, o = {}) => ({ id, status: 'complete', payment_status: 'paid', livemode: true, created: now, amount_total: 199, metadata: { product: 'parlay-cards-download' }, customer_details: { email: 'buyer@example.com' }, payment_intent: { id: 'pi_' + id, latest_charge: { amount_refunded: 0 } }, ...o });

// Strangers: every way in is refused, and nothing is looked up.
sessions = [sale('a')];
const forged = { headers: { 'cf-access-jwt-assertion': 'x.y.z', 'cf-access-authenticated-user-email': 'owner@example.com', cookie: 'CF_Authorization=x' } };
for (const path of ['/', '/signups.csv', '/nope']) for (const [ctx, e, init] of [
  [{}, env], [{}, env, forged], [as('someone@example.com'), env], [as('owner@example.com.evil.com'), env], [as(''), env], [as(undefined), env], [as(['owner@example.com']), env],
  [{ access: { getIdentity: async () => { throw new Error('down'); } } }, env], [as('owner@example.com'), { ...env, ADMIN_EMAIL: '' }], [as(''), { ...env, ADMIN_EMAIL: undefined }], [{}, env, { method: 'POST' }],
]) {
  const r = await go(path, ctx, e, init);
  assert.equal(r.status, 403);
  assert.ok(!/buyer@|fan@|owner@|stripe/i.test(r.text));
}
assert.equal(calls.length + reads, 0);

// Kevin gets in, and the numbers are right.
const to = { name: '<b>Pat</b>', address: { line1: '1 Main St', city: 'New Orleans', state: 'LA', postal_code: '70112' } };
const deck = (id, o) => sale(id, { amount_total: 2849, metadata: { product: 'parlay-cards-deck', ships: 'by January 31, 2027' }, shipping_details: to, ...o });
sessions = [sale('a'), sale('free', { amount_total: 0, payment_status: 'no_payment_required', payment_intent: null }), deck('d', { custom_fields: [{ key: 'gift', text: { value: 'pal@example.com<i>' } }] }),
  deck('gone', { shipping_details: { ...to, name: 'Refunded Person' }, payment_intent: { id: 'pi_g', latest_charge: { amount_refunded: 2849 } } }),
  sale('other', { metadata: { product: 'oswald' }, amount_total: 99999 }), sale('unpaid', { payment_status: 'unpaid', amount_total: 88888 }), sale('old', { custom_fields: [{ key: 'gift', text: { value: ' Buyer@example.com' } }], created: now - 30 * 86400 })];
let r = await go();
assert.equal(r.status, 200);
if (process.argv[2]) writeFileSync(process.argv[2], r.text);
const tiles = [...r.text.matchAll(/<b>(\$[\d.]+)<\/b><span>/g)].map((m) => m[1]);
assert.deepEqual(tiles, ['$30.48', '$30.48', '$32.47']);
assert.match(r.text, /2 downloads, 1 deck<br>1 free/);
assert.ok(r.text.includes('&#60;b&#62;Pat') && !r.text.includes('<b>Pat'));
assert.ok(r.text.includes('<b>A gift</b> from buyer@example.com') && r.text.includes('pal@example.com&#60;i&#62;') && r.text.split('gift, $').length === 2); // the same address as the buyer's isn't a gift
assert.ok(!r.text.includes('Refunded Person') && r.text.includes('New Orleans, LA 70112') && r.text.includes('by January 31, 2027'));
assert.ok(r.text.includes('https://drive.example/x') && !r.text.includes('javascript:') && !r.text.includes('<script'));
assert.match(r.h.get('cache-control'), /no-store/);
assert.match(r.h.get('content-security-policy'), /default-src 'none'/);
assert.equal((await go('/', undefined, env, { method: 'POST' })).status, 405);
assert.match((await go('/signups.csv')).text, /fan@example.com/);

// More than 100 checkouts, and a key that can't see refunds.
sessions = Array.from({ length: 250 }, (_, i) => sale('s' + i)); calls = []; noRefunds = true;
r = await go();
assert.match(r.text, /250 downloads/); assert.match(r.text, /<b>not<\/b> taken off/); assert.equal(calls.length, 4);

// Keys that can do too much, or no key: no sales, and Stripe is never asked.
calls = [];
for (const STRIPE_KEY of ['sk_live_x', '']) assert.match((await go('/', undefined, { ...env, STRIPE_KEY })).text, /class="note"/);
assert.equal(calls.length, 0);
console.log('all good');
