# Parlay Cards admin

A private, read-only page: sales, deck orders with addresses, the sign-up list, and links to the places Kevin signs in. `worker.js` is one Cloudflare Worker named `parlay-cards-admin`, at admin.parlaycards.net. It's separate from the shop, so it can't break it.

This repo is public. The code can be read by anyone and that's fine, but keys, email addresses, customer details and private links only go in the Worker's settings.

Run `node parlay-cards/admin/test.mjs` after any change.

## What keeps it private

1. **Cloudflare Access**, switched on for the Worker itself with "All traffic", so it covers every address the Worker has. It emails a one-time code, and only the owner's address can get in (the policy "Kevin only"). A sign-in lasts 24 hours.
2. **The code checks again.** It needs Access's own proof of sign-in (`ctx.access`, which a visitor can't fake with a header) and the address in `ADMIN_EMAIL`. If Access is off or a setting is missing, everybody gets a "Private" page, the owner included.
3. **Its own Stripe key can only read.** It can't refund, charge or change anything, and the page refuses a full key.

The page is only as safe as the owner's email account (which gets the codes) and the Cloudflare account, so keep two-step sign-in on for both.

## Setup, in this order

Steps 1 to 6 and 8 were done on 2026-12-29.

The page stays shut until steps 2 and 3 are both done.

1. Cloudflare, Workers: make `parlay-cards-admin` and paste in `worker.js`. Turn off its workers.dev and preview addresses.
2. The Worker's Access tab: protect it, All traffic, and allow only the owner's email.
3. The Worker's settings: variable `ADMIN_EMAIL`.
4. Bind the R2 bucket `parlay-cards-files` as `FILES`.
5. Add the custom domain admin.parlaycards.net.
6. Open it in a private window. It must ask for a sign-in.
7. Stripe, live mode: a new restricted key with Read on Checkout Sessions, PaymentIntents, and Charges and Refunds, and None on the rest. Add it as the secret `STRIPE_KEY`.
8. Optional variable `LINKS`: private links, as `[["Name", "https://..."]]`.

To shut the page at once, delete the custom domain or the Stripe key.
