/* Halftime totals [Dec 26, 2026]: for every hoops game at the half, our number for the whole game's points against DraftKings' live one.
   Runs in the browser: ESPN's public scoreboard, play list and live odds, plus ncaab_half.json (the forecast's weights, the teams' second-half habits, the referees and the paper record,
   written by half_feed.py on the PC). Nothing is asked for unless the hoops card is on the screen and a game is on. The bets that count are the PC's (ncsun_halfwatch.py). Switch: half in flags.js. */
(function () {
  "use strict";
  const F = window.NCSUN_FLAGS || {}; if (!F.half) return;
  const U = NCSUN.u, { $, esc, addDays, dateTxt, timeTxt, fmtU, am, load, sgn, plural } = U;
  const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/", ODDS = (g, p) => `https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball/events/${g}/competitions/${g}/odds/${p}?_=${Date.now()}`;
  const EDGE = 3, WORST = -135, EVERY = 3e4, VA = new Set(["Virginia", "Virginia Tech", "VCU", "George Mason", "Old Dominion", "James Madison", "Richmond", "William & Mary", "Liberty", "Radford", "Longwood", "Norfolk State", "Norfolk St.", "Hampton", "VMI"]);

  // ------------------------------------------------------------------ the forecast: the same arithmetic as ncsun\half\half_core.py
  const SHOTS = new Set(["JumpShot", "LayUpShot", "LayupShot", "DunkShot", "TipShot", "Shot", "Three Point Jump Shot"]), RIM = new Set(["LayUpShot", "LayupShot", "DunkShot", "TipShot"]);
  function box(plays, home, away) {
    const B = {}, pts = { h: 0, a: 0 }; ["ra", "rm", "ma", "mm", "ta", "tm", "fa", "fm", "orb", "tov", "pf"].forEach(k => B[k] = { h: 0, a: 0 }); let n = 0, end = null;
    for (const p of plays || []) {
      if (!p.period || p.period.number !== 1) continue; n++; pts.h = Math.max(pts.h, +p.homeScore || 0); pts.a = Math.max(pts.a, +p.awayScore || 0); if (p.wallclock) end = p.wallclock;
      const t = String(p.team && p.team.id || ""), s = t === String(home) ? "h" : t === String(away) ? "a" : null; if (!s) continue;
      const ty = p.type && p.type.text || "", tx = (p.text || "").toLowerCase(), made = !!p.scoringPlay;
      if (SHOTS.has(ty)) { const three = tx.includes("three point") || ty === "Three Point Jump Shot" || p.scoreValue === 3 && made, k = three ? "t" : RIM.has(ty) ? "r" : "m"; B[k + "a"][s]++; if (made) B[k + "m"][s]++ }
      else if (ty === "MadeFreeThrow" || ty.includes("Free Throw")) { B.fa[s]++; if (made && !tx.includes("miss")) B.fm[s]++ }
      else if (ty === "Offensive Rebound") B.orb[s]++;
      else if (ty === "Block Shot" || ty === "Steal") continue;
      else if ((ty === "PersonalFoul" || tx.startsWith("foul on")) && ty !== "Technical Foul") B.pf[s]++;
      else if (tx.includes("turnover")) B.tov[s]++;
    }
    return Object.assign(B, { pts, n, end }) }
  function forecast(M, B, c) {
    const b = k => B[k].h + B[k].a, C = M.centre, H1 = B.pts.h + B.pts.a, m1 = B.pts.h - B.pts.a, ps = s => B.ra[s] + B.ma[s] + B.ta[s] - B.orb[s] + B.tov[s] + .475 * B.fa[s], poss = (ps("h") + ps("a")) / 2, n = Math.min(Math.max(c.games == null ? 10 : c.games, 0), 30), sh = M.share, W = M.total.w;
    const x = { h1x: H1 - sh[0] * c.tot, ctot: c.tot - C.ctot, abssp: Math.abs(c.sp), absm: Math.abs(m1), poss: poss - C.poss, pf: b("pf") - C.pf, fta: b("fa") - C.fta, luck3: 3 * (b("tm") - .345 * b("ta")), luckft: b("fm") - .71 * b("fa"), luckr: 2 * (b("rm") - .60 * b("ra")), luckm: 2 * (b("mm") - .38 * b("ma")),
      orb: b("orb") - C.orb, tov: b("tov") - C.tov, ta: b("ta") - C.ta, z: (c.crew || 0) * M.crew_per_point, lg: c.am || 0, x_n: n, x_early: Math.exp(-n / 5), q_exp: Math.abs(m1 - .53 * c.sp), x_neu: c.neutral ? 1 : 0, hab: c.hab || 0 };
    let f = M.total.c; for (const k in W) f += W[k] * x[k]; return { h1: H1, second: sh[1] * c.tot + f, total: H1 + sh[1] * c.tot + f } }
  function judge(M, f, q) {
    const raw = f.total - q.total, sk = M.skew, side = raw - sk / 2 > 0 ? "over" : "under", edge = side === "over" ? raw - sk : -raw, price = (side === "over" ? q.over : q.under) ?? -115; let good = q.total; const sg = side === "under" ? -1 : 1;
    for (let i = 1; i <= 16 && edge - .5 * i >= 2; i++) good = q.total + sg * .5 * i;
    return { raw, side, edge, p: 1 / (1 + Math.exp(-M.slope * Math.max(edge, 0))), price, good } }
  const plain = s => { let w = String(s).normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/['.]/g, "").replace(/[^a-z ]/g, " ").split(/\s+/).filter(x => x && !/^(jr|sr|ii|iii|iv)$/.test(x)); if (w.length > 2) w = [w[0], ...w.slice(1, -1).filter(x => x.length > 1), w[w.length - 1]]; return w.join(" ") };
  const crew = (R, names) => { if (!R || names.length !== 3) return 0; const e = names.map(plain).reduce((s, n) => s + (R.o[n] || 0) / 1e5, 0); return Math.round(R.b * (e - R.c) / .091 * 100) / 100 };
  const num = v => v == null || v === "" ? null : String(v).toUpperCase() === "EVEN" ? 100 : isFinite(+v) ? +v : null;
  const price = o => { if (!o) return null; const c = o.current || {}, g = k => num((c[k] || {}).american), sp = num((((o.homeTeamOdds || {}).current || {}).pointSpread || {}).american); return { total: g("total") ?? num(o.overUnder), over: g("over") || num(o.overOdds), under: g("under") || num(o.underOdds), spread: sp ?? num(o.spread) } };
  NCSUN.halfKit = { box, forecast, judge, crew, price };       // for the check against the PC's code

  // ------------------------------------------------------------------ what is on
  const S = { C: null, ev: null, at: 0, G: new Map(), busy: false, el: null, d: null, day: null, wait: 0 }, get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(Date.now() - 4 * 36e5), clock = t => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(t);
  const played = t => { const r = (t.records || []).find(x => x.type === "total" || x.name === "overall"), m = r && String(r.summary || "").split("-").slice(0, 2).map(Number); return m && m.length === 2 && m.every(isFinite) ? m[0] + m[1] : null };
  async function look(x) {
    let g = S.G.get(x.id);
    if (!g || g.bad && Date.now() - g.t > 6e4 && g.n < 5) {                                     // a play list that is not complete yet is asked for again, a minute apart
      const [s, o] = await Promise.all([get(`${ESPN}summary?event=${x.id}&_=${Date.now()}`), get(ODDS(x.id, 100))]), n = (g ? g.n : 0) + 1; g = { t: Date.now(), n, seen: g ? g.seen : Date.now() }; S.G.set(x.id, g);
      const B = s && box(s.plays, x.h.id, x.a.id), h1 = B && B.pts.h + B.pts.a, q0 = price(o) || {}, pc = s && (s.pickcenter || []).find(y => y.overUnder) || {}, tot = q0.total ?? num(pc.overUnder), sp = q0.spread ?? num(pc.spread);
      if (!B || B.n < 100 || h1 < 20 || Math.abs(h1 - x.sc) > 3) { g.bad = "The play-by-play isn't complete, so there is no number for this one."; return } if (!tot || sp == null) { g.bad = "No pregame number for this game."; g.n = 9; return }
      const hb = S.C.hab, hv = t => { const v = hb.t[t]; return v ? v[1] / (v[0] + hb.k) : 0 }, ng = [played(x.h), played(x.a)].filter(v => v != null), M = S.C.model;
      g.f = forecast(M, B, { tot, sp, neutral: x.neutral, games: ng.length ? Math.min(...ng) : null, crew: crew(S.C.refs, ((s.gameInfo || {}).officials || []).map(y => y.fullName).filter(Boolean)), am: S.C.am && S.C.am.d === S.day ? S.C.am.t[x.id] || 0 : 0, hab: hv(x.h.id) + hv(x.a.id) });
      const e = B.end && Date.parse(B.end); g.from = e && Date.now() - e < 30 * 6e4 && Date.now() - e > -6e4 ? e : g.seen }
    if (g.bad) return;
    const q = price(await get(ODDS(x.id, 200))); if (!q || !q.total || q.total - g.f.h1 < 45 || q.total - g.f.h1 > 125 || Math.abs(q.total - g.f.total) > 9) { if (!g.v) g.none = true; return }
    const v = judge(S.C.model, g.f, q), hit = v.edge >= EDGE && v.price >= WORST && Date.now() - g.from >= 6e4; g.sure = hit && g.prev === v.side; g.prev = hit ? v.side : null; g.hit = hit; g.v = v; g.q = q; g.qt = Date.now(); g.none = false }
  const on = () => S.el && S.el.isConnected && S.el.offsetParent !== null && !document.hidden;
  async function pull(force) {
    if (S.busy || !S.C || !on() || !force && Date.now() < S.wait) return; S.busy = true;
    try {
      const day = today(); if (day !== S.day) { S.day = day; S.G.clear() } const j = await get(`${ESPN}scoreboard?groups=50&limit=400&dates=${day.replace(/-/g, "")}&_=${Date.now()}`); if (!j) { S.wait = Date.now() + EVERY; return }
      S.ev = (j.events || []).map(e => { const c = (e.competitions || [])[0], T = w => ((c || {}).competitors || []).find(t => t.homeAway === w), h = T("home"), a = T("away"), s = e.status || {}, ty = s.type || {}; if (!h || !a) return null; const nm = t => t.team.location || t.team.displayName;
        return { id: String(e.id), t: Date.parse(e.date), st: ty.state, half: ty.name === "STATUS_HALFTIME" || ty.name === "STATUS_END_PERIOD" && s.period === 1, per: s.period || 0, clock: s.displayClock || "", neutral: !!c.neutralSite, sc: (+h.score || 0) + (+a.score || 0), h: { id: h.team.id, nm: nm(h), records: h.records }, a: { id: a.team.id, nm: nm(a), records: a.records } } }).filter(Boolean);
      S.at = Date.now(); await Promise.all(S.ev.filter(x => x.half).map(look));
      const live = S.ev.some(x => x.st === "in"), nx = Math.min(...S.ev.filter(x => x.st === "pre").map(x => x.t)); S.wait = Date.now() + (live ? EVERY - 2e3 : isFinite(nx) ? Math.min(Math.max(nx - Date.now(), 6e4), 9e5) : 9e5);
    } finally { S.busy = false }
    draw() }
  const off = () => S.d && S.d.meta.brk && S.d.meta.brk > today();                                  // days without games: nothing to ask for
  setInterval(() => { if (!off() && Date.now() >= S.wait) pull() }, 5e3); document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - S.at > 2e4) pull(true) });

  // ------------------------------------------------------------------ on the page
  const vs = x => `${x.a.nm} ${x.neutral ? "vs" : "at"} ${x.h.nm}`, one = v => (Math.round(v * 10) / 10).toFixed(1), cap = s => s[0].toUpperCase() + s.slice(1);
  function ruler(v, M, hit) {                                                                    // DraftKings in the middle, ours where it falls, the grey part is too close to bet
    const X = r => 50 + Math.max(-9.6, Math.min(9.6, r)) * 5, l = X(-EDGE), r = X(EDGE + M.skew), o = X(v.raw), pc = z => z.toFixed(2) + "%";
    return `<div class="hh-l" aria-hidden="true"><i class="t"></i><i class="z" style="left:${pc(l)};width:${pc(r - l)}"></i>${hit ? `<i class="g" style="left:${pc(Math.min(50, o))};width:${pc(Math.abs(o - 50))}"></i>` : ""}<i class="d"></i><i class="o${hit ? " hit" : ""}" style="left:${pc(o)}"></i></div>` }
  function row(x) {
    const g = S.G.get(x.id), M = S.C.model, min = g && g.from ? Math.max(0, Math.round((Date.now() - g.from) / 6e4)) : null, when = `${g && g.f ? g.f.h1 : x.sc} points at the half${min != null ? min > 0 ? `, ${min} min in` : ", just now" : ""}`;
    if (!g || g.bad || !g.v) return `<li><div class="hh-g"><b>${esc(vs(x))}</b><span>${esc(when)}</span></div><p class="hh-n">${esc(g && g.bad || (g && g.none ? "No live number from DraftKings right now." : "Reading the first half…"))}</p></li>`;
    const v = g.v, had = S.d && S.d.today.find(r => !r.paper && r.raw && String(r.raw.gid ?? (r.ref || {}).id) === x.id && !(r.r)), va = VA.has(x.h.nm) || VA.has(x.a.nm), hit = g.hit, live = S.C.on;
    const say = !hit ? "" : va ? `<p class="hh-w">${cap(v.side)} ${g.q.total}, but Virginia's colleges can't be bet here.</p>` : had ? `<p class="hh-w">Points to the ${v.side}. There is already a bet on this game, so no second one.</p>` : `<p class="hh-b"><strong>${cap(v.side)} ${g.q.total}</strong><span>${am(v.price)} · good to ${v.good} · ${Math.round(100 * v.p)}% to win</span><em>${!g.sure ? "checking" : live ? "bet" : "on paper"}</em></p>`;
    return `<li class="${hit && !va && !had ? "hit" : ""}"><div class="hh-g"><b>${esc(vs(x))}</b><span>${esc(when)}</span></div>${ruler(v, M, hit)}<div class="hh-k"><span>DraftKings <b>${g.q.total}</b></span><span>us <b>${one(g.f.total)}</b></span><span class="${hit ? "on" : ""}">${one(Math.abs(v.raw))} ${v.raw >= 0 ? "higher" : "lower"}</span></div>${say}</li>` }
  function eta(x) { if (x.half || x.st === "post" || x.per > 1) return null; if (x.st === "pre") return x.t + 50 * 6e4; const [m, s] = x.clock.split(":").map(Number), left = (m || 0) + (s || 0) / 60; return Date.now() + left * 2.35 * 6e4 }
  function draw() {
    const el = S.el, C = S.C; if (!el || !el.isConnected || !C) return; const m = S.d.meta, ev = S.ev || [], half = ev.filter(x => x.half).sort((a, b) => { const h = x => (S.G.get(x.id) || {}).hit ? 0 : 1; return h(a) - h(b) || a.t - b.t || a.id - b.id }), day = S.day || today();
    const soon = ev.map(x => [eta(x), x]).filter(x => x[0]).sort((a, b) => a[0] - b[0]).slice(0, 3), rec = C.rec || { w: 0, l: 0, u: 0, seen: 0 }, mine = (C.bets || []).filter(b => b.d === day), n = rec.w + rec.l + (rec.p || 0), nx = m.brk || (day < C.start ? C.start : null);
    const idle = !S.ev ? nx ? `No games until ${esc(dateTxt(nx))}.` : "Looking for games…" : !ev.length ? nx ? `No games until ${esc(dateTxt(nx))}.` : "No games today." : ev.every(x => x.st === "post") ? "Today's games are over." : soon.length ? `No game is at the half right now. Next: ${soon.slice(0, 2).map(([t, x]) => `${esc(vs(x))}, about ${clock(Math.max(t, Date.now() + 6e4))}`).join("; ")}.` : "No halftimes left today.";
    const bet = b => `<li class="${b.r || ""}"><b>${b.r ? { W: "Won", L: "Lost", P: "Push" }[b.r] : "Open"}</b><span><strong>${esc(b.side)} ${b.ln}</strong> ${esc(b.g)}</span><small>${am(b.o)} · ${b.h1} at the half · ${b.fin ? `ended on ${b.fin}, we said ${one(b.our)}` : `we say ${one(b.our)}`}</small></li>`, last = mine.length ? [] : (C.bets || []).slice(-4).reverse();
    const html = `<div class="hc-sech"><h2>Halftime <em>totals</em></h2><span class="note">${C.on ? "At the half, our number for the game's points against DraftKings' live one. A gap of 3 points or more is a bet." : "On trial: graded here, not bet yet. At the half, our number for the game's points against DraftKings' live one; a gap of 3 points or more would be a bet."}</span></div>
      ${half.length ? `<ul class="hh-L">${half.map(row).join("")}</ul><p class="hh-key"><i class="k d"></i>DraftKings live<i class="k o"></i>us<i class="k z"></i>too close</p>${soon.length ? `<p class="note">Next: ${soon.slice(0, 2).map(([t, x]) => `${esc(vs(x))}, about ${clock(Math.max(t, Date.now() + 6e4))}`).join("; ")}.</p>` : ""}` : `<div class="hc-wait">${idle}</div>`}
      ${mine.length ? `<ul class="hh-T">${mine.map(bet).join("")}</ul>` : last.length ? `<p class="hh-h">Last ones</p><ul class="hh-T">${last.map(b => bet(b)).join("")}</ul>` : ""}
      <p class="note">${n ? `${C.on ? "So far" : "On paper so far"}: ${rec.w}-${rec.l}${rec.p ? `-${rec.p}` : ""}, <b class="${sgn(rec.u)}">${fmtU(rec.u)}</b>, from ${rec.seen} ${plural(rec.seen, "halftime")}.` : rec.seen ? `No bet yet from ${rec.seen} ${plural(rec.seen, "halftime")}.` : `Starts ${esc(dateTxt(C.start))}.`}</p>
      <details class="more"><summary>How it works<span>and what the past seasons say</span></summary><div class="inner"><p>Books put up a new number in the few minutes of the break, and it follows the score. Ours also reads how the first half was played: shots that fell or didn't, fouls, pace, the referees, and how the second halves of these two teams usually go.</p><p>Same rule on past seasons: ${C.back.live[0]}-${C.back.live[1]} (${(100 * C.back.live[0] / (C.back.live[0] + C.back.live[1])).toFixed(1)}%) at the live prices of DraftKings, Caesars and FanDuel since 2021-22, and ${C.back.old[0].toLocaleString("en-US")}-${C.back.old[1]} on second-half totals from 2009-10 to 2020-21. This season it is ${C.back.now[0]}-${C.back.now[1]} in that test, and closer calls have not paid, so it runs on paper first.</p></div></details>`;
    if (html === S.html && el.firstChild) return; const open = el.querySelector("details[open]"); el.innerHTML = html; S.html = html; if (open) $("details", el).open = true;
    const hd = document.querySelector("#ncaab-today .hc-meta, .hc-page .hc-meta"); if (hd) { let b = hd.querySelector("[data-hh]"); if (half.length && !b) { b = document.createElement("button"); b.className = "hc-on hh-j"; b.dataset.hh = ""; b.onclick = go; hd.append(b) } if (b) { if (half.length) b.textContent = `${half.length} at the half`; else b.remove() } } }
  const go = () => { const e = document.querySelector(".hh"); if (e) scrollTo({ top: e.getBoundingClientRect().top + scrollY - 120, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }) };
  // called by the hoops card each time it draws itself (sports/ncaab.js)
  NCSUN.half = async (el, d) => { const pg = el.parentElement, side = pg && pg.querySelector(".hc-refs"); if (side && (innerWidth >= 980 || !pg.querySelector("[data-next]"))) side.appendChild(el); S.el = el; S.d = d; el.className = "hh"; el.setAttribute("aria-label", "Halftime totals"); S.html = null; if (!S.C) { S.C = await load("ncaab_half.json"); if (!S.C || !S.C.model) { S.C = null; el.remove(); return } } draw(); if (!off() && Date.now() >= S.wait) pull() };
  NCSUN.halfGo = () => {                                                                        // #halftime: the card may still be loading, and it draws itself again when the scores come in
    NCSUN.go("ncaab", "today"); let n = 0, hand = false; const stop = () => { hand = true }; ["wheel", "touchstart", "keydown"].forEach(k => addEventListener(k, stop, { once: true, passive: true }));
    const t = setInterval(() => { if (hand || ++n > 60) return clearInterval(t); if (!document.querySelector(".hh .hc-sech")) return; clearInterval(t); setTimeout(() => hand || go(), 300); setTimeout(() => hand || go(), 1800) }, 200) };

  document.head.insertAdjacentHTML("beforeend", `<style id="half-css">
.hh{display:grid;gap:14px;min-width:0;margin-top:26px;max-width:760px}.hc-refs>.hh{margin-top:14px}.hh p{margin:0}.hh-L,.hh-T{list-style:none;margin:0;padding:0}
.hh-L{background:var(--panel);border:2px solid var(--ink);border-radius:var(--r);box-shadow:4px 4px 0 var(--ink);overflow:hidden}.hh-L li{padding:13px 15px 12px;border-top:1px solid var(--line);display:grid;gap:7px;min-width:0}.hh-L li:first-child{border-top:0}.hh-L li.hit{background:color-mix(in srgb,var(--sun,#FFC93A) 20%,var(--panel))}
.hh-g{display:flex;justify-content:space-between;align-items:baseline;gap:4px 12px;flex-wrap:wrap}.hh-g b{font-weight:700;font-size:15px;line-height:1.3;min-width:0}.hh-g span,.hh-n,.hh-w{color:var(--ink2);font-size:13px;line-height:1.4}
.hh-l{position:relative;height:26px;margin:0 1px}.hh-l i{position:absolute;display:block}.hh-l .t{left:0;right:0;top:10px;height:6px;border-radius:3px;background:var(--line)}.hh-l .z{top:6px;height:14px;border-radius:4px;background:color-mix(in srgb,var(--ink2) 34%,var(--panel))}.hh-l .g{top:10px;height:6px;background:var(--cobalt)}.hh-l .d{left:50%;top:2px;width:3px;height:22px;margin-left:-1.5px;border-radius:1.5px;background:var(--ink)}
.hh-l .o{top:5.5px;width:15px;height:15px;margin-left:-7.5px;border-radius:50%;background:var(--panel);border:3px solid var(--ink2);box-sizing:border-box}.hh-l .o.hit{background:var(--cobalt);border-color:var(--ink)}
.hh-k{display:flex;gap:4px 16px;flex-wrap:wrap;font-size:13px;color:var(--ink2);font-variant-numeric:tabular-nums}.hh-k b{color:var(--ink);font-weight:700}.hh-k span:last-child{margin-left:auto;font-weight:700}.hh-k .on{color:var(--ink)}
.hh-b{display:flex;align-items:baseline;gap:2px 10px;flex-wrap:wrap;padding-top:2px}.hh-b strong{font:400 21px/1.15 var(--display);text-transform:uppercase;letter-spacing:0}.hh-b span{font-size:13.5px;color:var(--ink)}.hh-b em{margin-left:auto;font:800 11.5px/1 var(--body);font-style:normal;letter-spacing:.05em;text-transform:uppercase;border:2px solid var(--ink);border-radius:999px;padding:5px 9px;white-space:nowrap}
.hh-key{display:flex;align-items:center;gap:6px;flex-wrap:wrap;color:var(--ink2);font-size:12.5px}.hh-key .k{display:inline-block;width:11px;height:11px;border-radius:50%;margin-left:12px}.hh-key .k:first-child{margin-left:0}.hh-key .d{width:3px;height:15px;border-radius:2px;background:var(--ink)}.hh-key .o{background:var(--panel);border:3px solid var(--ink2);box-sizing:border-box;width:13px;height:13px}.hh-key .z{width:20px;height:11px;border-radius:4px;background:color-mix(in srgb,var(--ink2) 34%,var(--panel))}
.hh-h{font:800 12px/1 var(--body);letter-spacing:.05em;text-transform:uppercase;color:var(--ink2);padding-top:4px}.hh-T{display:grid;gap:0;background:var(--panel);border:1.5px solid var(--line);border-radius:14px;overflow:hidden}.hh-T li{display:grid;grid-template-columns:54px minmax(0,1fr);gap:2px 10px;padding:10px 14px;border-top:1px solid var(--line);font-size:14.5px;line-height:1.35}.hh-T li:first-child{border-top:0}.hh-T li>b{font-size:13px;color:var(--ink2)}.hh-T li.W>b{color:var(--win)}.hh-T li.L>b{color:var(--loss)}.hh-T small{grid-column:2;color:var(--ink2);font-size:12.8px}
.hh .inner p{font-size:14.5px;line-height:1.55;max-width:66ch}.hh .inner p+p{margin-top:10px}.hh .note b{font-weight:700}
@media (min-width:980px){.hh-L li{padding:14px 18px 13px}}
</style>`);
})();
