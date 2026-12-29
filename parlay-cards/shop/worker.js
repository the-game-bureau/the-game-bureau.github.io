// Parlay Cards shop: checkout, download page and email (Cloudflare Worker). Same idea as the Oswald's Diary shop.
//
//   GET  /buy               starts a Stripe checkout for the download
//   GET  /deck              the same for the printed deck, mailed to a US address; only while deck.json on the site says open
//   GET  /thanks            where Stripe sends the buyer after paying; opens their download page and emails the link
//   GET  /d/<session>       the buyer's download page (the link in the email)
//   GET  /d/<session>/pdf   the file
//   POST /d/<session>/gift  the buyer sends their gift again, or to a corrected address
//   GET  /g/<token>[/pdf]   the same page and file for someone who got the cards as a gift
//   POST /stripe            Stripe webhook: emails the link even if the buyer closes the browser right after paying
//   POST /signup            the "tell me about new releases" form on the site
//   GET  /status            which settings are in place (no values)
//
// There is no database. (Gifts keep two small files in the bucket; see that section.) The buyer's link holds their Stripe Checkout Session id, which can't be guessed, and every
// visit asks Stripe whether that session is one of ours and paid.
//
// Settings on the Worker, never in this repo (README.md has the steps):
//   Binding  FILES                   R2 bucket parlay-cards-files (private): parlay-cards.pdf and TEST-parlay-cards.pdf
//   Secret   STRIPE_KEY              restricted key with Checkout Sessions: Write
//   Secret   STRIPE_WEBHOOK_SECRET   whsec_...
//   Secret   RESEND_KEY              re_...
//   Variable MAIL_FROM, CONTACT      optional, defaults below
//   Variable ORDERS                  optional: who gets the "new deck order" email, if not CONTACT
//
// While STRIPE_KEY is a test key, anyone could "pay" with Stripe's public test card, so test orders only ever get the
// stand-in file (TEST-...).

// Everything the shop sells. Every product comes with `file`. The printed deck is also mailed, so it asks for an address.
const PRODUCTS = {
  'parlay-cards-download': {
    price: 199, // cents; also shown on the Parlay Cards page
    codes: true, // takes discount codes. Leave this off the printed deck, or a code for a free download makes the deck free too
    name: 'Parlay Cards (PDF download)',
    about: 'checkout.txt', // the line under the name at checkout, from the site
    file: { key: 'parlay-cards.pdf', name: 'parlay-cards.pdf', type: 'application/pdf' },
  },
  'parlay-cards-deck': {
    mailed: true, // the price, shipping charge and shipping time are in deck.json on the site
    name: 'Parlay Cards printed deck',
    file: { key: 'parlay-cards.pdf', name: 'parlay-cards.pdf', type: 'application/pdf' },
  },
};
const DOWNLOAD = 'parlay-cards-download';
const DECK = 'parlay-cards-deck';
const SITE = 'https://parlaycards.net/'; // the address buyers see
const FILES_AT = 'https://thegamebureau.com/parlay-cards/'; // the same pages; the shop reads its shared files, pictures and fonts here, and no link shows it
const SHOP = 'https://buy.parlaycards.net';
const OLD_SHOP = 'https://buy.thegamebureau.com'; // still connected: Stripe's webhook and the first buyers' links use it
const SESSION = /^cs_(test|live)_[A-Za-z0-9]+$/;
// The account's own default version is from 2022, which can't finish an order that a code makes free (needs 2023-08-16 or later).
const STRIPE_VERSION = '2024-06-20';
const STATEMENT = { 'payment_intent_data[statement_descriptor_suffix]': 'PARLAYCARDS.NET' }; // on card statements, after the account's own prefix
const RESEND_WINDOW = 23 * 3600; // seconds; Resend forgets a repeat after 24 hours

const contact = (env) => env.CONTACT || 'missioncontrol@thegamebureau.com';
const isLive = (env) => /^(sk|rk)_live_/.test(env.STRIPE_KEY || '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const dollars = (cents) => '$' + (cents / 100).toFixed(2);

// ---------- Stripe ----------

async function stripe(env, method, path, params) {
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { authorization: `Bearer ${env.STRIPE_KEY}`, 'stripe-version': STRIPE_VERSION, 'content-type': 'application/x-www-form-urlencoded' },
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const o = await r.json();
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`stripe ${r.status}: ${(o.error && o.error.message) || ''}`.slice(0, 300));
  return o;
}

async function buy(env, origin) {
  if (!env.STRIPE_KEY) return page('Not on sale yet', `<p>The download isn&rsquo;t on sale yet.</p><p><a href="${SITE}">Back to Parlay Cards</a></p>`, 503);
  const p = PRODUCTS[DOWNLOAD];
  const about = (await shared(p.about)) || 'To print and cut out.';
  const order = {
    mode: 'payment',
    success_url: origin + '/thanks?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: SITE,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(p.price),
    'line_items[0][price_data][product_data][name]': p.name,
    'line_items[0][price_data][product_data][description]': about,
    'metadata[product]': DOWNLOAD,
    'payment_intent_data[description]': p.name,
    'payment_intent_data[metadata][product]': DOWNLOAD,
    'custom_text[submit][message]': 'You can download the cards right away. We\'ll email you the link too.',
  };
  return checkout(env, p, order);
}

