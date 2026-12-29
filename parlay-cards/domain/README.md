# parlaycards.net

`worker.js` shows the pages in `parlay-cards/` at parlaycards.net, so the address bar stays there. The files still live on GitHub Pages, and thegamebureau.com/parlay-cards/ keeps working: the shop reads its header and words from there. A page change needs no paste here.

- http, www and `parlaycards.net/parlay-cards/...` all lead to `https://parlaycards.net/...`.
- Links between the pages must be relative (`./`, `../`), so they work at both addresses.
- The online game (`parlay-cards/app/`) shows at `https://app.parlaycards.net/`. `parlaycards.net/app/` goes there, and other pages at the app address go back to parlaycards.net.

Setup on Cloudflare, all by hand (this repo isn't linked to it):

1. Worker `parlay-cards-site`, with `worker.js` pasted in.
2. DNS for parlaycards.net: proxied A records `@` and `www` to the placeholder `192.0.2.1`.
3. Worker routes `parlaycards.net/*` and `www.parlaycards.net/*` to that Worker, and `app.parlaycards.net` as its custom domain (Worker > Domains > Add Domain), which makes its own DNS record.
4. The redirect rule "Parlay Cards to thegamebureau.com/parlay-cards" is off. Redirect rules run before Workers, so turning it back on goes back to plain forwarding.

Cloudflare's free plan allows 100,000 Worker requests a day for the whole account, shared with the shop. One visit is about 15.

Test with `node parlay-cards/domain/test.mjs`.
