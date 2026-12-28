# Parlay Cards shop

Sells the Parlay Cards PDF for $1.99: Stripe checkout, a download page right after paying, and an email with the link. `worker.js` is one Cloudflare Worker named `parlay-cards-shop`, built like the Oswald's Diary shop. It has no database: a buyer's link holds their Stripe checkout id, and every visit checks with Stripe that it was paid.

Run `node parlay-cards/shop/test.mjs` after any change. It uses a stand-in for Stripe and email, so it needs no keys.

## Setup

1. Cloudflare, R2: private bucket `parlay-cards-files` with `parlay-cards.pdf` (the real file) and `TEST-parlay-cards.pdf` (a stand-in for test orders).
2. Cloudflare, Workers: `parlay-cards-shop`, deployed from this folder with the settings in `wrangler.jsonc` (which also connects the bucket as `FILES`). Either connect the Worker to this repo with `parlay-cards/shop` as the root directory, or run `npx wrangler deploy` in this folder.
3. Stripe, in test mode: a restricted key with Checkout Sessions set to Write. Add it to the Worker as the secret `STRIPE_KEY`.
4. Stripe, in test mode: a webhook to `https://buy.thegamebureau.com/stripe` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Add its signing secret as `STRIPE_WEBHOOK_SECRET`.
5. Resend: a sending key for thegamebureau.com, which must be a verified domain there. Add it as `RESEND_KEY`. Mail comes from missioncontrol@thegamebureau.com unless the variables `MAIL_FROM` and `CONTACT` say otherwise.
6. Open https://buy.thegamebureau.com/status to see what is in place, then `/buy` and pay with Stripe's test card.
7. To go live, repeat steps 3 and 4 in live mode and replace both secrets.

## The header and the download page's words

Two files on thegamebureau.com can change without touching the shop (allow 5 minutes):

- `parlay-cards/header.html`: the header on every shop page. One `<style>` and one `<header>`.
- `parlay-cards/download.html`: everything in the white box on the download page, printing tips included. The placeholders it uses are explained at the top of the file, and its button must keep `href="{{pdf}}"`.

Both use full `https://` addresses, no scripts and no email addresses (Cloudflare adds a script to a page that has one). If one can't be used, the shop shows the last good copy, or its own simple version. The payment check and the file stay in `worker.js`. Run `test.mjs` after changing either file.

## The PDF stays off the site

The PRINT CARDS buttons on the page and in `header.html` go to `/buy`. The PDF, `print.html` (which makes it) and `v1/` are kept off the site, in `.gitignore` and `.github/workflows/deploy.yml`. When a card changes, run the build and upload the new `parlay-cards.pdf` to the bucket. This repo is public, so older copies stay in its history.

## Adding the printed deck

Add it to `PRODUCTS` in `worker.js` with the same `file`. The download page and the email work for any product there. Checkout still needs its price, its shipping address and a way to choose it.