// The printed deck. deck.json on the site is the switch: {"open": true, "price": 1999, "shipping": 850, "ships": "within 10 business days"}. Price and
// shipping are in cents (shipping 0 = included), and `ships` finishes the sentence "Ships ...". Nobody can pay unless all are filled in, and each order keeps what its buyer was told.
async function buyDeck(env, origin) {
  const deck = await deckNow();
  if (!env.STRIPE_KEY || !deck.open) return page('Coming soon', `<p>Printed decks aren&rsquo;t on sale yet.</p><p><a href="${SITE}">Back to Parlay Cards</a></p>`, 503);
  const p = PRODUCTS[DECK];
  return checkout(env, p, {
    mode: 'payment',
    success_url: origin + '/thanks?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: SITE,
    expires_at: String(Math.floor(Date.now() / 1000) + 3600), // so nobody pays on old terms
    'shipping_address_collection[allowed_countries][0]': 'US',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(deck.price),
    'line_items[0][price_data][product_data][name]': p.name,
    'line_items[0][price_data][product_data][description]': `54 cards in a card box, printed when you order. Ships ${deck.ships}. Includes the PDF download.`,
    // An ordinary line, because Stripe's own shipping rates may need more permission than the shop's key has.
    ...(deck.shipping && {
      'line_items[1][quantity]': '1',
      'line_items[1][price_data][currency]': 'usd',
      'line_items[1][price_data][unit_amount]': String(deck.shipping),
      'line_items[1][price_data][product_data][name]': 'Shipping in the US',
    }),
    'metadata[product]': DECK,
    'metadata[ships]': deck.ships,
    'payment_intent_data[description]': p.name,
    'payment_intent_data[metadata][product]': DECK,
    'payment_intent_data[metadata][ships]': deck.ships,
    'custom_text[submit][message]': `Your deck ships ${deck.ships}, to US addresses only${deck.shipping ? '' : ', shipping included'}. You can download the PDF right away.`,
  });
}

async function deckNow() {
  const text = await shared('deck.json');
  return text ? JSON.parse(text) : { open: false };
}

async function checkout(env, p, order) {
  // An optional box, so an order that isn't a gift goes through as it always has.
  const gift = {
    'custom_fields[0][key]': 'gift',
    'custom_fields[0][type]': 'text',
    'custom_fields[0][optional]': 'true',
    'custom_fields[0][label][type]': 'custom',
    'custom_fields[0][label][custom]': 'Is it a gift? Their email (we send it right away)', // Stripe allows 50 characters
    'custom_fields[0][text][maximum_length]': '254',
    ...(p.mailed && { 'custom_text[shipping_address][message]': 'If it\'s a gift, enter the address of the person who\'s getting the deck.' }),
  };
  // The codes are made in the Stripe dashboard (README.md). If Stripe won't take them, the gift box or the statement name, the cards still sell without.
  const session = await stripe(env, 'POST', 'checkout/sessions', { ...order, ...gift, ...STATEMENT, ...(p.codes && { allow_promotion_codes: 'true' }) }).catch((e) => {
    console.error('checkout extras', e.message);
    return stripe(env, 'POST', 'checkout/sessions', order);
  });
  return new Response(null, { status: 303, headers: { location: session.url, 'cache-control': 'no-store' } });
}

// Looks a session up at Stripe. Returns { order } once it is paid (or free with a code) and ours, { pending: true } while the money is
// still on its way, or {} for anything else.
async function findOrder(env, id) {
  if (!SESSION.test(id) || id.startsWith('cs_live_') !== isLive(env)) return {};
  const s = await stripe(env, 'GET', 'checkout/sessions/' + id);
  const product = s && s.metadata && Object.hasOwn(PRODUCTS, s.metadata.product) && PRODUCTS[s.metadata.product];
  if (!product || s.status !== 'complete') return {};
  if (s.payment_status !== 'paid' && s.payment_status !== 'no_payment_required') return { pending: true }; // a 100% off code leaves nothing to pay
  const to = s.shipping_details || (s.collected_information && s.collected_information.shipping_details) || {}; // newer Stripe versions moved it
  const a = to.address || {};
  const box = (s.custom_fields || []).find((f) => f.key === 'gift');
  return { order: { id: s.id, product, live: s.livemode, created: s.created, email: (s.customer_details && s.customer_details.email) || '',
    total: s.amount_total || 0, payment: s.payment_intent || '', ships: s.metadata.ships || '', gift: ((box && box.text && box.text.value) || '').trim().toLowerCase(), buyer: (s.customer_details && s.customer_details.name) || '', name: to.name || '', city: [a.city, a.state].filter(Boolean).join(', '),
    address: [to.name, a.line1, a.line2, [[a.city, a.state].filter(Boolean).join(', '), a.postal_code].filter(Boolean).join(' ')].filter(Boolean) } };
}

