// Shows the Parlay Cards pages at parlaycards.net, so the address bar stays there (Cloudflare Worker "parlay-cards-site").
// The online game, parlay-cards/app, shows at app.parlaycards.net the same way.
// The files stay on GitHub Pages: parlaycards.net/x is https://thegamebureau.com/parlay-cards/x. README.md has the setup.

const HOME = 'https://parlaycards.net';
const APP = 'https://app.parlaycards.net';
const FOLDER = '/parlay-cards';
const FILES = 'https://thegamebureau.com' + FOLDER;
const PASS = ['accept', 'range', 'if-range', 'if-none-match', 'if-modified-since']; // all that the files need; no cookies

// A path on thegamebureau.com, as it is on parlaycards.net.
const short = (path) => (path === FOLDER || path.startsWith(FOLDER + '/') ? path.slice(FOLDER.length) || '/' : path);
// The game's own address has only the game and the files it loads.
const GAME = /^\/(app\/|images\/|fonts\/|favicon\.ico$|[\w-]+\.(js|css)$)/;
// One slash at the front, so a path can never be read as another site's address.
const clean = (path) => path.replace(/^\/{2,}/, '/');

export default {
  async fetch(req) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    const url = new URL(req.url);
    const path = clean(short(clean(url.pathname)));

    const app = url.hostname === 'app.parlaycards.net';
    if (path === '/app' || path === '/app/') return Response.redirect(APP + '/' + url.search, 302);
    if (app && path !== '/' && !GAME.test(path)) return Response.redirect(HOME + path + url.search, 302);
    // www, http and the long form of an address all lead to the one address. Not permanent: browsers keep those for good.
    const home = app ? APP : HOME;
    if (url.origin !== home || path !== url.pathname) return Response.redirect(home + path + url.search, 302);

    const headers = new Headers();
    for (const name of PASS) if (req.headers.has(name)) headers.set(name, req.headers.get(name));
    let answer;
    try {
      answer = await fetch(FILES + (app && path === '/' ? '/app/' : path) + url.search, { method: req.method, headers, redirect: 'manual' });
    } catch (e) {
      console.error(path, e.message);
      return new Response('Parlay Cards is taking a break. Please try again in a minute.', { status: 502, headers: { 'cache-control': 'no-store' } });
    }

    const out = new Response(answer.body, answer);
    for (const name of ['set-cookie', 'nel', 'report-to', 'alt-svc']) out.headers.delete(name);
    const to = answer.headers.get('location'); // GitHub adds the slash to /rule-book this way
    if (to) {
      const there = new URL(to, FILES + path);
      if (there.hostname === 'thegamebureau.com') out.headers.set('location', home + clean(short(there.pathname)) + there.search + there.hash);
    }
    return out;
  },
};
