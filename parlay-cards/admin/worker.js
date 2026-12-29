// Parlay Cards admin: a private, read-only page with sales, decks to mail, sign-ups and links (Cloudflare Worker).
//
//   GET /             the page
//   GET /signups.csv  the sign-up list
//
// Two locks. Cloudflare Access asks for a sign-in before this code runs, on every address the Worker has. Then this code
// checks for itself that Access did that, and that the person is ADMIN_EMAIL. If Access is ever switched off, or a setting is
// missing, everyone gets the same "Private" page. Nothing here can change, refund or send anything.
//
// Settings on the Worker, never in this repo, which is public (README.md has the steps):
//   Access   on for all traffic to this Worker
//   Secret   ADMIN_EMAIL   the one address that may come in
//   Secret   STRIPE_KEY    its own restricted key, read only (not the shop's)
//   Secret   LINKS         optional: private links, as [["Name", "https://..."], ...]
//   Binding  FILES         R2 bucket parlay-cards-files; only signups.csv is read

const DOWNLOAD = 'parlay-cards-download';
const DECK = 'parlay-cards-deck';
const STRIPE_VERSION = '2024-06-20'; // the same as the shop's
const PAGES = 20; // of 100 checkouts each; the free plan allows 50 requests a visit
const ZONE = 'America/Chicago';
// On the public site, not here, because a phone may fetch it without the sign-in. It shows nothing private.
const ICON = 'https://thegamebureau.com/parlay-cards/images/admin-touch-icon.png';
const LINKS = [
  ['Stripe: payments and refunds', 'https://dashboard.stripe.com/payments'],
  ['Stripe: payouts to the bank', 'https://dashboard.stripe.com/payouts'],
  ['Stripe: discount codes', 'https://dashboard.stripe.com/coupons'],
  ['Cloudflare: the shop, this page, the domain', 'https://dash.cloudflare.com/'],
  ['Resend: emails sent to buyers', 'https://resend.com/emails'],
  ['Supabase: the online game', 'https://supabase.com/dashboard/projects'],
  ['GitHub: the website files', 'https://github.com/the-game-bureau/the-game-bureau.github.io'],
  ['The website', 'https://parlaycards.net/'],
];