async function thanks(env, ctx, origin, id) {
  let found;
  try { found = await findOrder(env, id); } catch (e) {
    console.error('thanks', e.message);
    return page('One moment', `<p>We couldn&rsquo;t open your download page just now. If you paid, we&rsquo;ll email you the link.</p><p>You can also reload this page. If nothing arrives, write to ${mailto(env)}.</p>`, 502);
  }
  if (found.pending) return page('Payment on its way', '<p>Your payment hasn&rsquo;t cleared yet. We&rsquo;ll email your download link as soon as it does.</p>');
  if (!found.order) return notFound(env);
  // Coming back to this address days later must not send the email again.
  if (Date.now() / 1000 - found.order.created < RESEND_WINDOW) {
    ctx.waitUntil(sendEmails(env, origin, found.order).catch((e) => console.error('email', e.message))); // the webhook tries again
  }
  return new Response(null, { status: 303, headers: { location: `${origin}/d/${found.order.id}`, 'cache-control': 'no-store' } });
}

async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const d = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function webhook(env, req, origin) {
  const body = await req.text();
  const parts = (req.headers.get('stripe-signature') || '').split(',').map((x) => x.trim().split('='));
  const t = (parts.find((x) => x[0] === 't') || [])[1] || '';
  if (!env.STRIPE_WEBHOOK_SECRET || !(Math.abs(Date.now() / 1000 - Number(t)) <= 300)) return new Response('bad signature', { status: 400 });
  const want = await hmacHex(env.STRIPE_WEBHOOK_SECRET, `${t}.${body}`);
  if (!parts.some((x) => x[0] === 'v1' && same(x[1] || '', want))) return new Response('bad signature', { status: 400 });

  const event = JSON.parse(body);
  // Any error below becomes a 500, and Stripe sends the event again later.
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const { order } = await findOrder(env, event.data.object.id); // the account sells other things too; those are skipped
    if (order) await sendEmails(env, origin, order);
  }
  return new Response('ok');
}

// ---------- email ----------

// The buyer's email, and for a deck one to us with the address to mail it to. One failing never stops the other.
async function sendEmails(env, origin, order) {
  const gift = await giftOf(env, order);
  const sent = await Promise.allSettled([
    gift ? sendGiftNote(env, origin, order, gift) : sendEmail(env, origin, order),
    gift && gift.ok && sendGift(env, origin, order, gift),
    order.product.mailed && sendOrder(env, order, gift),
  ]);
  const failed = sent.find((x) => x.status === 'rejected');
  if (failed) throw failed.reason;
}

async function sendEmail(env, origin, order) {
  if (!order.email) throw new Error('no email address on ' + order.id);
  const values = { link: esc(`${origin}/d/${order.id}`), contact: mailto(env), ships: esc(order.ships), address: order.address.map(esc).join('<br>') };
  const text = order.product.mailed ? (await shared('deck-email.html')) || DECK_MAIL : (await shared('email.html')) || MAIL;
  const words = fill(text, values).replace(/<!--[^]*?-->/g, '');
  await post(env, order, 'parlay-cards-', order.email, plain(words.match(TITLE)[1]), words.replace(TITLE, '').trim());
}

// Tells us what to mail. The order is also in the Stripe dashboard, where it can be refunded.
async function sendOrder(env, order, gift) {
  const pay = order.payment ? `https://dashboard.stripe.com/${order.live ? '' : 'test/'}payments/${encodeURIComponent(order.payment)}` : '';
  await post(env, order, 'parlay-cards-order-', env.ORDERS || contact(env), `New deck order${gift ? ' (gift)' : ''}: ${order.name}, ${order.city}`.replace(/\s+/g, ' '), `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5">
<p><b>Mail 1 printed deck to:</b></p>
<p style="font-size:20px">${order.address.map(esc).join('<br>') || 'No address. Look in Stripe.'}</p>
<p>We promised it ships ${esc(order.ships)}. Ordered ${new Date(order.created * 1000).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'long', month: 'long', day: 'numeric' })}.</p>
${gift ? `<p><b>This is a gift</b> from ${esc(order.buyer || order.email)}.<br>The PDF goes to: ${esc(gift.to)}${gift.ok ? '' : ' (not a working email address; the buyer has been asked to fix it)'}</p>
` : ''}<p>Paid: ${dollars(order.total)}<br>Buyer: ${esc([order.buyer, order.email].filter(Boolean).join(', '))}</p>
${pay && `<p><a href="${esc(pay)}">Open this order in Stripe</a></p>`}
</div>`);
}

