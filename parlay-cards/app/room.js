/* The phone's side of an online Parlay Cards room. It shows what the server sends and passes on taps. The server holds the deck,
   deals the cards and checks every move (see server/game.js), so nothing here can peek or cheat. */
(() => {
  const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
  const TEST = new URLSearchParams(location.search).has('test'); // ?test: play alone, with no referee (solo.js)
  const HOST = 'lerjdnpxmnujhjtbafez.supabase.co', KEY = 'sb_publishable_N9wOHhWOFl1qoxDTmWd-aA_6H62OY7W'; // a public key: it can't read rooms or cards
  const API = LOCAL ? '/api' : `https://${HOST}/functions/v1/room`;
  const { RESULTS, HOWS, ICONS, front, back, full, short } = ParlayCards;
  const $ = s => document.querySelector(s), app = $('#app'), bar = $('#bar'), box = $('#box'), toast = $('#toast'), nav = $('#nav'), tell = $('#tell');
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // Words in Short Stack, the card lettering. Only for our own words: names people type stay in the plain font.
  // The lettering has no colon or comma, so those are left out of the drawing. Screen readers still get them.
  const T = words => words.split(' ').map(w => short([...w].filter(c => c in LETTERS).join(''))).join('');
  const title = (words, cls = '') => `<span class="title h ${cls}">${T(words)}</span>`;
  const go = (act, words, cls = '', extra = '') => `<button class="go ${cls}" data-do="${act}" aria-label="${words}" ${extra}>${T(words)}</button>`;
  // The referee's button, and the sign everybody sees once it's tapped (Kevin, 2026-12-29).
  const lock = open => `<svg class="lock" viewBox="0 0 ${open ? 33 : 24} 28" aria-hidden="true"><path d="${open ? 'M18 13V8a6 6 0 0 1 12 0v3' : 'M6 13V8a6 6 0 0 1 12 0v5'}" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><rect x="2" y="12" width="20" height="14" rx="3" fill="currentColor"/><path d="M12 17v4" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;
  const starting = (cls, off = '') => `<button class="go green wide ${cls}" data-do="kickoff" ${off} aria-label="Drive starting. Lock everybody's cards">${lock(true)}${T('DRIVE STARTING')}</button>`;
  const NAMES = { td: 'Touchdown', fg: 'Field Goal', to: 'Turn Over' }, COLOR = { td: '', fg: 'y', to: 'o' };
  const nice = w => w[0] + w.slice(1).toLowerCase();
  const COUNTS = { td: 'jersey', fg: 'yards', to: 'clock' };

  const memory = { get(k) { try { return JSON.parse(localStorage.getItem('parlay-room:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('parlay-room:' + k, JSON.stringify(v)); } catch { /* private window: the room lasts until the page closes */ } }, drop(k) { try { localStorage.removeItem('parlay-room:' + k); } catch { /* same */ } } };

  /* Every tab is its own player: the seat is kept in the tab, and also in the browser for when the page was closed. Before a tab sits down in a saved seat
     it asks the other tabs, so one seat (and one referee) is never open twice (Kevin got two referees that way, 2026-12-29). */
  const tab = { get(c) { try { return JSON.parse(sessionStorage.getItem('parlay-seat:' + c)); } catch { return null; } }, set(c, v) { try { sessionStorage.setItem('parlay-seat:' + c, JSON.stringify(v)); } catch { /* the browser's copy is enough */ } }, drop(c) { try { sessionStorage.removeItem('parlay-seat:' + c); } catch { /* same */ } } };
  if (TEST) for (const s of [memory, tab]) Object.assign(s, { get: () => null, set() {}, drop() {} });
  const seatIn = c => tab.get(c) ?? memory.get(c);
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('parlay-seats') : null;
  let answered = null;
  if (tabs) tabs.onmessage = ({ data }) => {
    if (data.taken && data.taken === wanted) return answered?.();
    if (!key || (data.ask ?? data.sit) !== key) return;
    if (data.ask) return tabs.postMessage({ taken: key });
    // Another tab sat down here while this one was asleep.
    tab.drop(code); asked = step = ''; code = key = v = null; version = 0; pop = ended = null; stop = false; box.close(); socket?.close();
    history.replaceState(null, '', location.pathname); draw(); say('This game is open in another tab.');
  };
  let wanted = null;
  const isOpen = seat => new Promise(done => {
    if (!tabs) return done(false);
    wanted = seat; answered = () => done(true); tabs.postMessage({ ask: seat }); setTimeout(() => done(false), 250);
  }).finally(() => { wanted = answered = null; });

  let code = null, key = null, version = 0, v = null, away = [], busy = null, looking = false, offline = false;
  let sel = {}, pop = null, drivesSeen = null, shown = '', place = '', step = '';
  let lastNews; // the last line of the room's news this phone has seen
  let drew = null; // the card they just drew, until they've discarded
  let seeing = 0; // the question they went back to with an arrow, or 0 for the next one that needs an answer
  let stop = false, ended = null; // they said SKIP, so no more questions, and the drive whose result fills the player's screen
  let asked = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

  // The game lives at app.parlaycards.net. A browser keeps each address's saved seats apart, so the old address sends people on
  // with their seat after the #, which never reaches a server and is gone from the address bar right away.
  const HOME = LOCAL ? location.origin + location.pathname : 'https://app.parlaycards.net/';
  if (/(^|\.)thegamebureau\.com$/.test(location.hostname)) {
    const c = asked || memory.get('last'), seat = c && memory.get(c)?.key;
    location.replace(HOME + (asked ? `?room=${asked}` : '') + (seat ? `#seat=${c}.${seat}` : '')); return;
  }
  const [, from, carried] = location.hash.match(/^#seat=([A-Z]{4})\.([\w-]+)$/) ?? [];
  if (from) {
    if (!memory.get(from)) { memory.set(from, { key: carried }); if (!asked) memory.set('last', from); }
    history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- talking to the server ----------
  let alone = null;
  async function send(body) {
    if (alone) return alone.send(body);
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', ...(LOCAL ? {} : { apikey: KEY }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(out.error ?? 'Something went wrong. Try again.'), { ours: true, gone: out.gone });
    return out;
  }
  let toastTimer, note = '';
  // The referee's messages go on the line in the DRIVE panel. Everybody else's pop up over the top of the screen.
  function say(words) {
    clearTimeout(toastTimer);
    if (v && boss() && !box.open) { noteFor(words, 7000); draw(); return; }
    (box.open ? box : document.body).append(toast);
    toast.textContent = words; toast.classList.add('on');
    toastTimer = setTimeout(() => toast.classList.remove('on'), 3800);
  }
  function noteFor(words, ms) { clearTimeout(toastTimer); note = words; toastTimer = setTimeout(() => { note = ''; draw(); }, ms); }
  function take(out) {
    if (out.away) away = out.away;
    if (out.version < version) return;
    version = out.version;
    if (out.view) { v = out.view; news(); }
    draw();
  }
  async function act(name, args = {}) {
    // A second tap on the same button is dropped. A different button waits its turn.
    if (busy === name) return false;
    while (busy) await new Promise(r => setTimeout(r, 40));
    if (!code) return false;
    busy = name;
    try { const out = await send({ do: name, code, key, ...(v ? { drive: v.drive } : {}), ...args }); offline = false; if (out.view) take(out); return out; }
    catch (e) { if (e.gone) return lost(e.message); if (!e.ours) console.warn(e); say(e.ours ? e.message : 'No connection. Try again.'); look(); return false; }
    finally { busy = null; }
  }
  /* Each pick goes to the server as it's made, one at a time and always the newest, because it's played when the drive starts even if nobody taps
     LOCK IN YOUR PARLAY (Kevin, 2026-12-30). Nobody else can see it until then. */
  let keeping = false, refused = '';
  async function keep() {
    if (keeping || !v || !code || !key || v.phase !== 'pick' || !v.me.plays || v.me.play || busy === 'lay') return;
    const p = chosen().g ? { result: sel.result, call: sel.call ?? null, detail: sel.detail ?? null, number: sel.number ?? null } : null, now = JSON.stringify([v.drive, p]), mineNow = code;
    if (JSON.stringify(p) === JSON.stringify(v.me.picked ?? null) || now === refused) return;
    keeping = true;
    try { const out = await send({ do: 'pick', code, key, drive: v.drive, ...p }); offline = false; if (code === mineNow) take(out); }
    catch (e) { if (e.ours) { refused = now; look(); } else await new Promise(r => setTimeout(r, 1500)); }
    keeping = false; keep();
  }
  async function look() {
    if (!code || !key || looking) return;
    looking = true;
    try { const out = await send({ do: 'look', code, key, version: v ? version : 0 }); offline = false; if (code) take(out); }
    catch (e) { if (e.gone) lost(e.message); else if (!offline) { offline = true; draw(); } }
    finally { looking = false; }
  }
  function lost(words) {
    if (TEST) return location.reload();
    if (memory.get(code)?.key === key) { memory.drop(code); memory.drop('last'); }
    tab.drop(code);
    asked = step = ''; code = key = v = null; version = 0; pop = ended = null; stop = false; box.close(); socket?.close();
    history.replaceState(null, '', location.pathname); draw(); say(words); return false;
  }
  function enter(out) {
    key = out.key; code = out.view.code; version = 0; v = null; drivesSeen = ended = null; sel = {}; stop = false;
    memory.set(code, { key }); tab.set(code, { key }); memory.set('last', code);
    if (!TEST) history.replaceState(null, '', `${location.pathname}?room=${code}`);
    step = ''; pop = null; toast.classList.remove('on'); take(out); listen();
  }

  // The server taps every phone on the shoulder when something changes. If that line drops, the phone just checks more often.
  let socket = null, heard = false, beat;
  function listen() {
    if (LOCAL || TEST || !code) return;
    socket?.close();
    const s = socket = new WebSocket(`wss://${HOST}/realtime/v1/websocket?apikey=${KEY}&vsn=1.0.0`), mine = code;
    const out = (topic, event, payload) => s.readyState === 1 && s.send(JSON.stringify({ topic, event, payload, ref: String(Date.now()), join_ref: '1' }));
    s.onopen = () => { out(`realtime:room-${mine}`, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false } }); clearInterval(beat); beat = setInterval(() => out('phoenix', 'heartbeat', {}), 25000); };
    s.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      // Look once as soon as the line is open, for anything that happened while it was connecting.
      if (m.event === 'phx_reply' && m.topic !== 'phoenix') { heard = m.payload?.status === 'ok'; look(); }
      if (m.event === 'broadcast' && m.payload?.event === 'changed' && !(m.payload.payload?.version <= version)) look();
    };
    s.onclose = () => { if (s !== socket) return; heard = false; clearInterval(beat); if (code === mine) setTimeout(() => { if (s === socket && code === mine) listen(); }, 4000); };
  }
  let last = 0;
  setInterval(() => { if (code && Date.now() - last > (document.hidden ? 45000 : heard ? 15000 : LOCAL || TEST ? 300 : 2500)) { last = Date.now(); look(); } }, 250);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { look(); if (code && socket && socket.readyState > 1) listen(); } });
  addEventListener('online', look);

  // ---------- what's new ----------
  function news() {
    const ids = v.me.hand.map(c => c.id);
    for (const k of ['result', 'detail', 'number']) if (sel[k] != null && !ids.includes(sel[k])) { sel = {}; stop = false; }
    if (v.phase !== 'pick' || v.me.play) { sel = {}; seeing = 0; stop = false; drew = null; }
    // The card they were after is picked for them, and after the discard they're on the next question (Kevin, 2026-12-29). A wildcard asks for its call first.
    const got = v.me.hand.find(c => c.id === v.me.drawn), kind = c => c.part || 1;
    if (got) {
      if (drew?.id !== got.id) {
        drew = { id: got.id, found: v.me.hand.filter(c => kind(c) === kind(got)).length < 2 };
        if (drew.found) sel = kind(got) === 1 ? { result: got.id, call: null } : got.part === 2 && sel.result != null ? { ...sel, detail: got.id } : got.part === 3 && sel.detail != null ? { ...sel, number: got.id } : sel;
      }
    } else drew = null;
    // Something happened in the room: it shows for a few seconds. Only the referee needs to know who comes and goes.
    const latest = v.log.at(-1);
    if (lastNews !== undefined && latest && latest !== lastNews && !latest.startsWith(`${person(v.me.id).name} `) && (boss() || !/ (joined|left)\.$/.test(latest))) { if (boss()) noteFor(latest, 5000); else if (!pop) say(latest); }
    lastNews = latest ?? null;
    if (drivesSeen === null) { drivesSeen = v.history.length; if (v.me.picked && sel.result == null) sel = { ...v.me.picked }; } // back after closing the page
    if (v.history.length > drivesSeen) { drivesSeen = v.history.length; if (boss()) pop = { kind: 'ended', n: v.history.at(-1).n }; else { pop = null; ended = v.history.at(-1).n; } }
    else if (['end', 'ref', 'fixes', 'crew'].includes(pop?.kind) && !v.me.host) pop = null;
    else if (pop?.kind === 'dare' && !v.me.plays) pop = null;
    else if (['takeOver', 'finish'].includes(pop?.kind) && (pop.kind === 'finish') !== v.me.host) pop = null;
    else if (pop?.kind === 'dare' && (v.phase !== 'pick' || v.me.play)) pop = null;
    else if (pop?.kind === 'end' && v.phase !== 'live' && !pop.fix) pop = null;
  }

  // ---------- drawing cards ----------
  const STRIP = 2.5 / 3;
  // Cards 1 and 3 lie on the detail card, like on a table. A wildcard (joker in the code and in saved games, its old name) stays a wildcard, with only the result it was called.
  // On your own screen each card has its name (ids), so it glides here from where you tapped it. Unused parts of a lone detail card fade.
  function parlay({ g, joker, how, number }, ids = [], cls = '') {
    if (g == null) return '';
    const cards = [how != null && [2.5 - STRIP * Object.keys(RESULTS).indexOf(g), `<div class="${number == null ? `on-${g}` : ''}">${front({ part: 2, v: how })}</div>`, ids[1]], [0, joker ? `<div class="call-${g}">${front({ part: 0 })}</div>` : front({ part: 1, v: g }), ids[0]], number != null && [2.5 + STRIP, front({ part: 3, v: number }), ids[2]]].filter(Boolean);
    return `<div class="parlay ${how == null ? 'n1' : number == null ? 'n2' : ''} ${cls}" aria-hidden="true">${cards.map(([left, html, id]) => `<div style="left:calc(${left.toFixed(4)}*var(--i))${id != null ? `;view-transition-name:c${id}` : ''}">${html}</div>`).join('')}</div>`;
  }
  const words = p => p?.g == null ? 'Time out' : [NAMES[p.g] + (p.joker ? ' (wildcard)' : ''), p.how != null && nice(HOWS[p.how][p.g]), p.number && nice(p.number.toUpperCase())].filter(Boolean).join(', ') + (p.dare ? '. Going for it!' : '');
  const cardWords = c => c.part === 0 ? 'Wildcard' : c.part === 1 ? `${NAMES[c.v]}, Result card` : c.part === 2 ? `Detail card: ${Object.values(HOWS[c.v]).map(nice).join(', ')}` : `${nice(c.v.toUpperCase())}, Number card`;
  const score = n => `<span class="score pt${n >= 6 ? 6 : n >= 3 ? 3 : n ? 1 : 0}">${n}</span>`;
  // The referee's switches: "Go for it!" is once a quarter and once in overtime, and the 4th quarter and overtime count double.
  const PARTS = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: 'OT' };
  const quarters = (act, now, off = '') => `<div class="quarters" role="group" aria-label="Quarter">${Object.entries(PARTS).map(([n, w]) => `<button data-do="${act}" data-id="${n}" aria-pressed="${now === Number(n)}" ${off}>${w}</button>`).join('')}</div>`;
  const doubling = q => v.doubles && q > 3, late = q => q === 5 ? 'Overtime' : '4th quarter';
  const endWords = e => `${NAMES[e.g]}, ${nice(e.how)}, ${COUNTS[e.g]} ends in ${e.digit}`;
  const right = (d, p) => p.g === d.end.g && HOWS[p.how]?.[p.g] === d.end.how && (p.number === 'any' || p.number === (d.end.digit % 2 ? 'odd' : 'even'));
  // The cards from one parlay, side by side: which ones hit, and which didn't. Only hits before the first miss score.
  function hits(d, p, cls = '') {
    const same = p.g === d.end.g, ok = [same, same && HOWS[p.how]?.[p.g] === d.end.how, same && (p.number === 'any' || p.number === (d.end.digit % 2 ? 'odd' : 'even'))], first = ok.indexOf(false);
    const cards = [[p.joker ? `<div class="call-${p.g}">${front({ part: 0 })}</div>` : front({ part: 1, v: p.g }), NAMES[p.g]], p.how != null && [`<div class="on-${p.g}">${front({ part: 2, v: p.how })}</div>`, nice(HOWS[p.how][p.g])], p.number && [front({ part: 3, v: p.number }), nice(p.number.toUpperCase())]].filter(Boolean);
    return `<div class="hits ${cls}">${cards.map(([html, name], k) => { const hit = ok[k] && (first < 0 || k < first), late = ok[k] && !hit; return `<div class="${hit ? 'hit' : 'no'}" style="--k:${k}"><div aria-hidden="true">${html}</div><p><span class="sr">${name}: </span><b>${hit ? '✓ HIT' : late ? 'NO POINTS' : '✕ MISS'}</b>${late ? '<small>Right, but the card before it missed</small>' : ''}</p></div>`; }).join('')}</div>`;
  }
  const admin = () => here().find(p => p.host), bossGone = () => !v.me.host && away.includes(admin()?.id);
  // Shown to everybody else when the referee's phone has been gone for three minutes. Only the referee can run the game (Kevin, 2026-12-30), unless TAKE_OVER in server/game.js is on.
  const rescue = () => bossGone() && v.takeOver ? go('takeOver', 'REFEREE IS AWAY - TAKE OVER', 'yellow low') : '';
  const person = id => v.players.find(p => p.id === id);
  const here = () => v.players.filter(p => !p.left);
  // A referee who only runs the game isn't a player (Kevin, 2026-12-29: "for now"). The switch is REFEREE_PLAYS in server/game.js.
  const players = () => here().filter(p => p.plays), boss = () => v.me.host && !v.me.plays;
  const card = id => v.me.hand.find(c => c.id === id);
  const chosen = () => { const r = card(sel.result); return r ? { g: r.part ? r.v : sel.call, joker: !r.part, how: card(sel.detail)?.v ?? null, number: card(sel.number)?.v ?? null } : { g: null }; };

  // ---------- screens ----------
  // Buttons first. Tapping one shows what that choice needs in their place, with a way back (Kevin, 2026-12-29).
  function door() {
    const back = memory.get('last'), under = words => `<h2 class="title h" aria-label="${words}">${T(words)}</h2>`;
    const both = (act, words, color) => `<div class="row">${go('back', 'BACK', 'plain')}${go(act, words, color)}</div>`;
    const steps = {
      // Before starting a room: what the job is (Kevin, 2026-12-29).
      start: () => `${under("YOU'RE THE REFEREE")}<p>You run the game, and you don't play:</p>
        <ul class="jobs"><li>Tap <b>INVITE</b> to get everybody in. They get their cards as they join.</li><li>Tap <b>DRIVE STARTING</b> to lock the cards.</li><li>Enter how each drive ended.</li><li>Tap each new quarter as it starts.</li></ul>
        <p>Want to play? Go back and let somebody else start the room. You can also hand over the job later.</p>${nameBox()}${both('createNow', 'CONTINUE', 'green')}`,
      // Somebody who opened a room's link only has to type a name.
      join: () => `${under(asked ? `JOIN ROOM ${asked}` : 'JOIN A ROOM')}${asked ? '' : '<label>Room code<input class="code" id="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD"></label>'}${nameBox()}${both('joinNow', 'JOIN', 'orange')}${asked ? '<button class="link" data-do="elsewhere">Join a different room</button>' : '<p class="small center">Ask the referee for the code.</p>'}`,
    };
    return `<div class="door"><h1 class="name h" aria-label="Parlay Cards Online"><img src="./images/logo-overlap.svg" alt=""><span>${[...'PARLAY'].map(full).join('')}</span><span>${[...'CARDS'].map(full).join('')}</span></h1>
      ${steps[step]?.() ?? `${back ? go('rejoin', `BACK TO ROOM ${back}`, 'green') : ''}${go('create', 'START A ROOM')}${go('join', 'JOIN A ROOM', 'orange')}`}</div>`;
  }
  const nameBox = () => `<label>Your name<input id="name" maxlength="20" autocomplete="off" value="${esc(idea ||= suggest())}"></label>`;
  // The name box starts with a famous sportscaster that nobody in the room has.
  let idea = '', taken = [];
  const inRoom = name => taken.some(t => t.toLowerCase() === name.toLowerCase());
  const suggest = () => { const free = SPORTSCASTERS.filter(n => !inRoom(n)); return free[Math.floor(Math.random() * free.length)] ?? ''; };
  async function whoIsIn(c) {
    try { taken = (await send({ do: 'names', code: c })).names; } catch { return; }
    const box = $('#name'); if (!box || !inRoom(box.value)) return;
    if (box.value === idea) box.value = idea = suggest();
  }
  const link = () => TEST ? `${HOME}?test` : `${HOME}?room=${v.code}`;
  function invite() {
    const q = qrcode(0, 'M'); q.addData(link()); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<p class="center">Point a phone camera here, or type this code.</p><svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR code to join room ${v.code}" shape-rendering="crispEdges"><path d="${d}"/></svg><div class="bigcode h" aria-label="Room code ${[...v.code].join(' ')}">${[...v.code].map(short).join('')}</div>`;
  }
  // A button shows only when it can be used, next to what it's for, and none are ever gray (Kevin, 2026-12-29).
  // Before the deal: the same screen, with the deck still face down (Kevin, 2026-12-29: no waiting page).
  function lobby() {
    return `<div class="play"><h1 class="sr">Parlay Cards</h1><div class="pile" aria-hidden="true">${back()}${back()}${back()}</div><div class="dock turf">${tip()}${rescue()}</div></div>`;
  }

  // Everybody's parlay, face up, on the score card. Yours is first.
  const table = list => `<ul class="shown">${list.map(p => `<li><div class="who"><span>${p.id === v.me.id ? 'You' : esc(p.name)}</span><span class="small">${away.includes(p.id) && p.id !== v.me.id ? 'Away' : ''}</span></div>${p.play?.dare ? `<div class="dare h" aria-hidden="true">${T('GO FOR IT!')}</div>` : ''}${p.play ? parlay(p.play) : ''}<p>${p.play ? words(p.play) : v.phase === 'live' ? 'Joined during this drive' : 'Still picking'}</p></li>`).join('')}</ul>`;
  const status = p => p.play?.g ? ['Cards played', 'down'] : p.play ? ['Time out', ''] : away.includes(p.id) && p.id !== v.me.id ? ['Away', 'away'] : v.phase === 'live' ? ['Next drive', ''] : p.drawn != null || p.tossed.length ? ['Drawing', ''] : ['Picking', ''];
  // Somebody missing a kind of card draws and discards face up, so the room can follow along.
  const mini = list => `<div class="mini" aria-hidden="true">${list.map(front).join('')}</div>`;
  const hunting = p => { const no = ['Result', 'Detail', 'Number'].filter((_, k) => !p.hand.some(c => (c.part || 1) === k + 1)); return no.length ? `Looking for a ${no.join(' and a ')} card` : 'Got what they needed'; };
  const hunts = list => list.map(p => {
    const got = p.hand.find(c => c.id === p.drawn);
    return got || p.tossed.length ? `<li><div class="who"><span>${esc(p.name)}</span><span class="small">${hunting(p)}</span></div>${got ? `<p>Drew ${cardWords(got)}</p>${mini([got])}` : ''}${p.tossed.length ? `<p>Discarded ${p.tossed.map(cardWords).join('; ')}</p>${mini(p.tossed)}` : ''}</li>` : '';
  }).join('');
  /* The player's screen: three questions, one at a time, and every answer is a card on the screen (Kevin picked it from three demos, 2026-12-30:
     "it needs to be understandable. fun."). Then the parlay in plain words, a football rolling down the field, and the cards turning up HIT or MISS.
     It's only about you. Everybody else is on the score card (Kevin, 2026-12-29). */
  const KIND = [, 'Result', 'Detail', 'Number'], kindOf = c => c.part || 1, ofKind = k => v.me.hand.filter(c => kindOf(c) === k), mine = () => [sel.result, sel.detail, sel.number];
  // Which question is next. 4 is the finished parlay: all three answered, SKIP, or no such cards left to draw.
  const due = () => { const more = k => ofKind(k).length || v.me.missing.includes(k); return !chosen().g ? 1 : stop ? 4 : sel.detail == null ? (more(2) ? 2 : 4) : sel.number == null && more(3) ? 3 : 4; };
  const at = () => seeing && seeing < due() ? seeing : due();
  const times = q => doubling(q) ? 2 : 1, pts = n => `${n} ${n === 1 ? 'point' : 'points'}`;
  const waiting = () => v.me.wait && !away.includes(v.me.wait);
  const say2 = (words, cls = '') => `<span class="say h ${cls}" role="img" aria-label="${words}">${T(words)}</span>`;
  const ask = (words, small = '') => `<div class="ask2"><h1 aria-label="${words}">${say2(words)}</h1>${offline ? '<p>No connection. Trying again.</p>' : bossGone() && !v.takeOver ? `<p>Waiting for ${esc(admin().name)}, the referee, to come back.</p>` : small ? `<p>${small}</p>` : ''}</div>`;
  // Only the question. The points and the rest are on the cards (Kevin, 2026-12-30).
  const question = () => { const g = chosen().g; return [, 'HOW WILL IT END?', { td: 'RUN OR PASS?', fg: 'GOOD OR MISS?', to: 'PUNT OR OTHER?' }[g], 'ODD OR EVEN?'][at()]; };
  const cardName = c => { const g = chosen().g; return c.part === 0 ? 'WILDCARD' : c.part === 1 ? RESULTS[c.v].name : c.part === 3 ? c.v.toUpperCase() : HOWS[c.v][g ?? 'td']; };
  // A detail card shows only the part that counts for the result you picked.
  const cardHtml = c => { const g = chosen().g; return `<div class="${c.part === 2 && g ? `on-${g}` : ''}">${front(c)}</div>`; };
  const order = c => kindOf(c) * 10 + (c.part === 0 ? 9 : ['td', 'fg', 'to', 0, 1, 'odd', 'even', 'any'].indexOf(c.v));
  // Two of the same card are one answer.
  const answers = list => [...list].sort((a, b) => order(a) - order(b)).filter((c, i, all) => all.findIndex(x => x.part === c.part && x.v === c.v) === i);
  const canToss = () => v.me.hand.filter(c => ofKind(kindOf(c)).length > 1 && !mine().includes(c.id));
  // What has to happen, in plain words.
  function wins({ g, how, number }, m = 1) {
    const a = { td: 'the offense scores a touchdown', fg: 'they try a field goal', to: 'they give up the ball' }[g];
    const b = how == null ? '' : { RUN: ' on a run', PASS: ' on a pass', GOOD: " and it's good", MISS: ' and miss', PUNT: ' on a punt', OTHER: ' any way but a punt' }[HOWS[how][g]];
    const c = !number ? '' : number === 'any' ? ', with any number' : { td: `, by a player with an ${number} number`, fg: `, from an ${number} number of yards`, to: `, with the clock on an ${number} number` }[g];
    return [(how == null ? 1 : number == null ? 3 : 6) * m, `${a}${b}${c}`];
  }
  const later = () => at() === 1 ? '' : go('skip', 'SKIP', 'plain low');
  // TIME OUT is in the header (Kevin, 2026-12-30), only while it can be used. CHANGE MY MIND undoes it until the drive starts.
  const canSit = () => !boss() && ended == null && v.phase === 'pick' && !v.me.play && v.me.need !== 'toss';
  // Every player's screen has the same order: what to know, then the cards, then the buttons right under them (Kevin, 2026-12-30). So the space for the
  // cards is only as tall as they are, and it shrinks when the screen is short. --w is the width of the screen inside its edges.
  const tall = p => p.how == null ? 'min(1.01*var(--w),396px)' : p.number == null ? 'min(.72*var(--w),331px)' : 'min(.617*var(--w),331px)';
  const foot = html => `<div class="foot">${rescue()}${html}</div>`;
  function pickScreen() {
    if (v.me.play) return watching(false);
    const toss = v.me.need === 'toss', c = card(sel.result), p = chosen(), s = at();
    const done = [p.g && NAMES[p.g], p.how != null && nice(HOWS[p.how][p.g]), p.number && nice(p.number.toUpperCase())];
    const steps = `<ol class="steps">${[1, 2, 3].map(k => `<li class="${k === s && !toss ? 'now' : done[k - 1] ? 'done' : ''}">${done[k - 1] ? `<button data-do="undo" data-id="${k}" aria-label="${k}. ${done[k - 1]}. Change it">✓ ${done[k - 1]}</button>` : `<span>${k}</span>`}</li>`).join('')}</ol>`;
    if (toss) return `${steps}${ask('DISCARD ONE', drewWords())}${grid(answers(canToss()), 'toss')}${foot('')}`;
    if (v.me.need === 'none') return `${steps}${ask('NO RESULT CARD', 'There are none left to draw. Tap TIME OUT at the top.')}<div class="stage"></div>${foot(later())}`;
    // The call is the answer to the first question, so it's asked right here.
    if (c?.part === 0 && !sel.call) return `${steps}${ask('CALL YOUR WILDCARD')}<div class="calls">${Object.keys(NAMES).map(g => `<button class="call c-${g}" data-do="call" data-id="${g}" aria-label="${NAMES[g]}"><span>${RESULTS[g].art}</span>${T(RESULTS[g].name)}</button>`).join('')}</div>${foot(go('undo', 'CHANGE IT', '', 'data-id="1"'))}`;
    if (s === 4) {
      const [n, w] = wins(p, times(v.quarter));
      return `${ask('YOUR PARLAY')}<p class="plain">You get <b>${pts(n)}</b> if ${w}.</p><div class="stage" style="--h:${tall(p)}">${parlay(p, mine(), 'fill')}</div>
        ${foot(`${go('lay', 'LOCK IN YOUR PARLAY', 'green')}${p.number && v.me.canDare ? go('dare', 'GO FOR IT!', 'orange') : ''}${go('undo', 'CHANGE IT')}`)}`;
    }
    if (!ofKind(s).length) return `${steps}${ask(`NO ${KIND[s].toUpperCase()} CARD`, waiting() ? "Somebody else is drawing. You're next." : 'Draw one, discard one, until you get it.')}<div class="stage grid lane" style="--cols:1;--rows:1;--h:412px">${arrows(s)}${waiting() ? `<div class="bare" style="view-transition-name:deck">${back()}</div>` : `<button class="bare deck" data-do="draw" aria-label="Draw a card">${back()}<span class="go">${T('DRAW')}</span></button>`}</div>${foot(later())}`;
    return `${steps}${ask(question())}${grid(answers(ofKind(s)), 'tap')}${foot(later())}`;
  }
  const drewWords = () => { const c = card(v.me.drawn); return !c ? '' : `You drew ${c.part === 0 ? 'a wildcard' : c.part === 1 ? `a ${NAMES[c.v]} card` : c.part === 2 ? 'a Detail card' : `an ${nice(c.v.toUpperCase())} card`}. Keep six.`; };
  /* Chevrons painted on the field beside the cards (Kevin, 2026-12-30). Left goes back a question. Right goes on, only once this one has an answer. */
  const chevron = (k, side, words) => `<button class="chev ${side}" data-do="go" data-id="${k}" aria-label="${words}"><svg viewBox="0 0 30 84" aria-hidden="true"><path d="M2 2H14L28 42 14 82H2L16 42z"/></svg></button>`;
  const arrows = s => `${s > 1 ? chevron(s - 1, 'left', `Back to question ${s - 1}`) : ''}${mine()[s - 1] != null ? chevron(s + 1, 'right', s < 3 ? `On to question ${s + 1}` : 'On to your parlay') : ''}`;
  function grid(list, act) {
    const n = list.length, on = act === 'tap' ? mine() : [], cols = n > 4 ? 3 : n > 1 ? 2 : 1, rows = Math.ceil(n / cols);
    return `<div class="stage grid ${act === 'tap' ? 'lane' : ''}" style="--cols:${cols};--rows:${rows};--h:calc(${rows}*min(${(3.5 / 2.5 / cols).toFixed(3)}*(var(--w) - var(--side,0px)),392px) + 20px)">${act === 'tap' ? arrows(at()) : ''}${list.map((c, i) => `<button class="bare tile ${on.includes(c.id) ? 'on' : ''}" ${on.includes(c.id) ? 'aria-pressed="true"' : ''} data-do="${act}" data-id="${c.id}" style="--k:${i};view-transition-name:c${c.id}" aria-label="${act === 'toss' ? `Discard ${cardWords(c)}` : cardName(c)}">${cardHtml(c)}</button>`).join('')}</div>`;
  }
  // Cards down, then the drive itself.
  const BALL = '<svg viewBox="0 0 64 38" aria-hidden="true"><path d="M2 19C12 2 52 2 62 19 52 36 12 36 2 19z" fill="#FF6700" stroke="#16181A" stroke-width="3"/><path d="M20 19h24M25 14v10M32 13v12M39 14v10" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
  function watching(on) {
    const p = v.me.play, m = times(v.quarter);
    const [n, w] = p?.g ? wins(p, m) : [];
    return `${ask(p?.g ? (on ? 'ROOT FOR THIS' : 'LOCKED IN') : on ? 'DRIVE UNDERWAY' : 'TIME OUT')}<p class="plain">${p?.g ? `${p.dare ? `<b>Double or nothing!</b> ${pts(12 * m)}` : `<b>${pts(n)}</b>`} if ${w}.` : p ? 'You sit this one out.' : "You're in on the next one."}${on ? '' : '<br>Waiting for the drive to start.'}</p>
      ${p?.g ? `<div class="stage" style="--h:${tall(p)}">${parlay(p, p.cards, 'fill')}</div>` : ''}<div class="field ${on ? 'moving' : ''}"><i>${BALL}</i></div>
      ${foot(!on && !p.g ? go('takeBack', 'CHANGE MY MIND', 'plain low') : '')}`;
  }
  const liveScreen = () => watching(true);
  // How the drive ended: your cards get their stamps one by one, then the points, then everybody's cards (the end-of-drive box Kevin asked for, 2026-12-29).
  function resultScreen() {
    const d = v.history.find(x => x.n === ended), p = d.plays[v.me.id], n = d.points[v.me.id] ?? 0, perfect = n > 0 && right(d, p);
    const all = v.players.filter(x => x.id !== v.me.id && d.plays[x.id]).sort((a, b) => d.points[b.id] - d.points[a.id]);
    const cheer = !p?.g ? (p ? 'TIME OUT' : 'DRIVE OVER') : perfect ? 'PERFECT PARLAY' : n ? pts(n).toUpperCase() : 'NO POINTS';
    const bits = perfect ? `<div class="confetti" aria-hidden="true">${Array.from({ length: 46 }, (_, i) => `<i style="--x:${i * 61 % 100}vw;--d:${(2.6 + i * 37 % 90 / 100).toFixed(2)}s;--r:${i * 197 % 900}deg;--c:${['#179B46', '#FFCD00', '#FF6700', '#fff'][i % 4]}"></i>`).join('')}</div>` : '';
    return `<div class="res"><div class="banner c-${d.end.g}">${say2(RESULTS[d.end.g].name)}<p>${nice(d.end.how)}, ${COUNTS[d.end.g]} ends in ${d.end.digit}</p>${doubling(d.quarter) ? `<p>Double points in ${d.quarter === 5 ? 'overtime' : 'the 4th quarter'}</p>` : ''}</div>
      <div class="cheer ${p?.g ? '' : 'now'}">${say2(cheer)}${perfect ? `<b>+${n}</b>` : ''}</div>${p?.dare ? `<p class="plain rest2">Double or nothing.${n ? '' : ' It took all three cards.'}</p>` : ''}${p?.g ? hits(d, p, 'show') : ''}
      <ul class="shown rest2">${all.map(x => { const play = d.plays[x.id], got = d.points[x.id]; return `<li><div class="who"><span>${esc(x.name)}${got && right(d, play) ? '<br><span class="small">Perfect parlay!</span>' : ''}</span><span class="got ${got ? '' : 'nil'}">${pts(got)}</span></div>${play.g ? hits(d, play, 'mini2') : '<p>Time out</p>'}${play.dare ? '<p class="small">Went for it: double or nothing.</p>' : ''}</li>`; }).join('')}</ul></div>
      ${foot(go('next', v.phase === 'over' ? 'FINAL SCORE' : 'NEXT DRIVE', 'green'))}${bits}`;
  }
  // The referee's line, and what a screen reader hears when a player's screen changes.
  function telling() {
    if (offline) return 'No connection. Trying again.';
    if (!v) return 'Finding your room.';
    if (note) return note;
    const n = players().length, left = players().filter(p => !p.ready).length;
    if (v.phase === 'live') return 'Drive underway.';
    if (v.phase === 'pick') return !boss() ? (v.me.play ? 'Waiting for the drive to start.' : '') : !n ? '' : left ? `${left} of ${n} still picking.` : 'Everybody is ready.';
    return v.phase === 'lobby' ? 'Waiting for the deal.' : '';
  }
  const tip = () => { const words = telling(); return words ? `<p class="tip" aria-hidden="true">${v.phase === 'live' && !note ? lock(false) : ''}${esc(words)}</p>` : ''; };

  // Most points wins, then most perfect parlays, then they share it.
  const ranked = () => v.players.filter(p => p.plays || p.points).sort((a, b) => b.points - a.points || b.perfect - a.perfect);
  function winners() {
    const r = ranked(), names = r.filter(p => p.points === r[0]?.points && p.perfect === r[0]?.perfect).map(p => p.id === v.me.id ? 'You' : p.name);
    if (!names.length) return 'Nobody played.';
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} share the win!` : `${names[0]} ${names[0] === 'You' ? 'win' : 'wins'}!`;
  }
  // The referee's main screen while they only run the game. The next thing to do is on top, and each other button is with what it changes.
  const drives = t => `<div class="stepper"><${t}>How many drives?</${t}><div><button data-do="fewer" aria-label="Fewer drives" ${v.phase !== 'lobby' && v.drives <= v.drive ? 'style="visibility:hidden"' : ''}>-</button><span>${v.drives}</span><button data-do="extra" aria-label="More drives">+</button></div></div>`;
  function control() {
    const n = players().length, on = ['pick', 'live'].includes(v.phase), left = players().filter(p => !p.ready).length;
    const main = { lobby: () => n ? go('deal', 'DEAL THE CARDS', 'green') : '', pick: () => n ? starting('') : '', live: () => go('openEnd', 'HOW DID IT END?'), over: () => go('more', 'PLAY ONE MORE DRIVE', 'green') + go('fresh', 'NEW ROOM', 'plain low') }[v.phase]();
    const panel = (words, color, body) => `<div class="panel"><h2 class="head ${color} h" aria-label="${words}">${T(words)}</h2><div class="body">${body}</div></div>`;
    const chip = p => { const [st, cls] = on ? status(p) : away.includes(p.id) ? ['Away', 'away'] : [v.phase === 'over' ? `${p.points}` : '', '']; return `<li class="${cls}"><b>${esc(p.name)}</b>${st ? ` ${st}` : ''}</li>`; };
    return `<div class="play"><h1 class="sr">Referee controls</h1>
      ${panel(v.phase === 'over' ? 'GAME OVER' : `DRIVE ${v.drive}`, 'y', `${v.phase === 'over' ? `<p style="font-size:24px;font-weight:700" class="center">${esc(winners())}</p>` : ''}${tip()}${main}${v.phase === 'pick' ? `<b>Which quarter is it?</b>${quarters('quarter', v.quarter)}` : ''}`)}
      ${panel('PLAYERS', '', `${n ? `<ul class="people">${players().map(chip).join('')}</ul>` : '<p>Nobody yet. Tap INVITE to get players in.</p>'}${here().length > 1 ? go('crew', 'EDIT PLAYERS', 'plain low') : ''}`)}
      ${v.phase === 'over' && !v.history.length ? '' : panel('THE GAME', '', `${v.phase === 'over' ? '' : drives('b')}<div class="row">${v.history.length ? go('fixes', 'FIX A DRIVE', 'plain low') : ''}${on ? go('finish', 'END THE GAME', 'plain low') : ''}</div>`)}</div>`;
  }
  function overScreen() {
    const r = ranked();
    return `<div class="play"><div class="ask center"><h1 aria-label="Game over">${title('GAME OVER')}</h1><p style="font-size:24px;font-weight:700">${esc(winners())}</p></div>
      <div class="panel"><h2 class="head y h" aria-label="Final score">${T('FINAL SCORE')}</h2><ol class="body list">${r.map(p => `<li><span><b>${esc(p.name)}</b><br><span class="small">${p.perfect} perfect ${p.perfect === 1 ? 'parlay' : 'parlays'}</span></span>${score(p.points)}</li>`).join('')}</ol></div>
      <div class="dock turf">${tip()}${rescue()}${go('fresh', 'NEW ROOM', 'plain low')}</div></div>`;
  }

  // ---------- pop-ups ----------
  const head = (words, color = '') => `<div class="head ${color}"><h2 class="title h" style="font-size:27px" aria-label="${words}">${T(words)}</h2><button class="x" data-do="close" aria-label="Close">✕</button></div>`;
  const pops = {
    dare: () => `${head('GO FOR IT!', 'o')}<div class="in"><p><b>Double or nothing.</b> If all three cards are right, you get ${doubling(v.quarter) ? '24 points instead of 12, because it\'s ' + (v.quarter === 5 ? 'overtime' : 'the 4th quarter') : '12 points instead of 6'}. If any card is wrong, you get 0.</p><p>You can do this once every quarter and once in overtime, and you can't change your mind.</p>${go('dareNow', 'GO FOR IT!', 'orange')}${go('close', 'NOT NOW', 'plain low')}</div>`,
    kickoff: () => `${head('START THE DRIVE?')}<div class="in"><p>Not locked in yet: <b>${players().filter(p => !p.ready).map(p => p.id === v.me.id ? 'you' : esc(p.name)).join(', ')}</b>. This locks everybody's cards. Whatever they've picked so far is played, and nothing picked is a time out.</p>${go('kickoffNow', 'START IT', 'green')}${go('close', 'WAIT', 'plain low')}</div>`,
    // Everybody's hand. The player who was tapped comes first.
    hands() {
      const list = players().filter(p => p.id !== v.me.id || pop.who === p.id).sort((a, b) => (b.id === pop.who) - (a.id === pop.who));
      const order = c => c.part === 1 ? 0 : c.part === 0 ? .5 : c.part;
      return `${head('PEEK AT CARDS')}<div class="in">${list.map(p => `<section class="stack"><h3>${p.id === v.me.id ? 'You' : esc(p.name)}<span class="small">${p.play ? (p.play.g ? `On the table: ${words(p.play)}` : 'Time out') : v.phase === 'pick' ? 'Picking' : ''}</span></h3><ul class="open">${[...p.hand].sort((a, b) => order(a) - order(b) || String(a.v).localeCompare(String(b.v))).map(c => `<li><span class="sr">${cardWords(c)}</span><div aria-hidden="true">${front(c)}</div></li>`).join('')}</ul></section>`).join('')}</div>`;
    },
    end() {
      const { g, how, digit } = pop;
      const what = { td: how === 'PASS' ? "Last digit of the receiver's jersey" : "Last digit of the scorer's jersey", fg: 'Last digit of the kick, in yards', to: 'Last digit of the game clock when the play is over' }[g];
      const help = { RUN: 'Any way in but a catch, or a kickoff returned for a touchdown', PASS: 'Somebody caught it', GOOD: 'It counts', MISS: 'Wide, short or blocked', PUNT: 'The offense kicks it away, even if it\'s blocked', OTHER: 'Interception, lost fumble, fourth-down stop, safety, the half or game ends, or the kicking team recovers the kickoff' };
      return `${head(pop.fix ? `FIX DRIVE ${pop.drive}` : 'HOW DID IT END?', 'y')}<div class="in"><div class="picks">${Object.keys(NAMES).map(x => pickButton('endG', x, RESULTS[x].name, RESULTS[x].art, x, g && g !== x, g === x)).join('')}</div>
        ${g ? `<div class="picks two">${HOWS.map(h => pickButton('endHow', h[g], h[g], ICONS[h[g]], g, how && how !== h[g], how === h[g])).join('')}</div>${how ? `<p class="small center">${help[how]}</p>` : ''}` : '<p class="small">Touchdown means the offense scored it. A kickoff returned for a touchdown counts too: pick Run. If the defense scores, it\'s a Turn Over.</p>'}
        ${how ? `<p class="center"><b>${what}</b></p><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `<button data-do="endDigit" data-id="${n}" aria-pressed="${digit === n}">${n}</button>`).join('')}</div>` : ''}
        ${pop.fix ? `<p class="small">Which quarter did this drive start in?</p>${quarters('endQuarter', pop.quarter)}` : ''}${digit != null ? go('saveEnd', 'SAVE IT', 'green') : ''}</div>`;
    },
    // Every player's cards as they lay on the table, with the hits marked (Kevin, 2026-12-29). Kevin may put this together with the score card later.
    ended() {
      const d = v.history.find(x => x.n === pop.n), who = v.players.filter(p => d.plays[p.id]).sort((a, b) => (b.id === v.me.id) - (a.id === v.me.id) || d.points[b.id] - d.points[a.id]);
      return `${head(`DRIVE ${d.n}`, COLOR[d.end.g])}<div class="in"><div class="out h c-${d.end.g}" role="img" aria-label="${endWords(d.end)}">${T(`${RESULTS[d.end.g].name} - ${d.end.how} - ${d.end.digit % 2 ? 'ODD' : 'EVEN'}`)}</div><p class="small center">${endWords(d.end)}.${doubling(d.quarter) ? ` <b>${late(d.quarter)}: points counted double.</b>` : ''}</p>
        <ul class="shown">${who.map(p => {
          const play = d.plays[p.id], n = d.points[p.id];
          return `<li><div class="who"><span>${p.id === v.me.id ? 'You' : esc(p.name)}${n && right(d, play) ? '<br><span class="small">Perfect parlay!</span>' : ''}</span><span class="got ${n ? '' : 'nil'}">${n} ${n === 1 ? 'point' : 'points'}</span></div>${play.g ? hits(d, play) : '<p>Time out</p>'}${play.dare ? `<p class="small">Went for it: double or nothing.${n ? '' : ' It took all three cards.'}</p>` : ''}</li>`;
        }).join('')}</ul>
        <div class="stay">${go('close', v.phase === 'over' ? 'FINAL SCORE' : 'NEXT DRIVE', 'green')}</div></div>`;
    },
    sheet() {
      const ps = v.players.filter(p => p.plays || v.history.some(d => d.plays[p.id]));
      return `${head('SCORE CARD')}<div class="in">${['pick', 'live'].includes(v.phase) ? `<ul class="list status">${players().map(p => { const [st, cls] = status(p); return `<li><b>${p.id === v.me.id ? 'You' : esc(p.name)}</b><span class="st ${cls}">${st}</span></li>`; }).join('')}</ul>` : ''}${v.history.length ? '' : '<p>No drives yet.</p>'}<div class="sheet"><table><thead><tr><th>Drive</th>${ps.map(p => `<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${v.history.map(d => `<tr><td>${d.n}. ${NAMES[d.end.g]}, ${nice(d.end.how)}</td>${ps.map(p => `<td>${d.points[p.id] === undefined ? '' : score(d.points[p.id])}</td>`).join('')}</tr>`).join('')}<tr class="total"><td>Total</td>${ps.map(p => `<td>${p.points}</td>`).join('')}</tr></tbody></table></div>
        ${['pick', 'live'].includes(v.phase) ? `<h3>Cards on the table</h3>${players().some(p => p.play?.g) || hunts(players()) ? '' : '<p>Nothing yet.</p>'}${table([...players()].filter(p => p.play?.g).sort((a, b) => (b.id === v.me.id) - (a.id === v.me.id)))}<ul class="shown">${hunts(players().filter(p => !p.play))}</ul>${players().length > (v.me.plays ? 1 : 0) ? go('hands', 'PEEK AT CARDS', 'yellow low') : ''}` : ''}
        <p class="small center">${v.decks > 1 ? `${v.decks} decks, ` : ''}${v.decks * 54} cards: ${v.deck} in the deck, ${v.decks * 54 - v.deck - v.discard} with the players, ${v.discard} discarded</p></div>`;
    },
    finish: () => `${head('END THE GAME?', 'y')}<div class="in"><p>Everybody sees the final score. You can still play one more drive after that.</p>${go('sure', 'END THE GAME', '', 'data-id="finish"')}${go('close', 'KEEP PLAYING', 'plain low')}</div>`,
    takeOver: () => `${head('TAKE OVER?', 'y')}<div class="in"><p>The referee runs the game and doesn't play. You give your cards back and keep your points. You can hand over the job later.</p>${go('takeOverNow', 'BE THE REFEREE')}${go('close', 'KEEP PLAYING', 'plain low')}</div>`,
    // For a referee who plays: everything the referee does is in here.
    ref() {
      const left = players().filter(p => !p.ready).length;
      const now = {
        lobby: () => `<div class="stepper"><span>How many drives?</span><div><button data-do="fewer" aria-label="Fewer drives">-</button><span>${v.drives}</span><button data-do="extra" aria-label="More drives">+</button></div></div>${go('deal', 'DEAL THE CARDS', 'green')}`,
        pick: () => `<p class="center"><b>${left ? `${left} still picking.` : 'Everybody is ready.'}</b> Tap this as the drive starts. It locks everybody's cards.</p>${starting('')}<p>Which quarter is it?</p>${quarters('quarter', v.quarter)}`,
        live: () => `${started('')}<p class="center">When the drive is over:</p>${go('openEnd', 'HOW DID IT END?')}`,
        over: () => go('more', 'PLAY ONE MORE DRIVE', 'green'),
      }[v.phase]();
      return `${head('REFEREE', 'y')}<div class="in">${now}<hr>${v.history.length ? go('fixes', 'FIX A DRIVE', 'plain low') : ''}${here().length > 1 ? go('crew', 'PLAYERS', 'plain low') : ''}${['pick', 'live'].includes(v.phase) ? go('sure', pop.sure === 'finish' ? 'REALLY END IT?' : 'END THE GAME', 'plain low', 'data-id="finish"') : ''}</div>`;
    },
    fixes: () => `${head('FIX A DRIVE', 'y')}<div class="in"><p>Which one is wrong?</p>${[...v.history].reverse().map(d => `<button class="link" data-do="fix" data-id="${d.n}">${d.n}. ${endWords(d.end)}</button>`).join('')}${go(v.me.plays ? 'ref' : 'close', 'BACK', 'plain low')}</div>`,
    crew: () => `${head('PLAYERS', 'y')}<div class="in"><p>${v.me.plays ? 'Have to leave? Make somebody else the referee.' : 'Want to play? Make somebody else the referee. You get cards, and they give theirs back and keep their points.'}</p><ul class="list">${here().filter(p => p.id !== v.me.id).map(p => `<li><b>${esc(p.name)}</b>${go('sure', pop.sure === 'admin:' + p.id ? 'REALLY?' : 'MAKE REFEREE', 'plain low', `data-id="admin:${p.id}"`)}${go('sure', pop.sure === p.id ? 'REALLY?' : 'REMOVE', 'plain low', `data-id="${p.id}"`)}</li>`).join('')}</ul>${go(v.me.plays ? 'ref' : 'close', 'BACK', 'plain low')}</div>`,
    // The code, and every way to send the link (Kevin, 2026-12-29). MORE WAYS is the phone's own share screen.
    invite: () => `${head('INVITE', 'y')}<div class="in">${invite()}<div class="ways">${way('sms:?&body=', 'TEXT')}${way('mailto:?subject=Parlay%20Cards&body=', 'EMAIL')}${way('https://wa.me/?text=', 'WHATSAPP')}${go('copy', 'COPY LINK', 'plain low')}</div>${navigator.share ? go('share', 'MORE WAYS', 'yellow low') : ''}</div>`,
    room: () => `${head(`ROOM ${v.code}`)}<div class="in"><ul class="facts"><li>${{ lobby: 'Not dealt yet', over: 'Game over' }[v.phase] ?? `Drive ${v.drive}, ${PARTS[v.quarter]}${v.quarter < 5 ? ' quarter' : ''}`}</li><li>${v.drives} ${v.drives === 1 ? 'drive' : 'drives'} in this game</li><li>${here().length} ${here().length === 1 ? 'person' : 'people'} here</li></ul>
      <ul class="list status">${here().map(p => { const [st, cls] = ['pick', 'live'].includes(v.phase) && p.plays ? status(p) : away.includes(p.id) && p.id !== v.me.id ? ['Away', 'away'] : ['Here', 'down']; return `<li><b>${esc(p.name)}${p.id === v.me.id ? ' (you)' : ''}${p.host ? '<br><span class="small">Referee</span>' : ''}</b><span class="st ${cls}">${st}</span></li>`; }).join('')}</ul>
      ${v.me.host && !v.takeOver && v.phase !== 'over' && here().length > 1 ? `<p>Have to leave? Make somebody else the referee first, or end the game.</p>${go('crew', 'EDIT PLAYERS', 'plain low')}` : go('sure', pop.sure === 'leave' ? 'REALLY LEAVE?' : 'LEAVE THE ROOM', 'plain low', 'data-id="leave"')}
      <p class="small">If your phone dies or you close this page, open the link again on the same phone and your cards will be here.</p></div>`,
  };
  const inviteWords = () => `Join my Parlay Cards room: ${v.code} ${link()}`;
  const way = (to, words) => `<a class="go plain low" href="${to}${encodeURIComponent(inviteWords())}" ${to.startsWith('https') ? 'target="_blank" rel="noopener"' : ''} aria-label="${words}">${T(words)}</a>`;
  const pickButton = (act, id, name, art, g, off, on) => `<button class="pickb c-${g} ${off ? 'off' : ''}" data-do="${act}" data-id="${id}" aria-label="${name}" aria-pressed="${!!on}"><span class="pic">${art}</span><span class="t h">${T(name)}</span></button>`;

  /* Puts a new screen up. If nothing on it changed, it stays as it is, so news from other phones never restarts anything that moves.
     On a player's screen the cards glide from one step to the next, where the browser can do that. */
  let screenHtml = '', scene = '';
  function show(html, then) {
    if (html === screenHtml) return then();
    screenHtml = html;
    const player = document.body.classList.contains('player'), now = player ? JSON.stringify([place, at(), v.me.need, ended]) : '', fresh = now && now !== scene;
    scene = now;
    const put = () => { if (html !== screenHtml) return; app.className = player ? `${fresh ? 'fresh' : ''} ${v.me.need === 'toss' ? '' : 'choosing'}` : ''; app.innerHTML = html; then(); };
    if (fresh && document.startViewTransition && !document.hidden && !matchMedia('(prefers-reduced-motion:reduce)').matches) { const t = document.startViewTransition(put); for (const x of [t.ready, t.finished]) x.catch(() => {}); } else put();
  }
  function draw() {
    const now = JSON.stringify([v, away, sel, seeing, pop, offline, code, asked, step, stop, ended, note]);
    if (now === shown) return;
    shown = now;
    const focus = document.activeElement?.dataset?.do && [document.activeElement.dataset.do, document.activeElement.dataset.id];
    bar.hidden = !code; keep();
    const player = v && !boss() && (ended != null || ['pick', 'live'].includes(v.phase));
    document.body.className = `${v?.me.host ? 'ref' : ''} ${player ? 'player' : ''}`;
    const spot = v ? [v.phase, v.drive, !!v.me.play, v.me.need, ended].join() : step, moved = spot !== place;
    place = spot;
    if (code) {
      nav.innerHTML = `<img src="./images/logo-overlap.svg" alt=""><div class="now first h"><span role="img" aria-label="Parlay Cards">${T('PARLAY CARDS')}</span><span class="of">${!v || v.phase === 'lobby' ? `Room ${code}` : `Drive ${ended ?? v.drive} of ${v.drives}, ${PARTS[ended != null ? v.history.find(d => d.n === ended).quarter ?? 1 : v.quarter]}`}</span></div>${v && !boss() ? `<div class="now h"><span>${T(String(person(v.me.id).points))}</span><span class="of">${person(v.me.id).points === 1 ? 'point' : 'points'}</span></div>` : ''}${v ? `<div class="menu">${v.phase === 'over' ? '' : go('invite', 'INVITE', 'low')}${go('room', 'ROOM', 'plain low')}${go('sheet', 'SCORE CARD', 'plain low wide')}${canSit() ? go('sit', 'TIME OUT', 'orange low') : ''}${v.me.host && v.me.plays ? `<button class="go low refs" data-do="ref" aria-label="Referee controls">${T('REFEREE')}</button>` : ''}</div>` : ''}`;
      const words = telling(); if (tell.textContent !== words) tell.textContent = words;
    }
    if (pop && v) {
      const top = box.scrollTop, same = box.dataset.kind === pop.kind;
      box.innerHTML = pops[pop.kind](); box.dataset.kind = pop.kind;
      if (!box.open) box.showModal();
      box.scrollTop = same ? top : 0;
    } else if (box.open) box.close();
    show(!code ? door() : !v ? `<p class="wait" aria-hidden="true">${telling()}</p>` : boss() ? control() : ended != null ? resultScreen() : { lobby, pick: pickScreen, live: liveScreen, over: overScreen }[v.phase](), () => {
      if (moved) scrollTo(0, 0); // a new step starts at the top of the screen
      if (focus) document.querySelector(`${box.open ? '#box ' : ''}[data-do="${focus[0]}"]${focus[1] ? `[data-id="${CSS.escape(focus[1])}"]` : ''}`)?.focus({ preventScroll: true });
    });
  }
  box.addEventListener('close', () => { if (pop && !box.open) { pop = null; draw(); } });

  // ---------- taps ----------
  const open = p => { pop = p; draw(); };
  const nameIn = () => { const n = $('#name').value.trim(); if (!n) { say('Type your name first.'); $('#name').focus(); return null; } return n; };
  async function getIn(body) {
    if (busy) return; busy = 'in';
    try { enter(await send(body)); } catch (e) { if (e.gone && asked) { asked = ''; draw(); } if (body.do === 'join' && !e.gone) { whoIsIn(body.code); $('#name')?.focus(); } say(e.ours ? e.message : 'No connection. Try again.'); } finally { busy = null; }
  }
  const layDown = dare => act('lay', { result: sel.result, call: sel.call, detail: sel.detail, number: sel.number, dare });
  const choose = to => { step = to; idea = ''; taken = []; history.pushState({ step }, '', location.pathname); draw(); $('#code')?.focus(); };
  // The phone's back button: from a choice to the buttons, and from a room to the start screen, where BACK TO ROOM is.
  addEventListener('popstate', () => {
    const room = new URLSearchParams(location.search).get('room');
    if (code && code === room) return;
    if (code) { code = key = v = null; version = 0; pop = ended = null; sel = {}; stop = false; drew = null; lastNews = undefined; socket?.close(); }
    if (room && resume(room)) return;
    step = history.state?.step ?? ''; draw();
  });
  // The card somebody taps turns blue for a moment before the next screen comes, so they see it took. More taps in that moment do nothing.
  let picking = false;
  async function picked(el) {
    if (picking) return false;
    picking = true; document.querySelectorAll('.tile.on').forEach(x => x.classList.remove('on')); el.classList.add('on'); el.setAttribute('aria-pressed', 'true');
    await new Promise(r => setTimeout(r, 380));
    picking = false; return true;
  }
  const taps = {
    create() { choose('start'); }, createNow() { const name = nameIn(); if (name) getIn({ do: 'create', name }); },
    join() { choose('join'); },
    joinNow() {
      const c = asked || $('#code').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) { $('#code').focus(); return say('Type the 4-letter room code.'); }
      const name = nameIn(); if (name) getIn({ do: 'join', name, code: c });
    },
    // Same as the phone's own back button, except for somebody who came in by a room's link.
    back() { if (history.state?.step && !history.state.link) return history.back(); step = ''; history.replaceState(null, '', location.pathname); draw(); },
    rejoin() { resume(memory.get('last')); },
    elsewhere() { asked = ''; history.replaceState(history.state, '', location.pathname); draw(); $('#code').focus(); },
    fresh() { memory.drop('last'); location.href = location.pathname + (TEST ? '?test' : ''); },
    async share() { try { await navigator.share({ title: 'Parlay Cards', text: `Join my Parlay Cards room: ${v.code}`, url: link() }); } catch (e) { if (e.name !== 'AbortError') say(link()); } },
    async copy() { try { await navigator.clipboard.writeText(link()); say('Link copied.'); } catch { say(link()); } },
    invite() { open({ kind: 'invite' }); },
    fewer() { act('drives', { drives: v.drives - 1 }); }, extra() { act('drives', { drives: v.drives + 1 }); },
    async deal() { if (await act('deal')) open(null); },
    // An answer to one of the three questions. The next one comes up by itself.
    async tap(el) {
      if (!await picked(el)) return;
      const c = card(Number(el.dataset.id)); if (!c || v.phase !== 'pick' || v.me.play) return;
      // Going back and changing an answer keeps the later ones, unless the result is a new one: then RUN would turn into GOOD without them saying so.
      if (c.part < 2) sel = c.part && c.v === chosen().g ? { ...sel, result: c.id, call: null } : { result: c.id, call: null };
      else sel = { ...sel, [c.part === 2 ? 'detail' : 'number']: c.id };
      stop = false; seeing = kindOf(c) + 1;
      draw();
    },
    async call(el) { if (!await picked(el)) return; sel = { ...sel, call: el.dataset.id }; seeing = 2; draw(); },
    go(el) { stop = false; seeing = Number(el.dataset.id); draw(); },
    // SKIP on a question that has an answer takes that card out, and the ones after it.
    skip() { const s = at(); sel = { ...sel }; delete sel.number; if (s === 2) delete sel.detail; seeing = 0; stop = true; draw(); }, next() { ended = null; draw(); },
    // Back to a question, or to the last one answered. A wildcard that hasn't been called goes back in the hand.
    undo(el) {
      const k = Number(el.dataset.id) || (stop ? 0 : sel.number != null ? 3 : sel.detail != null ? 2 : 1);
      if (k === 1 && !chosen().g) sel = {};
      seeing = k; stop = false; draw();
    },
    lay() { layDown(false); },
    sit() { act('lay'); },
    takeBack() { act('takeBack'); }, draw() { act('draw'); }, async toss(el) { if (await picked(el)) act('toss', { card: Number(el.dataset.id) }); },
    // Cards picked but not laid down yet go down first, so tapping DRIVE STARTING never throws them away.
    takeOver() { if (admin().plays) act('takeOver'); else open({ kind: 'takeOver' }); }, async takeOverNow() { if (await act('takeOver')) open(null); }, finish() { open({ kind: 'finish', sure: 'finish' }); },
    async kickoff() { if (!v.me.play && sel.result != null && !await layDown(false)) return; if (v.phase !== 'pick') return; if (players().every(p => p.ready)) { if (await act('kickoff')) open(null); return; } open({ kind: 'kickoff' }); },
    async kickoffNow() { const ok = await act('kickoff'); if (ok) open(null); },
    openEnd() { open({ kind: 'end', drive: v.drive }); },
    endG(el) { open({ ...pop, g: el.dataset.id, how: null, digit: null }); },
    endHow(el) { open({ ...pop, how: el.dataset.id, digit: null }); },
    endQuarter(el) { open({ ...pop, quarter: Number(el.dataset.id) }); }, quarter(el) { act('quarter', { quarter: Number(el.dataset.id) }); },
    dare() { open({ kind: 'dare' }); }, async dareNow() { if (await layDown(true)) open(null); },
    endDigit(el) { open({ ...pop, digit: Number(el.dataset.id) }); },
    async saveEnd() { const { fix, drive, g, how, digit } = pop, ok = await act(fix ? 'fix' : 'end', { drive, g, how, digit, ...(fix ? { quarter: pop.quarter } : {}) }); if (ok && fix) open({ kind: 'ended', n: drive }); },
    fix(el) { const d = v.history.find(x => x.n === Number(el.dataset.id)); open({ kind: 'end', fix: true, drive: d.n, quarter: d.quarter, ...d.end }); },
    sheet() { open({ kind: 'sheet' }); }, hands(el) { open({ kind: 'hands', who: el.dataset.id }); }, room() { open({ kind: 'room' }); }, close() { open(null); },
    async more() { if (await act('more')) open(null); }, ref() { open({ kind: 'ref' }); }, fixes() { open({ kind: 'fixes' }); }, crew() { open({ kind: 'crew' }); },
    async sure(el) {
      const id = el.dataset.id;
      if (pop.sure !== id) return open({ ...pop, sure: id });
      if (id === 'leave') { if (await act('leave')) lost('You left the room.'); return; }
      if (id.startsWith('admin:')) { if (await act('handOver', { who: id.slice(6) })) open(null); return; }
      if (await (id === 'finish' ? act('finish') : act('remove', { who: id }))) open(id === 'finish' ? null : { kind: 'crew' });
    },
  };
  document.addEventListener('click', e => { const el = e.target.closest('[data-do]'); if (el && !el.disabled) taps[el.dataset.do](el); });
  // One tap on a suggested name selects it, so typing replaces it.
  document.addEventListener('focusin', e => { if (e.target.id === 'name' && e.target.value === idea) e.target.select(); });
  document.addEventListener('input', e => { if (e.target.id === 'code') { const c = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length === 4) whoIsIn(c); } });
  document.addEventListener('keydown', e => {
    if (['Enter', ' '].includes(e.key) && e.target.matches('li[data-do]')) { e.preventDefault(); return e.target.click(); }
    if (e.key === 'Enter' && e.target.matches('#code,#name')) { e.preventDefault(); taps[step === 'join' ? 'joinNow' : 'createNow'](); } });

  async function sit(c, seat) {
    const open = await isOpen(seat);
    if (code !== c || key) return;
    if (open) {
      // That player is in another tab, so this one can be somebody new.
      tab.drop(c); code = null; asked = c; step = 'join'; history.replaceState({ step, link: true }, ''); draw(); whoIsIn(c);
      return say('You have this room open in another tab. Join here as somebody else.');
    }
    key = seat; tab.set(c, { key }); memory.set('last', c); tabs?.postMessage({ sit: seat }); look(); listen();
  }
  function resume(c) {
    const saved = seatIn(c); if (!saved) return false;
    code = c; key = null;
    history.replaceState(null, '', `${location.pathname}?room=${c}`);
    draw(); sit(c, saved.key); return true;
  }
  if (TEST) import('./solo.js').then(m => m.solo(look)).then(s => { alone = s; enter(s.seat); });
  else if (!(asked && resume(asked))) { if (asked.length === 4) { step = 'join'; history.replaceState({ step, link: true }, ''); } draw(); if (step) whoIsIn(asked); }
})();
