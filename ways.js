/* A chance drawn as things that can happen. [Dec 24, 2026]
   ways   "50 ways it ends", in the sheet of every bet that has a win chance: 50 equally likely endings, each a dot on the side of the line where it falls.
          Before the game from the model's chance; during it from the in-game model (hoops) or from what the player has so far (NFL), and the dots move with
          the score; afterwards with what really happened marked.
   night  "How tonight ends", on Home and the live board: every record the open bets can still finish on and how likely each one is, moving with the scores.
   Switches: ways and night in flags.js. */
(function () {
  "use strict";
  const F = window.NCSUN_FLAGS || {}, U = NCSUN.u, { $, esc, fmtU, load, payout, etToday, addDays, sgn, dateTxt } = U, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), p0 = v => v > .995 ? "99%+" : v < .005 ? "under 1%" : Math.round(100 * v) + "%";
  const N = 50, LV = Array.from({ length: N }, (_, i) => (i + .5) / N), calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches, dec = o => o == null ? 21 / 11 : o > 0 ? 1 + o / 100 : 1 + 100 / -o, logit = p => Math.log(p / (1 - p)), expit = x => 1 / (1 + Math.exp(-x));

  // ---------------------------------------------------------------- the shapes: how far results spread around what is expected
  // counts (catches, tackles, sacks, runs): a negative binomial with the spread of our own graded props and games (variance over mean in brackets)
  const COUNT = { rec: [1.35, "catches"], tkl: [1.2, "tackles and assists"], sack: [1.001, "sacks"], runs: [2.7, "runs"] };
  const cdfOf = (m, d) => { const q = 1 / d, r = m / (d - 1); let t = Math.pow(q, r), s = t; const c = [s]; for (let k = 1; k < 160 && s < .99995; k++) { t *= (k - 1 + r) / k * (1 - q); s += t; c.push(s) } return c };
  const upto = (c, k) => k < 0 ? 0 : k >= c.length ? 1 : c[k], quant = (c, p) => { const i = c.findIndex(v => v >= p); return i < 0 ? c.length : i };
  const solve = (f, lo, hi) => { for (let i = 0; i < 48; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m } return (lo + hi) / 2 };      // f is true below the answer
  const under = (c, ln) => { const a = upto(c, Math.ceil(ln) - 1), e = ln === Math.floor(ln) ? upto(c, ln) - a : 0; return a / Math.max(1e-9, 1 - e) };      // chance to stay below the line, pushes left out
  // yards: a gamma; short lines spread more, relative to their size, than long ones
  const lg = x => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .001208650973866179, -5.395239384953e-6]; let y = x, t = x + 5.5, s = 1.000000000190015; t -= (x + .5) * Math.log(t); for (const v of c) s += v / ++y; return -t + Math.log(2.5066282746310005 * s / x) };
  const gam = (a, x) => { if (x <= 0) return 0; const e = Math.exp(-x + a * Math.log(x) - lg(a)); if (x < a + 1) { let s = 1 / a, t = s; for (let n = 1; n < 200; n++) { t *= x / (a + n); s += t; if (t < s * 1e-9) break } return s * e } let b = x + 1 - a, c = 1e30, d = 1 / b, h = d; for (let i = 1; i < 200; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30; c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c; if (Math.abs(d * c - 1) < 1e-9) break } return 1 - e * h };
  const shapeY = m => clamp(m / 20 + .1, .5, 4), yds = (m, x, f = 1) => { const a = shapeY(m) * f; return gam(a, x / (m * f / a)) };      // f: share of the game still to play
  // the middle that gives this bet exactly the chance the model says
  const middle = (kind, side, ln, p) => { const lo = side === "under" ? p : 1 - p; return kind === "yds" ? solve(m => yds(m, ln) > lo, 1, 400) : solve(m => under(cdfOf(m, COUNT[kind][0]), ln) > lo, .02, 80) };
  let IG = null; const ingame = async () => IG || (IG = await load("ncaab_ingame.json"));      // hoops: how far 15,325 games finished from the closing line
  const at = (q, pg, p) => { let i = 1; while (i < pg.length - 1 && pg[i] < p) i++; return q[i - 1] + (q[i] - q[i - 1]) * clamp((p - pg[i - 1]) / (pg[i] - pg[i - 1]), 0, 1) };

  // ---------------------------------------------------------------- one bet as 50 endings: {v: sorted values, line, up: wins above the line, int, name, tick, act}
  const sum = s => { const m = /^(\d+)\D+(\d+)$/.exec(String(s || "").trim()); return m ? [+m[1], +m[2]] : null };
  async function endings(r, st) {
    const x = r.raw || {}, l = st.l || {}, on = st.ph === "live" && !st.res, p = r.p, side = String(x.sd || x.side || (/^(over|under)/i.exec(r.pick || "") || [""])[0]).toLowerCase(), fin = !on && !!st.res;
    if (r.sport === "ncaab") {
      const tot = /^(Over|Under)/.test(r.pick), M = await ingame(); if (!M) return null; const up = !tot || side === "over", line = tot ? x.ln : -x.ln, name = tot ? "total points" : `margin for ${x.tm || String(r.pick).replace(/ [+-]?[\d.]+$|\s+PK$/i, "")}`, tick = tot ? v => String(v) : v => v > 0 ? "+" + v : v < 0 ? "−" + -v : "0";
      const a = sum(r.act), act = !fin ? null : r.ref && r.act != null ? +r.act : a ? tot ? a[0] + a[1] : a[0] - a[1] : l.v != null ? (tot ? side === "over" ? 1 : -1 : 1) * l.v + line : null;
      if (on) return l.at ? { v: LV.map(l.at), line, up, name, tick, on: true, whole: line === Math.floor(line) } : null; if (!(p > 0)) return null;
      const q = (tot ? M.qp : M.qm)["2400_0"], c = at(q, M.pg, up ? 1 - p : p); return { v: LV.map(z => line - c + at(q, M.pg, z)), line, up, name, tick, act } }
    if (!(p > 0 && p < 1)) return null;
    if (r.sport === "nfl") {
      const k = x.mk, ln = +x.ln, up = side === "over"; if (!COUNT[k] && k !== "yds" || !(ln >= 0) || !side) return null; const m = middle(k, side, ln, p), got = on ? parseFloat(l.now) || 0 : 0, left = on ? clamp(1 - (l.el ?? 0), 0, 1) : 1, name = k === "yds" ? "receiving yards" : COUNT[k][1], act = fin ? x.act != null ? +x.act : l.now ? parseFloat(l.now) : null : null; if (on && (l.el == null || !l.now)) return null;
      if (k === "yds") { const f = Math.max(.02, left); return { v: LV.map(z => got + solve(t => yds(m, t, f) < z, 0, 420)), line: ln, up, name, tick: String, act, on, got } }
      const c = cdfOf(Math.max(.001, m * left), COUNT[k][0]); return { v: LV.map(z => got + quant(c, z)), line: ln, up, int: true, name, tick: String, act, on, got } }
    if (r.sport === "cbase" && /^(over|under)/i.test(r.pick)) { const ln = parseFloat(String(r.pick).split(" ")[1]), up = side === "over", a = sum(x.act || r.act); if (!(ln > 0)) return null; const c = cdfOf(middle("runs", side, ln, p), COUNT.runs[0]); return { v: LV.map(z => quant(c, z)), line: ln, up, int: true, name: "total runs", tick: String, act: fin && a ? a[0] + a[1] : null } }
    return { grid: Math.round(N * p), name: r.sport === "ufc" ? "50 fights like this one" : "50 games like this one" } }

  // ---------------------------------------------------------------- the picture
  const nice = (x, S) => S.find(s => s >= x) || S[S.length - 1];
  function layout(M, W) {
    const X0 = 6, X1 = W - 6, side = v => Math.abs(v - M.line) < (M.whole ? .5 : 1e-9) ? 0 : (v > M.line) === M.up ? 1 : -1, wide = W > 440;
    if (M.grid != null) { const cols = 25, cw = (X1 - X0) / cols, d = Math.min(17, cw - 2); return { grid: true, d, dots: LV.map((_, i) => [X0 + (i % cols + .5) * cw, 6 + (Math.floor(i / cols) + .5) * (d + 3), i < M.grid ? 1 : -1]), H: 2 * (d + 3) + 12 } }
    let v = M.v, A, B, bw; const act = M.act;
    if (M.int) { const lo = Math.min(v[0], Math.floor(M.line)), hi = Math.max(v[N - 1], Math.ceil(M.line)), far = Math.ceil((hi - lo) * .35) + 1; bw = 1; A = Math.max(0, act != null ? Math.min(lo, Math.max(act, lo - far)) : lo) - .5; B = (act != null ? Math.max(hi, Math.min(act, hi + far)) : hi) + .5 }
    else { const lo = Math.min(v[0], M.line), hi = Math.max(v[N - 1], M.line), far = (hi - lo) * .3; let a = act != null ? Math.min(lo, Math.max(act, lo - far)) : lo, b = act != null ? Math.max(hi, Math.min(act, hi + far)) : hi; bw = nice((b - a) / Math.floor((X1 - X0) / (wide ? 18 : 15)), [.25, .5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20]); A = M.line + Math.min(-1, Math.floor((a - M.line) / bw)) * bw; B = M.line + Math.max(1, Math.ceil((b - M.line) / bw + 1e-9)) * bw; if (M.name.includes("yards")) A = Math.max(A, M.line - Math.ceil(M.line / bw) * bw) }
    const cw = (X1 - X0) / Math.round((B - A) / bw), X = z => X0 + (clamp(z, A, B) - A) / (B - A) * (X1 - X0), bin = new Map(); v.forEach((z, i) => { let k = Math.floor((z - A) / bw + 1e-9); k = clamp(k, 0, Math.round((B - A) / bw) - 1); if (!bin.has(k)) bin.set(k, []); bin.get(k).push(i) });
    const most = Math.max(...[...bin.values()].map(b => b.length)); let d = Math.min(17, cw - 1.5), k = 1; const Hm = wide ? 118 : 104; for (let t = 17; t >= 5; t -= .5) { const n = Math.max(1, Math.floor((cw - 3) / (t + 1.5))); if (t > cw - 1.2 && n === 1) continue; if (Math.ceil(most / n) * (t + 1.5) <= Hm || t === 5) { d = t; k = n; break } }
    const top = 24, rows = Math.max(3, Math.ceil(most / k)), base = top + rows * (d + 1.5) + 3, dots = []; bin.forEach((ix, b) => { const cx = X0 + (b + .5) * cw; ix.forEach((i, j) => { const row = Math.floor(j / k), inRow = Math.min(k, ix.length - row * k), col = j % k; dots[i] = [cx + (col - (inRow - 1) / 2) * (d + 1.5), base - 2 - (row + .5) * (d + 1.5), side(M.int ? v[i] : v[i])] }) });
    const span = B - A, st = M.int ? nice(span / (W / 46), [1, 2, 5, 10]) : nice(span / (W / 62), [1, 2, 5, 10, 20, 25, 50, 100]), ticks = []; for (let t = Math.ceil(A / st - 1e-9) * st; t <= B + 1e-9; t += st) ticks.push(t);
    return { X, d, dots, base, ticks, H: base + 20 + (act != null ? 20 : 0), A, B, X0, X1 } }

  const word = (M, w, st, r) => { const res = st.res, k = M.on ? "From here" : "", of = `<b>${w}</b>`; if (M.on) return `From here, ${of} of 50 end as a win.`; const what = r.sport === "ufc" ? "Fought 50 times" : "Played 50 times";
    return `${what}, this bet wins ${of}${res || r.r ? "" : ` and loses ${N - w}`}.${res === "W" ? " This was one of them." : res === "L" ? ` This was one of the other ${N - w}.` : ""}` };
  function draw(el, M, st, r) {
    if (!el.firstChild) el.innerHTML = "<div></div>"; const W = Math.round(Math.max(270, el.clientWidth || 340)); let S = el._w; const first = !S || !S.svg.isConnected || S.W !== W;
    if (first) { el.innerHTML = `<div class="wy"><div class="pth-h"><h3>50 ways it ends</h3><span></span></div><svg width="100%" role="img"><g class="ax"></g><g class="ds">${LV.map(() => '<circle cx="0" cy="0" r="1"/>').join("")}</g><g class="mk"></g></svg><p></p></div>`; S = el._w = { svg: $("svg", el), W, cs: [...el.querySelectorAll(".ds circle")] } }
    const L = layout(M, W), g = S.svg, w = L.dots.filter(q => q[2] > 0).length, still = calm(); $("span", el).textContent = M.grid != null ? M.name : W < 420 ? M.name : `${M.name}, each dot as likely as the next`; g.setAttribute("viewBox", `0 0 ${W} ${L.H.toFixed(0)}`); g.setAttribute("height", L.H.toFixed(0));
    if (!L.grid) { const lx = L.X(M.line), t = M.int || !M.name.startsWith("margin") ? String(M.line) : M.tick(M.line), tw = 9 + 7.6 * t.length, cx = clamp(lx, tw / 2 + 1, W - tw / 2 - 1), a = M.words || (M.up ? ["loses", "wins"] : ["wins", "loses"]);
      $(".ax", g).innerHTML = `<line class="b" x1="0" x2="${W}" y1="${L.base}" y2="${L.base}"/><line class="l" x1="${lx.toFixed(1)}" x2="${lx.toFixed(1)}" y1="18" y2="${L.base}"/><rect x="${(cx - tw / 2).toFixed(1)}" y="1" width="${tw.toFixed(1)}" height="18" rx="6"/><text class="c" x="${cx.toFixed(1)}" y="14.5" text-anchor="middle">${esc(t)}</text>${lx > 62 ? `<text class="${M.up ? "n" : "y"}" x="${(cx - tw / 2 - 8).toFixed(1)}" y="14.5" text-anchor="end">${a[0]}</text>` : ""}${W - lx > 62 ? `<text class="${M.up ? "y" : "n"}" x="${(cx + tw / 2 + 8).toFixed(1)}" y="14.5">${a[1]}</text>` : ""}${L.ticks.filter(z => M.act == null || Math.abs(L.X(z) - L.X(M.act)) > 14).map(z => `<text class="t" x="${clamp(L.X(z), 9, W - 9).toFixed(1)}" y="${L.base + 15}" text-anchor="middle">${esc(M.tick(+z.toFixed(2)))}</text>`).join("")}`;
      const ax = M.act != null ? L.X(M.act) : 0, s = M.act != null ? `it ended ${M.tick(M.act)}` : "", hw = 3.5 * s.length + 10; $(".mk", g).innerHTML = M.act != null ? `<path d="M${ax.toFixed(1)} ${L.base + 1}l5.5 8.5h-11z"/><text x="${clamp(ax, hw, W - hw).toFixed(1)}" y="${L.base + 34}" text-anchor="middle">${esc(s)}</text>` : "" }
    S.cs.forEach((c, i) => { const [x, y, s] = L.dots[i], to = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; c.setAttribute("class", s > 0 ? "w" : s < 0 ? "x" : "p"); c.setAttribute("r", (s > 0 ? L.d / 2 : L.d / 2 - .8).toFixed(2)); if (first && !still) { c.style.transition = "none"; c.style.opacity = "0"; c.style.transform = `translate(${x.toFixed(1)}px,${(y - 26).toFixed(1)}px)`; requestAnimationFrame(() => requestAnimationFrame(() => { c.style.transition = `transform .5s ${i * 9}ms cubic-bezier(.3,1.3,.5,1),opacity .2s ${i * 9}ms`; c.style.opacity = "1"; c.style.transform = to })) } else { if (!still) c.style.transition = "transform .9s cubic-bezier(.3,.8,.2,1)"; c.style.transform = to } });
    const say = word(M, w, st, r); $("p", el).innerHTML = say; g.setAttribute("aria-label", say.replace(/<[^>]+>/g, "")) }
  if (F.ways) NCSUN.ways = async (el, r) => {
    if (!el || !r) return; const st = NCSUN.board ? NCSUN.board.stand(r) : { ph: r.r ? "graded" : "wait", res: r.r }; if (st.res === "P" || st.ph === "over") return; let M = null; try { M = await endings(r, st) } catch (e) { console.error("ways", e) }
    if (!el.isConnected || el._r && el._r !== r) return; el._r = r; if (!M) { if (el._w && st.ph === "live") return; el.innerHTML = ""; el._w = null; return }
    const sig = JSON.stringify([M.v && M.v.map(v => +v.toFixed(1)), M.grid, M.act, st.res, el.clientWidth]); if (sig === el._sig && el._w) return; el._sig = sig; draw(el, M, st, r) };
  NCSUN.waysDraw = (el, M, r) => draw(el, M, { ph: "wait" }, r || {}); NCSUN.waysMath = { cdfOf, quant, middle, under, yds, solve, LV, COUNT };

  // ---------------------------------------------------------------- how tonight ends
  const PLAN = { ncaab: .088, nfl: .09, ufc: .035, cbase: .15 };      // what we plan on live, the same numbers as "Skill or luck"
  function chanceNow(r, st) {      // the chance this bet wins, from everything known this minute; null for a push
    if (st.res) return st.res === "W" ? 1 : st.res === "L" ? 0 : null; const imp = 1 / dec(r.o), plan = clamp((1 + (PLAN[r.sport] || 0)) * imp, .03, .97), l = st.l || {}, fair = clamp(imp - .0238, .02, .97); if (st.ph !== "live") return plan;
    if (l.win != null) return expit(logit(clamp(l.win, .001, .999)) + (logit(plan) - logit(fair)) * (l.left ?? .5));      // the in-game model starts from the closing line; what we expect to be better than that fades with the clock
    if (r.sport === "nfl" && l.now && l.el != null) { const x = r.raw || {}, k = x.mk, side = String(x.sd || ""), ln = +x.ln, got = parseFloat(l.now) || 0, f = clamp(1 - l.el, 0, 1); if (!side || !COUNT[k] && k !== "yds") return plan; const m = middle(k, side, ln, plan), lo = got > ln ? 0 : k === "yds" ? f < .01 ? 1 : yds(m, ln - got, f) : f < .001 ? 1 : under(cdfOf(Math.max(.001, m * f), COUNT[k][0]), ln - got); return clamp(side === "under" ? lo : 1 - lo, .001, .999) }
    return plan }
  NCSUN.chanceNow = chanceNow;
  // every way a set of bets can finish: chance of each number of wins, average units with it, chance to be up
  function spread(rs) {
    const b = NCSUN.board, o = [], z = { w: 0, l: 0, p: 0, u: 0 }; rs.forEach(r => { const st = b.stand(r); if (st.res) { z[st.res.toLowerCase()]++; z.u += st.pl || 0; return } if (st.ph === "over") return; const s = r.stake ?? 1; o.push({ p: chanceNow(r, st), b: s * payout(r.o), s }) });
    let pk = [1], uk = [0], D = new Map([[0, 1]]); for (const { p, b: win, s } of o) { const a = Array(pk.length + 1).fill(0), c = a.slice(), E = new Map(); pk.forEach((q, k) => { a[k] += q * (1 - p); c[k] += (uk[k] - q * s) * (1 - p); a[k + 1] += q * p; c[k + 1] += (uk[k] + q * win) * p }); pk = a; uk = c; D.forEach((q, t) => { const i = Math.round(100 * (t / 100 + win)), j = Math.round(100 * (t / 100 - s)); E.set(i, (E.get(i) || 0) + q * p); E.set(j, (E.get(j) || 0) + q * (1 - p)) }); D = E }
    let up = 0; D.forEach((q, t) => { if (t / 100 + z.u > .004) up += q }); return { n: o.length, z, up, ev: z.u + uk.reduce((a, v) => a + v, 0), rows: pk.map((q, k) => ({ k, q, w: z.w + k, l: z.l + o.length - k, u: z.u + (q > 1e-12 ? uk[k] / q : 0) })) } }
  NCSUN.spread = spread;
  const was = { d: null, up: null, t: 0, dlt: 0 };
  if (F.night) NCSUN.night = el => {
    const b = NCSUN.board; if (!el || !b) return; const today = etToday(), all = b.bets().filter(r => r.d && r.status !== "void"), open = all.filter(r => ["wait", "live"].includes(b.stand(r).ph)), d = [addDays(today, -1), today, addDays(today, 1)].find(x => open.some(r => r.d === x)), set = d ? all.filter(r => r.d === d) : [], S = d ? spread(set) : null, hide = !S || S.n < 2;
    el.hidden = hide; el.classList.toggle("live", !hide && set.some(r => b.stand(r).ph === "live")); if (hide) { el.innerHTML = ""; el._d = null; return } if (was.d === d) { if (Math.abs(S.up - was.up) >= .02) { was.dlt = S.up - was.up; was.up = S.up; was.t = Date.now() } } else { was.d = d; was.up = S.up; was.dlt = 0 }
    // the long tails fold into the last column on each side
    let R = S.rows.slice(), few = innerWidth < 500 ? 9 : 13; const fold = (a, b2) => { const q = a.q + b2.q; return { ...b2, q, u: q ? (a.u * a.q + b2.u * b2.q) / q : b2.u, end: true } }; while (R.length > 3 && (R[0].q < .008 || R.length > few && R[0].q <= R[R.length - 1].q)) R.splice(0, 2, fold(R[0], R[1])); while (R.length > 3 && (R[R.length - 1].q < .008 || R.length > few)) { const a = R.pop(); R.push(fold(a, R.pop())) }
    const top = Math.max(...R.map(x => x.q)), best = R.find(x => x.q === top), live = open.some(r => r.d === d && b.stand(r).ph === "live"), late = set.some(r => r.t && r.t >= "17:00"), when = d === today ? late ? "tonight" : "today" : d > today ? "tomorrow" : "last night", lab = x => `${x.w}-${x.l}${S.z.p ? "-" + S.z.p : ""}`;
    const key = d + "|" + R.map(lab).join() + when, jump = was.dlt && Date.now() - was.t < 12e4 ? `<em class="${was.dlt > 0 ? "pos" : "neg"}">${was.dlt > 0 ? "▲" : "▼"}${Math.round(100 * Math.abs(was.dlt))}</em>` : "", txt = `Most likely ${best.end ? "about " : ""}<b>${lab(best)}</b>, <b class="${sgn(best.u)}">${fmtU(best.u)}</b>. On average <b class="${sgn(S.ev)}">${fmtU(S.ev)}</b>.`;
    if (el._d !== key) { el._d = key; el.innerHTML = `<div class="hm-h"><h2>How ${when} <em>${d < today ? "ended" : "ends"}</em></h2></div><div class="panel ngt"><div class="ngt-a"><b data-up></b><span>to finish up</span></div><ol class="ngt-b" aria-label="Chance of each record">${R.map((x, i) => `<li class="${x.u > .004 ? "y" : x.u < -.004 ? "n" : ""}" title=""><b></b><i><u></u></i><span>${lab(x)}</span><small></small></li>`).join("")}</ol><p></p></div>` }
    $("[data-up]", el).innerHTML = `${p0(S.up)}${jump}`; $("p", el).innerHTML = `${txt} ${live ? "Live chances, updated with the scores." : "At the win rates we plan on."}`;
    [...el.querySelectorAll(".ngt-b li")].forEach((li, i) => { const x = R[i]; li.style.setProperty("--h", (100 * x.q / top).toFixed(1) + "%"); li.firstChild.textContent = x.q >= .005 ? Math.round(100 * x.q) + "%" : ""; li.lastChild.textContent = fmtU(x.u).replace("u", ""); li.title = `${lab(x)}${x.end ? " or beyond" : ""}: ${p0(x.q)}, ${fmtU(x.u)}`; li.classList.toggle("top", x === best) }) };

  document.head.insertAdjacentHTML("beforeend", `<style id="ways-css">
[data-ways]:empty{display:none}.wy{display:grid;gap:4px;min-width:0}.wy .pth-h{align-items:baseline}.wy svg{display:block;overflow:visible}.wy p{margin:2px 0 0;font-size:14.5px}.wy p b{font-weight:800}
.wy .ds circle{transform-box:view-box}.wy .w{fill:var(--win)}.wy .x{fill:var(--panel);stroke:var(--loss);stroke-width:1.7}.wy .p{fill:var(--ink2);opacity:.45}
.wy .b{stroke:var(--ink);stroke-width:1.5}.wy .l{stroke:var(--ink);stroke-width:2}.wy rect{fill:var(--ink)}.wy text{font:600 12px/1 var(--body);fill:var(--ink2);font-variant-numeric:tabular-nums}.wy text.c{font-weight:800;fill:var(--panel)}.wy text.y{font-weight:800;fill:var(--win)}.wy text.n{font-weight:800;fill:var(--loss)}.wy .mk path{fill:var(--ink)}.wy .mk text{font-weight:800;fill:var(--ink)}
#hm-night{order:1;display:grid;gap:12px}#hm-night[hidden]{display:none}#hm-night.live{order:0}
.ngt{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px 26px;align-items:end}.ngt-a{display:grid;gap:5px;align-self:center}.ngt-a b{font:400 40px/1 var(--display);font-variant-numeric:tabular-nums;white-space:nowrap}.ngt-a span{font-weight:700;color:var(--ink2);font-size:14px}.ngt-a em{font:800 14px/1 var(--body);font-style:normal;vertical-align:14px;margin-left:7px}.ngt em.pos{color:var(--win)}.ngt em.neg{color:var(--loss)}
.ngt-b{list-style:none;margin:0;padding:0;display:flex;gap:5px;min-width:0}.ngt-b li{flex:1 1 0;min-width:0;display:grid;justify-items:center;gap:4px;font-variant-numeric:tabular-nums}.ngt-b li>b{font:700 12.5px/1 var(--body);color:var(--ink2);height:12px}.ngt-b li.top>b{color:var(--ink);font-weight:800}.ngt-b i{display:flex;align-items:flex-end;width:100%;height:74px;border-bottom:2px solid var(--ink)}.ngt-b u{display:block;width:100%;height:var(--h,0%);min-height:2px;border-radius:5px 5px 0 0;background:var(--ink2);opacity:.55;transition:height .9s cubic-bezier(.3,.8,.2,1);text-decoration:none}.ngt-b .y u{background:var(--win);opacity:1}.ngt-b .n u{background:repeating-linear-gradient(135deg,var(--loss) 0 3px,color-mix(in srgb,var(--loss) 45%,var(--panel)) 3px 6px);opacity:.85}
.ngt-b span{font:800 13px/1 var(--body);white-space:nowrap}.ngt-b small{font-size:11.5px;line-height:1;color:var(--ink2)}.ngt p{grid-column:1/-1;margin:0;font-size:14px;color:var(--ink2)}.ngt p b{color:var(--ink)}.ngt p b.pos{color:var(--win)}.ngt p b.neg{color:var(--loss)}
@media (min-width:980px){.ngt{gap:10px 18px}.ngt-a b{font-size:33px}.ngt-b{gap:4px}.ngt-b span{font-size:12px}.ngt-b small{font-size:10.5px}.ngt-b li>b{font-size:11.5px}}
@media (max-width:640px){.ngt{grid-template-columns:minmax(0,1fr)}.ngt-a{display:flex;align-items:baseline;gap:10px}.ngt-a b{font-size:34px}.ngt-b{gap:4px}.ngt-b span{font-size:12px}.ngt-b small{font-size:10.5px}.ngt-b li>b{font-size:11.5px}}
</style>`);
})();
