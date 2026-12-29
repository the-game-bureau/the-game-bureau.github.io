// Runs the shop against a stand-in for Stripe, Resend and the file store. No keys, no network, no charges.
//   node parlay-cards/shop/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
const src = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default;

const O = 'https://shop.example';
let sessions, mails, checkout, stripeVersion, noCodes, mailStatus, header, words, letter, line, deck, deckLetter, site;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith('https://thegamebureau.com/parlay-cards/download.html?t=')) { if (!words) throw new Error('site down'); return new Response(words); }
  if (url.startsWith('https://thegamebureau.com/parlay-cards/checkout.txt?t=')) { if (!line) throw new Error('site down'); return new Response(line); }
  if (url.startsWith('https://thegamebureau.com/parlay-cards/email.html?t=')) { if (!letter) throw new Error('site down'); return new Response(letter); }
  if (url.startsWith('https://thegamebureau.com/parlay-cards/deck.json?t=')) { if (!deck) throw new Error('site down'); return new Response(deck); }
  if (url.startsWith('https://thegamebureau.com/parlay-cards/deck-email.html?t=')) { if (!deckLetter) throw new Error('site down'); return new Response(deckLetter); }
  for (const n of ['gift-email.html', 'gift-sent-email.html']) if (url.startsWith(`https://thegamebureau.com/parlay-cards/${n}?t=`)) { if (!site[n]) throw new Error('site down'); return new Response(site[n]); }
  if (url.startsWith('https://thegamebureau.com/parlay-cards/header.html?t=')) { if (!header) throw new Error('site down'); return header(); }
  if (url.startsWith('https://api.stripe.com/')) stripeVersion = init.headers['stripe-version'];
  if (url.endsWith('/v1/checkout/sessions')) { checkout = new URLSearchParams(init.body); if (noCodes && checkout.has('allow_promotion_codes')) return Response.json({ error: { message: 'no' } }, { status: 403 }); return Response.json({ url: 'https://checkout.stripe.com/pay' }); }
  if (url.includes('/v1/checkout/sessions/')) {
    const s = sessions[url.split('/').pop()];
    return s ? Response.json(s) : Response.json({ error: { message: 'No such session' } }, { status: 404 });
  }
  if (url === 'https://api.resend.com/emails') {
    if (mailStatus !== 200) return new Response('down', { status: mailStatus });
    const k = init.headers['idempotency-key'];
    const old = mails.find((m) => m.k === k); if (old && old.body !== init.body) return Response.json({ name: 'invalid_idempotent_request' }, { status: 409 });
    if (!old) mails.push({ k, body: init.body, ...JSON.parse(init.body) });
    return Response.json({ id: 'x' });
  }
  throw new Error('unexpected request to ' + url);
};
const file = (text) => ({ size: text.length, body: new Response(text).body });
const envFor = (mode) => ({ STRIPE_KEY: `rk_${mode}_x`, STRIPE_WEBHOOK_SECRET: 'whsec_x', RESEND_KEY: 're_x',
  FILES: { get: async (k) => ({ 'parlay-cards.pdf': file('REAL'), 'TEST-parlay-cards.pdf': file('STANDIN') })[k] || null } });
const ours = (id, o = {}) => ({ id, status: 'complete', payment_status: 'paid', livemode: id.startsWith('cs_live'), created: Date.now() / 1000,
  metadata: { product: 'parlay-cards-download' }, customer_details: { email: 'fan@example.com' }, ...o });
