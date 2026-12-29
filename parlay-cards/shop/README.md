# Parlay Cards shop

Sells the Parlay Cards PDF for $1.99, and the printed deck once it's switched on: Stripe checkout, a download page right after paying, and an email with the link. `worker.js` is one Cloudflare Worker named `parlay-cards-shop`, built like the Oswald's Diary shop. It has no database: a buyer's link holds their Stripe checkout id, and every visit checks with Stripe that it was paid.

Run `node parlay-cards/shop/test.mjs` after any change. It uses a stand-in for Stripe and email, so it needs no keys.

## Setup

1. Cloudflare, R2: private bucket `parlay-cards-files` with `parlay-cards.pdf` (the real file) and `TEST-parlay-cards.pdf` (a stand-in for test orders).
2. Cloudflare, Workers: `parlay-cards-shop`, deployed from this folder with the settings in `wrangler.jsonc` (which also connects the bucket as `FILES`). Either connect the Worker to this repo with `parlay-cards/shop` as the root directory, or run `npx wrangler deploy` in this folder.
3. Stripe, in test mode: a restricted key with Checkout Sessions set to Write. Add it to the Worker as the secret `STRIPE_KEY`.
4. Stripe, in test mode: a webhook to `https://buy.thegamebureau.com/stripe` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Add its signing secret as `STRIPE_WEBHOOK_SECRET`.
5. Resend: a sending key for thegamebureau.com, which must be a verified domain there. Add it as `RESEND_KEY`. Mail comes from missioncontrol@thegamebureau.com unless the variables `MAIL_FROM` and `CONTACT` say otherwise.
6. Open https://buy.parlaycards.net/status to see what is in place, then `/buy` and pay with Stripe's test card.
7. To go live, repeat steps 3 and 4 in live mode and replace both secrets.

## Addresses

Buyers only see parlaycards.net and buy.parlaycards.net (`SITE` and `SHOP` in `worker.js`). Both buy.parlaycards.net and buy.thegamebureau.com are custom domains of this Worker. Keep the old one: Stripe's webhook calls it, and it sends visitors on to the new one. The shop still reads its shared files, pictures and fonts from thegamebureau.com/parlay-cards/.

## The header, the download page's words, the email and the checkout line

Four files on thegamebureau.com can change without touching the shop (allow 5 minutes):

- `parlay-cards/header.html`: the header on every shop page. One `<style>` and one `<header>`.
- `parlay-cards/download.html`: everything in the white box on the download page, printing tips included. The placeholders it uses are explained at the top of the file, and its button must keep `href="{{pdf}}"`.
- `parlay-cards/email.html`: the email with the download link, subject included. Its button must keep `href="{{link}}"`.
- `parlay-cards/checkout.txt`: the line under the name at checkout, saying what's in the PDF. One line of plain text.

All of them use full `https://` addresses, no scripts and no email addresses (Cloudflare adds a script to a page that has one). If one can't be used, the shop shows the last good copy, or its own simple version. The payment check and the file stay in `worker.js`. Run `test.mjs` after changing any of them.

## Discount codes

Checkout has a box for a code. The codes are Stripe's own promotion codes, so there's no other service and nothing to change here.

- **Make one:** Stripe dashboard, Product catalog, Coupons, New. Set how much off, turn on "Use customer-facing promotion codes", and type the code. Set a limit on how many times it can be used and an end date, above all for a code that makes the cards free. Capital letters don't matter to buyers.
- **What works on $1.99:** up to 75% off, or 100% off. Stripe won't charge less than $0.50, so 76% to 99% off can't be used. If the price changes, this changes too.
- **Free orders** (100% off) ask for an email address but no card. The download page and email work the same way. They need the Stripe API version set in `worker.js`, because this account's default is older.
- **Stop one:** open the coupon in Stripe and deactivate its code.
- **Download only:** a code works in any checkout that takes codes, and only the download's does (`codes: true` in `PRODUCTS`). To give the printed deck codes too, first make a product in Stripe for each and limit every coupon to one of them.
- Don't write the codes themselves in this repo. It's public.

## Sign-ups for release news

The footer form on the Parlay Cards page posts `email` (and `website`, a hidden box that must stay empty) to `/signup`. Answers: 200 for added or already there, 400 for a bad address, anything else means try later. Sign-ups are separate from buyers, whose addresses stay in Stripe.

- **See the list:** Cloudflare, R2, `parlay-cards-files`, `signups.csv`, Download. Only people who can sign in to the Cloudflare account can open it. Never put it in this repo.
- **Take someone off:** delete their file in the `signups/` folder (the address is in the file's custom metadata). `signups.csv` follows at the next sign-up.
- **Limits:** 20 tries an hour from one connection and 500 new addresses a day. They are at the top of that section in `worker.js`.
- **Before the first mailing:** nothing sends to this list yet. Addresses aren't confirmed, so someone could have typed another person's. Every message needs a one-click unsubscribe link (with the `List-Unsubscribe` headers) and a postal address, and whoever unsubscribes must stay off. Either load the list into a mailing service that does this, or add an unsubscribe page here that marks the person's file.

## The PDF stays off the site

The PRINT CARDS button on the page goes to `/buy`. The PDF, `print.html` (which makes it) and `v1/` are kept off the site, in `.gitignore` and `.github/workflows/deploy.yml`. When a card changes, run the build and upload the new `parlay-cards.pdf` to the bucket. This repo is public, so older copies stay in its history.

## Gifts

Both checkouts have an optional box, "Is it a gift? Their email". Left empty, or filled with the buyer's own address, nothing changes. Otherwise:

- The other person gets `parlay-cards/gift-email.html` right away, with their own link (`/g/...`), which shows nothing about the order.
- The buyer gets `parlay-cards/gift-sent-email.html`. Its link opens their order, where they can fix the address or send the gift again, up to 3 times. After a change the old link stops working.
- For a deck, the buyer enters the other person's mailing address, and "New deck order" says it's a gift and shows both people.

The gift address is only used to deliver the gift. It never goes on the sign-up list. It's kept in Stripe with the order, and in the bucket's `gifts/` folder if the buyer changes it. `gifts` in `deck.json` shows the line about gifts on the page.

## The printed deck

ORDER CARDS opens `parlay-cards/order/`, with the cost and a note on why it's that much, and its button goes to `/deck` in the shop: US addresses only, one deck per order, PDF included, no discount codes. `parlay-cards/deck.json` on the site is the switch for the button and the shop (allow 5 minutes):

- `open`: `true` to sell, `false` for Coming Soon. The shop won't sell while any of the next three is missing.
- `price`: the deck's price in cents, before shipping. 3499 is $34.99. One deck from MakePlayingCards cost about $38 delivered in December 2026.
- `shipping`: what the buyer pays for shipping, in cents. 850 is $8.50, 0 is included in the price. $8.50 is about the middle of what a boxed deck costs to mail from January 17, 2027 ($7.66 to $9.18 by distance, plus a mailer).
- `ships`: finishes "Ships ...", such as `and arrives in about 4 weeks`. Buyers see it before they pay, and it's kept with their order, so changing it later doesn't change what earlier buyers were told. If it can't be met, federal rules say to write to those buyers with a new date and offer a refund.

Decks are ordered from MakePlayingCards one at a time, shipped straight to the buyer. For each order the shop emails the buyer (`parlay-cards/deck-email.html`) and sends "New deck order" with the mailing address to the CONTACT address, or to the variable `ORDERS` if it's set. Orders and refunds are in the Stripe dashboard under Payments. Checkouts already open when the switch closes can still be paid for up to an hour.
