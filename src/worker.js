// Accounts API for Gchess.dev. The browser stretches the password (PBKDF2, 600,000 rounds)
// before sending it, so the real password never reaches this server. The result is salted and hashed again here.
import Engine from './engine.js';
const CHESS = Engine(), CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BOT_ELO = [0, 400, 800, 1200, 1600, 2000], LEVEL_ELO = [0, 500, 1000, 1500];
// Games that can be played online with an invite code. 'free' games do not take strict turns.
const GAMES = { chess: 1, checkers: 1, connect4: 1, reversi: 1, ludo: 'free', ttt: 1, rps: 'rps' };
const TERMS = '2026-12-21', DAY = 864e5, SESSION = 30 * DAY;
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, lname TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL, terms TEXT NOT NULL, terms_at INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, game TEXT)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessions_uid ON sessions (uid)`,
  `CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, moves TEXT NOT NULL DEFAULT '', w TEXT, b TEXT, result TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ratings (uid INTEGER NOT NULL, game TEXT NOT NULL, elo INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (uid, game))`,
  `CREATE TABLE IF NOT EXISTS kv (uid INTEGER NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (uid, k))`,
  `CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)`,
];
let ready;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const rand = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0 };
class Fail extends Error { constructor(code, msg) { super(msg); this.code = code } }
const json = (o, code = 200, h = {}) => new Response(JSON.stringify(o), { status: code, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const cookie = (t, age) => ({ 'set-cookie': `sid=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}` });
const isKey = k => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);
const clean = n => { n = String(n ?? '').normalize('NFKC').trim(); if (!/^[\p{L}\p{N}_]{3,20}$/u.test(n)) throw new Fail(400, 'Usernames are 3 to 20 letters, numbers or underscores.'); return n };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      // set up the database once per start; each step on its own so one old table cannot block the rest
      ready ??= (async () => {
        for (const s of SCHEMA) await env.DB.prepare(s).run();
        for (const s of ['ALTER TABLE users ADD COLUMN elo INTEGER NOT NULL DEFAULT 800', "ALTER TABLE rooms ADD COLUMN game TEXT NOT NULL DEFAULT 'chess'", 'ALTER TABLE rooms ADD COLUMN wn TEXT', 'ALTER TABLE rooms ADD COLUMN bn TEXT'])
          await env.DB.prepare(s).run().catch(e => { if (!/duplicate column/i.test(String(e))) console.error('setup', s, e) });
      })().catch(e => { ready = null; throw e });
      await ready;
      return await api(req, env.DB, url);
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.code);
      console.error(e); return json({ error: 'Something went wrong. Try again in a moment.', detail: String(e && e.message || e).slice(0, 300) }, 500);
    }
  },
};

async function api(req, db, url) {
  const q = (s, ...a) => db.prepare(s).bind(...a), now = Date.now(), route = `${req.method} ${url.pathname.slice(5)}`;
  let body = {};
  if (req.method !== 'GET') {
    if (req.headers.get('origin') !== url.origin) throw new Fail(403, 'Request refused.');
    const t = await req.text(); if (t.length > 20000) throw new Fail(413, 'Too much data.');
    try { body = t ? JSON.parse(t) : {} } catch { throw new Fail(400, 'Bad request.') }
    if (!body || typeof body !== 'object') throw new Fail(400, 'Bad request.');
  }
  const ip = await sha('ip:' + (req.headers.get('cf-connecting-ip') || 'local'));
  // Count an attempt; refuse once over the limit. Old rows are cleared each time.
  const limit = async (k, max, ms) => {
    const r = await q(`INSERT INTO hits (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n`, k, now + ms, now).first();
    if (r.n > max) throw new Fail(429, 'Too many tries. Wait a little and try again.');
  };
  const start = async uid => {
    const t = rand();
    await db.batch([q('DELETE FROM sessions WHERE expires < ?', now), q('DELETE FROM hits WHERE until < ?', now), q('INSERT INTO sessions VALUES (?, ?, ?)', await sha(t), uid, now + SESSION)]);
    return cookie(t, SESSION / 1e3);
  };
  const view = u => ({ user: { name: u.name, created: u.created, wins: u.wins, losses: u.losses, draws: u.draws, elo: u.elo ?? 800 }, game: u.game ? JSON.parse(u.game) : null });

  if (route === 'POST signup') {
    const name = clean(body.name);
    if (body.terms !== TERMS) throw new Fail(400, 'Please accept the privacy policy and terms first.');
    if (!isKey(body.key)) throw new Fail(400, 'Bad request.');
    await limit('new:' + ip, 10, 36e5);
    const salt = rand();
    const u = await q('INSERT INTO users (name, lname, salt, hash, created, terms, terms_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(lname) DO NOTHING RETURNING *', name, name.toLowerCase(), salt, await sha(salt + body.key), now, TERMS, now).first();
    if (!u) throw new Fail(409, 'That username is taken.');
    return json(view(u), 200, await start(u.id));
  }
  if (route === 'POST login') {
    const l = clean(body.name).toLowerCase(); if (!isKey(body.key)) throw new Fail(400, 'Bad request.');
    await limit('in:' + ip, 60, 9e5); await limit(`in:${ip}:${l}`, 10, 9e5); await limit('in:' + l, 100, 9e5);
    const u = await q('SELECT * FROM users WHERE lname = ?', l).first(), h = await sha((u ? u.salt : 'none') + body.key);
    if (!u || !same(h, u.hash)) throw new Fail(401, 'Wrong username or password.');
    return json(view(u), 200, await start(u.id));
  }

  // Games with a friend, joined by an invite code. No account needed: each seat has a secret token.
  const room = async c => { c = String(c ?? '').trim().toUpperCase(); if (!/^[A-Z2-9]{6}$/.test(c)) throw new Fail(400, 'Codes are 6 letters and numbers.'); const r = await q('SELECT * FROM rooms WHERE code = ?', c).first(); if (!r) throw new Fail(404, 'No game with that code.'); return r };
  const list = r => r.moves ? r.moves.split(' ') : [];
  const nick = n => String(n ?? '').normalize('NFKC').replace(/[^\p{L}\p{N}_ .-]/gu, '').trim().slice(0, 20) || null;
  // Rock paper scissors: hide a choice until the other player has chosen too
  const hide = (r, ms, col) => r.game === 'rps' && ms.length % 2 && !ms[ms.length - 1].startsWith(col + ':') ? [...ms.slice(0, -1), ms[ms.length - 1][0] + ':?'] : ms;
  const seat = async (r, t) => { if (!isKey(t)) return null; const h = await sha(t); return r.w && same(h, r.w) ? 'w' : r.b && same(h, r.b) ? 'b' : null };
  if (route === 'POST room') {
    await limit('room:' + ip, 30, 36e5);
    const col = body.color === 'b' ? 'b' : 'w', tok = rand(), h = await sha(tok), game = GAMES[body.game] ? body.game : 'chess';
    await q('DELETE FROM rooms WHERE updated < ?', now - 7 * DAY).run();
    for (let i = 0; i < 6; i++) {
      const code = [...crypto.getRandomValues(new Uint8Array(6))].map(x => CODE[x % CODE.length]).join('');
      const r = await q(`INSERT INTO rooms (code, ${col}, ${col}n, created, updated, game) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO NOTHING RETURNING code`, code, h, nick(body.name), now, now, game).first();
      if (r) return json({ code, tok, color: col, game });
    }
    throw new Fail(500, 'Could not make a code. Try again.');
  }
  if (route === 'POST join') {
    await limit('join:' + ip, 60, 9e5);
    let r = await room(body.code), col = await seat(r, body.tok), tok = body.tok;
    if (!col) {
      col = !r.w ? 'w' : !r.b ? 'b' : null; if (!col) throw new Fail(409, 'That game already has two players.');
      tok = rand();
      const ok = await q(`UPDATE rooms SET ${col} = ?, ${col}n = ?, updated = ? WHERE code = ? AND ${col} IS NULL RETURNING code`, await sha(tok), nick(body.name), now, r.code).first();
      if (!ok) throw new Fail(409, 'That game already has two players.');
    }
    return json({ code: r.code, tok, color: col, moves: hide(r, list(r), col), game: r.game });
  }
  if (req.method === 'GET' && route.startsWith('GET room/')) {
    const r = await room(route.slice(9));
    return json({ moves: hide(r, list(r), await seat(r, url.searchParams.get('t'))), w: !!r.w, b: !!r.b, wn: r.wn, bn: r.bn, result: r.result, game: r.game });
  }
  if (route === 'POST move' || route === 'POST resign' || route === 'POST end') {
    const r = await room(body.code), col = await seat(r, body.tok);
    if (!col) throw new Fail(403, 'You are not a player in this game.');
    if (r.result) throw new Fail(409, 'This game is over.');
    const ms = list(r);
    if (route === 'POST end') {
      if (r.game === 'chess' || typeof body.result !== 'string' || !/^(1-0|0-1|1\/2-1\/2)\|[\w .,'!-]{0,60}$/.test(body.result)) throw new Fail(400, 'Bad request.');
      await q('UPDATE rooms SET result = ?, updated = ? WHERE code = ? AND result IS NULL', body.result, now, r.code).run(); return json({ ok: true });
    }
    if (route === 'POST resign') { await q('UPDATE rooms SET result = ?, updated = ? WHERE code = ?', (col === 'w' ? '0-1' : '1-0') + '|Resigned', now, r.code).run(); return json({ ok: true }) }
    if (r.game !== 'rps' && body.n !== ms.length) { if (ms[body.n] === body.u) return json({ ok: true }); throw new Fail(409, 'Out of sync.') }
    if (!r.w || !r.b) throw new Fail(409, 'Wait for your friend to join.');
    if (r.game !== 'chess') {
      // Other games: the server checks seats and turns; both players' pages check the rules
      const kind = GAMES[r.game], u = body.u;
      if (ms.length > 2000 || typeof u !== 'string' || !/^[\w.,:-]{1,40}$/.test(u)) throw new Fail(400, 'Bad move.');
      if (kind === 'rps') { if (!u.startsWith(col + ':') || (ms.length % 2 && ms[ms.length - 1].startsWith(col + ':'))) throw new Fail(409, 'Wait for your friend.') }
      else if (kind !== 'free' && col !== (ms.length % 2 ? 'b' : 'w')) throw new Fail(409, 'It is not your turn.');
      const ok = await q('UPDATE rooms SET moves = ?, updated = ? WHERE code = ? AND moves = ? RETURNING code', [...ms, u].join(' '), now, r.code, r.moves).first();
      if (!ok) throw new Fail(409, 'Out of sync.');
      return json({ ok: true });
    }
    if (col !== (ms.length % 2 ? 'b' : 'w')) throw new Fail(409, 'It is not your turn.');
    if (ms.length > 600 || typeof body.u !== 'string' || !/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(body.u)) throw new Fail(400, 'Bad move.');
    CHESS.load(ms); const m = CHESS.parse(body.u); if (!m) throw new Fail(400, 'That move is not allowed.');
    CHESS.make(m); const st = CHESS.status();
    const res = st === 'mate' ? (col === 'w' ? '1-0' : '0-1') + '|Checkmate' : st && st !== 'check' ? '1/2-1/2|' + { stalemate: 'Stalemate', material: 'Not enough pieces left', fifty: 'Fifty-move rule', repetition: 'Same position three times' }[st] : null;
    const ok = await q('UPDATE rooms SET moves = ?, result = ?, updated = ? WHERE code = ? AND moves = ? RETURNING code', [...ms, body.u].join(' '), res, now, r.code, r.moves).first();
    if (!ok) throw new Fail(409, 'Out of sync.');
    return json({ ok: true });
  }

  const sid = /(?:^|;\s*)sid=([0-9a-f]{64})/.exec(req.headers.get('cookie') || '')?.[1], tok = sid && await sha(sid);
  const me = tok && await q('SELECT u.* FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ? AND s.expires > ?', tok, now).first();
  if (route === 'GET me') return json(me ? view(me) : { user: null });
  if (route === 'POST logout') { if (tok) await q('DELETE FROM sessions WHERE token = ?', tok).run(); return json({ ok: true }, 200, cookie('', 0)) }
  if (!me) throw new Fail(401, 'Please sign in again.');

  if (route === 'PUT game') { await q('UPDATE users SET game = ? WHERE id = ?', JSON.stringify(body), me.id).run(); return json({ ok: true }) }
  if (route === 'GET ratings') {
    const rs = (await q('SELECT game, elo, wins, losses, draws FROM ratings WHERE uid = ?', me.id).all()).results;
    return json({ chess: { elo: me.elo ?? 800, wins: me.wins, losses: me.losses, draws: me.draws }, ...Object.fromEntries(rs.map(x => [x.game, x])) });
  }
  if (route === 'POST result' && body.game && body.game !== 'chess') {
    const c = { w: 'wins', l: 'losses', d: 'draws' }[body.r]; if (!c || !GAMES[body.game] && !['memory'].includes(body.game)) throw new Fail(400, 'Bad request.');
    const lv = Math.min(3, Math.max(1, body.level | 0)), cur = (await q('SELECT elo FROM ratings WHERE uid = ? AND game = ?', me.id, body.game).first())?.elo ?? 1000;
    const next = Math.max(100, Math.round(cur + 32 * ({ w: 1, d: .5, l: 0 }[body.r] - 1 / (1 + 10 ** ((LEVEL_ELO[lv] - cur) / 400)))));
    const x = await q(`INSERT INTO ratings (uid, game, elo, ${c}) VALUES (?, ?, ?, 1) ON CONFLICT(uid, game) DO UPDATE SET elo = excluded.elo, ${c} = ${c} + 1 RETURNING *`, me.id, body.game, next).first();
    return json({ rating: x });
  }
  const kv = /^(GET|PUT) kv\/([a-z0-9-]{1,30})$/.exec(route);
  if (kv) {
    if (kv[1] === 'GET') { const x = await q('SELECT v FROM kv WHERE uid = ? AND k = ?', me.id, kv[2]).first(); return json({ v: x ? JSON.parse(x.v) : null }) }
    const v = JSON.stringify(body.v ?? null); if (v.length > 10000) throw new Fail(413, 'Too much data.');
    await q('INSERT INTO kv VALUES (?, ?, ?) ON CONFLICT(uid, k) DO UPDATE SET v = excluded.v', me.id, kv[2], v).run(); return json({ ok: true });
  }
  if (route === 'POST result') {
    const c = { w: 'wins', l: 'losses', d: 'draws' }[body.r]; if (!c) throw new Fail(400, 'Bad request.');
    // Rating: standard Elo against the computer level's rating, K = 32
    const lv = Math.min(5, Math.max(1, body.level | 0)), mine = me.elo ?? 800, exp = 1 / (1 + 10 ** ((BOT_ELO[lv] - mine) / 400));
    const next = Math.max(100, Math.round(mine + 32 * ({ w: 1, d: .5, l: 0 }[body.r] - exp)));
    return json(view(await q(`UPDATE users SET ${c} = ${c} + 1, elo = ? WHERE id = ? RETURNING *`, next, me.id).first()));
  }
  if (route === 'POST password' || route === 'DELETE me') {
    await limit('pw:' + me.id, 10, 9e5);
    if (!isKey(body.key) || !same(await sha(me.salt + body.key), me.hash)) throw new Fail(403, 'That password is not right.');
    if (route === 'DELETE me') { await db.batch([q('DELETE FROM sessions WHERE uid = ?', me.id), q('DELETE FROM ratings WHERE uid = ?', me.id), q('DELETE FROM kv WHERE uid = ?', me.id), q('DELETE FROM users WHERE id = ?', me.id)]); return json({ ok: true }, 200, cookie('', 0)) }
    if (!isKey(body.next)) throw new Fail(400, 'Bad request.');
    const salt = rand();
    await db.batch([q('UPDATE users SET salt = ?, hash = ? WHERE id = ?', salt, await sha(salt + body.next), me.id), q('DELETE FROM sessions WHERE uid = ?', me.id)]);
    return json({ ok: true }, 200, await start(me.id));
  }
  throw new Fail(404, 'Not found.');
}