// The key makes Resend drop a repeat, so the webhook and the thank-you page can both ask for the same email.
async function post(env, order, key, to, subject, html, again = '') {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_KEY}`, 'content-type': 'application/json', 'idempotency-key': key + order.id + again },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'Parlay Cards <missioncontrol@thegamebureau.com>',
      to: [to],
      reply_to: contact(env),
      subject: (order.live ? '' : 'TEST: ') + subject,
      text: plain(html),
      html,
    }),
  });
  if (r.ok) return;
  const why = await r.text();
  if (r.status === 409 && why.includes('invalid_idempotent_request')) return; // already sent, with the words as they were a moment ago
  throw new Error(`email ${r.status}: ${why.slice(0, 200)}`);
}

const TITLE = /<title>([^<]+)<\/title>/i;

// The plain text version: each link is followed by its address, and each paragraph stands alone.
const plain = (html) => html.replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([^]*?)<\/a>/gi, (_, url, label) => (url.startsWith('mailto:') ? label : `${label}: ${url}`))
  .replace(/\s+/g, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h1|h2|li|div)>/gi, '\n\n').replace(/<[^>]*>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&rsquo;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();

// Only sent when email.html on the site can't be used.
const MAIL = `<title>Your Parlay Cards download</title>
<p>Thank you for buying Parlay Cards.</p>
<p><a href="{{link}}">Download the cards</a></p>
<p>Print them on card stock at 100% size, on both sides, flipped on the long edge.</p>
<p>Keep this email so you can download the cards again.</p>
<p>Questions: {{contact}}</p>`;

// Only sent when deck-email.html on the site can't be used.
const DECK_MAIL = `<title>Your Parlay Cards deck is ordered</title>
<p>Thank you for ordering a Parlay Cards deck. It ships {{ships}}, to:</p>
<p>{{address}}</p>
<p>If the address is wrong, reply to this email right away.</p>
<p>Your deck comes with the PDF: <a href="{{link}}">Download the cards</a></p>
<p>Questions: {{contact}}</p>`;

// ---------- gifts ----------

// A buyer who types an email address in the gift box at checkout is sending the cards to someone else. That person gets the email with the
// cards, at a link of their own (/g/...) that shows nothing about the order, and the buyer gets a note. The buyer's own page can send the
// gift again or to another address, which turns off the link that went to the old one. The address is used for nothing else.
// In the private bucket: gifts/links/<token> holds the order's id, and gifts/sent/<hash of the id> the corrected address and how often it was sent.
const GIFT_RESENDS = 3;
const giftToken = (order, to) => sha256(`gift ${order.id} ${to}`);
const giftFile = async (order) => 'gifts/sent/' + (await sha256(order.id));

// null when it isn't a gift. `ok` is false when what they typed can't be an email address.
async function giftOf(env, order) {
  if (!order.gift || order.gift === order.email.toLowerCase()) return null; // buyers who type their own address want the cards themselves
  const saved = await env.FILES.get(await giftFile(order));
  const { to, n } = saved ? JSON.parse(await new Response(saved.body).text()) : { to: order.gift, n: 0 };
  return { to, n, ok: to.length <= 254 && EMAIL.test(to), token: await giftToken(order, to) };
}

// The buyer's name as they gave it to Stripe, without anything that could turn our email into someone else's message.
const giver = (order) => (/^[\p{L}\p{M} .,'\u2019-]{2,40}$/u.test(order.buyer) && !/\.\p{L}{2}/u.test(order.buyer) ? order.buyer : 'A friend');

async function giftMail(env, order, file, backup, key, to, values, again) {
  const words = fill(((await shared(file)) || backup).replace(/<!--[^]*?-->/g, ''), { // the note in the file names {{#deck}} and the rest, so it goes first
    contact: mailto(env), ships: esc(order.ships), deck: order.product.mailed, download: !order.product.mailed, from: esc(giver(order)), ...values });
  await post(env, order, key, to, plain(words.match(TITLE)[1]), words.replace(TITLE, '').trim(), again);
}

async function sendGift(env, origin, order, gift) {
  await env.FILES.put('gifts/links/' + gift.token, order.id); // before the email, so its link always works
  await giftMail(env, order, 'gift-email.html', GIFT_MAIL, 'parlay-cards-gift-', gift.to, { link: esc(`${origin}/g/${gift.token}`) }, gift.n ? '-' + gift.n : '');
}

async function sendGiftNote(env, origin, order, gift) {
  if (!order.email) throw new Error('no email address on ' + order.id);
  await giftMail(env, order, 'gift-sent-email.html', GIFT_NOTE, 'parlay-cards-', order.email,
    { link: esc(`${origin}/d/${order.id}`), to: esc(gift.to), ok: gift.ok, bad: !gift.ok, address: order.address.map(esc).join('<br>') });
}

async function giftAgain(env, req, origin, id) {
  const { order } = await findOrder(env, id);
  const gift = order && (await giftOf(env, order));
  if (!gift) return notFound(env);
  const back = `<p><a href="/d/${order.id}">Back to your order</a></p>`;
  if (gift.n >= GIFT_RESENDS) return page('Need a hand?', `<p>This gift has been sent a few times already. Write to ${mailto(env)} and we&rsquo;ll sort it out.</p>${back}`, 429);
  const to = (new URLSearchParams((await req.text()).slice(0, 2000)).get('email') || '').trim().toLowerCase();
  if (to.length > 254 || !EMAIL.test(to)) return page('Check the address', `<p>That doesn&rsquo;t look like an email address, so nothing was sent.</p>${back}`, 400);
  const next = { to, n: gift.n + 1, token: await giftToken(order, to) };
  await sendGift(env, origin, order, next);
  await env.FILES.put(await giftFile(order), JSON.stringify({ to, n: next.n }));
  return new Response(null, { status: 303, headers: { location: `${origin}/d/${order.id}`, ...PRIVATE } });
}

// What the buyer of a gift sees.
function giftPage(env, origin, order, gift) {
  const link = `${origin}/g/${gift.token}`;
  return page(order.product.mailed ? 'Your gift is ordered' : gift.ok ? 'Your gift is sent' : 'Almost done', `${order.live ? '' : '<p class="test">Test order. The file is a stand-in.</p>'}
