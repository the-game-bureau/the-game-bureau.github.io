/* One request in, one answer out. The host (Supabase, or test/local.mjs) hands in a store with:
   get(code) -> { version, state } or null, add(code, state) -> false if the code is taken, save(code, version, state) -> false if somebody
   saved first, recent() -> rooms made in the last hour, seen(code, pid) and awayFrom(code) for who is connected, and changed(code, version). */
import { act, below, join, newRoom, Nope, view } from './game.js';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so no words, and nothing that looks like a number
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const hash = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
const newKey = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const answer = (status, body) => ({ status, body });

// A phone proves who it is with the key it got when it joined. Only the key's hash is stored.
async function who(room, body) {
  const h = typeof body.key === 'string' ? await hash(body.key) : '';
  return Object.entries(room.keys).find(([, v]) => v === h)?.[0] ?? null;
}

export async function handle(body, store) {
  try {
    if (!body || typeof body !== 'object') return answer(400, { error: 'Try again.' });
    if (body.do === 'ping') { await store.recent(); return answer(200, { ok: true }); }

    if (body.do === 'create') {
      if (await store.recent() >= 200) throw new Nope('Too many new rooms right now. Try again in an hour.');
      const id = newKey().slice(0, 10), key = newKey();
      for (let tries = 0; tries < 8; tries++) {
        const code = Array.from({ length: 4 }, () => LETTERS[below(LETTERS.length)]).join('');
        const room = newRoom(code, body.drives);
        join(room, id, body.name);
        room.keys = { [id]: await hash(key) };
        if (await store.add(code, room)) return answer(200, { key, version: 1, view: view(room, id) });
      }
      throw new Nope('No room free. Try again.');
    }

    const code = String(body.code ?? '').toUpperCase().replace(/[^A-Z]/g, '');
    // Two phones can act at the same moment. Whoever saves second starts over from the newest room, so no card is ever dealt twice.
    for (let tries = 0; tries < 12; tries++) {
      const row = code.length === 4 ? await store.get(code) : null;
      if (!row) return answer(404, { error: "There's no room with that code.", gone: true });
      const room = row.state;

      // The names already in the room, so the page never suggests one of them.
      if (body.do === 'names') return answer(200, { names: room.players.filter(p => !p.left).map(p => p.name) });

      if (body.do === 'join') {
        const id = newKey().slice(0, 10), key = newKey();
        join(room, id, body.name);
        room.keys[id] = await hash(key);
        if (!await store.save(code, row.version, room)) continue;
        await store.changed(code, row.version + 1);
        return answer(200, { key, version: row.version + 1, view: view(room, id) });
      }

      const pid = await who(room, body);
      if (!pid || room.players.find(p => p.id === pid)?.left) return answer(403, { error: "You're not in this room.", gone: true });
      if (body.do === 'look') {
        await store.seen(code, pid);
        const away = await store.awayFrom(code);
        return answer(200, body.version === row.version ? { version: row.version, away } : { version: row.version, away, view: view(room, pid) });
      }
      const away = ['takeOver', 'draw'].includes(body.do) ? await store.awayFrom(code) : [];
      act(room, pid, body.do, { ...body, away });
      if (!await store.save(code, row.version, room)) continue;
      await store.changed(code, row.version + 1);
      return answer(200, { version: row.version + 1, view: room.players.find(p => p.id === pid).left ? null : view(room, pid) });
    }
    throw new Nope('Everybody tapped at once. Try again.');
  } catch (e) {
    if (e instanceof Nope) return answer(400, { error: e.message });
    throw e;
  }
}