const reset = () => {
  mails = []; mailStatus = 200; noCodes = false; header = words = letter = line = deck = deckLetter = null; site = {};
  sessions = Object.fromEntries([ours('cs_live_paid'), ours('cs_live_noemail', { customer_details: null }), ours('cs_test_paid'), ours('cs_live_free', { amount_total: 0, payment_intent: null }), ours('cs_live_free2', { amount_total: 0, payment_intent: null, payment_status: 'no_payment_required' }), ours('cs_live_freeopen', { status: 'open', payment_status: 'no_payment_required' }), ours('cs_live_unpaid', { payment_status: 'unpaid' }),
    ours('cs_live_open', { status: 'open', payment_status: 'unpaid' }), ours('cs_live_other', { metadata: { product: 'oswalds-diary' } }),
    ours('cs_live_proto', { metadata: { product: 'constructor' } }), ours('cs_live_old', { created: Date.now() / 1000 - 90000 })].map((s) => [s.id, s]));
};
async function hit(path, init, env = envFor('live'), at = O) {
  const waits = [];
  const r = await worker.fetch(new Request(at + path, init), env, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return r;
}
function event(id, secret = 'whsec_x', age = 0) {
  const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id } } });
  const t = Math.floor(Date.now() / 1000) - age;
  return { method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}` } };
}
// A stand-in for the bucket that lists in pages, like the real one.
function bucket() {
  const kept = new Map();
  const FILES = { get: async () => null, head: async (k) => kept.get(k) || null, put: async (k, body, o) => { kept.set(k, { key: k, body, ...o }); },
    list: async ({ prefix, cursor }) => {
      const all = [...kept.values()].filter((o) => o.key.startsWith(prefix)); const from = Number(cursor || 0);
      return { objects: all.slice(from, from + 100), truncated: from + 100 < all.length, cursor: String(from + 100) };
    } };
  return { kept, env: { ...envFor('live'), FILES } };
}
function giftEnv() {
  const b = bucket(); const old = b.env.FILES;
  b.env.FILES = { ...old, get: async (k) => (b.kept.has(k) ? file(b.kept.get(k).body) : envFor('live').FILES.get(k)) };
  return b;
}
const giftOrder = (id, value) => ours(id, { customer_details: { email: 'fan@example.com', name: "Pat O'Neil" }, custom_fields: [{ key: 'gift', type: 'text', text: { value } }] });
let visitor = 0;
function sign(fields, env, headers = {}) {
  const body = new URLSearchParams(fields).toString();
  return hit('/signup', { method: 'POST', body, headers: { origin: 'https://thegamebureau.com', 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(body.length), 'cf-connecting-ip': 'v' + visitor++, ...headers } }, env);
}
const quiet = console.error; console.error = console.warn = () => {};
const tests = {
  async 'checkout asks for $1.99 and returns to the download page'() {
    const r = await hit('/buy');
    assert.equal(r.status, 303); assert.equal(r.headers.get('location'), 'https://checkout.stripe.com/pay');
    assert.equal(checkout.get('line_items[0][price_data][unit_amount]'), '199');
    assert.equal(checkout.get('success_url'), O + '/thanks?session_id={CHECKOUT_SESSION_ID}');
  },
  async 'paying leads to the page, the real file and one email'() {
    const r = await hit('/thanks?session_id=cs_live_paid');
    assert.equal(r.headers.get('location'), O + '/d/cs_live_paid');
    assert.equal((await hit('/stripe', event('cs_live_paid'))).status, 200);
    assert.equal(mails.length, 1); assert.deepEqual(mails[0].to, ['fan@example.com']); assert.ok(mails[0].text.includes(O + '/d/cs_live_paid'));
    assert.match(await (await hit('/d/cs_live_paid')).text(), /DOWNLOAD THE CARDS[^]*Sorry about all the ink you&rsquo;re about to use\./);
    const f = await hit('/d/cs_live_paid/pdf');
    assert.equal(await f.text(), 'REAL'); assert.match(f.headers.get('content-disposition'), /attachment/);
  },
  async 'checkout takes discount codes, and a free order gets the page, the file and one email'() {
    await hit('/buy'); assert.equal(checkout.get('allow_promotion_codes'), 'true'); assert.ok(stripeVersion >= '2023-08-16'); // older versions can't finish a free order
    for (const id of ['cs_live_free', 'cs_live_free2']) {
      mails = [];
      assert.equal((await hit('/thanks?session_id=' + id)).headers.get('location'), O + '/d/' + id);
      assert.equal((await hit('/stripe', event(id))).status, 200);
      assert.equal(mails.length, 1); assert.equal(await (await hit(`/d/${id}/pdf`)).text(), 'REAL');
    }
    noCodes = true; assert.equal((await hit('/buy')).status, 303); assert.equal(checkout.get('allow_promotion_codes'), null); // codes refused: still on sale
    assert.equal((await hit('/d/cs_live_freeopen/pdf')).status, 404); // a code typed in but the order not finished
  },
  async 'closing the browser after paying still sends the email'() { await hit('/stripe', event('cs_live_paid')); assert.equal(mails.length, 1); },
  async 'no payment, no file, no email'() {
    for (const id of ['cs_live_unpaid', 'cs_live_open', 'cs_live_other', 'cs_live_proto', 'cs_live_madeup']) {
      const f = await hit(`/d/${id}/pdf`);
      assert.equal(f.status, 404, id); assert.ok(!(await f.text()).includes('REAL'));
      await hit('/stripe', event(id)); await hit('/thanks?session_id=' + id);
    }
    assert.equal(mails.length, 0);
  },
  async 'a test card only ever gets the stand-in, and nothing once live'() {
    assert.equal(await (await hit('/d/cs_test_paid/pdf', {}, envFor('test'))).text(), 'STANDIN');
    assert.equal((await hit('/d/cs_test_paid/pdf')).status, 404);
  },
  async 'forged and stale webhooks are refused'() {
    assert.equal((await hit('/stripe', event('cs_live_paid', 'wrong'))).status, 400);
    assert.equal((await hit('/stripe', event('cs_live_paid', 'whsec_x', 900))).status, 400);
    assert.equal((await hit('/stripe', { method: 'POST', body: '{}' })).status, 400);
    assert.equal(mails.length, 0);
  },
  async 'a failed email makes Stripe try again, and never blocks the download'() {
    mailStatus = 500;
    assert.equal((await hit('/stripe', event('cs_live_paid'))).status, 500);
    assert.equal((await hit('/thanks?session_id=cs_live_paid')).status, 303);
  },
  async 'an old thank-you address opens the page without another email'() {
    assert.equal((await hit('/thanks?session_id=cs_live_old')).status, 303); assert.equal(mails.length, 0);
  },
  async 'the header comes from the site, and a bad or missing one never blocks the download'() {
    const get = async () => { const r = await hit('/d/cs_live_paid'); assert.equal(r.status, 200); const t = await r.text(); assert.match(t, /DOWNLOAD THE CARDS/); return t; };
    assert.match(await get(), /class="logo"/); // nothing loaded yet
    header = () => new Response('<!doctype html><body><header>404</header>', { status: 404 }); assert.match(await get(), /class="logo"/);
    header = () => new Response('<header>ONE</header><script>x</script>'); assert.match(await get(), /class="logo"/);
    header = () => new Response('<style></style><header>ONE</header>'); const one = await get(); assert.match(one, /<header>ONE/); assert.ok(!one.includes('class="logo"'));
    header = () => new Response('<header>TWO</header>'); assert.match(await get(), /<header>TWO/);
    header = () => new Response(readFileSync(new URL('../header.html', import.meta.url))); const real = await get(); // the site's own header
    assert.match(real, /<header class="pc-nav"/);
    header = () => new Response('<header><a id="download" href="https://example.com/buy">P</a></header>'); // if the header has a print button, the buyer's own page gives it their file
    assert.match(await get(), /id="download"[^>]*href="\/d\/cs_live_paid\/pdf"/); assert.ok(!(await (await hit('/d/cs_live_open')).text()).includes('/d/'));
    header = () => new Response('<header>TWO</header>'); await get();
    header = null; assert.match(await get(), /<header>TWO/); // site down: the last good one
    assert.match((await hit('/d/cs_live_paid')).headers.get('content-security-policy'), /default-src 'none'/);
  },
  async 'the words come from the site, and a bad or missing file never blocks the download'() {
    const link = /class="button" href="\/d\/cs_live_paid\/pdf"/;
    const get = async (id = 'cs_live_paid') => (await hit('/d/' + id)).text();
    assert.match(await get(), link); // nothing loaded yet: the simple version
    for (const bad of ['<p>no link</p>', '<a href="{{pdf}}"></a><script></script>', '<a href="{{pdf}}">{{price}}</a>']) { words = bad; assert.match(await get(), /Use card stock/); }
    words = readFileSync(new URL('../download.html', import.meta.url), 'utf8');
    const page = await get();
    assert.match(page, link); assert.match(page, /Print two-sided, flip on the long edge[^]*Cutting:/); assert.match(page, /<a href="mailto:missioncontrol@thegamebureau\.com">missioncontrol@/); assert.ok(!/@[a-z]|mailto:/.test(words)); assert.match(page, /<strong>fan@example\.com<\/strong>/);
    assert.ok(!page.replace(/<style>[^]*?<\/style>/g, '').includes('{{')); assert.equal(page.match(/<h1>/g).length, 1);
    const none = await get('cs_live_noemail'); assert.ok(!none.replace(/<style>[^]*?<\/style>/g, '').includes('emailing')); assert.match(none, /DOWNLOAD THE CARDS/);
    assert.ok(!(await get('cs_live_open')).includes('DOWNLOAD THE CARDS')); // not paid: none of it
    words = null; assert.match(await get(), /Cutting:/); // site down: the last good one
  },
  async 'sign-ups: kept once each, listed privately, and no email goes out'() {
    const { env, kept } = bucket();
    for (const email of ['Fan@Example.com ', 'fan@example.com', "o'neil+cards@mail.example.co.uk"]) {
      const r = await sign({ email }, env);
      assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true }); assert.equal(r.headers.get('access-control-allow-origin'), 'https://thegamebureau.com');
    }
    assert.equal([...kept.keys()].filter((k) => k.startsWith('signups/')).length, 2);
    assert.match(kept.get('signups.csv').body, /^email,signed_up\nfan@example\.com,20[^\n]+\no'neil\+cards@mail\.example\.co\.uk,20[^\n]+\n$/);
    for (const path of ['/signup', '/signups', '/signups.csv', '/d/signups.csv']) assert.equal((await hit(path, {}, env)).status, 404);
    assert.equal(mails.length, 0);
  },
  async 'sign-ups: bad addresses, bots, other sites and floods are not kept'() {
    const { env, kept } = bucket();
    for (const email of ['', 'fan', 'fan@example', 'a b@example.com', 'a,b@example.com', '=cmd@example.com', 'a@b@example.com', 'a@example.com\nb@example.com', 'a'.repeat(250) + '@example.com']) assert.equal((await sign({ email }, env)).status, 400, email);
    assert.equal((await sign({ email: 'bot@example.com', website: 'x' }, env)).status, 200);
    assert.equal((await sign({ email: 'fan@example.com' }, env, { origin: 'https://evil.example' })).status, 403);
    const net = await sign({ email: 'net@example.com' }, bucket().env, { origin: 'https://parlaycards.net' }); assert.equal(net.status, 200); assert.equal(net.headers.get('access-control-allow-origin'), 'https://parlaycards.net');
    assert.equal((await sign({ email: 'fan@example.com', website: '', pad: 'x'.repeat(3000) }, env)).status, 400);
    assert.equal(kept.size, 0);
    const all = []; for (let i = 0; i < 25; i++) all.push((await sign({ email: `p${i}@example.com` }, env, { 'cf-connecting-ip': '9.9.9.9' })).status);
    assert.deepEqual([all.filter((x) => x === 200).length, all.filter((x) => x === 429).length], [20, 5]);
    for (let i = 0; i < 485; i++) await sign({ email: `q${i}@example.com` }, env);
    assert.equal((await sign({ email: 'late@example.com' }, env)).status, 503);
    assert.equal(kept.size, 501); // 500 and the list
    assert.equal((await sign({ email: 'fan@example.com' }, { FILES: null })).status, 500);
  },
  async 'the email comes from the site, and a bad or missing file never stops it'() {
    const send = async () => { mails = []; assert.equal((await hit('/stripe', event('cs_live_paid'))).status, 200); assert.equal(mails.length, 1); return mails[0]; };
    const link = `href="${O}/d/cs_live_paid"`;
    for (const bad of [null, '<title>x</title><p>no link</p>', '<a href="{{link}}">no subject</a>', '<title>x</title><a href="{{link}}">{{price}}</a>']) { letter = bad; const m = await send(); assert.ok(m.html.includes(link)); assert.equal(m.subject, 'Your Parlay Cards download'); }
    letter = readFileSync(new URL('../email.html', import.meta.url), 'utf8'); assert.ok(!/mailto:|@[a-z]/.test(letter));
    const m = await send();
    assert.ok(m.html.startsWith('<div') && m.html.includes(link) && m.html.includes('mailto:missioncontrol@')); assert.ok(!/\{\{|<!--|<title/.test(m.html));
    assert.equal(m.subject, 'Your Parlay Cards download'); assert.ok(!/how to play/i.test(m.html + m.text));
    assert.match(m.text, /^Your Parlay Cards are ready\n\nThank you[^\n]*\n\nDownload the cards: https:\/\/shop\.example\/d\/cs_live_paid\n\n[^<]*Questions: missioncontrol@thegamebureau\.com$/);
    letter = letter.replace('Thank you', 'Thanks'); assert.equal((await hit('/stripe', event('cs_live_paid'))).status, 200); assert.equal(mails.length, 1); // reworded between two sends
  },
  async 'the line at checkout comes from the site, and a bad or missing file never stops a sale'() {
    const about = async () => { checkout = null; assert.equal((await hit('/buy')).status, 303); return checkout.get('line_items[0][price_data][product_data][description]'); };
    for (const bad of [null, '<!DOCTYPE html><p>404</p>', 'x', 'two\nlines of text']) { line = bad; assert.equal(await about(), 'To print and cut out.'); }
    line = readFileSync(new URL('../checkout.txt', import.meta.url), 'utf8'); assert.equal(await about(), line.trim());
  },
  async 'buyers only see parlaycards.net, and the old shop address still works'() {
    const NEW = 'https://buy.parlaycards.net', OLD = 'https://buy.thegamebureau.com';
    const at = (path, init) => hit(path, init, undefined, OLD);
    for (const path of ['/buy', '/thanks?session_id=cs_live_paid', '/d/cs_live_paid', '/d/cs_live_paid/pdf']) { const r = await at(path); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), NEW + path); }
    assert.equal(mails.length, 0); assert.equal((await at('/status')).status, 200);
    letter = readFileSync(new URL('../email.html', import.meta.url), 'utf8');
    assert.equal((await at('/stripe', event('cs_live_paid'))).status, 200); assert.equal(mails.length, 1); // Stripe still calls the old address
    assert.ok(mails[0].html.includes(`href="${NEW}/d/cs_live_paid"`)); assert.ok(!/https?:\/\/[^\/"]*thegamebureau/.test(mails[0].html + mails[0].text));
    checkout = null; await hit('/buy', {}, undefined, NEW); assert.equal(checkout.get('cancel_url'), 'https://parlaycards.net/'); assert.ok(checkout.get('success_url').startsWith(NEW + '/thanks?'));
    assert.equal(checkout.get('payment_intent_data[statement_descriptor_suffix]'), 'PARLAYCARDS.NET');
    header = () => new Response(readFileSync(new URL('../header.html', import.meta.url))); words = readFileSync(new URL('../download.html', import.meta.url), 'utf8');
    for (const path of ['/d/cs_live_paid', '/d/cs_live_open']) { const t = await (await hit(path, {}, undefined, NEW)).text(); assert.match(t, /href="https:\/\/parlaycards\.net\/"/); assert.ok(!/<a [^>]*href="https?:[^"]*thegamebureau/.test(t)); }
    assert.equal((await hit('/')).headers.get('location'), 'https://parlaycards.net/');
  },
  async 'the deck is only for sale once deck.json is open with a shipping charge and a ship date'() {
    const ok = { open: true, price: 1999, shipping: 500, ships: 'by February 5, 2027' };
    for (const d of [null, 'nonsense', { open: false }, { open: true }, { ...ok, price: undefined }, { ...ok, price: 19.99 }, { ...ok, shipping: null }, { ...ok, shipping: 5.5 }, { ...ok, shipping: -1 }, { ...ok, ships: '' }, { ...ok, ships: '<b>soon</b>' }]) {
      deck = d && (typeof d === 'string' ? d : JSON.stringify(d)); checkout = null;
      assert.equal((await hit('/deck')).status, 503, deck); assert.equal(checkout, null);
    }
    deck = JSON.stringify(ok); assert.equal((await hit('/deck')).status, 303);
    assert.equal(checkout.get('line_items[0][price_data][unit_amount]'), '1999'); assert.equal(checkout.get('line_items[1][price_data][unit_amount]'), '500');
    assert.equal(checkout.get('shipping_address_collection[allowed_countries][0]'), 'US'); assert.equal(checkout.get('allow_promotion_codes'), null);
    assert.match(checkout.get('custom_text[submit][message]'), /^Your deck ships by February 5, 2027/); assert.equal(checkout.get('metadata[ships]'), ok.ships);
    deck = JSON.stringify({ ...ok, price: 2999, ships: 'within 10 business days' }); await hit('/deck'); assert.equal(checkout.get('line_items[0][price_data][unit_amount]'), '2999'); assert.match(checkout.get('custom_text[submit][message]'), /^Your deck ships within 10 business days, to US/); assert.ok(!/preorder/i.test(checkout.toString()));
    deck = JSON.stringify({ ...ok, shipping: 0 }); await hit('/deck'); assert.ok(!checkout.has('line_items[1][quantity]')); assert.match(checkout.get('custom_text[submit][message]'), /shipping included/);
    deck = readFileSync(new URL('../deck.json', import.meta.url), 'utf8'); assert.equal(typeof JSON.parse(deck).open, 'boolean');
    deck = '{"open":false}'; assert.equal((await hit('/deck')).status, 503); // and it closes again
    await hit('/buy'); assert.equal(checkout.get('line_items[0][price_data][unit_amount]'), '199'); assert.ok(!checkout.has('shipping_address_collection[allowed_countries][0]'));
  },
  async 'a deck order emails the buyer and us, once each, and includes the download'() {
    const to = { name: "Pat <O'Neil>", address: { line1: '1 Main St', line2: 'Apt 2', city: 'New Orleans', state: 'LA', postal_code: '70112', country: 'US' } };
    const o = { metadata: { product: 'parlay-cards-deck', ships: 'by February 5, 2027' }, amount_total: 2499, payment_intent: 'pi_1' };
    sessions.cs_live_deck = ours('cs_live_deck', { ...o, shipping_details: to }); sessions.cs_live_deck2 = ours('cs_live_deck2', { ...o, collected_information: { shipping_details: to } });
    sessions.cs_live_deckopen = ours('cs_live_deckopen', { ...o, status: 'open', payment_status: 'unpaid' });
    for (const [id, l] of [['cs_live_deck', null], ['cs_live_deck2', readFileSync(new URL('../deck-email.html', import.meta.url), 'utf8')]]) {
      mails = []; deckLetter = l;
      await hit('/thanks?session_id=' + id); assert.equal((await hit('/stripe', event(id))).status, 200); assert.equal(mails.length, 2);
      const buyer = mails.find((m) => m.to[0] === 'fan@example.com'), us = mails.find((m) => m.to[0] === 'missioncontrol@thegamebureau.com');
      for (const m of [buyer, us]) { assert.ok(m.text.includes("Pat <O'Neil>\n1 Main St\nApt 2\nNew Orleans, LA 70112"), m.text); assert.ok(!m.html.includes('<O')); assert.match(m.text, /ships by February 5, 2027/); assert.ok(!/\{\{|<!--/.test(m.html)); }
      assert.ok(buyer.html.includes(`${O}/d/${id}"`)); assert.equal(us.subject, "New deck order: Pat <O'Neil>, New Orleans, LA"); assert.match(us.text, /Ordered \w+day, \w+ \d+\./); assert.match(us.text, /Paid: \$24\.99[^]*payments\/pi_1/);
      assert.equal(await (await hit(`/d/${id}/pdf`)).text(), 'REAL');
    }
    words = readFileSync(new URL('../download.html', import.meta.url), 'utf8');
    const t = await (await hit('/d/cs_live_deck')).text(); assert.match(t, /Your deck is ordered[^]*by February 5, 2027/); assert.ok(!/1 Main St|Your cards are ready/.test(t)); assert.equal(t.match(/<h1>/g).length, 1);
    mails = []; await hit('/stripe', event('cs_live_deckopen')); assert.equal(mails.length, 0);
    sessions.cs_live_deck.customer_details = null; assert.equal((await hit('/stripe', event('cs_live_deck'))).status, 500); assert.equal(mails.length, 1); // no buyer address: we still hear about it
  },
  async 'both checkouts have an optional gift box, and an order without a gift never touches the gift files'() {
    await hit('/buy'); assert.equal(checkout.get('custom_fields[0][optional]'), 'true'); assert.ok(checkout.get('custom_fields[0][label][custom]').length <= 50); assert.ok(!checkout.has('custom_text[shipping_address][message]'));
    deck = '{"open":true,"price":1999,"shipping":850,"ships":"by January 31, 2027"}'; await hit('/deck'); assert.equal(checkout.get('custom_fields[0][key]'), 'gift'); assert.match(checkout.get('custom_text[shipping_address][message]'), /gift/);
    const { env, kept } = giftEnv();
    for (const v of [null, '', 'Fan@Example.com']) { // blank, or their own address
      mails = []; sessions.cs_live_g = giftOrder('cs_live_g', v); await hit('/stripe', event('cs_live_g'), env);
      assert.equal(mails.length, 1); assert.equal(mails[0].subject, 'Your Parlay Cards download'); assert.match(await (await hit('/d/cs_live_g', {}, env)).text(), /DOWNLOAD THE CARDS/);
    }
    assert.equal(kept.size, 0);
  },
  async 'a gift goes to the other person, and the buyer gets a note, once each'() {
    for (const real of [false, true]) {
      const { env } = giftEnv(); mails = [];
      if (real) { for (const n of ['gift-email.html', 'gift-sent-email.html']) { site[n] = readFileSync(new URL('../' + n, import.meta.url), 'utf8'); assert.ok(!/mailto:|@[a-z]/.test(site[n])); } words = readFileSync(new URL('../download.html', import.meta.url), 'utf8'); }
      sessions.cs_live_g = giftOrder('cs_live_g', ' Pal@Example.com ');
      await hit('/thanks?session_id=cs_live_g', {}, env); await hit('/stripe', event('cs_live_g'), env); assert.equal(mails.length, 2);
      const pal = mails.find((m) => m.to[0] === 'pal@example.com'), buyer = mails.find((m) => m.to[0] === 'fan@example.com');
      assert.equal(pal.subject, "Pat O'Neil sent you Parlay Cards"); assert.ok(!/cs_live|fan@example/.test(pal.html + pal.text)); assert.ok(!/ships|printed deck/i.test(pal.text + buyer.text)); if (real) assert.match(pal.text, /54 cards/);
      assert.match(buyer.text, /emailed the \w+ to pal@example\.com/); assert.ok(!/couldn't/.test(buyer.text)); for (const m of [pal, buyer]) assert.ok(!/\{\{|<!--|undefined/.test(m.html));
      const link = pal.html.match(/href="https:\/\/shop\.example(\/g\/[0-9a-f]{64})"/)[1];
      const t = await (await hit(link, {}, env)).text(); assert.match(t, /You got a gift/); assert.ok(!/cs_live|fan@example|Thank you for buying/.test(t)); assert.equal(t.match(/<h1>/g).length, 1); assert.ok(t.includes(`href="${link}/pdf"`));
      assert.equal(await (await hit(link + '/pdf', {}, env)).text(), 'REAL'); assert.equal((await hit('/g/' + 'a'.repeat(64), {}, env)).status, 404);
      const b = await (await hit('/d/cs_live_g', {}, env)).text(); assert.match(b, /Your gift is sent/); assert.ok(b.includes(O + link));
    }
  },
  async 'a mistyped gift address can be fixed by the buyer, and the old link stops working'() {
    const { env } = giftEnv(); sessions.cs_live_g = giftOrder('cs_live_g', 'pall@example.com'); await hit('/stripe', event('cs_live_g'), env);
    const linkTo = (a, n = 0) => mails.filter((m) => m.to[0] === a)[n].html.match(/\/g\/[0-9a-f]{64}/)[0];
    const send = (email) => hit('/d/cs_live_g/gift', { method: 'POST', body: new URLSearchParams({ email }) }, env);
    const old = linkTo('pall@example.com');
    assert.equal((await send('nope')).status, 400); assert.equal(mails.length, 2);
    assert.equal((await send('Pal@example.com')).status, 303); assert.equal((await hit(old, {}, env)).status, 404); assert.equal((await hit(old + '/pdf', {}, env)).status, 404);
    assert.equal(await (await hit(linkTo('pal@example.com') + '/pdf', {}, env)).text(), 'REAL');
    await hit('/stripe', event('cs_live_g'), env); assert.equal(mails.length, 3); // Stripe asks again: nothing more goes out
    assert.equal((await send('pal@example.com')).status, 303); assert.equal(mails.length, 4); // the same address again
    assert.equal((await send('pal@example.com')).status, 303); assert.equal((await send('pal@example.com')).status, 429); assert.equal(mails.length, 5);
    assert.equal((await hit('/d/cs_live_paid/gift', { method: 'POST', body: 'email=x@example.com' }, env)).status, 404); assert.equal((await hit('/d/cs_live_open/gift', { method: 'POST', body: 'email=x@example.com' }, env)).status, 404);
    // something that isn't an address at all
    mails = []; sessions.cs_live_h = giftOrder('cs_live_h', 'my <b>mom</b>'); await hit('/stripe', event('cs_live_h'), env);
    assert.equal(mails.length, 1); assert.match(mails[0].text, /couldn't email your gift/i); assert.ok(!mails[0].html.includes('<b>mom'));
    const p = await (await hit('/d/cs_live_h', {}, env)).text(); assert.match(p, /Almost done[^]*Not a gift\?/); assert.ok(!p.includes('<b>mom')); assert.equal(await (await hit('/d/cs_live_h/pdf', {}, env)).text(), 'REAL');
  },
  async 'a gift deck: the mailing email says so, and a strange buyer name never reaches the gift email'() {
    const { env } = giftEnv(); for (const n of ['gift-email.html', 'gift-sent-email.html']) site[n] = readFileSync(new URL('../' + n, import.meta.url), 'utf8');
    sessions.cs_live_g = { ...giftOrder('cs_live_g', 'pal@example.com'), metadata: { product: 'parlay-cards-deck', ships: 'by January 31, 2027' }, amount_total: 2849, shipping_details: { name: 'Sam Pal', address: { line1: '2 Oak St', city: 'Austin', state: 'TX', postal_code: '78701' } } };
    sessions.cs_live_g.customer_details.name = 'Win at evil.example';
    await hit('/stripe', event('cs_live_g'), env); assert.equal(mails.length, 3);
    const [us, buyer, pal] = ['missioncontrol@thegamebureau.com', 'fan@example.com', 'pal@example.com'].map((a) => mails.find((m) => m.to[0] === a));
    assert.equal(us.subject, 'New deck order (gift): Sam Pal, Austin, TX'); assert.match(us.text, /2 Oak St[^]*This is a gift[^]*pal@example\.com[^]*fan@example\.com/);
    assert.match(buyer.text, /2 Oak St/); assert.match(pal.text, /ships by January 31, 2027/); assert.ok(!/2 Oak|evil/.test(pal.text)); assert.equal(pal.subject, 'A friend sent you Parlay Cards');
    assert.match(await (await hit('/d/cs_live_g', {}, env)).text(), /Your gift is ordered/);
  },
  async 'with no Stripe key it says not on sale'() { assert.equal((await hit('/buy', {}, {})).status, 503); },
};
let bad = 0;
for (const [name, t] of Object.entries(tests)) { reset(); try { await t(); console.log('ok   ' + name); } catch (e) { bad++; console.log('FAIL ' + name + '\n     ' + e.message); } }
console.error = quiet;
process.exit(bad ? 1 : 0);