const HEADERS = {
  'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff',
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https://thegamebureau.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const dollars = (cents) => '$' + (cents / 100).toFixed(2);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const day = (seconds) => new Date(seconds * 1000).toLocaleDateString('en-CA', { timeZone: ZONE }); // 2026-12-29
const when = (seconds) => new Date(seconds * 1000).toLocaleString('en-US', { timeZone: ZONE, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

async function allowed(env, ctx) {
  try {
    const want = (env.ADMIN_EMAIL || '').trim().toLowerCase();
    if (!want || !ctx.access) return false;
    const who = await ctx.access.getIdentity();
    return !!who && typeof who.email === 'string' && who.email.trim().toLowerCase() === want;
  } catch (e) {
    console.error('access', e.message);
    return false;
  }
}

// ---------- Stripe ----------

async function list(env, after, refunds) {
  const q = new URLSearchParams({ limit: '100', status: 'complete' });
  if (after) q.set('starting_after', after);
  if (refunds) q.set('expand[]', 'data.payment_intent.latest_charge');
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions?' + q, { headers: { authorization: `Bearer ${env.STRIPE_KEY}`, 'stripe-version': STRIPE_VERSION } });
  const o = await r.json();
  if (!r.ok) throw new Error(`stripe ${r.status}: ${(o.error && o.error.message) || ''}`.slice(0, 300));
  return o;
}

async function sales(env) {
  if (!env.STRIPE_KEY) return { problem: 'Sales aren’t connected yet. The page needs its Stripe key.' };
  if (!/^rk_/.test(env.STRIPE_KEY)) return { problem: 'Sales are off, because the Stripe key here isn’t a restricted one. Replace it with a read-only restricted key.' };
  let refunds = true, after, more = true, orders = [];
  try {
    for (let n = 0; more && n < PAGES; n++) {
      const part = await list(env, after, refunds).catch((e) => {
        if (!refunds) throw e;
        console.error('refunds', e.message); // most likely the key may not read charges
        refunds = false;
        return list(env, after, false);
      });
      orders.push(...part.data);
      more = part.has_more && part.data.length > 0;
      if (more) after = part.data.at(-1).id;
    }
  } catch (e) {
    console.error('sales', e.message);
    return { problem: 'Stripe didn’t answer just now. Reload in a minute, or look in Stripe.' };
  }
  // The account sells other things too. Those are left out, and so is anything not paid for yet.
  orders = orders.filter((s) => s.metadata && [DOWNLOAD, DECK].includes(s.metadata.product) && ['paid', 'no_payment_required'].includes(s.payment_status)).map(order);
  return { orders, refunds, more, test: env.STRIPE_KEY.startsWith('rk_test_') };
}

function order(s) {
  const pay = s.payment_intent;
  const charge = (pay && typeof pay === 'object' && pay.latest_charge) || {};
  const to = s.shipping_details || (s.collected_information && s.collected_information.shipping_details) || {};
  const a = to.address || {};
  const buyer = (s.customer_details && s.customer_details.email) || '';
  const field = (s.custom_fields || []).find((f) => f.key === 'gift'); // the shop's gift box, typed by the buyer
  const gift = ((field && field.text && field.text.value) || '').trim();
  const total = s.amount_total || 0;
  const back = charge.amount_refunded || 0;
  return {
    created: s.created, deck: s.metadata.product === DECK, total, back, gone: total > 0 && back >= total, disputed: !!charge.disputed,
    email: buyer, gift: gift.toLowerCase() === buyer.trim().toLowerCase() ? '' : gift, ships: s.metadata.ships || '',
    pay: (pay && (pay.id || pay)) || '', live: s.livemode,
    address: [to.name, a.line1, a.line2, [[a.city, a.state].filter(Boolean).join(', '), a.postal_code].filter(Boolean).join(' ')].filter(Boolean),
  };
}

// ---------- the page ----------

const stripeLink = (o) => (o.pay ? `<a href="https://dashboard.stripe.com/${o.live ? '' : 'test/'}payments/${encodeURIComponent(o.pay)}">Open in Stripe</a>` : '');

function salesPart(s) {
  if (s.problem) return `<section><h2>Sales</h2><p class="note">${esc(s.problem)}</p></section>`;
  const now = Date.now() / 1000;
  const tile = (label, some) => {
    const paid = some.filter((o) => o.total > 0 && !o.gone);
    const free = some.filter((o) => o.total === 0).length;
    return `<div class="tile"><b>${dollars(some.reduce((n, o) => n + o.total - o.back, 0))}</b><span>${label}</span>
<small>${count(paid.filter((o) => !o.deck).length, 'download')}, ${count(paid.filter((o) => o.deck).length, 'deck')}${free ? `<br>${free} free with a code` : ''}</small></div>`;
  };
  const decks = s.orders.filter((o) => o.deck && !o.gone).reverse(); // oldest first, the order to mail them in
  return `<section><h2>Sales</h2>
${s.test ? '<p class="note">These are test orders, not real money.</p>' : ''}
<div class="tiles">${tile('Today', s.orders.filter((o) => day(o.created) === day(now)))}${tile('Last 7 days', s.orders.filter((o) => o.created > now - 7 * 86400))}${tile('All time', s.orders)}</div>
<p class="small">Before Stripe’s fees. Refunds are ${s.refunds ? 'taken off' : '<b>not</b> taken off, because this page’s Stripe key can’t see them'}.${s.more ? ' Older sales are only in Stripe.' : ''}</p></section>
<section><h2>Deck orders</h2>
${s.refunds ? '' : '<p class="note">Check each one in Stripe before mailing. This page can’t see refunds.</p>'}
${decks.length ? decks.map((o) => `<article><p class="address">${o.address.map(esc).join('<br>') || 'No address. Look in Stripe.'}</p>
<p class="small">Ordered ${esc(when(o.created))}. Promised ${esc(o.ships || 'no date')}. Paid ${dollars(o.total)}${o.back ? `, ${dollars(o.back)} refunded` : ''}.${o.disputed ? ' <b>The buyer disputed this payment.</b>' : ''}<br>${o.gift ? `<b>A gift</b> from ${esc(o.email)}. Email given for the recipient: ${esc(o.gift)}` : esc(o.email)}<br>${stripeLink(o)}</p></article>`).join('') : '<p>No deck orders yet.</p>'}</section>
<section><h2>Latest orders</h2>
${s.orders.length ? `<ul class="rows">${s.orders.slice(0, 25).map((o) => `<li><span>${esc(when(o.created))}<br><small>${esc(o.email)}</small></span><span class="right">${o.deck ? 'Deck' : 'Download'}${o.gift ? ' gift' : ''}, ${o.total ? dollars(o.total) : 'free'}${o.gone ? '<br><b>Refunded</b>' : ''}${o.disputed ? '<br><b>Disputed</b>' : ''}<br><small>${stripeLink(o)}</small></span></li>`).join('')}</ul>` : '<p>No orders yet.</p>'}</section>`;
}

async function signupsPart(env) {
  try {
    const file = await env.FILES.get('signups.csv');
    const rows = file ? (await file.text()).trim().split('\n').slice(1).map((r) => r.split(',')) : [];
    return `<section><h2>Sign-ups for news</h2><p><b>${rows.length}</b> ${rows.length === 1 ? 'person' : 'people'} on the list.${rows.length ? ' <a href="/signups.csv">Download the list</a>' : ''}</p>
${rows.length ? `<ul class="rows">${rows.slice(-10).reverse().map(([email, at]) => `<li><span>${esc(email)}</span><span class="right"><small>${esc(when(Date.parse(at) / 1000))}</small></span></li>`).join('')}</ul>` : ''}</section>`;
  } catch (e) {
    console.error('signups', e.message);
    return '<section><h2>Sign-ups for news</h2><p class="note">The list couldn’t be opened just now.</p></section>';
  }
}

function linksPart(env) {
  let mine = [];
  try { mine = JSON.parse(env.LINKS || '[]').filter((x) => Array.isArray(x) && /^https:\/\//.test(x[1])); } catch (e) { console.error('LINKS', e.message); }
  return `<section><h2>Places to sign in</h2><ul class="links">${[...LINKS, ...mine].map(([name, url]) => `<li><a href="${esc(url)}">${esc(name)}</a></li>`).join('')}</ul></section>`;
}

const page = (title, body, status = 200) => new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="theme-color" content="#179B46"><link rel="icon" href="${ICON}"><link rel="apple-touch-icon" href="${ICON}"><meta name="apple-mobile-web-app-title" content="Parlay Admin">
<style>
* { box-sizing: border-box; }
body { margin: 0; background: #F1F3F1; color: #16181A; font: 1.0625rem/1.5 system-ui, sans-serif; }
header { background: #179B46; color: #fff; }
header div { max-width: 720px; margin: auto; padding: 14px 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
header h1 { margin: 0; font-size: 1.25rem; } header a { color: #fff; }
main { max-width: 720px; margin: auto; padding: 16px; }
section { background: #fff; border-radius: 10px; padding: 16px; margin: 0 0 16px; }
h2 { margin: 0 0 10px; font-size: 1.15rem; } p { margin: 0 0 8px; }
a { color: #0B6B2E; }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 10px; }
.tile { border: 1px solid #D5DAD5; border-radius: 8px; padding: 12px; } .tile b { display: block; font-size: 1.7rem; line-height: 1.2; } .tile span, .tile small { display: block; }
small, .small { font-size: .9rem; color: #4A504C; } .note { background: #FFF3C4; padding: 10px 12px; border-radius: 8px; }
article { border-top: 1px solid #D5DAD5; padding: 12px 0 4px; } .address { font-size: 1.15rem; user-select: all; }
ul { list-style: none; margin: 0; padding: 0; } .rows li { display: flex; justify-content: space-between; gap: 12px; border-top: 1px solid #D5DAD5; padding: 10px 0; overflow-wrap: anywhere; } .right { text-align: right; flex: none; }
.links a { display: block; padding: 12px 0; border-top: 1px solid #D5DAD5; } .links li:first-child a { border: 0; }
</style></head><body>${body}</body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...HEADERS } });

export default {
  async fetch(req, env, ctx) {
    // First, before anything is looked up. The answer never says which check failed.
    if (!(await allowed(env, ctx))) return page('Private', '<main><section><h2>Private</h2><p>This page isn’t open to you.</p></section></main>', 403);
    if (req.method !== 'GET') return new Response('Read only', { status: 405, headers: { allow: 'GET', ...HEADERS } });
    const path = new URL(req.url).pathname;
    try {
      if (path === '/signups.csv') {
        const file = await env.FILES.get('signups.csv');
        return new Response(file ? file.body : 'email,signed_up\n', { headers: { ...HEADERS, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="signups.csv"' } });
      }
      if (path !== '/') return page('Nothing here', '<main><section><h2>Nothing here</h2><p><a href="/">Back to the admin page</a></p></section></main>', 404);
      const [s, people] = await Promise.all([sales(env), signupsPart(env)]);
      return page('Parlay Cards admin', `<header><div><h1>Parlay Cards admin</h1><a href="/cdn-cgi/access/logout">Sign out</a></div></header><main>${salesPart(s)}${people}${linksPart(env)}</main>`);
    } catch (e) {
      console.error(path, e.message);
      return page('Something went wrong', '<main><section><h2>Something went wrong</h2><p>Reload in a minute.</p></section></main>', 500);
    }
  },
};
