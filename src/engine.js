function Engine() {
  // 0x88 board, a8 = 0, h1 = 119. 1 pawn 2 knight 3 bishop 4 rook 5 queen 6 king; black is negative.
  const b = new Int8Array(128), K = [0, 0];
  let side = 1, cast = 15, ep = -1, half = 0, lo = 0, hi = 0, st = [];
  const N = [-33, -31, -18, -14, 14, 18, 31, 33], D = [-17, -15, 15, 17], O = [-16, -1, 1, 16], A = D.concat(O);
  let seed = 987654321;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0 };
  const Z = new Int32Array(13 * 128 * 2).map(rnd), ZC = new Int32Array(32).map(rnd), ZE = new Int32Array(256).map(rnd), ZS = [rnd(), rnd()];
  const x = (p, s) => { const i = ((p + 6) * 128 + s) * 2; lo ^= Z[i]; hi ^= Z[i + 1] };
  const xc = () => { lo ^= ZC[cast * 2]; hi ^= ZC[cast * 2 + 1] };
  const xe = () => { if (ep >= 0) { lo ^= ZE[ep * 2]; hi ^= ZE[ep * 2 + 1] } };
  const CM = new Uint8Array(128).fill(15); CM[0] = 7; CM[7] = 11; CM[4] = 3; CM[112] = 13; CM[119] = 14; CM[116] = 12;

  function reset() {
    b.fill(0); lo = hi = 0; st = [];
    [4, 2, 3, 5, 6, 3, 2, 4].forEach((p, f) => { b[f] = -p; b[16 + f] = -1; b[96 + f] = 1; b[112 + f] = p });
    K[0] = 116; K[1] = 4; side = 1; cast = 15; ep = -1; half = 0;
    for (let s = 0; s < 128; s++) if (!(s & 136) && b[s]) x(b[s], s);
    xc();
  }
  function attacked(s, by) {
    let t = s + 16 * by; // a pawn of `by` stands one rank behind its target
    if (!((t - 1) & 136) && b[t - 1] === by) return true;
    if (!((t + 1) & 136) && b[t + 1] === by) return true;
    for (let i = 0; i < 8; i++) { t = s + N[i]; if (!(t & 136) && b[t] === 2 * by) return true }
    for (let i = 0; i < 8; i++) {
      const d = A[i]; t = s + d; let first = true;
      while (!(t & 136)) {
        const p = b[t] * by;
        if (b[t]) { if (p === 5 || p === (i < 4 ? 3 : 4) || (first && p === 6)) return true; break }
        first = false; t += d;
      }
    }
    return false;
  }
  const inCheck = () => attacked(K[side > 0 ? 0 : 1], -side);
  // move = from | to<<7 | promo<<14 | flag<<17 (1 en passant, 2 castle, 4 double step)
  function gen(caps) {
    const m = [];
    for (let s = 0; s < 120; s++) {
      if (s & 136) { s += 7; continue }
      const p = b[s] * side; if (p <= 0) continue;
      if (p === 1) {
        const d = -16 * side, last = side > 0 ? 0 : 7, add = (t, f) => {
          if (t >> 4 === last) for (const q of caps ? [5] : [5, 4, 3, 2]) m.push(s | t << 7 | q << 14);
          else m.push(s | t << 7 | f << 17);
        };
        let t = s + d;
        if (!b[t]) {
          if (!caps || t >> 4 === last) add(t, 0);
          if (!caps && s >> 4 === (side > 0 ? 6 : 1) && !b[t + d]) add(t + d, 4);
        }
        for (const e of [-1, 1]) { const u = t + e; if (u & 136) continue; if (b[u] * side < 0) add(u, 0); else if (u === ep) add(u, 1) }
      } else {
        const ds = p === 2 ? N : p === 3 ? D : p === 4 ? O : A, slide = p > 2 && p < 6;
        for (const d of ds) { let t = s + d; while (!(t & 136)) { if (b[t]) { if (b[t] * side < 0) m.push(s | t << 7); break } if (!caps) m.push(s | t << 7); if (!slide) break; t += d } }
        if (p === 6 && !caps) {
          const r = side > 0 ? cast & 3 : cast >> 2;
          if (r && !attacked(s, -side)) {
            if (r & 1 && !b[s + 1] && !b[s + 2] && !attacked(s + 1, -side)) m.push(s | (s + 2) << 7 | 2 << 17);
            if (r & 2 && !b[s - 1] && !b[s - 2] && !b[s - 3] && !attacked(s - 1, -side)) m.push(s | (s - 2) << 7 | 2 << 17);
          }
        }
      }
    }
    return m;
  }
  function make(m) {
    const f = m & 127, t = m >> 7 & 127, pr = m >> 14 & 7, fl = m >> 17, p = b[f];
    const cs = fl === 1 ? t + 16 * side : t, c = b[cs];
    st.push([m, c, cast, ep, half, lo, hi]);
    xc(); xe();
    if (c) { x(c, cs); b[cs] = 0 }
    x(p, f); b[f] = 0; const q = pr ? pr * side : p; b[t] = q; x(q, t);
    if (p === 6 * side) K[side > 0 ? 0 : 1] = t;
    if (fl === 2) { const a = t > f ? t + 1 : t - 2, z = t > f ? t - 1 : t + 1, r = b[a]; x(r, a); x(r, z); b[z] = r; b[a] = 0 }
    cast &= CM[f] & CM[t]; ep = -1;
    if (fl === 4) for (const e of [-1, 1]) if (!((t + e) & 136) && b[t + e] === -side) ep = t + 16 * side;
    half = c || Math.abs(p) === 1 ? 0 : half + 1;
    side = -side; lo ^= ZS[0]; hi ^= ZS[1]; xc(); xe();
    if (attacked(K[side > 0 ? 1 : 0], side)) { undo(); return false }
    return true;
  }
  function undo() {
    const [m, c, a, e, h, l, i] = st.pop(); side = -side; cast = a; ep = e; half = h; lo = l; hi = i;
    const f = m & 127, t = m >> 7 & 127, fl = m >> 17, p = m >> 14 & 7 ? side : b[t];
    b[f] = p; b[t] = 0;
    if (p === 6 * side) K[side > 0 ? 0 : 1] = f;
    if (fl === 1) b[t + 16 * side] = c; else b[t] = c;
    if (fl === 2) { const a = t > f ? t + 1 : t - 2, z = t > f ? t - 1 : t + 1; b[a] = b[z]; b[z] = 0 }
  }
  const legal = () => gen().filter(m => make(m) && (undo(), true));
  function reps(max) { let n = 1; for (let i = st.length - 2, j = 0; i >= 0 && j < half; i -= 2, j += 2) if (st[i][5] === lo && st[i][6] === hi && ++n >= max) return n; return n }
  function bare() {
    let minor = 0, cols = 0, kn = 0;
    for (let s = 0; s < 120; s++) { if (s & 136) continue; const p = Math.abs(b[s]); if (!p || p === 6) continue; if (p !== 2 && p !== 3) return false; minor++; if (p === 2) kn++; else cols |= 1 << ((s >> 4) + s & 1) }
    return minor < 2 || (!kn && cols < 3);
  }
  function status() {
    const c = inCheck();
    if (!legal().length) return c ? 'mate' : 'stalemate';
    if (bare()) return 'material'; if (half >= 100) return 'fifty'; if (reps(3) >= 3) return 'repetition';
    return c ? 'check' : '';
  }
  const nm = s => 'abcdefgh'[s & 7] + (8 - (s >> 4)), uci = m => nm(m & 127) + nm(m >> 7 & 127) + ['', '', 'n', 'b', 'r', 'q'][m >> 14 & 7];
  const parse = u => legal().find(m => uci(m) === u);
  function san(m) {
    const f = m & 127, t = m >> 7 & 127, p = Math.abs(b[f]), cap = b[t] || m >> 17 === 1; let s;
    if (m >> 17 === 2) s = t > f ? 'O-O' : 'O-O-O';
    else if (p === 1) s = (cap ? nm(f)[0] + 'x' : '') + nm(t) + (m >> 14 & 7 ? '=' + ' NBRQ'[(m >> 14 & 7) - 1] : '');
    else {
      const o = legal().filter(q => (q >> 7 & 127) === t && (q & 127) !== f && Math.abs(b[q & 127]) === p); let d = '';
      if (o.length) d = !o.some(q => (q & 7) === (f & 7)) ? nm(f)[0] : !o.some(q => (q & 127) >> 4 === f >> 4) ? nm(f)[1] : nm(f);
      s = ' NBRQK'[p - 1] + d + (cap ? 'x' : '') + nm(t);
    }
    make(m); if (inCheck()) s += legal().length ? '+' : '#'; undo(); return s;
  }
  // ---- evaluation
  const V = [0, 100, 320, 332, 500, 950, 0], PH = [0, 0, 1, 1, 2, 4, 0], MG = [], EG = [];
  for (let p = 0; p < 7; p++) {
    MG[p] = new Int16Array(128); EG[p] = new Int16Array(128);
    for (let s = 0; s < 120; s++) {
      if (s & 136) continue;
      const r = 7 - (s >> 4), f = s & 7, c = 7 - (Math.abs(f - 3.5) + Math.abs(r - 3.5)); let m = 0, e = 0; // c: 0 corner .. 6 centre
      if (p === 1) { m = (f > 1 && f < 6 ? r * 5 : r * 2) + (f > 2 && f < 5 ? (r > 2 ? 18 : r === 1 ? -18 : 5) : 0); e = r * r * 2 }
      if (p === 2) { m = c * 9 - 32 - (r === 0 ? 12 : 0); e = c * 7 - 25 }
      if (p === 3) { m = c * 4 - 10 - (r === 0 ? 12 : 0) + (r === 1 && (f === 1 || f === 6) ? 10 : 0); e = c * 3 - 8 }
      if (p === 4) { m = (r === 6 ? 18 : 0) + (r === 0 && f > 2 && f < 5 ? 8 : 0); e = r === 6 ? 10 : 0 }
      if (p === 5) { m = c - 4 - (r > 1 && r < 5 ? 4 : 0); e = c * 5 - 12 }
      if (p === 6) { m = -r * 18 + (r === 0 ? (f === 6 || f === 1 ? 32 : f === 2 ? 18 : f > 2 && f < 6 ? -8 : 14) : 0); e = c * 9 - 30 }
      MG[p][s] = m; EG[p][s] = e;
    }
  }
  const pw = new Int8Array(10), pb = new Int8Array(10), wr = new Int8Array(10), br = new Int8Array(10);
  function evaluate() {
    let mg = 0, eg = 0, ph = 0, wb = 0, bb = 0; pw.fill(0); pb.fill(0); wr.fill(8); br.fill(-1);
    for (let s = 0; s < 120; s++) {
      if (s & 136) { s += 7; continue }
      const p = b[s]; if (!p) continue;
      if (p > 0) { mg += V[p] + MG[p][s]; eg += V[p] + EG[p][s]; ph += PH[p]; if (p === 3) wb++; if (p === 1) { const f = (s & 7) + 1; pw[f]++; wr[f] = Math.max(wr[f] === 8 ? 0 : wr[f], s >> 4) } }
      else { const q = -p, z = s ^ 112; mg -= V[q] + MG[q][z]; eg -= V[q] + EG[q][z]; ph += PH[q]; if (q === 3) bb++; if (q === 1) { const f = (s & 7) + 1; if (br[f] < 0) br[f] = s >> 4; pb[f]++ } }
    }
    if (wb > 1) { mg += 25; eg += 40 } if (bb > 1) { mg -= 25; eg -= 40 }
    for (let f = 1; f < 9; f++) {
      if (pw[f] > 1) { mg -= 12; eg -= 20 } if (pb[f] > 1) { mg += 12; eg += 20 }
      if (pw[f] && !pw[f - 1] && !pw[f + 1]) { mg -= 12; eg -= 12 } if (pb[f] && !pb[f - 1] && !pb[f + 1]) { mg += 12; eg += 12 }
      if (pw[f] && !pb[f] && !pb[f - 1] && !pb[f + 1]) eg += 25; if (pb[f] && !pw[f] && !pw[f - 1] && !pw[f + 1]) eg -= 25;
    }
    for (const c of [1, -1]) { const k = K[c > 0 ? 0 : 1]; let n = 0; for (const d of [-17, -16, -15]) { const t = k + d * c; if (!(t & 136) && b[t] === c) n++ } mg += c * n * 9 }
    ph = Math.min(ph, 24); return ((mg * ph + eg * (24 - ph)) / 24 | 0) * side + 8;
  }
  // ---- search
  const TS = 1 << 18, tL = new Int32Array(TS), tH = new Int32Array(TS), tM = new Int32Array(TS), tS = new Int16Array(TS), tI = new Int16Array(TS);
  let nodes, stop, hist = new Int32Array(1 << 14), kil = []; const STOP = {};
  function order(ms, tt, ply) {
    const sc = ms.map(m => { if (m === tt) return 1e9; const c = Math.abs(b[m >> 7 & 127]); if (c || m >> 14) return (c ? 1e7 + V[c] * 10 - V[Math.abs(b[m & 127])] : 9e6) + (m >> 14 & 7) * 100; return kil[ply] === m ? 8e6 : hist[m & 16383] });
    return ms.map((m, i) => i).sort((a, c) => sc[c] - sc[a]).map(i => ms[i]);
  }
  function tick() { if (!(++nodes & 1023) && Date.now() > stop) throw STOP }
  function qs(al, be, ply) {
    tick(); const e = evaluate(); if (e >= be) return e; if (e > al) al = e; if (ply > 40) return e;
    for (const m of order(gen(true), 0, 60)) {
      if (e + V[Math.abs(b[m >> 7 & 127])] + (m >> 14 & 7 ? 900 : 0) + 200 < al && m >> 17 !== 1) continue;
      if (!make(m)) continue; const s = -qs(-be, -al, ply + 1); undo();
      if (s >= be) return s; if (s > al) al = s;
    }
    return al;
  }
  function ab(d, al, be, ply, nul) {
    tick(); if (ply && (half >= 100 || reps(2) > 1 || bare())) return 0;
    const chk = inCheck(); if (chk) d++; if (d <= 0 || ply > 50) return qs(al, be, ply);
    const i = lo & TS - 1; let tt = 0;
    if (tL[i] === lo && tH[i] === hi) {
      tt = tM[i]; const s = tS[i], dd = tI[i] >> 2, k = tI[i] & 3;
      if (ply && dd >= d && Math.abs(s) < 29000 && (k === 0 || (k === 1 && s >= be) || (k === 2 && s <= al))) return s;
    }
    if (nul && !chk && d > 2 && ply) {
      let big = false; for (let s = 0; s < 120; s++) if (!(s & 136) && b[s] * side > 1 && b[s] * side < 6) { big = true; break }
      if (big && evaluate() >= be) {
        const e = ep, l = lo, h = hi, hf = half; xe(); ep = -1; side = -side; lo ^= ZS[0]; hi ^= ZS[1]; half = 0; let s;
        try { s = -ab(d - 3, -be, -be + 1, ply + 1, false) } finally { side = -side; ep = e; lo = l; hi = h; half = hf }
        if (s >= be) return be;
      }
    }
    let best = -32000, bm = 0, n = 0; const a0 = al, l = lo, h = hi;
    for (const m of order(gen(), tt, ply)) {
      const quiet = !b[m >> 7 & 127] && !(m >> 14); if (!make(m)) continue; n++; let s;
      if (n === 1) s = -ab(d - 1, -be, -al, ply + 1, true);
      else { const r = d > 2 && n > 4 && quiet && !chk ? (n > 12 ? 2 : 1) : 0; s = -ab(d - 1 - r, -al - 1, -al, ply + 1, true); if (s > al && (r || s < be)) s = -ab(d - 1, -be, -al, ply + 1, true) }
      undo(); if (s > best) { best = s; bm = m } if (s > al) al = s;
      if (al >= be) { if (quiet) { kil[ply] = m; hist[m & 16383] += d * d } break }
    }
    if (!n) return chk ? ply - 30000 : 0;
    tL[i] = l; tH[i] = h; tM[i] = bm; tS[i] = best; tI[i] = d << 2 | (best >= be ? 1 : best <= a0 ? 2 : 0);
    return best;
  }
  function guard(fn) { const n = st.length; try { fn(); return true } catch (e) { if (e !== STOP) throw e; while (st.length > n) undo(); return false } }
  function search(ms, max = 30) {
    nodes = 0; stop = Date.now() + ms; hist.fill(0); kil = [];
    const ms0 = legal(); let best = ms0[0] || 0, score = 0, depth = 0;
    for (let d = 1; d <= max; d++) {
      let s; if (!guard(() => { s = ab(d, -31000, 31000, 0, false) })) break;
      const i = lo & TS - 1; if (tL[i] === lo && tH[i] === hi && ms0.includes(tM[i])) best = tM[i];
      score = s; depth = d; if (Math.abs(s) > 29900 || (ms0.length === 1 && d > 3)) break;
    }
    return { score: score * side, best: best && uci(best), depth, nodes };
  }
  function play(level) {
    if (level > 3) return search(level > 4 ? 1600 : 450).best;
    const d = level - 1, noise = [0, 260, 110, 45][level]; let best = 0, top = -1e9;
    nodes = 0; hist.fill(0); kil = [];
    for (const m of legal()) {
      let s = 0; stop = Date.now() + 250; make(m); if (!guard(() => { s = -ab(d, -31000, 31000, 1, false) })) s = -evaluate(); undo();
      s += (Math.random() + Math.random() - 1) * noise * 1.4; if (s > top) { top = s; best = m }
    }
    return uci(best);
  }
  const load = us => { reset(); for (const u of us) make(parse(u)) };
  const perft = d => { if (!d) return 1; let n = 0; for (const m of gen()) if (make(m)) { n += perft(d - 1); undo() } return n };
  reset();
  return { reset, load, legal, make, undo, inCheck, status, san, uci, parse, search, play, perft, get side() { return side }, board: () => { const r = []; for (let s = 0; s < 120; s++) if (!(s & 136)) r.push(b[s]); return r } };
}

export default Engine;
