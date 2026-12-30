/* Trying the player's screen alone, with no referee (Kevin, 2026-12-30): app.parlaycards.net/?test. It's the real page and the real rules, with the
   server running in the page, made-up players, and a black bar on top that does the referee's job. Nothing on the site links to it, and nothing is saved. */
import { handle } from './server/api.js';
import { face, HOWS } from './server/game.js';

const rooms = new Map(), copy = x => JSON.parse(JSON.stringify(x));
const store = {
  get: async c => rooms.has(c) ? copy(rooms.get(c)) : null, add: async (c, state) => { rooms.set(c, { version: 1, state: copy(state) }); return true; },
  save: async (c, version, state) => rooms.get(c).version === version && !!rooms.set(c, { version: version + 1, state: copy(state) }),
  recent: async () => 0, seen: async () => {}, awayFrom: async () => [], changed: async () => {},
};
const send = async body => { const { status, body: out } = await handle(body, store); if (status !== 200) throw Object.assign(new Error(out.error), { ours: true, gone: out.gone }); return out; };
const any = list => list[Math.floor(Math.random() * list.length)], wait = ms => new Promise(r => setTimeout(r, ms));

// Opens a room with a referee nobody sees, three made-up players and you. Gives the page your seat, and the same send() the real server answers.
export async function solo(look) {
  const ref = await send({ do: 'create', name: 'Referee' }), code = ref.view.code;
  const you = await send({ do: 'join', code, name: 'Test Player' }), bots = [];
  for (const name of ['Pat Summerall', 'Al Michaels', 'Keith Jackson']) bots.push(await send({ do: 'join', code, name }));
  const state = () => rooms.get(code).state, me = () => state().players[1], boss = async (what, args) => { await send({ do: what, code, key: ref.key, drive: state().drive, ...args }); show(); look(); };

  // The others lay down what they have, a few seconds apart.
  async function others() {
    const drive = state().drive;
    for (const [i, b] of bots.entries()) {
      await wait(1500 + Math.random() * 2500);
      if (state().phase !== 'pick' || state().drive !== drive) return;
      const p = state().players[i + 2], one = k => any(p.hand.filter(c => (face(c).part || 1) === k)), [result, detail, number] = [1, 2, 3].map(one), n = Math.random();
      await send({ do: 'lay', code, key: b.key, drive, ...(result === undefined ? {} : { result, call: any(['td', 'fg', 'to']), ...(detail !== undefined && n > .15 ? { detail, ...(number !== undefined && n > .3 ? { number } : {}) } : {}) }) }).catch(() => {});
      look();
    }
  }
  function ending(how) {
    const p = me().play, [g, k] = how.includes(' ') ? how.split(' ') : [any(['td', 'fg', 'to']), any([0, 1])], end = { g, how: HOWS[k][g], digit: Math.floor(Math.random() * 10) };
    if (how === 'hit' && p?.g) { end.g = p.g; end.how = HOWS[p.how ?? k][p.g]; if (p.number && p.number !== 'any') end.digit = end.digit - end.digit % 2 + (p.number === 'odd' ? 1 : 0); }
    if (how === 'miss' && p?.g && end.g === p.g) { end.g = any(['td', 'fg', 'to'].filter(x => x !== p.g)); end.how = HOWS[k][end.g]; }
    return end;
  }

  const bar = document.createElement('div'); bar.className = 'test'; document.body.prepend(bar);
  const pick = (name, first, list, on) => `<select data-test="${name}" aria-label="${first}">${on ? '' : `<option value="">${first}</option>`}${list.map(([v, w]) => `<option value="${v}" ${String(on) === String(v) ? 'selected' : ''}>${w}</option>`).join('')}</select>`;
  const tap = (name, words) => `<button data-test="${name}">${words}</button>`;
  function show() {
    const { phase, quarter } = state();
    bar.innerHTML = `${phase === 'live' ? '' : '<b>TEST</b>'}${phase === 'pick' ? tap('start', 'Start the drive') + pick('quarter', 'Quarter', [[1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [5, 'OT']], quarter)
      : phase === 'live' ? `<b>End it:</b>${tap('hit', 'I hit')}${tap('miss', 'I miss')}${pick('end', 'Other', [['any', 'Random'], ...[['td', 'Touchdown'], ['fg', 'Field Goal'], ['to', 'Turn Over']].flatMap(([g, w]) => HOWS.map((h, k) => [`${g} ${k}`, `${w}, ${h[g].toLowerCase()}`]))])}` : ''}${tap('over', 'Start over')}`;
  }
  const does = {
    async start() { document.querySelector('[data-do=next]')?.click(); await boss('kickoff'); },
    async end(how) { await boss('end', ending(how)); others(); }, hit() { return does.end('hit'); }, miss() { return does.end('miss'); },
    quarter(n) { return boss('quarter', { quarter: Number(n) }); }, over() { location.reload(); },
  };
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) does[b.dataset.test](); });
  bar.addEventListener('change', e => { if (e.target.value) does[e.target.dataset.test](e.target.value); });
  show(); others();
  return { send, seat: you };
}
