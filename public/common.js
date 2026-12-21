// Shared shell for every Playora game page: header, theme, sign in, modes, How to play,
// invite codes for online play, results and ratings. Each game calls G.setup({...}).
const G = (() => {
  const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const TERMS = '2026-12-21', LEVEL_ELO = [0, 500, 1000, 1500];
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} } };

  // ---- theme, shared with the chess page
  const look = () => { let t = store.get('gchess-look', null); if (!t) { const c = store.get('couch-chess', null); t = c && c.S && c.S.look } document.documentElement.dataset.look = ['white', 'waves'].includes(t) ? t : 'black' };
  look();

  // ---- ranks: Regular, Platinum, Champion, Grandmaster, and Mythic for 9999
  const rank = (elo, bot) => elo >= 9999 ? ['M', 'mythic', 'Mythical'] : bot || elo >= 2400 ? ['GM', 'gm', 'Grandmaster'] : elo >= 1300 ? ['CHAMPION', 'champion', 'Champion'] : elo >= 600 ? ['PLATINUM', 'platinum', 'Platinum'] : ['REGULAR', 'regular', 'Regular'];
  const tag = (elo, bot) => { const [t, c, n] = rank(elo, bot); return `<span class="rk rk-${c}" title="${n}"><img src="/rank-${c}.webp" alt="">${t}</span>` };
  const css = document.createElement('style');
  css.textContent = `.rk{display:inline-flex;align-items:center;gap:4px;font:800 11px/1 "Nunito Sans",system-ui;letter-spacing:.06em;padding:3px 8px 3px 3px;border-radius:8px;vertical-align:-6px;margin:0 6px;color:#fff;background:#0007;border:1px solid #fff3}.rk img{width:22px;height:22px;object-fit:contain}
  .rk-regular{color:#d9dde3}.rk-platinum{color:#9fd0ff;border-color:#5aa8ff88}.rk-champion{color:#d9b3ff;border-color:#a855f788}.rk-gm{color:#ffb08a;border-color:#ef444488}
  .rk-mythic{color:#3a2600;font-size:13px;background:linear-gradient(110deg,#a8730f 0%,#f6d365 30%,#fff6c8 45%,#f6d365 60%,#a8730f 100%);background-size:250% 100%;animation:shine 2.4s linear infinite;box-shadow:0 0 10px #f6c64a99;border-color:#ffe28a}
  @keyframes shine{from{background-position:120% 0}to{background-position:-120% 0}}`;
  document.head.append(css);

  // ---- server calls
  async function api(m, p, b) {
    const r = await fetch('/api/' + p, { method: m, headers: b ? { 'content-type': 'application/json' } : {}, body: b && JSON.stringify(b) });
    if (!/json/.test(r.headers.get('content-type') || '')) throw new Error('The server is not available here.');
    const d = await r.json(); if (!r.ok) throw new Error(d.error); return d;
  }
  const stretch = async (n, p) => { const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(p.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']), b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('couch-chess:' + n.normalize('NFKC').trim().toLowerCase()), iterations: 6e5 }, k, 256); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') };
  let user = null; const authCbs = [];
  const gname = () => store.get('gchess-name', ''), myName = () => user ? user.name : gname();
  const onAuth = f => { authCbs.push(f); f(user) };
  const setUser = u => { user = u; const b = $('acc'); if (b) { b.textContent = u ? u.name : gname() ? gname() + ' (guest)' : 'Sign in'; b.hidden = false } authCbs.forEach(f => f(u)) };

  // ---- header and sign-in dialog, injected into every page
  function chrome(title) {
    if (!document.querySelector('link[rel=manifest]')) document.head.insertAdjacentHTML('beforeend', '<link rel="manifest" href="/manifest.webmanifest">');
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    document.body.insertAdjacentHTML('afterbegin', `<header class="top"><a class="home" href="/"><img src="/logo.jpg" alt=""><b>Playora${title ? `<small>${esc(title)}</small>` : ''}</b></a><a href="/rules" class="rl">Rules</a><button id="acc" hidden>Sign in</button></header>`);
    document.body.insertAdjacentHTML('beforeend', `<dialog id="who" aria-labelledby="wt"><form id="wf"><h2 id="wt">Sign in</h2>
      <p style="margin:0">An account is optional. It keeps your ratings and progress on every device.</p>
      <div class="tabs" role="tablist" style="grid-template-columns:repeat(3,1fr)"><button type="button" role="tab" id="t0" aria-selected="false">Guest</button><button type="button" role="tab" id="t2" aria-selected="true">Sign in</button><button type="button" role="tab" id="t1" aria-selected="false">Register</button></div>
      <div id="gst" hidden style="display:grid;gap:10px"><label>Your name (optional)<input id="gn" maxlength="20" autocomplete="nickname" placeholder="Shown to friends online"></label><button type="button" class="go" id="gs">Play as guest</button></div><div id="acf" style="display:grid;gap:12px">
      <label>Username<input id="un" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="20" required></label>
      <label>Password<input id="pw" type="password" autocomplete="current-password" minlength="8" maxlength="200" required></label>
      <label class="ck nw" hidden><input type="checkbox" id="ok"><span>I have read and accept the <a href="/legal" target="_blank">privacy policy and terms of use</a>.</span></label>
      <p class="nw" hidden style="margin:0;font-size:14px">No email is kept, so a lost password cannot be reset. Write it down.</p>
      <p class="err" id="we" role="alert"></p><button class="go" id="wb">Sign in</button></div><button type="button" id="wx">Not now</button></form></dialog>
      <dialog id="prof"><div><h2 id="pn"></h2><p id="pr" style="margin:0"></p><a href="/chess" style="font-weight:700">Change password or delete account</a><div class="row"><button id="out">Sign out</button><button class="go" id="px">Close</button></div></div></dialog>
      <footer><a href="/">Home</a><a href="/rules">Rules</a><a href="/legal">Privacy and terms</a></footer>`);
    document.head.insertAdjacentHTML('beforeend', '<style>.rl{font-weight:700;padding:0 8px;text-decoration:none}</style>');
    let tab = 2; const tabs = n => { tab = n; [0, 1, 2].forEach(k => $('t' + k).setAttribute('aria-selected', n === k)); $('gst').hidden = n !== 0; $('acf').hidden = n === 0; $('gn').value = gname(); $('wt').textContent = n === 1 ? 'Register' : n === 0 ? 'Play as a guest' : 'Sign in'; $('wb').textContent = n === 1 ? 'Create account' : 'Sign in'; $('pw').autocomplete = n === 1 ? 'new-password' : 'current-password'; document.querySelectorAll('.nw').forEach(e => e.hidden = n !== 1); $('we').textContent = '' };
    $('t1').onclick = () => tabs(1); $('t2').onclick = () => tabs(2); $('t0').onclick = () => tabs(0);
    $('gs').onclick = () => { store.set('gchess-name', $('gn').value.trim().replace(/[^\p{L}\p{N}_ .-]/gu, '').slice(0, 20)); $('who').close(); setUser(user) }; $('wx').onclick = () => $('who').close();
    $('wf').onsubmit = async e => {
      e.preventDefault(); if (tab === 1 && !$('ok').checked) { $('we').textContent = 'Please accept the privacy policy and terms first.'; return }
      const b = $('wb'), t = b.textContent; b.disabled = true; b.textContent = 'One moment'; $('we').textContent = '';
      try { const n = $('un').value, d = await api('POST', tab === 1 ? 'signup' : 'login', { name: n, key: await stretch(n, $('pw').value), terms: TERMS }); $('wf').reset(); $('who').close(); setUser(d.user) } catch (x) { $('we').textContent = x instanceof TypeError ? 'No connection. Try again.' : x.message }
      b.disabled = false; b.textContent = t;
    };
    $('acc').onclick = async () => {
      if (!user) { tabs(gname() ? 0 : 2); return $('who').showModal() }
      $('pn').textContent = user.name; $('pr').textContent = 'Loading ratings…'; $('prof').showModal();
      try { const r = await api('GET', 'ratings'), names = { chess: 'Chess', checkers: 'Checkers', connect4: 'Connect Four', reversi: 'Reversi', ludo: 'Ludo', ttt: 'Tic-tac-toe', rps: 'Rock paper scissors', memory: 'Memory' };
        $('pr').innerHTML = Object.entries(r).map(([g, x]) => `<span style="display:flex;align-items:center;gap:4px;margin:4px 0">${esc(names[g] || g)}: ${x.elo}${tag(x.elo)}</span>`).join('') } catch (x) { $('pr').textContent = '' }
    };
    $('px').onclick = () => $('prof').close();
    $('out').onclick = async () => { try { await api('POST', 'logout', {}) } catch (x) {} $('prof').close(); setUser(null) };
    api('GET', 'me').then(d => setUser(d.user)).catch(() => {});
  }

  // ---- saved progress: on this device, and in the account when signed in
  const progress = {
    async get(k, d) { if (user) try { const r = await api('GET', 'kv/' + k); if (r.v !== null) return r.v } catch (e) {} return store.get('gchess-' + k, d) },
    set(k, v) { store.set('gchess-' + k, v); if (user) api('PUT', 'kv/' + k, { v }).catch(() => {}) },
  };

  // ---- a game page
  let sync = () => {}, C, mode, level = 2, me = 0, count = 2, net = null, nt = 0, nbusy = false, moves = [], ended = false, howI = 0;
  function setup(cfg) {
    C = cfg; chrome(cfg.name);
    mode = (cfg.modes || ['bot'])[0];
    const M = { bot: 'Computer', local: 'Same device', online: 'Online friend', solo: 'Solo' };
    const host = $('setup');
    host.innerHTML = `<h2>${esc(cfg.name)}</h2>
      ${cfg.modes.length > 1 ? `<div class="modes" role="group" aria-label="Mode">${cfg.modes.map(m => `<button data-m="${m}">${M[m]}</button>`).join('')}</div>` : ''}
      <label id="lvw">Level<select id="lv">${['Easy', 'Medium', 'Hard'].map((n, i) => `<option value="${i + 1}" ${i === 1 ? 'selected' : ''}>${n} (${LEVEL_ELO[i + 1]})</option>`).join('')}</select></label>
      ${cfg.counts ? `<label id="cnw">Players<select id="cn">${cfg.counts.map(n => `<option>${n}</option>`).join('')}</select></label>` : ''}
      ${cfg.sides ? `<label id="sdw">You play<select id="sd"><option value="0">${esc(cfg.sides[0])} (goes first)</option><option value="1">${esc(cfg.sides[1])}</option><option value="r">Random</option></select></label>` : ''}
      <div id="onw" class="row" hidden><input id="jc" placeholder="Friend's code" maxlength="6" autocomplete="off" spellcheck="false" aria-label="Invite code" style="text-transform:uppercase;letter-spacing:.15em"><button id="jb">Join</button></div>
      <p class="err" id="oe" role="alert"></p>
      <div class="row"><button class="go" id="st">Start</button><button id="hw">How to play</button></div>`;
    sync = () => { document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode)); const s = (id, on) => $(id) && ($(id).hidden = !on); s('lvw', mode === 'bot'); s('sdw', mode === 'bot' || mode === 'online'); s('cnw', mode !== 'online' && mode !== 'solo'); s('onw', mode === 'online'); $('st').textContent = mode === 'online' ? 'Create invite code' : 'Start'; };
    document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; sync() }); sync();
    $('st').onclick = () => { $('oe').textContent = ''; if (mode === 'online') return create(); begin({}) };
    $('jb').onclick = () => join($('jc').value.trim());
    $('jc').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('jb').click() } };
    $('hw').onclick = () => how(0);
    // How to play: slides
    document.body.insertAdjacentHTML('beforeend', `<dialog id="hd" aria-label="How to play"><div class="how"><h2 id="ht"></h2><div id="hs"></div><p id="hp"></p><div class="dots" id="hdots"></div><div class="row"><button id="hb">Back</button><button class="go" id="hn">Next</button></div><a href="/rules#${cfg.id}" style="font-weight:700">Full rules in the rulebook</a></div></dialog>
      <div class="over" id="pop" hidden><div id="popc"></div></div>`);
    $('hb').onclick = () => how(howI - 1); $('hn').onclick = () => howI >= cfg.how.length - 1 ? $('hd').close() : how(howI + 1);
    // Start straight away or open the guide when asked from the home page
    const q = new URLSearchParams(location.search);
    if (q.get('join')) { history.replaceState(null, '', location.pathname); mode = 'online'; sync(); join(q.get('join')) }
    else if (location.hash === '#how') { history.replaceState(null, '', location.pathname); how(0) }
    else if (q.get('play')) { history.replaceState(null, '', location.pathname); begin({}) }
    onAuth(() => C.rated && bars());
  }
  function how(i) {
    howI = Math.max(0, Math.min(C.how.length - 1, i)); const s = C.how[howI];
    $('ht').textContent = s.t; $('hs').innerHTML = s.svg || ''; $('hp').textContent = s.p;
    $('hdots').innerHTML = C.how.map((x, j) => `<i class="${j === howI ? 'on' : ''}"></i>`).join('');
    $('hb').disabled = !howI; $('hn').textContent = howI >= C.how.length - 1 ? 'Got it' : 'Next';
    if (!$('hd').open) $('hd').showModal();
  }
  function begin(o) {
    clearTimeout(nt); ended = false; moves = []; $('pop').hidden = true;
    if (!net) { level = +($('lv')?.value || 2); count = +($('cn')?.value || 2); const s = $('sd')?.value; me = s === 'r' ? Math.random() < .5 ? 0 : 1 : +(s || 0) }
    C.start({ mode, level, me, count, moves: o.moves || [] });
    moves = (o.moves || []).slice(); bars();
    if (net) poll();
  }
  // ---- online with an invite code
  async function create() {
    const s = $('sd')?.value; me = s === 'r' ? Math.random() < .5 ? 0 : 1 : +(s || 0);
    try { const d = await api('POST', 'room', { game: C.id, color: me ? 'b' : 'w', name: myName() }); net = { code: d.code, tok: d.tok, wait: true }; begin({}); showCode() } catch (e) { $('oe').textContent = e instanceof TypeError ? 'No connection. Try again.' : e.message }
  }
  async function join(code) {
    try { const d = await api('POST', 'join', { code, name: myName() }); if (d.game !== C.id) { location.href = (d.game === 'chess' ? '/chess' : '/games/' + d.game) + '?join=' + d.code; return }
      net = { code: d.code, tok: d.tok, wait: false }; me = d.color === 'b' ? 1 : 0; mode = 'online'; sync(); begin({ moves: d.moves }); say(`You joined game ${d.code}. You are ${C.sides ? C.sides[me] : 'player ' + (me + 1)}.`) } catch (e) { $('oe').textContent = e instanceof TypeError ? 'No connection. Try again.' : e.message; say(e.message) }
  }
  function showCode() {
    const link = location.origin + location.pathname + '?join=' + net.code;
    pop(`<h2>Invite a friend</h2><p>Send this code or the link. The game starts when your friend joins.</p><p class="code">${net.code}</p><div class="row"><button class="go" id="cc">Copy link</button><button id="cx">Cancel</button></div>`);
    $('cc').onclick = async () => { try { await navigator.clipboard.writeText(link); $('cc').textContent = 'Link copied' } catch (e) { $('cc').textContent = link } };
    $('cx').onclick = () => { net = null; clearTimeout(nt); $('pop').hidden = true; mode = 'bot'; begin({}) };
  }
  function poll() {
    clearTimeout(nt); if (!net || ended) return;
    nt = setTimeout(async () => {
      if (!document.hidden && !nbusy) { nbusy = true; try {
        const d = await api('GET', 'room/' + net.code + '?t=' + net.tok), was = net.wait; net.wait = !(d.w && d.b); net.names = [d.wn, d.bn];
        if (was && !net.wait) { $('pop').hidden = true; say('Your friend joined. Good luck!') }
        if (C.id === 'rps') { const full = d.moves.filter(m => !m.endsWith(':?')); if (full.length > moves.length || full.join() !== moves.slice(0, full.length).join()) { moves = full; C.remote() } } else
        for (let i = moves.length; i < d.moves.length && !ended; i++) { if (d.moves[i].endsWith(':?')) break; moves.push(d.moves[i]); C.remote(d.moves[i], i) }
        if (net.pend && d.moves.length === net.pend.n) send2(net.pend.n, net.pend.u);
        if (d.result && !ended) { const [r, w] = d.result.split('|'); finish(r === '1/2-1/2' ? null : r === '1-0' ? 0 : 1, w === 'Resigned' ? ((r === '1-0') === (me === 0) ? 'Your friend resigned' : 'You resigned') : w, true) }
        bars();
      } catch (e) {} nbusy = false }
      poll();
    }, net.wait || !C.mine() ? 1300 : 4000);
  }
  function send2(n, u) { api('POST', 'move', { code: net.code, tok: net.tok, n, u }).then(() => { if (net) net.pend = null }).catch(e => { if (!net) return; if (e instanceof TypeError) net.pend = { n, u }; else say(e.message) }) }
  // a move made on this device; online it goes to the friend
  function send(u) { moves.push(u); if (net) send2(moves.length - 1, u); bars() }

  // ---- end of a game: popup, rating against the computer, tell the friend's page
  function finish(winner, reason, fromServer) {
    if (ended) return; ended = true; clearTimeout(nt);
    let line = '';
    if (mode === 'bot' && C.rated) {
      const r = winner === null ? 'd' : winner === me ? 'w' : 'l', k = 'gchess-elo-' + C.id, cur = store.get(k, 1000), x = 1 / (1 + 10 ** ((LEVEL_ELO[level] - cur) / 400)), nx = Math.max(100, Math.round(cur + 32 * ({ w: 1, d: .5, l: 0 }[r] - x)));
      store.set(k, nx); line = `<p style="font-weight:700">Rating ${nx}${tag(nx)} <span style="color:var(--sun)">${nx - cur >= 0 ? '+' : ''}${nx - cur}</span></p>`;
      if (user) api('POST', 'result', { game: C.id, r, level }).then(d => { store.set(k, d.rating.elo); bars() }).catch(() => {});
    }
    if (net && !fromServer) api('POST', 'end', { code: net.code, tok: net.tok, result: (winner === null ? '1/2-1/2' : winner === 0 ? '1-0' : '0-1') + '|' + String(reason || '').replace(/[^\w .,'!-]/g, '').slice(0, 60) }).catch(() => {});
    const title = mode === 'solo' || C.allSolo ? (typeof C.soloTitle === 'function' ? C.soloTitle(winner) : C.soloTitle || 'Well done') : winner === null ? 'Draw' : mode === 'local' ? (C.names ? C.names(winner) : (C.sides ? C.sides[winner] : 'Player ' + (winner + 1))) + ' wins' : winner === me ? 'You win' : 'You lose';
    say(title + (reason ? '. ' + reason : '') + '.');
    setTimeout(() => { pop(`<h2>${esc(title)}</h2><p>${esc(reason || '')}</p>${line}<div class="row"><button class="go" id="again">Play again</button><button id="look">See the board</button></div>`);
      $('again').onclick = () => { $('pop').hidden = true; if (net) { net = null; mode = 'online' } $('st').click() }; $('look').onclick = () => { $('pop').hidden = true } }, 500);
    bars();
  }
  function resign() { if (ended || !moves.length && mode !== 'online') return; finish(mode === 'local' ? (C.turn() ? 0 : 1) : me ? 0 : 1, 'Resigned'); if (net) api('POST', 'resign', { code: net.code, tok: net.tok }).catch(() => {}) }
  function pop(h) { $('popc').innerHTML = h; $('pop').hidden = false }
  function say(t) { const m = $('msg'); if (m) m.textContent = t }
  // name bars above and below the board
  function bars() {
    const els = document.querySelectorAll('[data-bar]'); if (!els.length || !C) return;
    els.forEach(e => {
      const p = +e.dataset.bar, mine = mode === 'local' ? false : p === me, bot = mode === 'bot' && !mine, elo = store.get('gchess-elo-' + C.id, 1000);
      const nm = mode === 'local' ? (C.sides ? C.sides[p] : 'Player ' + (p + 1)) : mine ? (myName() || 'You') : bot ? `Computer, ${['', 'easy', 'medium', 'hard'][level]}` : net && net.wait ? 'Friend, not joined yet' : (net && net.names && net.names[p]) || 'Friend';
      e.querySelector('span').innerHTML = esc(nm) + (C.rated && bot ? ` · ${LEVEL_ELO[level]}${tag(LEVEL_ELO[level], true)}` : C.rated && mine && mode === 'bot' ? ` · ${elo}${tag(elo)}` : '');
      e.classList.toggle('on', !ended && C.turn && C.turn() === p);
    });
  }
  return { setup, send, finish, resign, say, bars, api, store, progress, onAuth, tag, rank, esc, chrome,
    get mode() { return mode }, get me() { return me }, get level() { return level }, get count() { return count }, get net() { return net }, get ended() { return ended }, get moves() { return moves }, get user() { return user }, myName,
    mine() { return C && C.mine() } };
})();
