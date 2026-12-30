// The Supabase side of the game: an Edge Function named "room". The rules are in game.js and the requests in api.js.
import { handle } from './api.js';

const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const DAY = 86400000, AWAY = 180000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

async function db(method: string, path: string, body?: unknown, prefer = 'return=representation') {
  const res = await fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json', prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (res.status === 409) return null;
  if (!res.ok) throw new Error(`${method} ${path.split('?')[0]}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : [];
}

const store = {
  async get(code: string) { const [row] = await db('GET', `rooms?code=eq.${code}&select=version,state`); return row ?? null; },
  async add(code: string, state: unknown) {
    // Rooms that nobody has used for 3 days are cleared out whenever a new one is made.
    await db('DELETE', `rooms?used_at=lt.${ago(3 * DAY)}`, undefined, 'return=minimal');
    return await db('POST', 'rooms', { code, state }, 'return=minimal') !== null;
  },
  // Saves only if nobody else has saved since this room was read.
  async save(code: string, version: number, state: unknown) {
    const rows = await db('PATCH', `rooms?code=eq.${code}&version=eq.${version}&select=version`, { state, version: version + 1, used_at: ago(0) });
    return rows.length === 1;
  },
  async recent() { return (await db('GET', `rooms?made_at=gt.${ago(3600000)}&select=code&limit=200`)).length; },
  async seen(code: string, player: string) { await db('POST', 'seen?on_conflict=code,player', { code, player, at: ago(0) }, 'resolution=merge-duplicates,return=minimal'); },
  async awayFrom(code: string) { return (await db('GET', `seen?code=eq.${code}&at=lt.${ago(AWAY)}&select=player`)).map((r: { player: string }) => r.player); },
  // Tells every phone in the room to look again. No cards are in the message, and phones also check on their own if it gets lost.
  async changed(code: string, version: number) {
    try {
      const res = await fetch(`${URL_}/realtime/v1/api/broadcast`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ topic: `room-${code}`, event: 'changed', payload: { version } }] }) });
      if (!res.ok) console.error('broadcast', res.status, await res.text());
    } catch (e) { console.error('broadcast', e); }
  },
};

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, apikey, authorization, x-client-info', 'content-type': 'application/json', 'cache-control': 'no-store' };
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== 'POST') return new Response('{"error":"POST only"}', { status: 405, headers: HEADERS });
  try {
    const text = await req.text();
    let body = null;
    try { if (text.length < 2000) body = JSON.parse(text); } catch { /* handled as a bad request */ }
    const out = await handle(body, store);
    return new Response(JSON.stringify(out.body), { status: out.status, headers: HEADERS });
  } catch (e) {
    console.error(e);
    return new Response('{"error":"Something went wrong. Try again."}', { status: 500, headers: HEADERS });
  }
});