${order.product.mailed ? `<p>The deck ships ${esc(order.ships)}. The mailing address is in your email. If it&rsquo;s wrong, write to ${mailto(env)} right away.</p>` : ''}
${gift.ok ? `<p>We emailed the ${order.product.mailed ? 'PDF' : 'cards'} to <strong>${esc(gift.to)}</strong>, from &ldquo;${esc(giver(order))}&rdquo;.</p>
<p>You can also send them this link yourself:<br><a class="long" href="${esc(link)}">${esc(link)}</a></p>
<h2>Wrong address, or it didn&rsquo;t arrive?</h2>
<p>Fix the address if you need to, and we&rsquo;ll send it again. If the address changes, the old link stops working.</p>`
    : `<p>You wrote <strong>${esc(gift.to)}</strong> in the gift box, and we can&rsquo;t email that. Who should get the ${order.product.mailed ? 'PDF' : 'cards'}?</p>`}
<form method="post" action="/d/${order.id}/gift"><label for="email">Their email address</label>
<input id="email" name="email" type="email" required maxlength="254" value="${gift.ok ? esc(gift.to) : ''}">
<button class="button">${gift.ok ? 'SEND IT AGAIN' : 'SEND THE GIFT'}</button></form>
${gift.ok ? '' : `<p>Not a gift? <a href="/d/${order.id}/pdf">Download the cards</a> yourself.</p>`}
<p class="small">Questions? Write to ${mailto(env)}.</p>`);
}

// The page behind the link in the gift email. A link sent to an address the buyer has since changed opens nothing.
async function openGift(env, req, token, pdf) {
  const kept = await env.FILES.get('gifts/links/' + token);
  const id = kept ? await new Response(kept.body).text() : '';
  const { order } = id ? await findOrder(env, id) : {};
  const gift = order && (await giftOf(env, order));
  if (!gift || gift.token !== token) return notFound(env);
  if (pdf) return sendFile(env, req, order);
  const link = `/g/${token}/pdf`;
  const top = `<h1>You got a gift</h1><p>${esc(giver(order))} got you ${order.product.mailed ? `a Parlay Cards deck. It ships ${esc(order.ships)}. Here are the cards to print while you wait.` : 'Parlay Cards, a card game to play while you watch American football. Print them, cut them out and play.'}</p>`;
  const body = shared('download.html').then((html) => (order.live ? '' : '<p class="test">Test order. The file is a stand-in.</p>')
    + fill((html || SIMPLE).replace(/<h1>[^<]*<\/h1>\s*<p>[^]*?<\/p>/, () => top), { pdf: link, contact: mailto(env) }));
  return page('', body, 200, link);
}

// Only sent when gift-email.html (to the person getting the gift) or gift-sent-email.html (to the buyer) on the site can't be used.
const GIFT_MAIL = `<title>{{from}} sent you Parlay Cards</title>
<p>{{from}} got you {{#deck}}a printed deck of {{/deck}}Parlay Cards, a card game to play while you watch American football.</p>
{{#deck}}<p>Your deck ships {{ships}}. It comes with a PDF, so you can print a set and play while you wait.</p>{{/deck}}
<p><a href="{{link}}">Download the cards</a></p>
<p>Questions: {{contact}}</p>`;
const GIFT_NOTE = `<title>Your Parlay Cards gift</title>
<p>Thank you for giving Parlay Cards.</p>
{{#ok}}<p>We emailed the PDF to {{to}}.</p>{{/ok}}{{#bad}}<p>We couldn't email your gift to "{{to}}". Open your order to fix the address.</p>{{/bad}}
{{#deck}}<p>The deck ships {{ships}}, to:</p><p>{{address}}</p><p>If the address is wrong, reply to this email right away.</p>{{/deck}}
<p><a href="{{link}}">Open your order</a></p>
<p>Questions: {{contact}}</p>`;

// ---------- download ----------

async function downloadPage(env, origin, id) {
  const { order, pending } = await findOrder(env, id);
  if (pending) return page('Payment on its way', '<p>Your payment hasn&rsquo;t cleared yet. We&rsquo;ll email your download link as soon as it does.</p>');
  if (!order) return notFound(env);
  const gift = await giftOf(env, order);
  if (gift) return giftPage(env, origin, order, gift);
  const pdf = `/d/${order.id}/pdf`;
  const test = order.live ? '' : '<p class="test">Test order. The file is a stand-in.</p>';
  const body = shared('download.html').then((html) => test + fill(order.product.mailed ? (html || SIMPLE).replace(/<h1>[^<]*<\/h1>/, () => DECK_TOP) : html || SIMPLE, { ships: esc(order.ships), pdf, email: esc(order.email), contact: mailto(env) }));
  return page('', body, 200, pdf);
}

// Takes the place of the download page's title for someone who ordered a deck. No address here, because buyers may pass this link around.
const DECK_TOP = `<h1>Your deck is ordered</h1>
<p>It ships {{ships}}. The address you gave us is in your email. If it's wrong, write to {{contact}} right away.</p>
<h2>Print a set while you wait</h2>`;

// Puts the order's details into the shared words. {{#email}}...{{/email}} is dropped when we have no address, and the same goes for the rest.
// One can sit inside another.
const parts = (html, values) => html.replace(/\{\{#([a-z]+)\}\}([^]*?)\{\{\/\1\}\}/g, (_, name, inside) => (values[name] ? parts(inside, values) : ''));
const fill = (html, values) => parts(html, values)
  .replace(/\{\{(pdf|link|email|contact|ships|address|from|to)\}\}/g, (_, name) => values[name]);

// Only shown when download.html on the site can't be used.
const SIMPLE = `<h1>Your cards are ready</h1>
<p>Thank you for buying Parlay Cards.{{#email}} We&rsquo;re also emailing this link to <strong>{{email}}</strong>.{{/email}}</p>
<p><a class="button" href="{{pdf}}">DOWNLOAD THE CARDS</a></p>
<p class="sorry">Sorry about all the ink you&rsquo;re about to use.</p>
<ul><li>Use card stock, and print at 100% or &ldquo;Actual size&rdquo;.</li><li>Print on both sides and flip on the long edge, so the backs line up.</li></ul>
<p class="small">Can&rsquo;t find the email? Check your spam folder, or write to {{contact}}.</p>`;

async function download(env, req, id) {
  const { order } = await findOrder(env, id);
  return order ? sendFile(env, req, order) : notFound(env);
}

async function sendFile(env, req, order) {
  const f = order.product.file;
  const file = await env.FILES.get((order.live ? '' : 'TEST-') + f.key);
  if (!file) {
    console.error('missing file', f.key);
    return page('File not ready', `<p>That file isn&rsquo;t available right now. Write to ${mailto(env)} and we&rsquo;ll send it to you.</p>`, 503);
  }
  if (req.method === 'HEAD') await file.body.cancel();
  return new Response(req.method === 'HEAD' ? null : file.body, {
    headers: { 'content-type': f.type, 'content-length': String(file.size), 'content-disposition': `attachment; filename="${f.name}"`, ...PRIVATE },
  });
}

// ---------- sign-ups for release news ----------

// Kept in the same private bucket, apart from orders: one small file per address, named by its hash so the same address
// is only kept once, and signups.csv, the whole list, rebuilt after each new one. Nothing here can be read through the
// Worker; it is only in the Cloudflare dashboard. No email is sent.
const FORM_SITES = ['https://thegamebureau.com', 'https://parlaycards.net', 'https://www.parlaycards.net'];
const EMAIL = /^[a-z0-9_][a-z0-9._%+'-]*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/; // also keeps out commas and spreadsheet formulas
const PER_VISITOR = 20; // tries an hour from one connection, enough for a watch party on one wifi
const PER_DAY = 500; // new addresses
const tries = new Map(); // forgotten when Cloudflare restarts the Worker; PER_DAY is the firm limit

function tooMany(ip) {
  const hour = Math.floor(Date.now() / 3600000);
  if (tries.size > 5000) tries.clear();
  const t = tries.get(ip);
  const n = t && t.hour === hour ? t.n + 1 : 1;
  tries.set(ip, { hour, n });
  return n > PER_VISITOR;
}

async function signup(env, ctx, req) {
  const from = req.headers.get('origin');
  const answer = (status) => Response.json({ ok: status === 200 }, { status, headers: { 'access-control-allow-origin': FORM_SITES.includes(from) ? from : FORM_SITES[0], vary: 'origin', 'cache-control': 'no-store' } });
  try {
    if (!FORM_SITES.includes(from)) return answer(403);
    if (tooMany(req.headers.get('cf-connecting-ip') || '')) return answer(429);
    if (!(Number(req.headers.get('content-length')) <= 2000)) return answer(400);
    const form = new URLSearchParams((await req.text()).slice(0, 2000));
    if (form.get('website')) return answer(200); // a hidden box that only bots fill in; they are told it worked
    const email = (form.get('email') || '').trim().toLowerCase();
    if (email.length > 254 || !EMAIL.test(email)) return answer(400);

    const key = `signups/${await sha256(email)}`;
    if (await env.FILES.head(key)) return answer(200);
    const now = new Date().toISOString();
    const list = await env.FILES.head('signups.csv');
    const today = list && list.customMetadata && list.customMetadata.day === now.slice(0, 10) ? Number(list.customMetadata.count) : 0;
    if (today >= PER_DAY) { console.error('signup', 'daily limit reached'); return answer(503); }
    await env.FILES.put(key, '', { customMetadata: { email, at: now } });
    ctx.waitUntil(writeList(env, now.slice(0, 10)).catch((e) => console.error('signups.csv', e.message))); // the next sign-up writes it again
    return answer(200);
  } catch (e) {
    console.error('signup', e.message);
    return answer(500);
  }
}

async function writeList(env, day) {
  const rows = [];
  let cursor;
  do {
    const part = await env.FILES.list({ prefix: 'signups/', include: ['customMetadata'], cursor });
    for (const o of part.objects) if (o.customMetadata && o.customMetadata.email) rows.push(o.customMetadata);
    cursor = part.truncated ? part.cursor : undefined;
  } while (cursor);
  rows.sort((a, b) => (a.at < b.at ? -1 : 1));
  await env.FILES.put('signups.csv', ['email,signed_up', ...rows.map((r) => `${r.email},${r.at}`)].join('\n') + '\n', {
    httpMetadata: { contentType: 'text/csv' }, customMetadata: { day, count: String(rows.filter((r) => r.at.startsWith(day)).length) },
  });
}

async function sha256(text) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- pages ----------

const PRIVATE = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' };
// No scripts run on these pages, whatever the shared files hold.
const CSP = "default-src 'none'; style-src 'unsafe-inline' https://thegamebureau.com; img-src https://thegamebureau.com data:; font-src https://thegamebureau.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const mailto = (env) => `<a href="mailto:${esc(contact(env))}">${esc(contact(env))}</a>`;
const notFound = (env) => page('Nothing here', `<p>This link doesn&rsquo;t open anything. If you bought the cards, use the link in your email, or write to ${mailto(env)}.</p>`, 404);

// The nav header, the download page's words, the email and the line at checkout come from files on the site, so a change there shows up here within
// 5 minutes. They are plain HTML and CSS (checkout.txt is one line of plain text). If one is missing, slow or not what we expect, the shop uses the last good copy,
// or else its own simple version.
const LOGO = `<a href="${SITE}"><img class="logo" src="${FILES_AT}images/logo-overlap.svg" alt="Parlay Cards"></a>`;
const SHARED = {
  'header.html': (html) => /<header[\s>][^]*<\/header>/i.test(html),
  'checkout.txt': (text) => text.length > 9 && text.length < 200 && !/[<>{}\n]/.test(text),
  'email.html': (html) => html.includes('href="{{link}}"') && /<title>[^<]+<\/title>/i.test(html) && !/\{\{(?!(link|contact)\}\})/.test(html),
  'deck-email.html': (html) => ['href="{{link}}"', '{{address}}', '{{ships}}'].every((x) => html.includes(x)) && /<title>[^<]+<\/title>/i.test(html) && !/\{\{(?!(link|contact|address|ships)\}\})/.test(html),
  'gift-email.html': (html) => html.includes('href="{{link}}"') && html.includes('{{from}}') && /<title>[^<]+<\/title>/i.test(html) && !/\{\{(?!([#/]?(deck|download)|link|contact|from|ships)\}\})/.test(html),
  'gift-sent-email.html': (html) => ['href="{{link}}"', '{{to}}', '{{#bad}}', '{{address}}'].every((x) => html.includes(x)) && /<title>[^<]+<\/title>/i.test(html) && !/\{\{(?!([#/]?(deck|download|ok|bad)|link|contact|to|from|ships|address)\}\})/.test(html),
  'deck.json': (text) => {
    const d = JSON.parse(text);
    return d.open === false || (d.open === true && Number.isInteger(d.price) && d.price >= 500 && d.price <= 10000 && Number.isInteger(d.shipping) && d.shipping >= 0 && d.shipping <= 3000 && typeof d.ships === 'string' && /^[A-Za-z0-9 ,.-]{6,80}$/.test(d.ships));
  },
  'download.html': (html) => html.includes('href="{{pdf}}"') && !/\{\{(?!(pdf|contact|email|#email|\/email)\}\})/.test(html),
};
const lastGood = {};
async function shared(name) {
  try {
    const r = await fetch(`${FILES_AT}${name}?t=${Math.floor(Date.now() / 300000)}`, { signal: AbortSignal.timeout(1500) }); // the site is cached for 4 hours; this asks for a new copy every 5 minutes
    const html = r.ok ? (await r.text()).trim() : '';
    if (!SHARED[name](html) || /<!doctype|<body|<script/i.test(html) || html.length > 100000) throw new Error(`not usable (${r.status})`);
    lastGood[name] = html.replaceAll('href="' + FILES_AT, 'href="' + SITE).replaceAll(OLD_SHOP, SHOP); // links lead to the addresses buyers know
  } catch (e) { console.warn(name, e.message); }
  return lastGood[name] || '';
}

// `file` is the buyer's own PDF: on their page the header's print button gets that instead of selling it to them again.
// `body` can be a promise, so both shared files load at once. No title means the body brings its own.
async function page(title, body, status = 200, file = '') {
  let header;
  [header, body] = await Promise.all([shared('header.html'), body]);
  if (file) header = header.replace(/(<a\b[^>]*\bid="download"[^>]*\bhref=")[^"]*/, (_, a) => a + file);
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Parlay Cards</title><meta name="robots" content="noindex"><meta name="theme-color" content="#179B46">
<link rel="icon" href="${FILES_AT}favicon.ico">
<style>
@font-face { font-family: Head; src: url("${FILES_AT}fonts/SairaCondensed-Bold.ttf"); font-display: swap; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: #179B46; color: #16181A; font: 1.125rem/1.5 Inter, system-ui, sans-serif; }
main { max-width: 560px; margin: 40px auto; width: calc(100% - 40px); background: #fff; border-radius: 14px; padding: 28px; }
.logo { display: block; height: 56px; margin: 0 auto 12px; }
h1 { font: 700 2.5rem/1.05 Head, Impact, sans-serif; text-align: center; margin: 0 0 18px; }
a { color: #16181A; }
.button { display: block; padding: 18px; border: 2px solid #16181A; border-radius: 8px; background: #FFCD00; color: #16181A; font: 700 1.6rem/1.1 Head, Impact, sans-serif; text-align: center; text-decoration: none; }
.button:hover { filter: brightness(1.06); }
:focus-visible { outline: 3px solid #16181A; outline-offset: 3px; }
li { margin: .3rem 0; }
.sorry { text-align: center; font-weight: 700; }
.small { font-size: 1rem; }
h2 { font: 700 1.6rem/1.1 Head, Impact, sans-serif; margin: 28px 0 10px; }
.long { overflow-wrap: anywhere; font-size: .9rem; }
label { display: block; font-weight: 700; }
input { width: 100%; padding: 12px; margin: 6px 0 12px; border: 2px solid #16181A; border-radius: 8px; font: inherit; }
button.button { width: 100%; cursor: pointer; }
.test { font-weight: 700; }
</style></head><body>${header}<main>${header ? '' : LOGO}${title ? `<h1>${title}</h1>` : ''}${body}</main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, ...PRIVATE } });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const get = req.method === 'GET' || req.method === 'HEAD';
    const old = url.origin === OLD_SHOP;
    const origin = old ? SHOP : url.origin;
    try {
      if (old && get && path !== '/status') return new Response(null, { status: 302, headers: { location: SHOP + url.pathname + url.search, ...PRIVATE } });
      if (path === '/' && get) return Response.redirect(SITE, 302);
      if (path === '/buy' && req.method === 'GET') return await buy(env, origin);
      if (path === '/deck' && req.method === 'GET') return await buyDeck(env, origin);
      if (path === '/thanks' && req.method === 'GET') return await thanks(env, ctx, origin, url.searchParams.get('session_id') || '');
      if (path === '/stripe' && req.method === 'POST') return await webhook(env, req, origin);
      if (path === '/signup' && req.method === 'POST') return await signup(env, ctx, req);
      if (path === '/status' && req.method === 'GET') {
        return Response.json({ mode: env.STRIPE_KEY ? (isLive(env) ? 'live' : 'test') : 'no Stripe key', price: dollars(PRODUCTS[DOWNLOAD].price),
          webhook: !!env.STRIPE_WEBHOOK_SECRET, resend: !!env.RESEND_KEY, files: !!env.FILES,
          gifts: true, deck: await deckNow() });
      }
      const g = path.match(/^\/g\/([0-9a-f]{64})(\/pdf)?$/);
      if (g && get) return await openGift(env, req, g[1], !!g[2]);
      const again = path.match(/^\/d\/(cs_[A-Za-z0-9_]+)\/gift$/);
      if (again && req.method === 'POST') return await giftAgain(env, req, origin, again[1]);
      const m = path.match(/^\/d\/(cs_[A-Za-z0-9_]+)(\/pdf)?$/);
      if (m && get) return m[2] ? await download(env, req, m[1]) : await downloadPage(env, origin, m[1]);
    } catch (e) {
      console.error(path, e.message);
      return page('Something went wrong', `<p>Please try again in a minute, or write to ${mailto(env)}.</p>`, 500);
    }
    return notFound(env);
  },
};
