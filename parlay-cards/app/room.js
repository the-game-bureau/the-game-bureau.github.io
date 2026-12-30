/* The phone's side of an online Parlay Cards room. It shows what the server sends and passes on taps. The server holds the deck,
   deals the cards and checks every move (see server/game.js), so nothing here can peek or cheat. */
(() => {
  const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
  const HOST = 'lerjdnpxmnujhjtbafez.supabase.co', KEY = 'sb_publishable_N9wOHhWOFl1qoxDTmWd-aA_6H62OY7W'; // a public key: it can't read rooms or cards
  const API = LOCAL ? '/api' : `https://${HOST}/functions/v1/room`;
  const { RESULTS, HOWS, ICONS, front, back, full, short } = ParlayCards;
  const $ = s => document.querySelector(s), app = $('#app'), bar = $('#bar'), box = $('#box'), toast = $('#toast'), nav = $('#nav'), tell = $('#tell');
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // Words in Short Stack, the card lettering. Only for our own words: names people type stay in the plain font.
  // The lettering has no question mark or colon, so those are left out of the drawing. Screen readers still get them.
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
  const seatIn = c => tab.get(c) ?? memory.get(c);
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('parlay-seats') : null;
  let answered = null;
  if (tabs) tabs.onmessage = ({ data }) => {
    if (data.taken && data.taken === wanted) return answered?.();
    if (!key || (data.ask ?? data.sit) !== key) return;
    if (data.ask) return tabs.postMessage({ taken: key });
    // Another tab sat down here while this one was asleep.
    tab.drop(code); asked = step = ''; code = key = v = null; version = 0; pop = null; box.close(); socket?.close();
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
  let drew = null, hop = null; // the card they just drew, until they've discarded, and the row to go back to if it wasn't what they were after
  let lane = null, spots = {}, touched = null, handHtml = ''; // the row of cards that's big, and the card in the middle of each row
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
  async function send(body) {
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', ...(LOCAL ? {} : { apikey: KEY }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(out.error ?? 'Something went wrong. Try again.'), { ours: true, gone: out.gone });
    return out;
  }
  let toastTimer, note = '';
  // In a room, messages go on the line above the buttons. Over a pop-up or on the start screen they show where the person is looking.
  function say(words) {
    clearTimeout(toastTimer);
    if (v && !box.open) { noteFor(words, 7000); draw(); return; }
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
  async function look() {
    if (!code || !key || looking) return;
    looking = true;
    try { const out = await send({ do: 'look', code, key, version: v ? version : 0 }); offline = false; if (code) take(out); }
    catch (e) { if (e.gone) lost(e.message); else if (!offline) { offline = true; draw(); } }
    finally { looking = false; }
  }
  function lost(words) {
    if (memory.get(code)?.key === key) { memory.drop(code); memory.drop('last'); }
    tab.drop(code);
    asked = step = ''; code = key = v = null; version = 0; pop = null; box.close(); socket?.close();
    history.replaceState(null, '', location.pathname); draw(); say(words); return false;
  }
  function enter(out) {
    key = out.key; code = out.view.code; version = 0; v = null; drivesSeen = null; sel = {};
    memory.set(code, { key }); tab.set(code, { key }); memory.set('last', code);
    history.replaceState(null, '', `${location.pathname}?room=${code}`);
    step = ''; pop = null; toast.classList.remove('on'); take(out); listen();
  }

  // The server taps every phone on the shoulder when something changes. If that line drops, the phone just checks more often.
  let socket = null, heard = false, beat;
  function listen() {
    if (LOCAL || !code) return;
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
  setInterval(() => { if (code && Date.now() - last > (document.hidden ? 45000 : heard ? 15000 : LOCAL ? 300 : 2500)) { last = Date.now(); look(); } }, 250);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { look(); if (code && socket && socket.readyState > 1) listen(); } });
  addEventListener('online', look);

  // ---------- what's new ----------
  function news() {
    const ids = v.me.hand.map(c => c.id);
    for (const k of ['result', 'detail', 'number']) if (sel[k] != null && !ids.includes(sel[k])) sel = {};
    if (v.phase !== 'pick' || v.me.play) { sel = {}; drew = null; }
    // The card they were after is picked for them, and after the discard they're on the next step (Kevin, 2026-12-29). A wildcard asks for its call first.
    const got = v.me.hand.find(c => c.id === v.me.drawn), kind = c => c.part || 1;
    if (got) {
      if (drew?.id !== got.id) {
        drew = { id: got.id, row: lane, found: v.me.hand.filter(c => kind(c) === kind(got)).length < 2 }; lane = null;
        if (drew.found) sel = kind(got) === 1 ? { result: got.id, call: null } : got.part === 2 && sel.result != null ? { ...sel, detail: got.id } : got.part === 3 && sel.detail != null ? { ...sel, number: got.id } : sel;
      }
    } else if (drew) {
      const c = v.me.hand.find(c => c.id === drew.id); hop = drew.found ? null : drew.row; drew = null;
      if (c?.part === 0 && sel.result === c.id && !sel.call) { sel = {}; if (!pop) pop = { kind: 'call', id: c.id }; }
    }
    // Something happened in the room: it's on the line for a few seconds. Only the referee needs to know who comes and goes.
    const latest = v.log.at(-1);
    if (lastNews !== undefined && latest && latest !== lastNews && !latest.startsWith(`${person(v.me.id).name} `) && (boss() || !/ (joined|left)\.$/.test(latest))) noteFor(latest, 5000);
    lastNews = latest ?? null;
    if (drivesSeen === null) drivesSeen = v.history.length;
    if (v.history.length > drivesSeen) { drivesSeen = v.history.length; pop = { kind: 'ended', n: v.history.at(-1).n }; }
    else if (['end', 'ref', 'fixes', 'crew'].includes(pop?.kind) && !v.me.host) pop = null;
    else if (['dare', 'call'].includes(pop?.kind) && !v.me.plays) pop = null;
    else if (['takeOver', 'finish'].includes(pop?.kind) && (pop.kind === 'finish') !== v.me.host) pop = null;
    else if (pop?.kind === 'dare' && (v.phase !== 'pick' || v.me.play)) pop = null;
    else if (pop?.kind === 'end' && v.phase !== 'live' && !pop.fix) pop = null;
  }

  // ---------- drawing cards ----------
  const STRIP = 2.5 / 3;
  // Cards 1 and 3 lie on the detail card, like on a table. A wildcard (joker in the code and in saved games, its old name) stays a wildcard, with only the result it was called.
  function parlay({ g, joker, how, number }) {
    if (g == null) return '';
    const cards = [how != null && [2.5 - STRIP * Object.keys(RESULTS).indexOf(g), front({ part: 2, v: how })], [0, joker ? `<div class="call-${g}">${front({ part: 0 })}</div>` : front({ part: 1, v: g })], number != null && [2.5 + STRIP, front({ part: 3, v: number })]].filter(Boolean);
    return `<div class="parlay ${how == null ? 'n1' : ''}" aria-hidden="true">${cards.map(([left, html]) => `<div style="left:calc(${left.toFixed(4)}*var(--i))">${html}</div>`).join('')}</div>`;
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
  function hits(d, p) {
    const same = p.g === d.end.g, ok = [same, same && HOWS[p.how]?.[p.g] === d.end.how, same && (p.number === 'any' || p.number === (d.end.digit % 2 ? 'odd' : 'even'))], first = ok.indexOf(false);
    const cards = [[p.joker ? `<div class="call-${p.g}">${front({ part: 0 })}</div>` : front({ part: 1, v: p.g }), NAMES[p.g]], p.how != null && [`<div class="on-${p.g}">${front({ part: 2, v: p.how })}</div>`, nice(HOWS[p.how][p.g])], p.number && [front({ part: 3, v: p.number }), nice(p.number.toUpperCase())]].filter(Boolean);
    return `<div class="hits">${cards.map(([html, name], k) => { const hit = ok[k] && (first < 0 || k < first), late = ok[k] && !hit; return `<div class="${hit ? 'hit' : 'no'}"><div aria-hidden="true">${html}</div><p><span class="sr">${name}: </span><b>${hit ? '✓ HIT' : late ? 'NO POINTS' : '✕ MISS'}</b>${late ? '<small>Right, but the card before it missed</small>' : ''}</p></div>`; }).join('')}</div>`;
  }
  const admin = () => here().find(p => p.host), bossGone = () => !v.me.host && away.includes(admin()?.id);
  // Shown to everybody else when the referee's phone has been gone for three minutes.
  const rescue = () => bossGone() ? go('takeOver', 'REFEREE IS AWAY - TAKE OVER', 'yellow low') : '';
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
  const link = () => `${HOME}?room=${v.code}`;
  function invite() {
    const q = qrcode(0, 'M'); q.addData(link()); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<p class="center">Point a phone camera here, or type this code.</p><svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR code to join room ${v.code}" shape-rendering="crispEdges"><path d="${d}"/></svg><div class="bigcode h" aria-label="Room code ${[...v.code].join(' ')}">${[...v.code].map(short).join('')}</div>`;
  }
  /* Everybody's buttons are in a panel locked at the bottom, always in the same places. The big button is the next thing to do.
     TIME OUT and GO FOR IT! never move: they're gray when they can't be used. The referee has the same screen as
     everybody else, plus a REFEREE button under the name that opens all the referee's controls (Kevin, 2026-12-29). */
  function dock(main, { out = false, dare = false } = {}) {
    return `<div class="dock">${tip()}${main}<div class="row">${go('sit', 'TIME OUT', 'plain low', out ? '' : 'disabled')}${go('dare', 'GO FOR IT!', 'orange low', dare ? '' : 'disabled')}</div></div>`;
  }
  const started = cls => `<div class="go green started ${cls}" role="img" aria-label="Drive started. Cards are locked.">${lock(false)}${T('DRIVE STARTED')}</div>`;

  // Before the deal: the same screen, with the deck still face down (Kevin, 2026-12-29: no waiting page).
  function lobby() {
    return `<div class="play fit"><h1 class="sr">Parlay Cards</h1><div class="pile" aria-hidden="true">${back()}${back()}${back()}</div>${dock(rescue() + go('lay', 'LAY THEM DOWN', '', 'disabled'))}</div>`;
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
  // The main screen is only about you. Everybody else is on the score card (Kevin, 2026-12-29).
  /* Your hand: a row for each kind of card, and each row swipes. The row you're on is big and the others are small. It moves on by itself
     as you pick, and touching a small row makes it the big one (Kevin, 2026-12-29). Wildcards are in the Result row. */
  // The titles walk a player through (Kevin, 2026-12-29; the first one is Kevin's words). A step that's done gets a check mark.
  const STEPS = ['CHOOSE A RESULT CARD FIRST', 'ADD A DETAIL CARD', 'ADD A NUMBER CARD'];
  function rowTitle(k, big, { picking, tossing, need, done }) {
    const words = tossing && big ? 'DISCARD ONE CARD' : done && !big ? ['RESULT CARD', 'DETAIL CARD', 'NUMBER CARD'][k] : picking || (need && !tossing) ? STEPS[k] : ['RESULT', 'DETAIL', 'NUMBER'][k], step = done || words === STEPS[k];
    return `<h3 aria-label="${step ? `${k + 1}. ` : ''}${words}${done ? ', done' : ''}">${step ? `<span class="n ${done ? 'done' : ''}">${done ? '✓' : k + 1}</span>` : ''}<span class="w">${T(words)}</span>${step && big && k ? '<span class="maybe">optional</span>' : ''}</h3>`;
  }
  // A row with no cards of its kind is a face-down card to draw (Kevin, 2026-12-29).
  const drawCard = big => `<div class="blank">${back()}${big ? go('draw', waiting() ? 'WAIT' : 'DRAW', '', waiting() ? 'disabled' : '') : ''}</div>`;
  function rows(hand, { picking, tossing, got, r, d, need }) {
    const list = [hand.filter(c => c.part < 2), hand.filter(c => c.part === 2), hand.filter(c => c.part === 3)], has = k => list[k].length > 0, can = k => !tossing && v.me.missing?.includes(k + 1), open = k => has(k) || can(k);
    const put = [1, 2, 3].map(n => v.me.play?.cards.length >= n); // an empty row isn't a hand that never had one
    const full = !need && r && (d ? sel.number != null || !open(2) : !open(1)); // nothing left to add: every row is small (Kevin, 2026-12-29)
    const next = v.me.play || full ? -1 : need && !tossing ? 0 : tossing ? (got?.part > 1 && list[got.part - 1].length > 1 ? got.part - 1 : list.reduce((a, l, k) => l.length > list[a].length ? k : a, 0)) : !r && has(0) ? 0 : !d && open(1) ? 1 : open(2) && (d || !r) ? 2 : has(0) ? 0 : 1;
    const big = lane ?? next;
    if (tossing && got) spots[Math.max(0, got.part - 1)] ??= got.id;
    return `<h2 class="sr">Your hand</h2><div class="hand ${big < 0 ? 'rest' : ''}">${['Result', 'Detail', 'Number'].map((kind, k) => `<section class="lane ${k === big ? 'big' : ''}" data-lane="${k}" ${k === big ? '' : `data-do="lane" data-id="${k}"`}>${rowTitle(k, k === big, { picking, tossing, need, done: picking && [sel.result, sel.detail, sel.number][k] != null })}<div class="swipe">${list[k].map(c => {
      const at = [sel.result, sel.detail, sel.number].indexOf(c.id), can = tossing ? list[k].length > 1 : picking && (c.part < 2 || (c.part === 2 ? r : d));
      const act = k !== big ? `data-do="lane" data-id="${k}" data-card="${c.id}"` : tossing && can ? `data-do="toss" data-id="${c.id}"` : picking ? `data-do="tap" data-id="${c.id}" aria-pressed="${at >= 0}"` : 'aria-disabled="true"';
      return `<button ${act} data-c="${c.id}" aria-label="${k === big && tossing && can ? 'Discard ' : ''}${cardWords(c)}" data-n="${at + 1}" class="${at >= 0 ? 'on' : can ? '' : 'dim'}">${front(c)}</button>`;
    }).join('') || (can(k) ? drawCard(big === k) : `<p>${put[k] ? `Your ${kind} card is down` : `No ${kind} cards`}</p>`)}</div></section>`).join('')}</div>`;
  }
  // What to do right now. The numbered steps and the buttons say most of it, so this is only what they don't.
  function asking() {
    const me = v.me, need = me.need, r = sel.result != null, d = sel.detail != null, n = sel.number != null, got = card(me.drawn);
    if (me.play) return me.play.dare ? 'Going for it: double or nothing!' : `${me.play.g ? "You're set." : 'Time out.'} Waiting for the drive to start.`;
    if (need === 'toss') return got ? `You drew ${got.part === 0 ? 'a wildcard!' : got.part === 1 ? `a ${NAMES[got.v]} card!` : got.part === 2 ? 'a Detail card.' : 'a Number card.'}` : '';
    if (need && need !== 'draw') return 'No Result cards are left. Take a time out.';
    const look = need === 'draw' ? 1 : r && !d && me.missing?.includes(2) ? 2 : r && d && !n && me.missing?.includes(3) ? 3 : 0;
    if (look) return waiting() ? "Somebody else is drawing. You're next." : `Draw and discard until you get a ${['', 'Result', 'Detail', 'Number'][look]} card.`;
    return doubling(v.quarter) ? `${late(v.quarter)}: points count double!` : n ? 'Lay them down before the drive starts.' : 'Pick before the drive starts.';
  }
  const waiting = () => v.me.wait && !away.includes(v.me.wait);
  // One plain line above the buttons, on every screen in a room (Kevin, 2026-12-29: no more ticker). It never repeats what's already on the screen.
  function telling() {
    if (offline) return 'No connection. Trying again.';
    if (!v) return 'Finding your room.';
    if (note) return note;
    const n = players().length, left = players().filter(p => !p.ready).length;
    if (v.phase === 'live') return boss() || v.me.play?.g ? 'Drive underway.' : '';
    if (v.phase === 'pick') return !boss() ? asking() : !n ? '' : left ? `${left} of ${n} still picking.` : 'Everybody is ready.';
    return v.phase === 'lobby' ? 'Waiting for the deal.' : '';
  }
  const tip = () => { const words = telling(); return words ? `<p class="tip" aria-hidden="true">${esc(words)}</p>` : ''; };
  function pickScreen() {
    const me = v.me, mine = me.play ?? chosen(), need = me.need, r = sel.result != null, d = sel.detail != null, n = sel.number != null;
    const picking = !me.play && !need, tossing = need === 'toss', got = card(me.drawn);
    let main, can = {};
    if (me.play) main = me.play.g ? go('lay', 'CARDS ARE DOWN', '', 'disabled') : go('takeBack', 'CHANGE MY MIND');
    else if (need) { main = go('lay', 'LAY THEM DOWN', '', 'disabled'); can = { out: !tossing }; }
    else { main = go('lay', 'LAY THEM DOWN', '', r ? '' : 'disabled'); can = { out: !r, dare: n && me.canDare }; }
    const order = c => c.part === 1 ? 0 : c.part === 0 ? .5 : c.part;
    const hand = me.hand.filter(c => !me.play?.cards.includes(c.id)).sort((a, b) => order(a) - order(b) || String(a.v).localeCompare(String(b.v)) || a.id - b.id);
    return `<div class="play fit"><h1 class="sr">Build your parlay</h1>
      ${me.play ? `<div class="table">${mine.g ? parlay(mine) : '<p>No parlay this time.</p>'}</div>` : ''}${mine.g ? `<p class="sr">Your parlay: ${words(mine)}</p>` : ''}
      ${rows(hand, { picking, tossing, got, r, d, need })}
      ${dock(rescue() + main, can)}</div>`;
  }

  function liveScreen() {
    const p = v.me.play;
    return `<div class="play"><h1 class="sr">Watch the drive</h1>
      <div class="table big">${p?.g ? `${parlay(p)}` : `<p>${p ? 'Drive underway.' : "Drive underway. You're in on the next one."}</p>`}</div>${p?.g ? `<p class="center"><b>${words(p)}</b></p>` : ''}
      ${dock(rescue() + started(''))}</div>`;
  }

  // Most points wins, then most perfect parlays, then they share it.
  const ranked = () => v.players.filter(p => p.plays || p.points).sort((a, b) => b.points - a.points || b.perfect - a.perfect);
  function winners() {
    const r = ranked(), names = r.filter(p => p.points === r[0]?.points && p.perfect === r[0]?.perfect).map(p => p.id === v.me.id ? 'You' : p.name);
    if (!names.length) return 'Nobody played.';
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} share the win!` : `${names[0]} ${names[0] === 'You' ? 'win' : 'wins'}!`;
  }
  // The referee's main screen while they only run the game: every control in view, and the next thing to do locked at the bottom.
  const drives = t => `<div class="stepper"><${t}>How many drives?</${t}><div><button data-do="fewer" aria-label="Fewer drives" ${v.phase !== 'lobby' && v.drives <= v.drive ? 'disabled' : ''}>-</button><span>${v.drives}</span><button data-do="extra" aria-label="More drives">+</button></div></div>`;
  function control() {
    const n = players().length, on = ['pick', 'live'].includes(v.phase), left = players().filter(p => !p.ready).length;
    const main = { lobby: () => go('deal', 'DEAL THE CARDS', 'green', n ? '' : 'disabled'), pick: () => starting('', n ? '' : 'disabled'), live: () => go('openEnd', 'HOW DID IT END?'), over: () => go('more', 'PLAY ONE MORE DRIVE', 'green') }[v.phase]();
    const chip = p => { const [st, cls] = on ? status(p) : away.includes(p.id) ? ['Away', 'away'] : [v.phase === 'over' ? `${p.points}` : '', '']; return `<li class="${cls}"><b>${esc(p.name)}</b>${st ? ` ${st}` : ''}</li>`; };
    return `<div class="play"><div class="panel"><h1 class="head y h" aria-label="Referee controls">${T('REFEREE CONTROLS')}</h1><div class="body">
      ${v.phase === 'lobby' ? drives('b') : v.phase === 'over' ? `<p style="font-size:24px;font-weight:700" class="center">${esc(winners())}</p>` : `<b>Which quarter is it?</b>${quarters('quarter', v.quarter, v.phase === 'live' ? 'disabled' : '')}${drives('b')}`}
      <div class="ways">${go('fixes', 'FIX A DRIVE', 'plain low', v.history.length ? '' : 'disabled')}${go('crew', 'EDIT PLAYERS', 'plain low', here().length > 1 ? '' : 'disabled')}${v.phase === 'over' ? go('fresh', 'NEW ROOM', 'plain low') : go('finish', 'END THE GAME', 'plain low', on ? '' : 'disabled')}</div></div></div>
      <div class="panel"><h2 class="head h" aria-label="Players">${T('PLAYERS')}</h2><div class="body">${n ? `<ul class="people">${players().map(chip).join('')}</ul>` : '<p>Nobody yet. Tap INVITE to get players in.</p>'}</div></div>
      <div class="dock">${tip()}${main}</div></div>`;
  }
  function overScreen() {
    const r = ranked();
    return `<div class="play"><div class="ask center"><h1 aria-label="Game over">${title('GAME OVER')}</h1><p style="font-size:24px;font-weight:700">${esc(winners())}</p></div>
      <div class="panel"><h2 class="head y h" aria-label="Final score">${T('FINAL SCORE')}</h2><ol class="body list">${r.map(p => `<li><span><b>${esc(p.name)}</b><br><span class="small">${p.perfect} perfect ${p.perfect === 1 ? 'parlay' : 'parlays'}</span></span>${score(p.points)}</li>`).join('')}</ol></div>
      <div class="dock">${tip()}${rescue()}${go('fresh', 'NEW ROOM', 'plain low')}</div></div>`;
  }

  // ---------- pop-ups ----------
  const head = (words, color = '') => `<div class="head ${color}"><h2 class="title h" style="font-size:27px" aria-label="${words}">${T(words)}</h2><button class="x" data-do="close" aria-label="Close">✕</button></div>`;
  const pops = {
    dare: () => `${head('GO FOR IT!', 'o')}<div class="in"><p><b>Double or nothing.</b> If all three cards are right, you get ${doubling(v.quarter) ? '24 points instead of 12, because it\'s ' + (v.quarter === 5 ? 'overtime' : 'the 4th quarter') : '12 points instead of 6'}. If any card is wrong, you get 0.</p><p>You can do this once every quarter and once in overtime, and you can't change your mind.</p>${go('dareNow', 'GO FOR IT!', 'orange')}${go('close', 'NOT NOW', 'plain low')}</div>`,
    call: () => `${head('CALL YOUR WILDCARD', 'y')}<div class="in"><p>A wildcard can be any of the three. How will this drive end? Once it's down, you can't change your call.</p><div class="picks">${Object.keys(NAMES).map(g => pickButton('call', g, RESULTS[g].name, RESULTS[g].art, g)).join('')}</div></div>`,
    kickoff: () => `${head('START THE DRIVE?')}<div class="in"><p>Not down yet: <b>${players().filter(p => !p.ready).map(p => p.id === v.me.id ? 'you' : esc(p.name)).join(', ')}</b>. This locks everybody's cards, and anybody who isn't down takes a time out.</p>${go('kickoffNow', 'START IT', 'green')}${go('close', 'WAIT', 'plain low')}</div>`,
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
      ${go('sure', pop.sure === 'leave' ? 'REALLY LEAVE?' : 'LEAVE THE ROOM', 'plain low', 'data-id="leave"')}
      <p class="small">If your phone dies or you close this page, open the link again on the same phone and your cards will be here.</p></div>`,
  };
  const inviteWords = () => `Join my Parlay Cards room: ${v.code} ${link()}`;
  const way = (to, words) => `<a class="go plain low" href="${to}${encodeURIComponent(inviteWords())}" ${to.startsWith('https') ? 'target="_blank" rel="noopener"' : ''} aria-label="${words}">${T(words)}</a>`;
  const pickButton = (act, id, name, art, g, off, on) => `<button class="pickb c-${g} ${off ? 'off' : ''}" data-do="${act}" data-id="${id}" aria-label="${name}" aria-pressed="${!!on}"><span class="pic">${art}</span><span class="t h">${T(name)}</span></button>`;

  // Sizes the rows to the space for them, and keeps the card you were on in the middle.
  function fit(fresh) {
    const hand = $('.fit .hand'); if (!hand) return;
    const h = hand.clientHeight, w = hand.clientWidth;
    let small, large = 60;
    if (hand.querySelector('.big')) {
      const room = (h - 52 - hand.querySelector('.big h3').offsetHeight) / 3.5; small = Math.max(18, Math.min(30, .19 * room));
      large = Math.max(40, Math.min(110, w * .64 / 2.5, room - 2 * small)); small = Math.max(small, Math.min(34, (room - large) / 2));
    } else small = Math.max(15, Math.min(34, (h - 52) / 10.5));
    const size = `${small.toFixed(1)}px`, much = `${large.toFixed(1)}px`;
    if (!fresh && hand.style.getPropertyValue('--s') === size && hand.style.getPropertyValue('--b') === much) return;
    hand.style.setProperty('--s', size); hand.style.setProperty('--b', much);
    hand.querySelectorAll('.lane').forEach(row => {
      const line = row.querySelector('.swipe'), at = line.querySelector(`[data-c="${spots[row.dataset.lane]}"]`) ?? line.querySelector('.on');
      if (at) line.scrollLeft = at.offsetLeft + at.offsetWidth / 2 - line.clientWidth / 2;
    });
  }
  // Puts a new screen up. If your cards haven't changed, their rows stay as they are, so news from other phones never stops a swipe.
  function show(html) {
    const t = document.createElement('template'); t.innerHTML = html;
    const now = t.content.querySelector('.hand'), old = app.querySelector('.hand'), same = now && old && now.outerHTML === handHtml;
    handHtml = now?.outerHTML ?? '';
    if (!same) { app.replaceChildren(t.content); return fit(true); }
    const play = old.parentElement, fresh = now.parentElement;
    [...play.childNodes].forEach(x => x !== old && x.remove()); [...app.childNodes].forEach(x => x !== play && x.remove());
    const all = [...fresh.childNodes], at = all.indexOf(now); old.before(...all.slice(0, at)); old.after(...all.slice(at + 1));
    play.before(...[...t.content.childNodes].filter(x => x !== fresh));
    fit();
  }
  const settle = {};
  app.addEventListener('pointerdown', e => { const row = e.target.closest('.lane'); touched = row && { k: row.dataset.lane, x: e.clientX, y: e.clientY, big: row.matches('.big') }; });
  // A swipe on a small row with nothing to scroll still makes it the big one. Phones cancel the pointer during a swipe, so touches are checked too.
  const swiped = ({ clientX, clientY }) => {
    const row = touched && !touched.big && app.querySelector(`.lane[data-lane="${touched.k}"] .swipe`);
    if (row && row.scrollWidth <= row.clientWidth && Math.abs(clientX - touched.x) > Math.max(14, Math.abs(clientY - touched.y))) { lane = Number(touched.k); touched = null; draw(); }
  };
  addEventListener('pointerup', swiped); addEventListener('touchend', e => swiped(e.changedTouches[0]), { passive: true });
  // On a computer, click and drag moves a row like a swipe (Kevin, 2026-12-29). Letting go never picks the card under the mouse.
  const nearest = line => {
    const mid = line.scrollLeft + line.clientWidth / 2, from = b => Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid);
    return [...line.querySelectorAll('button[data-c]')].sort((a, b) => from(a) - from(b))[0];
  };
  let drag = null, dragged = false;
  app.addEventListener('pointerdown', e => {
    dragged = false; drag = null;
    const row = e.pointerType === 'mouse' && e.button === 0 && e.target.closest('.lane');
    if (row) { const line = row.querySelector('.swipe'); drag = { row, line, x: e.clientX, from: line.scrollLeft }; }
  });
  addEventListener('pointermove', e => {
    if (!drag || (!dragged && Math.abs(e.clientX - drag.x) < 6)) return;
    if (!e.buttons) return letGo();
    if (!dragged) { dragged = true; drag.line.classList.add('drag'); drag.line.setPointerCapture(e.pointerId); }
    drag.line.scrollLeft = drag.from + drag.x - e.clientX;
  });
  function letGo() {
    const { row, line } = drag ?? {}; drag = null;
    if (!line || !dragged) return;
    const card = nearest(line);
    if (line.isConnected && card && (line.scrollLeft || row.matches('.big'))) spots[row.dataset.lane] = Number(card.dataset.c);
    if (!row.matches('.big')) { lane = Number(row.dataset.lane); touched = null; return draw(); }
    if (card) line.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - line.clientWidth / 2, behavior: 'smooth' });
    setTimeout(() => line.classList.remove('drag'), 400);
  }
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
  addEventListener('click', e => { if (dragged && e.detail) { dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);
  app.addEventListener('dragstart', e => { if (e.target.closest?.('.hand')) e.preventDefault(); });
  app.addEventListener('scroll', e => {
    const line = e.target, row = line.closest?.('.lane'); if (!row) return;
    const k = row.dataset.lane; clearTimeout(settle[k]);
    settle[k] = setTimeout(() => {
      if (!line.isConnected || touched?.k !== k || drag) return;
      const near = nearest(line); if (!near) return;
      spots[k] = Number(near.dataset.c);
      if (!row.matches('.big')) { lane = Number(k); draw(); }
    }, 160);
  }, true);
  addEventListener('resize', () => fit());
  function draw() {
    const now = JSON.stringify([v, away, sel, pop, offline, code, asked, step, lane, note]);
    if (now === shown) return;
    shown = now;
    const focus = document.activeElement?.dataset?.do && [document.activeElement.dataset.do, document.activeElement.dataset.id];
    bar.hidden = !code;
    document.body.className = v?.me.host ? 'ref' : '';
    const spot = v ? [v.phase, v.drive, !!v.me.play, v.me.need].join() : step, moved = spot !== place;
    if (moved) { place = spot; lane = hop; hop = null; spots = {}; }
    show((!code ? door() : !v ? `<p class="wait" aria-hidden="true">${telling()}</p>` : boss() ? control() : { lobby, pick: pickScreen, live: liveScreen, over: overScreen }[v.phase]()));
    if (code) {
      nav.innerHTML = `<img src="./images/logo-overlap.svg" alt=""><div class="now first h"><span role="img" aria-label="Parlay Cards">${T('PARLAY CARDS')}</span><span class="of">${!v || v.phase === 'lobby' ? `Room ${code}` : `Drive ${v.drive} of ${v.drives}, ${PARTS[v.quarter]}`}</span></div>${v && !boss() ? `<div class="now h"><span>${T(String(person(v.me.id).points))}</span><span class="of">${person(v.me.id).points === 1 ? 'point' : 'points'}</span></div>` : ''}${v ? `<div class="menu">${go('invite', 'INVITE', 'low', v.phase === 'over' ? 'disabled' : '')}${go('room', 'ROOM', 'plain low')}${go('sheet', 'SCORE CARD', 'plain low wide')}${v.me.host && v.me.plays ? `<button class="go low refs" data-do="ref" aria-label="Referee controls">${T('REFEREE')}</button>` : ''}</div>` : ''}`;
      const words = telling(); if (tell.textContent !== words) tell.textContent = words;
    }
    fit(); // the header may have changed height
    if (moved) scrollTo(0, 0); // a new step starts at the top of the screen
    if (pop && v) {
      const top = box.scrollTop, same = box.dataset.kind === pop.kind;
      box.innerHTML = pops[pop.kind](); box.dataset.kind = pop.kind;
      if (!box.open) box.showModal();
      box.scrollTop = same ? top : 0;
    } else if (box.open) box.close();
    if (focus) document.querySelector(`${box.open ? '#box ' : ''}[data-do="${focus[0]}"]${focus[1] ? `[data-id="${CSS.escape(focus[1])}"]` : ''}`)?.focus({ preventScroll: true });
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
    if (code) { code = key = v = null; version = 0; pop = null; sel = {}; drew = hop = null; lastNews = undefined; socket?.close(); }
    if (room && resume(room)) return;
    step = history.state?.step ?? ''; draw();
  });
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
    fresh() { memory.drop('last'); location.href = location.pathname; },
    async share() { try { await navigator.share({ title: 'Parlay Cards', text: `Join my Parlay Cards room: ${v.code}`, url: link() }); } catch (e) { if (e.name !== 'AbortError') say(link()); } },
    async copy() { try { await navigator.clipboard.writeText(link()); say('Link copied.'); } catch { say(link()); } },
    invite() { open({ kind: 'invite' }); },
    fewer() { act('drives', { drives: v.drives - 1 }); }, extra() { act('drives', { drives: v.drives + 1 }); },
    async deal() { if (await act('deal')) open(null); },
    lane(el) { lane = Number(el.dataset.id); if (el.dataset.card) spots[lane] = Number(el.dataset.card); draw(); },
    tap(el) {
      const id = Number(el.dataset.id), c = card(id), k = Math.max(0, c.part - 1);
      spots[k] = id;
      if (c.part < 2) {
        if (sel.result === id) sel = {};
        else if (c.part === 0) return open({ kind: 'call', id });
        else sel = { ...sel, result: id, call: null };
      } else if (c.part === 2) {
        if (sel.result == null) return say('Start with a Result card.');
        if (sel.detail === id) { delete sel.detail; delete sel.number; } else sel = { ...sel, detail: id };
      } else {
        if (sel.detail == null) return say(sel.result == null ? 'Start with a Result card.' : 'Add a Detail card first.');
        if (sel.number === id) delete sel.number; else sel = { ...sel, number: id };
      }
      lane = [sel.result, sel.detail, sel.number][k] === id ? null : k; // picked: on to the next row
      draw();
    },
    call(el) { lane = null; sel = { ...sel, result: pop.id, call: el.dataset.id }; open(null); },
    lay() { layDown(false); },
    sit() { act('lay'); },
    takeBack() { act('takeBack'); }, draw() { act('draw'); }, toss(el) { act('toss', { card: Number(el.dataset.id) }); },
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
  if (!(asked && resume(asked))) { if (asked.length === 4) { step = 'join'; history.replaceState({ step, link: true }, ''); } draw(); if (step) whoIsIn(asked); }
})();
