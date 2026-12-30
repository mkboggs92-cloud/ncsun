/* College basketball: adapter for ncaab_today.json, ncaab_live.json, ncaab_refs.json, ncaab_paper.json, ncaab_backtest.json
   (written by daily.py, the referee tracker and the cloud pipeline), and the hoops pages.
   [Dec 23, 2026] One list by start time, one number per bet (the win chance), referee bets, live scores with what each bet is worth now. */
(function () {
  const U = NCSUN.u, { $, esc, fmtU, pct, am, lnTxt, dateTxt, timeTxt, load, etToday, addDays, plural, sgn } = U;
  const BOOK = { DK: "DraftKings", CZR: "Caesars", FD: "FanDuel" };
  const CZ = !!(window.NCSUN_FLAGS || {}).czr;      // [Dec 26, 2026] the card is made at Caesars' own numbers (ncsun/BOOK_FOCUS on the PC, ncsun_book.py switches both); 0 = the best of the three, words and backtest included
  const LEVEL = { P: "P4 / Big East", M: "Mid-major", L: "Low-major" };
  const MON = U.MON, DOW = U.DOW;
  const NEW_FROM = "2026-12-23";                     // first day of the current card
  const BE = 11 / 21;                                // break-even at -110
  const isT = r => r.mk === "Total";
  const fixT = rows => { (rows || []).forEach(r => { if (r && r.t === "Totals altitude") r.t = "Totals model play" }); return rows };
  // plain names for what produced a pick (the data files keep the model's own labels)
  const TN = { "Both agree": "Both models agree", "New model": "New model", "Totals model play": "Old card: venue total", "Spread tri-agree": "Old card: 3 signals", "Spread luck + ensemble": "Old card: luck + model", "Totals model score": "Old card: totals model", "Totals tri-agree": "Old card: totals, 3 signals" }, tn = t => TN[t] || t;
  const TIERS = Object.keys(TN);
  const pickTxt = r => isT(r) ? `${r.side} ${r.ln}` : `${r.tm} ${lnTxt(r.ln)}`;
  const evTxt = r => isT(r) ? (r.ha === "N" ? `${r.op} vs ${r.tm}` : `${r.op} at ${r.tm}`) : r.ha === "A" ? `${r.tm} at ${r.op}` : r.ha === "N" ? `${r.tm} vs ${r.op}` : `${r.op} at ${r.tm}`;
  const p100r = p => Math.round(+(100 * p).toFixed(1));             // 0.575 reads 58, as in the email
  const p100 = o => o > 0 ? 100 + o : 100 + 1e4 / -o;             // what a $100 bet pays back
  const to24 = s => { if (!s) return null; const m = String(s).match(/(\d+):(\d+)\s*(am|pm)/i); if (!m) return null; let h = +m[1] % 12; if (/pm/i.test(m[3])) h += 12; return `${String(h).padStart(2, "0")}:${m[2]}` };

  function toRec(r, paper) {
    const g = r.min != null && r.min !== r.ln ? (isT(r) ? String(r.min) : lnTxt(r.min)) : null;
    return { d: r.d, t: r.tip || null, season: r.s, ev: evTxt(r), pick: pickTxt(r), detail: evTxt(r),
      mk: isT(r) ? "Total" : "Spread", tier: tn(r.t), o: r.o, bk: BOOK[r.bk] || r.bk, stake: r.u || 1, r: r.r || null, pl: r.r ? r.p : null, act: r.sc || null, clv: r.clv ?? null, p: r.wp || null,
      limit: g ? `Good to ${g}` : null, worst: g, extra: r.r || paper || !r.wp ? "" : `<b>${p100r(r.wp)}%</b> to win`, ord: -(r.wp || 0), raw: r,
      cl: closeOf(r), paper: !!paper, id: paper ? ["ncaab", "paper", r.d, r.tm, r.op, r.mk, r.t].join("|") : undefined };
  }
  // what we got vs where the line closed (clv is in points, positive = we got the better number)
  function closeOf(r) { if (r.clv == null || r.ln == null || !r.r) return null;
    const c = isT(r) && r.side === "Over" ? r.ln + r.clv : r.ln - r.clv, f = v => isT(r) ? String(v) : lnTxt(v);
    return { got: f(r.ln), closed: f(c), diff: r.clv ? (r.clv > 0 ? "+" : "") + r.clv + (Math.abs(r.clv) === 1 ? " pt" : " pts") : "" } }
  // ESPN's school names in the spelling the card uses ("Arizona State" is "Arizona St." there), so one game reads the same everywhere
  const nm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/Hawai'i/g, "Hawaii").replace(/(\S+) State\b/g, (m, a) => /^N\.?C\.?$/.test(a) ? "N.C. State" : a + " St.");
  // a referee bet as the same kind of record
  function refRec(b) {
    const g = nm(b.g); return { d: b.d, t: b.tip, season: "2026-27", ev: g, pick: `${b.side} ${b.ln}`, detail: g, mk: "Total", tier: "Referee bet", o: b.o, bk: BOOK[b.bk] || b.bk || "DraftKings", stake: 1, r: b.r || null, pl: b.r ? b.p : null, act: b.act != null ? String(b.act) : null,
      p: b.wp, limit: b.good != null && b.good !== b.ln ? `Good to ${b.good}` : null, extra: b.r ? "" : `<b>${p100r(b.wp)}%</b> to win`, ord: -(b.wp || 0), ref: b, raw: { mk: "Total", side: b.side, ln: b.ln, d: b.d, t: "Referee bet", gid: b.id, tot: b.ln, bk: b.bk, o: b.o, ha: "", ct: "", co: "" }, id: ["ncaab", "ref", b.d, b.g, b.side].join("|") } }

  // ------------------------------------------------------------------ live scores and what a bet is worth right now
  const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?groups=50&limit=400&dates=";
  const L = { games: new Map(), asked: new Set(), price: null, at: 0, on: false };
  // in-game model (15,325 games, 2023-26): chance the bet still wins from the pregame line, the score and the time left. See ncsun/cashout.
  function cashModel(M) {
    const PG = M.pg, wgroup = r => r > 600 ? 600 + 120 * Math.ceil((r - 600) / 120) : 60 * Math.ceil(r / 60), mclass = m => [3.5, 6.5, 10.5, 15.5].filter(b => Math.abs(m) >= b).length, hinge = (m, k) => Math.sign(m) * Math.max(Math.abs(m) - k, 0);
    const cell = (q, w, c) => { for (const d of [0, -1, 1, -2, 2, -3, 3, -4, 4]) { const k = w + "_" + (c + d); if (q[k]) return q[k] } return null };
    const cdf = (x, q) => { if (x < q[0]) return 0; if (x > q[q.length - 1]) return 1; let lo = 0, hi = q.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (q[mid] <= x) lo = mid; else hi = mid } if (q[hi] === q[lo]) return PG[hi]; return PG[lo] + (PG[hi] - PG[lo]) * (x - q[lo]) / (q[hi] - q[lo]) };
    const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
    return o => {   // {kind, side, line, closeSp (picked team), closeTot, mine, opp, sec (left in regulation), odds}
      const rem = Math.min(Math.max(30 * Math.round(o.sec / 30), 30), 2400), f = rem / 2400, m = o.mine - o.opp, P = o.mine + o.opp, em = o.kind === "spread" ? -o.closeSp : (o.closeSp == null || isNaN(o.closeSp) ? 8 : Math.abs(o.closeSp)), w = wgroup(rem), c = mclass(m); let mu, q, need;
      if (o.kind === "spread") { mu = dot([1, em, m - em * (1 - f), hinge(m, 10), hinge(m, 20)], M.cm[rem]); q = cell(M.qm, w, c); need = -o.line - m }
      else { const a = Math.abs(m), d = [[3, 6], [6, 10], [10, 15], [15, 20], [20, 99]].map(([lo, hi]) => a > lo && a <= hi ? 1 : 0); mu = dot([1, o.closeTot, P - o.closeTot * (1 - f), ...d, em], M.cp[rem]); q = cell(M.qp, w, c); need = o.line - P }
      let win, push = 0; if (Math.abs(need - Math.round(need)) < 1e-9) { const lo = cdf(need - .5 - mu, q), hi = cdf(need + .5 - mu, q); win = 1 - hi; push = hi - lo } else win = 1 - cdf(need - mu, q);
      if (o.kind === "total" && o.side === "Under") win = 1 - win - push;
      const at = p => { let i = 1; while (i < PG.length - 1 && PG[i] < p) i++; return q[i - 1] + (q[i] - q[i - 1]) * (p - PG[i - 1]) / (PG[i] - PG[i - 1]) }, now = (o.kind === "spread" ? m : P) + mu;
      return { win, push, fair: win * p100(o.odds) + push * 100, rng: [.1, .5, .9].map(p => now + at(p)), at: p => now + at(p), left: rem / 2400 } } }
  NCSUN.cashModel = cashModel;      // viz.js draws a game's win chance with it
  async function pullScores(days) {
    const js = await Promise.all(days.map(d => fetch(ESPN + d.replace(/-/g, "")).then(r => r.ok ? r.json() : null).catch(() => null)));
    if (!js.some(Boolean)) return false;
    js.forEach(j => (j && j.events || []).forEach(e => { const c = (e.competitions || [])[0]; if (!c) return; const s = e.status || {}, ty = s.type || {}, h = c.competitors.find(x => x.homeAway === "home"), a = c.competitors.find(x => x.homeAway === "away"); if (!h || !a) return; const od = (c.odds || []).find(Boolean) || {};
      L.games.set(String(e.id), { state: ty.state, done: !!ty.completed, off: /POSTPONED|CANCELED/.test(ty.name || ""), per: s.period || 0, clock: s.displayClock || "", half: /HALF/.test(ty.name || ""), hs: +h.score || 0, as: +a.score || 0, h: nm(h.team.location || h.team.displayName), a: nm(a.team.location || a.team.displayName), tot: od.overUnder || null, sp: typeof od.spread === "number" ? od.spread : null }) }));
    L.at = Date.now(); return true }
  // {txt, score, win, worth, res} for one bet, or null when there is no live game behind it
  function liveOf(r) {
    const x = r.raw || {}, g = x.gid != null ? L.games.get(String(x.gid)) : null; if (!g || g.off || g.state === "pre" || !g.state) return null;
    const tot = isT(x), home = tot || x.hm === 1 || (x.hm == null && x.ha === "H"), mine = home ? g.hs : g.as, opp = home ? g.as : g.hs, v = tot ? (x.side === "Over" ? 1 : -1) * (g.hs + g.as - x.ln) : mine - opp + x.ln;
    const score = tot ? `${g.a} ${g.as}, ${g.h} ${g.hs} · ${g.hs + g.as} points` : `${home ? g.h : g.a} ${mine}, ${home ? g.a : g.h} ${opp}`;
    if (g.state === "post" || g.done) return { fin: true, txt: g.per > 2 ? "Final (OT)" : "Final", score, short: tot ? `${g.hs + g.as} points` : `${mine}-${opp}`, res: v > 0 ? "W" : v < 0 ? "L" : "P", v };
    const [mm, ss] = g.clock.split(":").map(Number), left = (mm || 0) * 60 + (ss || 0), ot = g.per > 2, sec = g.half ? 1200 : ot ? left : g.per === 1 ? left + 1200 : left;
    const o = { txt: g.half ? "Halftime" : ot ? `Overtime ${g.clock}` : `${g.per === 1 ? "1st" : "2nd"} half ${g.clock}`, score, v };
    if (L.price && !ot) { const cs = tot ? (g.sp != null ? Math.abs(g.sp) : null) : (x.cs != null ? x.cs : x.ln); try { Object.assign(o, L.price({ kind: tot ? "total" : "spread", side: x.side, line: x.ln, closeSp: cs, closeTot: tot ? (g.tot || x.tot || x.ln) : 0, mine: tot ? g.hs : mine, opp: tot ? g.as : opp, sec, odds: x.o || -110 })) } catch (e) { } }
    return o }

  // ------------------------------------------------------------------ pieces of the page
  // win chance as a ring; the tick marks break-even (52.4% at -110)
  function ring(p, cls, sub) {
    if (p == null) return ""; const R = 23, C = 2 * Math.PI * R, a = BE * 2 * Math.PI - Math.PI / 2, x = k => (30 + k * Math.cos(a)).toFixed(1), y = k => (30 + k * Math.sin(a)).toFixed(1), t = p > .995 ? "99+" : p < .005 ? "&lt;1" : p100r(p);
    return `<span class="hc-ring ${cls || ""}" role="img" aria-label="${String(t).replace("&lt;", "under ")} percent ${sub || "to win"}"><svg viewBox="0 0 60 60" aria-hidden="true"><circle class="bg" cx="30" cy="30" r="${R}"/><circle class="fg" cx="30" cy="30" r="${R}" stroke-dasharray="${(C * Math.max(0, Math.min(1, p))).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 30 30)"/><line class="be" x1="${x(18)}" y1="${y(18)}" x2="${x(28)}" y2="${y(28)}"/></svg><b>${t}<i>%</i></b><small>${sub || "to win"}</small></span>`;
  }
  const RES = { W: "Won", L: "Lost", P: "Push" };
  const bksTxt = s => String(s || "").split(" | ").filter(Boolean).map(x => `<span>${esc(x.replace(/^CZR/, "Caesars").replace(/^DK/, "DraftKings").replace(/^FD/, "FanDuel"))}</span>`).join("");
  function crowd(cr) { if (!cr || cr.m == null) return ""; const m = Math.round(cr.m); return `<span class="hc-tag" title="Share of DraftKings money on our side this morning. Tracked, not used to pick.">${m}% of the money with us</span>` }
  // where a bet stands: "wait", "on" or "end" (scores first; the clock when there are none)
  const phase = r => { const l = liveOf(r); if (r.r || l && l.fin) return "end"; if (l) return "on"; if (!r.start) return "wait"; const g = L.games.get(String((r.raw || {}).gid)), t = Date.now() - r.start.getTime(); return t < 0 || g && g.state === "pre" ? "wait" : t < r.hours * 36e5 ? "on" : "end" };
  const tie = r => NCSUN.tie ? NCSUN.tie(r) : "";      // opens the bet's own sheet
  // one bet. The same card for the morning list and the referee bets.
  function card(r, i) {
    const x = r.raw, lv = liveOf(r), res = r.r || (lv && lv.fin ? lv.res : null), inplay = lv && !lv.fin, why = (x.why && x.why.txt || []).slice(0, 2), b = r.ref;
    if (res) {   // finished: one line, the live games below it matter more
      const gm = isT(x) ? esc(r.ev) + ": " : "", fin = r.r ? `${b ? `${gm}${r.act != null ? +r.act : ""} points` : `${gm}${esc(r.act || "")}`}${r.cl ? ` · got ${esc(r.cl.got)}, closed ${esc(r.cl.closed)}` : ""}` : esc(lv.score);
      return `<article class="hc-bet over ${res}"${tie(r)} style="--i:${Math.min(i || 0, 10)}"><div class="hc-what"><h3>${esc(r.pick)}</h3><p class="hc-game">${r.r ? "Final" : esc(lv.txt)}. ${fin}</p></div><span class="hc-res ${res}">${RES[res]}${r.r ? `<small>${fmtU(r.pl || 0)}</small>` : ""}</span></article>`;
    }
    if (!inplay && phase(r) === "end") return `<article class="hc-bet over" style="--i:${Math.min(i || 0, 10)}"><div class="hc-what"><h3>${esc(r.pick)}</h3><p class="hc-game">${esc(String(r.ev).replace(/\.$/, ""))}. Finished; graded in the morning.</p></div></article>`;
    const right = inplay && lv.win != null ? ring(lv.win, lv.win >= BE ? "up" : "dn", "to win now") : ring(r.p);
    const ph = phase(r), blind = !inplay && ph !== "wait";   // started, but no score came through
    const mid = blind ? '<div class="hc-live"><span class="hc-clock">In progress</span></div>' : inplay ? `<div class="hc-live"><span class="hc-clock">${esc(lv.txt)}</span><b>${esc(lv.score)}</b>${lv.fair != null ? `<span class="hc-worth">Worth <b>${(lv.fair / 100).toFixed(2)}u</b> per unit bet right now. Take a cash-out only above that.</span>` : ""}</div>` : "";
    return `<article class="hc-bet${inplay ? " live" : ""}"${tie(r)} style="--i:${Math.min(i || 0, 10)}">
      <div class="hc-what"><h3>${esc(r.pick)}</h3><p class="hc-game">${esc(r.ev)}</p>
        <p class="hc-price">${ph === "wait" && NCSUN.tap && NCSUN.tap.mini(r, `${r.bk} ${am(r.o)}`) || `<b>${esc(r.bk)} ${am(r.o)}</b>`}${r.limit && ph === "wait" ? `<span>${esc(r.limit)}</span>` : ""}${ph === "wait" && NCSUN.lineNow ? NCSUN.lineNow(r) : ""}${(ph === "wait" || ph === "on") && NCSUN.tvTag ? NCSUN.tvTag(r) : ""}</p></div>${right}
      ${mid}
      ${b ? `<p class="hc-why">${b.refs.map(esc).join(", ")}: this crew is worth ${b.sh} points toward the ${esc(b.side.toLowerCase())}.</p>` : why.length ? `<p class="hc-why">${esc(why.map((t, k) => k ? t : t[0].toUpperCase() + t.slice(1)).join("; "))}.</p>` : ""}
      ${ph === "wait" && !b && (x.bks || x.cr) ? `<p class="hc-foot">${bksTxt(x.bks)}${x.ev && r.d === etToday() ? '<span class="hc-tag">Made last night</span>' : ""}${crowd(x.cr)}</p>` : ""}</article>`;
  }
  // bets hung on the track by start time
  function track(rs) {
    const g = new Map(); rs.forEach(r => { const k = r.t || "99:99"; if (!g.has(k)) g.set(k, []); g.get(k).push(r) }); let i = 0;
    return `<ol class="hc-track">${[...g.entries()].map(([t, xs]) => { const ph = xs.map(phase), live = ph.includes("on"), done = !live && ph.every(x => x === "end"); return `<li class="${live ? "live" : done ? "done" : ""}"><div class="hc-time"><b>${t === "99:99" ? "TBA" : esc(timeTxt(t))}</b>${live ? '<span class="hc-on">Live</span>' : ""}</div><div class="hc-cards">${xs.map(r => card(r, i++)).join("")}</div></li>` }).join("")}</ol>`;
  }
  const late = t => !t ? "99" : t < "06:00" ? "9" + t : t, byTip = (a, b) => late(a.t) < late(b.t) ? -1 : late(a.t) > late(b.t) ? 1 : (b.p || 0) - (a.p || 0);
  const rec = s => `${s.w}-${s.l}${s.p ? "-" + s.p : ""}`;
  function strip(sp, d) {
    const g = d.live.filter(r => r.status === "graded").sort(NCSUN.byTime), s = NCSUN.stats(g), cv = NCSUN.clvStats(g), R = d.meta.refs, rs = R && R.rec, wp = s.n ? s.w / s.n : 0; if (!g.length) return "";
    return `<div class="hc-strip"><a href="#ncaab-live" data-go="ncaab-live"><small>Season</small><b>${rec(s)}</b><em class="${sgn(s.u)}">${fmtU(s.u)}</em><span>${pct(wp)} wins</span></a>
      <a href="#ncaab-live" data-go="ncaab-live" class="hc-sp"><small>Last ${Math.min(60, g.length)} bets</small>${NCSUN.spark(g.slice(-60), 170, 44)}</a>
      ${rs ? `<a href="#ncaab-live" data-go="ncaab-live"><small>Referee bets</small><b>${rs.w}-${rs.l}</b><em class="${sgn(rs.u)}">${fmtU(rs.u)}</em><span>included, since Dec 22</span></a>` : ""}
      <a href="#ncaab-live" data-go="ncaab-live"><small>Vs the closing line</small><b class="${sgn(cv.avg)}">${cv.avg > 0 ? "+" : ""}${(cv.avg || 0).toFixed(2)}</b><em>points</em><span>better number on ${cv.n ? Math.round(100 * cv.beat / cv.n) : 0}% of bets</span></a></div>`;
  }

  const dayWord = d => d === addDays(etToday(), 1) ? "Tomorrow" : dateTxt(d).split(",")[0];
  function drawToday(sp, el) {
    el.innerHTML = `<div class="hc-page"><p class="note">Loading the card…</p></div>`; const box = el.firstElementChild;
    NCSUN.data(sp).then(d0 => {
      let d, m, nx, mine, refs, isToday; const take = x => { d = x; m = d.meta; nx = m.tomorrow; mine = d.today.filter(r => !r.paper && !r.ref && !(nx && r.d === nx.d)).sort(byTip); refs = (m.refs ? m.refs.today : []).slice().sort(byTip); isToday = m.date === etToday() }; take(d0);
      const paint = () => {
        const all = mine.concat(refs), lives = all.filter(r => phase(r) === "on").length, n = mine.length, day = m.date ? dateTxt(m.date) : "";
        const head = `<header class="hc-head"><div><div class="kicker">${esc(day || dateTxt(etToday()))} · College hoops</div><h1>${n ? `${n} ${plural(n, "bet")} <em>${isToday ? "today" : dateTxt(m.date).split(",")[0]}</em>` : "No bets <em>today</em>"}</h1>
          <p class="lede">${n ? `One unit each${m.book ? " at " + m.book : ""}, earliest game first. Take the number shown or better; past “good to”, skip it.${m.early ? " Made last night; the 5:15 AM email adds any other game that clears the bar." : ""}` : esc(m.emptyTxt)}</p></div>
          <div class="hc-meta">${m.mode === "best" && m.date >= NEW_FROM && m.date <= "2026-12-29" ? '<a class="hc-new" href="#ncaab-how" data-go="ncaab-how">New: fewer, stronger bets</a>' : ""}${m.posted ? `<span><i class="dot" style="background:var(--win)"></i>Posted ${esc(m.posted)}</span>` : ""}${lives ? `<button class="hc-on" data-golive>${lives} live now</button>` : ""}${nx ? `<button class="hc-nx" data-gonext>${nx.recs.length} up for ${esc(dayWord(nx.d).replace("Tom", "tom"))}</button>` : m.noneYet ? `<span>${esc(dayWord(m.noneYet.d))}: no bets yet, ${m.noneYet.n} games checked at ${esc(m.noneYet.at)}</span>` : ""}${n ? '<button class="ghost" data-copy>Copy list</button>' : ""}${NCSUN.picture && mine.some(r => phase(r) === "wait") ? '<button class="ghost" data-pic="open:ncaab">Picture</button>' : ""}</div></header>`;
        const nxFirst = !mine.some(r => phase(r) !== "end"), nextSec = nx ? `<section class="hc-next" data-next><div class="hc-sech"><h2>${esc(dayWord(nx.d))}'s bets, <em>early</em></h2><span class="note">${esc(dateTxt(nx.d))}. Posted ${esc(nx.at)}. The 5:15 AM email adds any other game that clears the bar.</span></div>${NCSUN.tap ? NCSUN.tap.load(nx.recs.slice().sort(byTip)) : ""}${track(nx.recs.slice().sort(byTip))}<button class="ghost" data-copynext>Copy list</button></section>` : "";
        const err = d.error ? `<div class="banner err"><b>Couldn't load</b><span>The card didn't load. Check your connection and refresh; nothing here should be read as "no bets".</span></div>` : "";
        const old = m.mode === "old" ? `<div class="banner"><b>Old card</b><span>The new model had no answer this morning, so today's bets come from the old rules.</span></div>` : "";
        const rr = m.refs || {}, rep = rr.replay || {}, open = refs.length;
        const refSec = `<section class="hc-refs"><div class="hc-sech"><h2>Referee <em>bets</em></h2><span class="note">Crews are announced about an hour before tip. A bet shows up here, and by email, as soon as one qualifies. If the card already has a bet on the game, that is the only one.</span></div>
          ${open ? track(refs) : `<div class="hc-wait">${m.brk ? `No games until ${esc(dateTxt(m.brk))}.` : isToday || !n ? "None yet today. Most show up between late morning and 10 PM." : "None for this card."}</div>`}
          ${rep.w ? `<p class="note">Live since Dec 22: ${rr.rec.w}-${rr.rec.l}, ${fmtU(rr.rec.u)}. ${rr.bar > 7 ? "Since Dec 30 only the stronger half is bet. That rule," : "The same rule"} replayed from Nov 1 to Dec 21, at the price when each crew was posted: ${rep.w}-${rep.l} (${pct(rep.w / (rep.w + rep.l))}), ${fmtU(rep.u)}${rr.bar > 7 && rr.back ? `; over the five seasons before, ${pct(rr.back.w / (rr.back.w + rr.back.l))}` : ""}. <a href="#ncaab-how" data-go="ncaab-how">How it works</a></p>` : ""}</section>`;
        const left = (m.left || []).length ? `<details class="more hc-left"><summary>Left off today<span>${m.left.length} ${plural(m.left.length, "bet")} the old card would have made; tracked, not bet</span></summary><div class="inner"><ul class="hc-ul">${m.left.map(x => `<li><b>${esc(x.bet)}</b> ${esc(x.g)}<span>${esc(timeTxt(x.tip))}</span></li>`).join("")}</ul></div></details>` : "";
        box.innerHTML = head + strip(sp, d) + err + old + `<div class="hc-cols${nx ? nxFirst ? " nx1" : " nx2" : ""}"><div class="hc-main">${n ? (NCSUN.tap ? NCSUN.tap.load(mine) : "") + track(mine) : m.near ? `<div class="hc-wait">${m.graded} games graded. The closest was ${esc(m.near[1])} at ${pct(m.near[0])}; a bet needs ${pct(m.bar ? m.bar[0] : .575)}.</div>` : ""}${n ? "" : lastDays(d)}${NCSUN.slate ? "<div data-slate></div>" : ""}${!n && NCSUN.wild ? "<div data-wild></div>" : ""}${left}</div>${refSec}${nextSec}</div>${NCSUN.half ? "<section data-half></section>" : ""}<div data-paper></div>`;
        const list = (rs, d_) => [`Hoops, ${d_}: ${rs.length} ${plural(rs.length, "bet")}, 1 unit each`].concat(rs.map(r => `${timeTxt(r.t)}  ${r.pick}${isT(r.raw) ? " (" + r.ev + ")" : ""}  ${r.bk} ${am(r.o)}${r.limit ? ", " + r.limit.toLowerCase() : ""}`)).join("\n");
        const cp = $("[data-copy]", box); if (cp) cp.onclick = e => U.copyText(list(mine, day), e.target, "Copy list"); const cn = $("[data-copynext]", box); if (cn) cn.onclick = e => U.copyText(list(nx.recs.slice().sort(byTip), dateTxt(nx.d)), e.target, "Copy list");
        const gn = $("[data-gonext]", box); if (gn) gn.onclick = () => $("[data-next]", box).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" });
        const gl = $("[data-golive]", box); if (gl) gl.onclick = () => { const x = $(".hc-track>li.live", box); if (x) x.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "center" }) };
        paperBox($("[data-paper]", box), d); const hh = $("[data-half]", box); if (hh) NCSUN.half(hh, d).catch(() => hh.remove()); const sl = $("[data-slate]", box); if (sl) NCSUN.slate(sl, d).catch(() => sl.remove()); const wl = $("[data-wild]", box); if (wl) NCSUN.wild(wl, d.live.filter(r => r.status === "graded")).catch(() => wl.remove());
      };
      sp.redrawCard = paint; sp.onData = x => { take(x); paint() }; paint(); liveLoop(() => mine.concat(refs), paint);      // onData: a new bet or grade shows up without a refresh
    });
  }
  // live scores: only while one of our games is on (or about to be) and the page is in front; every 45 seconds
  const begun = r => r.raw.gid != null && r.start && Date.now() > r.start.getTime() - 6e4, due = rs => rs.some(r => { const g = L.games.get(String(r.raw.gid)); return begun(r) && Date.now() - r.start.getTime() < 5 * 36e5 && !(g && g.done) });
  async function pull(rs) {
    const days = [...new Set(rs.filter(r => r.raw.gid != null).map(r => r.d))].filter(d => d >= addDays(etToday(), -1)).sort().slice(-2); if (!days.length) return false;
    if (!L.price) { const M = await load("ncaab_ingame.json"); if (M) L.price = cashModel(M) } return pullScores(days) }
  function liveLoop(rs, paint) {
    if (L.on) return; L.on = true;
    const go = async force => { if (document.hidden || !(force || due(rs()))) return; if (await pull(rs())) paint() };
    if (rs().some(begun)) go(true);
    setInterval(() => go(false), 45000); document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - L.at > 3e4) go(false) });
  }
  // for Home (home.js): fresh scores for these bets when a game is on, and where one bet stands. Shares the scoreboard with this page.
  async function scores(rs) {
    const open = rs.filter(begun), id = r => String(r.raw.gid), fresh = open.some(r => !L.games.has(id(r)) && !L.asked.has(id(r)));       // asked: a game ESPN does not list is looked for once
    if (open.length && Date.now() - L.at > 4e4 && (fresh || due(open)) && await pull(open)) open.forEach(r => L.asked.add(id(r))); return L.at }
  function homeLive(r) { const g = L.games.get(String((r.raw || {}).gid)); if (g && g.state === "pre") return { pre: true }; const l = liveOf(r); return l && { fin: l.fin, txt: l.txt, score: l.score, short: l.short, res: l.res || null, win: l.win, worth: l.fair, rng: l.rng, at: l.at, left: l.left, v: l.v } }
  function paperBox(el, d) {
    const m = d.meta, sp = NCSUN.byId.ncaab, op = m.openPaper || [], gr = m.paperGraded || []; if (!op.length && !gr.length) return;
    const grp = [["Left off since Dec 23 (old card's picks)", r => / \(old card - not bet\)$/.test(r.raw.t)], ["Virginia schools (can't be bet here)", r => / \(VA - not bet\)$/.test(r.raw.t)], ["Everything else we test", r => !/ \((old card|VA) - not bet\)$/.test(r.raw.t)]];
    el.innerHTML = `<details class="more"><summary>Tracked on paper<span>ideas we grade in public but never bet</span></summary><div class="inner"><div class="tbl"><table><thead><tr><th>Group</th><th>Today</th><th>W-L</th><th>Units</th></tr></thead><tbody>${grp.map(([n, f]) => { const s = NCSUN.stats(gr.filter(f)), o = op.filter(f).length; return s.n || o ? `<tr><td style="white-space:normal">${esc(n)}</td><td>${o || "–"}</td><td class="mono">${s.n ? rec(s) : "–"}</td><td class="${sgn(s.u)}">${s.n ? fmtU(s.u) : "–"}</td></tr>` : "" }).join("")}</tbody></table></div></div></details>`;
  }

  // ------------------------------------------------------------------ season page
  function weekBars(rows) {
    const g = new Map(); rows.forEach(r => { const x = new Date(r.d + "T12:00:00"); x.setDate(x.getDate() - (x.getDay() + 6) % 7); const k = x.toISOString().slice(0, 10); if (!g.has(k)) g.set(k, []); g.get(k).push(r) });
    const ks = [...g.keys()].sort(), S = ks.map(k => NCSUN.stats(g.get(k))), mx = Math.max(1, ...S.map(s => Math.abs(s.u)));
    return `<div class="hc-weeks" style="--n:${ks.length}">${ks.map((k, i) => { const s = S[i], h = Math.abs(s.u) / mx * 44; return `<div title="Week of ${esc(dateTxt(k))}: ${rec(s)}, ${fmtU(s.u)}"><b class="${sgn(s.u)}">${fmtU(s.u)}</b><i><u class="${s.u >= 0 ? "up" : "dn"}" style="height:${h.toFixed(0)}px"></u></i><small>${esc(dateTxt(k).replace(/^\w+, /, ""))}</small><span>${rec(s)}</span></div>` }).join("")}</div>`;
  }
  function dayList(rows) {
    const g = new Map(); rows.forEach(r => { if (!g.has(r.d)) g.set(r.d, []); g.get(r.d).push(r) }); const ks = [...g.keys()].sort().reverse();
    const row = k => { const rs = g.get(k).slice().sort(byTip), s = NCSUN.stats(rs); return `<details class="hc-day"><summary><b>${esc(dateTxt(k))}</b><span class="hc-pips">${rs.map(r => `<i class="${r.r}"></i>`).join("")}</span><em>${rec(s)}</em><strong class="${sgn(s.u)}">${fmtU(s.u)}</strong></summary><ul>${rs.map(r => `<li class="${r.r}"${tie(r)}><b>${RES[r.r] || r.r}</b><span><strong>${esc(r.pick)}</strong> ${esc(r.ev)}</span><small>${am(r.o)} · ${r.ref ? `${r.act} points` : esc(r.act || "")}${r.cl ? ` · got ${esc(r.cl.got)}, closed ${esc(r.cl.closed)}` : ""}</small><em class="${sgn(r.pl)}">${fmtU(r.pl || 0)}</em></li>`).join("")}</ul>${NCSUN.replay && rs.length > 1 && k >= "2026-11" ? `<button type="button" class="ghost" data-replay="${k}">Replay this day</button>` : ""}</details>` };
    return ks.slice(0, 10).map(row).join("") + (ks.length > 10 ? `<details class="more"><summary>Earlier days<span>${ks.length - 10} more</span></summary><div class="inner" style="gap:0">${ks.slice(10).map(row).join("")}</div></details>` : "");
  }
  function lastDays(d) {   // no bets today: how the last three days went
    const g = d.live.filter(r => r.status === "graded"), ds = [...new Set(g.map(r => r.d))].sort().slice(-3); if (!ds.length) return "";
    return `<section style="display:grid;gap:16px;min-width:0"><div class="hc-sech"><h2>Latest <em>results</em></h2><span class="note">tap a day for its bets</span></div><div class="panel">${dayList(g.filter(r => ds.includes(r.d)))}</div></section>`;
  }
  function versus(v) {   // the Dec 23 change, judged in public: this card's bets against what the old card would have bet
    if (!v || !(v.new[0] + v.new[1] + v.old[0] + v.old[1])) return "";
    const side = (n, [w, l, p, u], c) => `<div class="${c}"><small>${n}</small><b>${w}-${l}${p ? "-" + p : ""}</b><strong class="${sgn(u)}">${fmtU(u)}</strong></div>`;
    return `<div class="panel"><div class="lab-head"><h2>New card, old card</h2><span class="note">both since December 23</span></div><div class="hc-vs">${side("this card", v.new, "on")}${side("old card, on paper", v.old, "")}</div><p class="note">The old card is still worked out every morning and graded, but not bet. This is how we'll know whether the change was right.</p></div>`;
  }
  function drawSeason(sp, el, head) {
    el.innerHTML = head("2026-27 · real bets only", "The <em>season</em>", "Every bet posted here, graded at the book and price shown when it went up, one unit each. Nothing from the backtest is mixed in.") + `<div class="stack" data-s><p class="note">Loading…</p></div>`;
    NCSUN.data(sp).then(d => {
      const body = $("[data-s]", el), allR = d.live.filter(r => r.status === "graded").sort(NCSUN.byTime), cardR = allR.filter(r => !r.ref), refR = allR.filter(r => r.ref), newR = cardR.filter(r => r.d >= NEW_FROM && r.raw.wp != null);
      const SETS = refR.length ? [["all", "All bets", allR], ["card", "The card", cardR]] : [["all", "All bets", cardR]]; if (newR.length) SETS.push(["new", "Since the Dec 23 change", newR]); if (refR.length) SETS.push(["ref", "Referee bets", refR]); let cur = "all";
      if (!cardR.length) { body.innerHTML = '<div class="banner"><b>Boarding</b><span>No graded bets yet.</span></div>'; return }
      body.innerHTML = `${SETS.length > 1 ? `<div class="viewtog hc-sets" role="group" aria-label="Which bets">${SETS.map(([k, n, r]) => `<button data-k="${k}" aria-pressed="${k === cur}">${esc(n)}<small>${r.length}</small></button>`).join("")}</div>` : ""}<div class="kpis" data-kp></div><p class="note" data-ln hidden style="margin:-6px 2px 0">Luck removed: what these bets would have won had both teams hit their threes and free throws at the usual rate. It settles about twice as fast as the record, so it is the better early test.</p><div class="panel"><div class="lab-head"><h2>The ride</h2><span class="note">units won, bet by bet</span></div><div data-ride></div></div><div class="panel" data-hp></div>${versus(d.meta.vs)}
        <div class="hc-two"><div class="panel"><div class="lab-head"><h2>By week</h2></div><div data-wk></div></div><div class="panel"><div class="lab-head"><h2>Against the closing line</h2></div><div data-cl></div></div></div>
        <div class="panel"><div class="lab-head"><h2>Day by day</h2><span class="note">tap a day for its bets</span></div><div data-dy></div></div>
        <details class="more" data-lab><summary>Slice it yourself<span>by pick type, side, month, book and more, with the full bet log</span></summary><div class="inner"><div class="stack" data-lb></div></div></details>`;
      const draw = () => { const rows = SETS.find(s => s[0] === cur)[2], s = NCSUN.stats(rows), cv = NCSUN.clvStats(rows), xs = rows.filter(r => r.raw && r.raw.x != null), lf = xs.length >= Math.max(20, .8 * rows.length) ? xs.reduce((a, r) => a + r.raw.x, 0) / xs.length : null;
        $("[data-kp]", body).innerHTML = `<div><small>Record</small><b>${rec(s)}</b><span>${pct(s.wp)} wins</span></div><div><small>Units</small><b class="${s.u >= 0 ? "pos" : "neg"}">${fmtU(s.u)}</b><span>at one unit a bet</span></div><div><small>Return</small><b class="${s.roi >= 0 ? "pos" : "neg"}">${s.roi >= 0 ? "+" : "−"}${Math.abs(100 * s.roi).toFixed(1)}%</b><span>${s.n < 100 ? "small sample" : "per unit bet"}</span></div>${lf == null ? "<div><small>Break-even</small><b>52.4%</b><span>needed at -110</span></div>" : `<div><small>Luck removed</small><b>${(100 * lf).toFixed(1)}%</b><span>wins; 52.4% breaks even</span></div>`}`;
        $("[data-ln]", body).hidden = lf == null;
        NCSUN.coaster($("[data-ride]", body), rows, sp); if (NCSUN.luck) { const old = $(".luck", body); if (old) old.remove(); NCSUN.luck($("[data-hp]", body) || $("[data-ride]", body).parentElement, rows, sp) } if (NCSUN.road) { const old = $(".rd", body); if (old) old.remove(); NCSUN.road($(".luck", body) || $("[data-ride]", body).parentElement, rows, sp) } if (NCSUN.moves) NCSUN.moves($(".hc-two", body), rows, sp); $("[data-wk]", body).innerHTML = weekBars(rows); $("[data-dy]", body).innerHTML = dayList(rows);
        $("[data-cl]", body).innerHTML = cv.n ? `<div class="hc-close"><div><b class="${sgn(cv.avg)}">${cv.avg > 0 ? "+" : ""}${cv.avg.toFixed(2)}</b><span>points better than the close, on average</span></div><div class="hc-split" role="img" aria-label="${cv.beat} better, ${cv.tied} same, ${cv.worse} worse"><i class="up" style="flex:${cv.beat}">${cv.beat}</i>${cv.tied ? `<i class="same" style="flex:${cv.tied}">${cv.tied}</i>` : ""}<i class="dn" style="flex:${cv.worse}">${cv.worse}</i></div><div class="hc-key"><span>better number</span><span>same</span><span>worse</span></div></div><p class="note">We bet in the morning and the line keeps moving until tip. Getting a better number than the last one, more often than not, is the best early sign that the model is seeing something real.</p>` : `<p class="note">The referee bets go in within an hour of tip, so there is no closing line to compare yet.</p>` };
      body.addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (!b) return; cur = b.dataset.k; body.querySelectorAll("[data-k]").forEach(x => x.setAttribute("aria-pressed", x === b)); draw() });
      $("[data-lab]", body).addEventListener("toggle", e => { const x = $("[data-lb]", body); if (e.target.open && !x.dataset.on) { x.dataset.on = 1; NCSUN.lab(x, cardR, "ncaab-lv", "2026-27", sp) } });
      let nar = innerWidth < 600; addEventListener("resize", () => { const n2 = innerWidth < 600; if (n2 !== nar) { nar = n2; draw() } }); draw(); const hp = $("[data-hp]", body); if (NCSUN.paths) NCSUN.paths(hp, allR, false).catch(() => hp.remove()); else hp.remove();
    });
  }

  NCSUN.register({
    id: "ncaab", clvFront: true, clvUnit: " pts", icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M6 5.5c3 3.5 3 9.5 0 13M18 5.5c-3 3.5-3 9.5 0 13"/></svg>', name: "College hoops", short: "Hoops", tag: "Hoops", navName: "College hoops",
    defaultTime: "19:00", durationH: 2.5, seasonLabel: "2026-27", evInSub: false, tierOrder: TIERS.map(tn), finishedText: "Final · graded in the morning",
    minN: 75, defaultDim: "tier", searchHint: "Search a team", drawCard: drawToday, drawLive: drawSeason,
    afterDoc(el) { const x = el.querySelector("[data-surf]"); if (x) NCSUN.surface ? NCSUN.surface(x).catch(e => { console.error("surface", e); x.remove() }) : x.remove() },
    afterRecord(body, g) { const rd = body.querySelector(".kpis + .panel"); if (!NCSUN.paths || !rd) return; const x = document.createElement("div"); x.className = "panel hpp"; rd.after(x); NCSUN.paths(x, g, true).catch(() => x.remove()) },
    watch: ["ncaab_today.json", "ncaab_refs.json", "ncaab_tomorrow.json"], scores, liveOf: homeLive, gameKey: r => r.raw.gid != null ? String(r.raw.gid) : null,
    clv: { fmt: c => c == null ? "–" : (c > 0 ? "+" : "") + c.toFixed(2), label: "avg points", title: "Average points vs the closing line" },
    car: '<circle cx="-12" cy="-19" r="5.5" fill="var(--ball)" stroke="var(--ink)" stroke-width="1.6"/>',
    labels: { card: "Today", live: "Season", record: "Backtest" },
    recordHead: { kicker: "Backtest · 2022-23 to 2025-26", h1: "How it would have <em>done</em>", label: "4 seasons",
      lede: "The current card, replayed on four past seasons. Each season was predicted by a model trained only on the seasons before it, using what was known at 5 AM on game day, at " + (CZ ? "Caesars' own number and price" : "the best real price at DraftKings, Caesars or FanDuel") + ". Simulated, not a live record; expect less live." },
    dims: {
      tier: { n: "Pick type", f: r => tn(r.t), order: TIERS.map(tn) },
      mkt: { n: "Market", f: r => isT(r) ? "Totals" : "Spreads", order: ["Spreads", "Totals"] },
      wp: { n: "Win chance", f: r => r.wp == null ? "Before Dec 23" : r.wp < .575 ? "56-57.4%" : r.wp < .59 ? "57.5-58.9%" : r.wp < .605 ? "59-60.4%" : "60.5%+", order: ["56-57.4%", "57.5-58.9%", "59-60.4%", "60.5%+", "Before Dec 23"] },
      season: { n: "Season", f: r => r.s },
      fav: { n: "Spread side", f: r => isT(r) ? "Total" : (r.ln < 0 ? "Favorite" : r.ln > 0 ? "Underdog" : "Pick'em"), order: ["Favorite", "Pick'em", "Underdog", "Total"] },
      ou: { n: "Over / under", f: r => isT(r) ? r.side : "Spread", order: ["Over", "Under", "Spread"] },
      line: { n: "Spread size", f: r => { if (isT(r)) return "Total"; const l = r.ln; return l <= -10 ? "Fav 10+" : l <= -5 ? "Fav 5-9.5" : l < 0 ? "Fav 0.5-4.5" : l === 0 ? "Pick'em" : l < 5 ? "Dog 0.5-4.5" : l < 10 ? "Dog 5-9.5" : l < 15 ? "Dog 10-14.5" : "Dog 15+" }, order: ["Fav 10+", "Fav 5-9.5", "Fav 0.5-4.5", "Pick'em", "Dog 0.5-4.5", "Dog 5-9.5", "Dog 10-14.5", "Dog 15+", "Total"] },
      venue: { n: "Home / away", f: r => isT(r) ? (r.ha === "N" ? "Total, neutral" : "Total") : (r.ha === "H" ? "Home" : r.ha === "A" ? "Away" : "Neutral"), order: ["Home", "Away", "Neutral", "Total", "Total, neutral"] },
      lvl: { n: "Team level", f: r => LEVEL[r.ct] || "Unknown", order: [LEVEL.P, LEVEL.M, LEVEL.L] },
      conf: { n: "Conference game", f: r => r.cg ? "Conference" : "Non-conference", order: ["Conference", "Non-conference"] },
      total: { n: "Game total", f: r => r.tot == null ? "No total" : r.tot <= 130 ? "130 or less" : r.tot <= 140 ? "130.5-140" : r.tot <= 150 ? "140.5-150" : "150.5+", order: ["130 or less", "130.5-140", "140.5-150", "150.5+", "No total"] },
      month: { n: "Month", f: r => MON[+r.d.slice(5, 7) - 1], order: ["Nov", "Dec", "Jan", "Feb", "Mar", "Apr"] },
      dow: { n: "Day", f: r => DOW[new Date(r.d + "T12:00:00").getDay()], order: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] },
      tip: { n: "Tip time (ET)", f: r => !r.sl ? "Unknown" : r.sl.startsWith("after") ? "Before 5pm" : r.sl.startsWith("even") ? "5-8:30pm" : "8:30pm+", order: ["Before 5pm", "5-8:30pm", "8:30pm+", "Unknown"] },
      book: { n: "Book", f: r => BOOK[r.bk] || r.bk },
      odds: { n: "Price", f: r => r.o > -110 ? "Better than -110" : r.o === -110 ? "-110" : "Worse than -110", order: ["Better than -110", "-110", "Worse than -110"] },
      gp: { n: "Games played", f: r => r.gp == null ? "Unknown" : r.gp < 10 ? "5-9" : r.gp < 20 ? "10-19" : "20+", order: ["5-9", "10-19", "20+", "Unknown"] },
      clv: { n: "Vs closing line", f: r => r.clv == null ? "No close near tip" : r.clv > 0 ? "Beat the close" : r.clv < 0 ? "Worse than close" : "Tied", order: ["Beat the close", "Tied", "Worse than close", "No close near tip"] },
    },
    filters: ["mkt", "tier", "wp", "season", "fav", "ou", "venue", "lvl", "conf", "month", "book"],
    badge: r => `<span class="tbadge ${r.ref ? "fade" : r.raw && r.raw.t === "Both agree" ? "ml" : ""}">${esc(r.tier)}</span>`,
    cells: r => { const c = [["Bet at", am(r.o), r.bk]]; if (r.worst != null) c.push(["Good to", r.worst, "past that, skip it"]); if (r.p) c.push(["Win chance", p100r(r.p) + "%", `needs ${(100 / (1 + (r.o > 0 ? r.o / 100 : 100 / -r.o))).toFixed(1)}% at ${am(r.o)}`]); return c },
    why: r => { if (r.ref) return { head: "Why", notes: [`${r.ref.refs.join(", ")}: this crew is worth ${r.ref.sh} points toward the ${r.ref.side.toLowerCase()}.`] }; const w = r.raw.why; if (!w || !w.txt || !w.txt.length) return null; return { head: "Why", notes: w.txt.map(t => t[0].toUpperCase() + t.slice(1)) } },
    async load() {
      const [day, live, paper, refs, eve] = await Promise.all([load("ncaab_today.json"), load("ncaab_live.json"), load("ncaab_paper.json"), load("ncaab_refs.json"), load("ncaab_tomorrow.json")]), now = etToday();
      // bets made the evening before: their own list until midnight, then the day's card until the 5 AM run takes them over
      let T = day || { picks: [] }, E = eve && eve.date && eve.date > (T.date || "") && (eve.picks || []).length ? eve : null, early = false; if (E && E.date <= now) { T = Object.assign({ vs: T.vs }, E); E = null; early = true }
      fixT(T.picks); fixT(live || []); if (E) fixT(E.picks);
      if (!T.nxt && eve && eve.nxt && eve.date > (T.date || "")) T = Object.assign({}, T, { nxt: eve.nxt });      // the 9 PM run already knows that tomorrow has no games
      const sp = NCSUN.byId.ncaab, P = (paper || []).map(r => toRec(r, true)), openPaper = P.filter(r => !r.r && r.d >= (T.date || etToday()));
      const picks = (T.picks || []).map(r => toRec(r)), nx = E ? E.picks.map(r => NCSUN.finish(toRec(r), sp)) : [], lv = (live || []).filter(r => r.r === "W" || r.r === "L" || r.r === "P").map(r => toRec(r));   // [Dec 10] .map(toRec) passed the row index as "paper": every graded pick but the first was hidden from Home
      const date = T.date || null, posted = T.posted ? `${date} ${to24(T.posted) || "05:20"}` : null;
      const RB = (refs && refs.bets || []).map(b => NCSUN.finish(refRec(b), sp)), refDay = RB.some(r => r.d === now) || !date || date === now ? now : date;
      const brk = T.nxt && addDays(T.nxt, -1) > now ? T.nxt : null;      // no games for a day or more (Christmas): the next day with some
      const meta = { date, brk, posted: posted ? timeTxt(posted.slice(11)) : null, mode: T.mode || null, bar: T.bar || null, near: T.near || null, vs: T.vs || null, graded: T.n || 0, book: BOOK[T.book] || null, left: T.left || [], early, tomorrow: E ? { d: E.date, at: timeTxt(to24(E.posted) || "21:15"), recs: nx } : null, noneYet: eve && eve.n && eve.date > now && !(eve.picks || []).length ? { d: eve.date, at: timeTxt(to24(eve.posted) || "18:05"), n: eve.n } : null,
        refs: refs ? { rec: refs.rec, replay: refs.replay, back: refs.back, bar: refs.bar, all: RB, today: RB.filter(r => r.d === refDay) } : null,
        emptyTxt: brk ? `No games until ${dateTxt(brk)}. The first bets for it post ${dateTxt(addDays(brk, -1))}, about 6:05 PM ET.` : T.mode && !T.n ? "No games to bet today. The next bets post about 6:05 PM ET, and 5:15 AM on game days." : "Nothing reached the bar this morning. The next bets post about 6:05 PM ET, and 5:15 AM on game days.",
        health: { ok: true, what: picks.length ? "Card posted" : "Last card", at: posted, note: "Posts about 6:05 PM the evening before and 5:15 AM ET" },
        next: brk ? `next bets ${dateTxt(addDays(brk, -1))}, about 6:05 PM ET` : "next bets about 6:05 PM ET", cadence: "about 6:05 PM and 5:15 AM ET", nextAt: T.nxt && addDays(T.nxt, -1) > now ? `${addDays(T.nxt, -1)} 18:05` : null, openPaper, paperGraded: P.filter(r => r.r === "W" || r.r === "L" || r.r === "P") };
      return { today: picks.concat(nx, RB.filter(r => !r.r && r.d >= addDays(now, -1)), openPaper), live: lv.concat(RB.filter(r => r.r)), meta };   // graded referee bets count in the season, on Home and on the models' track
    },
    async loadRecord() { const bt = fixT(await load(CZ ? "ncaab_backtest_czr.json" : "ncaab_backtest.json") || []); return bt.map(r => toRec(r)) },
    how: `<div class="stack hc-doc"><div><div class="kicker">How it works</div><h1>One number per <em>bet</em></h1>
      <p class="lede">Every evening about 6, and again at 5 in the morning, the model works out how likely each side and each total is to beat its line. Only the best few become bets.</p></div>
    <div class="ridemap hc-stops">
      <div class="panel stop"><h3>Grade every game</h3><p>About 50 facts go in, all known before tip: how lucky each team's shooting has been, how its rating has moved since preseason, the matchup on the boards and in turnovers, what its players have done in their careers, rest, the arena, and where the line has been. One number comes out: the chance the bet wins.</p></div>
      <div class="panel stop"><h3>Keep the best</h3><p>At the usual price you need 52.4% to break even. A bet here needs 57.5%. It needs 56% when our older rules, built separately, land on the same side. That is one to four bets on most days and four to ten on a Saturday, never more than 8 (16 on Saturdays).</p></div>
      <div class="panel stop"><h3>Bet it early</h3><p>Most games have a number by 6 the evening before${CZ ? "." : ", and it is usually kinder than the one at 5 AM: bets made then won 61.6% in past seasons, against 59.1% for the same games at 5 AM."} So tomorrow's bets go up about 6:05 PM and the morning adds the rest. ${CZ ? "Each is made at Caesars, at its own number and price. Waiting rarely pays: by 5 AM that number was worse on 53% of the evening's bets in past seasons and better on 14%. Each is listed with" : "Each is listed at Caesars when its number is close to the best one, else at the best of DraftKings, Caesars and FanDuel, with"} the last number still worth taking: two points away in the evening, one in the morning.</p></div>
      <div class="panel stop"><h3>Watch the refs</h3><p>Some referees call far more fouls than others. More fouls mean more free throws and more points. The three names go up about an hour before tip. When a crew moves the total enough, and the morning number doesn't argue, it's a bet, unless the card already has one on that game.${CZ ? " Caesars' total is looked up at that moment, and that is the number we take." : ""}</p></div>
      <div class="panel stop"><h3>Know what it's worth</h3><p>During a game each open bet shows its chance of winning right now, from the score, the time left and the pregame line, and what each unit bet is worth. A cash-out offer above that number is a good one.</p></div>
      <div class="panel stop"><h3>Grade it in public</h3><p>Every bet is graded at the price shown when it went up, win or lose, and compared with where the line closed. Posted bets never change.</p></div>
    </div>
    <div class="panel"><div class="lab-head"><h2>Fewer bets, better <em>return</em></h2><span class="note">the card changed on December 23, 2026</span></div>
      <div class="tbl"><table class="hc-ev"><thead><tr><th>Seasons</th><th>This card</th><th>Old card</th></tr></thead><tbody>
<tr><td style="white-space:normal">2015-16 to 2020-21</td><td><b>58.4%</b><br><span class="note">1,021-728, +11.4% return</span></td><td><b>54.8%</b><br><span class="note">2,374-1,961, +4.5% return</span></td></tr><tr><td style="white-space:normal">2021-22</td><td><b>58.3%</b><br><span class="note">247-177, +11.2% return</span></td><td><b>53.3%</b><br><span class="note">391-343, +1.7% return</span></td></tr><tr><td style="white-space:normal">2022-23 to 2025-26, real prices</td><td><b>60.9%</b><br><span class="note">852-548, +16.0% return</span></td><td><b>59.1%</b><br><span class="note">1,685-1,168, +12.5% return</span></td></tr>${CZ ? '<tr><td style="white-space:normal">The same four seasons at Caesars alone, where the bets are made now</td><td><b>60.4%</b><br><span class="note">681-447, +15.2% return</span></td><td></td></tr>' : ""}<tr><td style="white-space:normal">This season, Nov 19 to Dec 21</td><td><b>58.6%</b><br><span class="note">89-63, +11.4% return, replayed</span></td><td><b>55.1%</b><br><span class="note">136-111, +5.0% return, real bets</span></td></tr>
      </tbody></table></div>
      <p class="note">Each season was predicted only from earlier ones. The old card made about twice as many bets and earned less on each, in every row. Its rules were chosen on 2022-23 to 2025-26, so that row flatters it. With every input that was picked by looking at these seasons taken out, this card still won 57%, 56%, 61% and 59%.</p></div>
    <div class="grid2">
      <div class="panel flat prose"><h3>What to expect</h3><p>Somewhere around 56 to 58% on the card is a fair hope, not the 60% of the backtest. Referee bets got pickier on December 30: about half as many, each worth more. Bets that good won 61% over five replayed seasons and 69% in this season's replay; 57% is a fair hope there.</p><p>Luck is loud. A bettor who is right 57% of the time still has 100-bet stretches at 50%, and losing months. The season page is the record that counts.</p></div>
      <div class="panel flat prose"><h3>What it doesn't bet</h3><ul>
        <li>Games where either team has played fewer than five. Everything we tried that early lost money.</li>
        <li>Two bets on one game. The card goes first; a referee bet is only made on a game it left alone.</li>
        <li>Virginia's college teams, which can't be bet in Virginia. They are tracked on paper.</li>
        <li>A referee bet without all three names, or when two sources list different crews.</li>${CZ ? "<li>A referee bet Caesars has no good number for: no total on the game, or one that has already moved.</li>" : ""}</ul></div>
    </div></div>`,
    hood: `<div class="stack hc-doc"><div><div class="kicker">Under the hood · model specification</div><h1>The <em>engine</em> room</h1>
      <p class="lede">The math behind the card. Everything is computed point-in-time: a game's inputs use only what was known before 5:00 AM ET on game day.</p></div>
    <div class="panel" data-surf></div>
    <div class="hood">
      <div class="panel eq"><h3>01 · Point-in-time features</h3>
        <p>Season-to-date team statistics are cumulative sums with the current game removed, so game <i>g</i> never sees its own box score.</p>
        <div class="mbox"><math display="block"><msubsup><mi>S</mi><mrow><mi>t</mi></mrow><mrow><mo>(</mo><mi>g</mi><mo>)</mo></mrow></msubsup><mo>=</mo><munderover><mo>∑</mo><mrow><mi>j</mi><mo>=</mo><mn>1</mn></mrow><mrow><mi>g</mi><mo>−</mo><mn>1</mn></mrow></munderover><msub><mi>s</mi><mrow><mi>t</mi><mo>,</mo><mi>j</mi></mrow></msub><mspace width="1em"/><mtext>(cumsum − current)</mtext></math></div>
        <p class="note">KenPom ratings come from the dated daily archive; Barttorvik from its time-machine snapshots. League baselines come from the prior season only. Both teams need at least 5 prior games.</p></div>

      <div class="panel eq"><h3>02 · Bayesian-shrunk zone luck</h3>
        <p>For zone <i>z</i> ∈ {rim, mid, three} with <i>m</i> makes on <i>a</i> attempts, expected rate shrinks toward the prior-season league rate with pseudo-count <i>k<sub>z</sub></i>:</p>
        <div class="mbox"><math display="block"><msub><mover><mi>p</mi><mo>^</mo></mover><mi>z</mi></msub><mo>=</mo><mfrac><mrow><msub><mi>m</mi><mi>z</mi></msub><mo>+</mo><msub><mi>k</mi><mi>z</mi></msub><msubsup><mi>p</mi><mi>z</mi><mtext>lg</mtext></msubsup></mrow><mrow><msub><mi>a</mi><mi>z</mi></msub><mo>+</mo><msub><mi>k</mi><mi>z</mi></msub></mrow></mfrac><mspace width="1.2em"/><msub><mi>Λ</mi><mtext>off</mtext></msub><mo>=</mo><munder><mo>∑</mo><mi>z</mi></munder><msub><mi>v</mi><mi>z</mi></msub><mspace width=".2em"/><msub><mi>a</mi><mi>z</mi></msub><mrow><mo>(</mo><mfrac><msub><mi>m</mi><mi>z</mi></msub><msub><mi>a</mi><mi>z</mi></msub></mfrac><mo>−</mo><msub><mover><mi>p</mi><mo>^</mo></mover><mi>z</mi></msub><mo>)</mo></mrow></math></div>
        <p class="note"><i>v<sub>z</sub></i> = point value (2, 2, 3). Offense <i>k</i> = 100 / 150 / 250; defense <i>k</i> = 200 / 400 / 1,500. Net luck = Λ<sub>off</sub> − Λ<sub>def</sub> per game; the game signal is home minus away. Tails are fixed at the 19th / 81st percentiles of a held-out season.</p></div>

      <div class="panel eq"><h3>03 · Rating drift</h3>
        <div class="mbox"><math display="block"><msub><mi>D</mi><mi>t</mi></msub><mo>=</mo><msubsup><mtext>AdjEM</mtext><mi>t</mi><mtext>today</mtext></msubsup><mo>−</mo><msubsup><mtext>AdjEM</mtext><mi>t</mi><mtext>pre</mtext></msubsup><mspace width="1.2em"/><msub><mi>D</mi><mtext>game</mtext></msub><mo>=</mo><msub><mi>D</mi><mtext>home</mtext></msub><mo>−</mo><msub><mi>D</mi><mtext>away</mtext></msub></math></div>
        <p class="note">Faded at the 15% tails. For totals, the analogue is scoring-environment drift (offense + defense efficiency vs preseason) and KenPom's preseason projected total vs the line.</p></div>

      <div class="panel eq"><h3>04 · One win chance per side</h3>
        <p>Each input is standardized, clipped at five standard deviations and given one weight. The sum is already in log-odds, so the chance that the favored side of the bet wins is:</p>
        <div class="mbox"><math display="block"><mi>s</mi><mo>=</mo><munder><mo>∑</mo><mi>j</mi></munder><msub><mi>w</mi><mi>j</mi></msub><mfrac><mrow><msub><mi>x</mi><mi>j</mi></msub><mo>−</mo><msub><mi>μ</mi><mi>j</mi></msub></mrow><msub><mi>σ</mi><mi>j</mi></msub></mfrac><mspace width="1.4em"/><mi>P</mi><mo>(</mo><mtext>win</mtext><mo>)</mo><mo>=</mo><mfrac><mn>1</mn><mrow><mn>1</mn><mo>+</mo><msup><mi>e</mi><mrow><mo>−</mo><mo>|</mo><mi>s</mi><mo>|</mo></mrow></msup></mrow></mfrac></math></div>
        <div class="tbl"><table><thead><tr><th>Market</th><th class="l">Inputs</th></tr></thead><tbody>
          <tr><td>Spreads (21)</td><td class="l" style="white-space:normal">shooting luck, season and last five; rating slide since preseason; our ratings against the line; recent form; shot quality; rebounding, turnover and three-point matchups; players' career shooting and value; players out last game; rest; the line against its own history</td></tr>
          <tr><td>Totals (29)</td><td class="l" style="white-space:normal">shooting luck; scoring and pace against preseason; our ratings against the total; offense, defense and pace levels; threes, free throws, rebounds, turnovers; altitude, neutral site, arena and road history; how recent totals landed</td></tr></tbody></table></div>
        <p class="note">Spread inputs are home minus away, so swapping the teams flips the answer exactly and no home bias can creep in.</p></div>

      <div class="panel eq"><h3>05 · How the weights are fit</h3>
        <p>Two regularized fits on every season before the one being predicted (2011-12 on), averaged: ridge regression on the cover margin, clipped at 25 points, and logistic regression on whether it covered.</p>
        <div class="mbox"><math display="block"><mover><mi>β</mi><mo>^</mo></mover><mo>=</mo><munder><mo>argmin</mo><mi>β</mi></munder><msubsup><mrow><mo>‖</mo><mi>y</mi><mo>−</mo><mi>X</mi><mi>β</mi><mo>‖</mo></mrow><mn>2</mn><mn>2</mn></msubsup><mo>+</mo><mi>α</mi><msubsup><mrow><mo>‖</mo><mi>β</mi><mo>‖</mo></mrow><mn>2</mn><mn>2</mn></msubsup><mo>,</mo><mspace width=".6em"/><mi>α</mi><mo>=</mo><mn>2,000</mn></math></div>
        <p class="note">The scale that turns scores into log-odds comes only from seasons the weights had not seen. Boosted trees and larger ensembles were tested beside it; they added a little in some seasons and took it back in others, so the simple version runs.</p></div>

      <div class="panel eq"><h3>06 · Decision rule</h3>
        <div class="mbox"><math display="block"><mtext>bet</mtext><mo>⇔</mo><mi>P</mi><mo>≥</mo><mn>0.575</mn><mspace width=".8em"/><mtext>or</mtext><mspace width=".8em"/><mo>(</mo><mi>P</mi><mo>≥</mo><mn>0.56</mn><mspace width=".5em"/><mtext>and an old rule agrees</mtext><mo>)</mo></math></div>
        <p>Tomorrow's games that have a number at 6 PM are decided then, by the 57.5% rule alone; every other game is decided at 5 AM. A team that plays that same evening waits for the morning, because its numbers will change.</p>
        <p>One bet per game, the likelier of side and total. At most 8 on a weekday and 16 on a Saturday. ${CZ ? "The chance is worked out at Caesars' own number, and both sides need a price there." : "Both sides need a price at DraftKings, Caesars or FanDuel."} If the model has no answer in the morning, the old card runs instead and the page says so.</p>
        <p class="note">Raising the bar past this point did not raise the return in testing; it only dropped bets.</p></div>

      <div class="panel eq"><h3>07 · The old rules, now a second opinion</h3>
        <p>Through December 22, 2026 the card came from rules: fade the luckier shooting team when an ensemble agrees, with or without the rating slide; overs at altitude; and a totals ensemble at 1.25 standard deviations. Once the new win chance is known they add little by themselves, but a bet both like has been a touch better than either alone.</p>
        <p class="note">Everything the old card would still bet is graded on paper every day, so the two can be compared.</p></div>

      <div class="panel eq"><h3>08 · Referee crews</h3>
        <p>Every official carries a running estimate of how many extra free throws his games have, beyond what the two teams normally shoot. It starts at zero, moves slowly and is updated after each game since 2007-08. A crew's effect <i>c</i> is the sum of its three, turned into log-odds of the over. It is joined with the morning totals score <i>m</i>:</p>
        <div class="mbox"><math display="block"><msub><mi>s</mi><mtext>ref</mtext></msub><mo>=</mo><mn>1.15</mn><mspace width=".15em"/><mi>c</mi><mo>+</mo><mn>0.85</mn><mspace width=".15em"/><mi>m</mi></math></div>
        <p>It is a bet when the crew alone is worth 3% or more, the two together 7% or more, and both point the same way.</p>
        <p class="note">2021-22 to 2025-26, at real prices inside the last hour: 1,754-1,216, +13.5%. ${CZ ? "At Caesars alone, where its total is looked up when a crew makes a bet: 1,192-823, +12.9%. " : ""}Leaving out games the card already had a bet on changes nothing. Giving each game another game's crew from the same day wipes the edge out.</p></div>

      <div class="panel eq"><h3>09 · What a bet is worth mid-game</h3>
        <p>For every 30 seconds of regulation, 15,325 games say how the rest of the game usually goes, given the pregame line, the score and the pace so far. That gives a win chance <i>P</i> and a push chance <i>P</i><sub>0</sub>, and a one-unit bet that pays back <i>R</i> units is worth:</p>
        <div class="mbox"><math display="block"><mi>V</mi><mo>=</mo><mi>P</mi><mo>·</mo><mi>R</mi><mo>+</mo><msub><mi>P</mi><mn>0</mn></msub></math></div>
        <p class="note">Checked on a season it had not seen: bets it called 25%, 45% and 75% won 25%, 44% and 74%. It does not see foul trouble, injuries or who has the ball, and it stops at overtime. Scores come from ESPN.</p></div>

      <div class="panel eq"><h3>10 · Grading, closing line and luck</h3>
        <p>Payout per unit from American odds <i>o</i>, and closing-line value in points for a spread bet at line ℓ<sub>b</sub> against close ℓ<sub>c</sub>:</p>
        <div class="mbox"><math display="block"><mi>π</mi><mo>(</mo><mi>o</mi><mo>)</mo><mo>=</mo><mrow><mo>{</mo><mtable><mtr><mtd><mi>o</mi><mo>/</mo><mn>100</mn></mtd><mtd><mi>o</mi><mo>&gt;</mo><mn>0</mn></mtd></mtr><mtr><mtd><mn>100</mn><mo>/</mo><mo>|</mo><mi>o</mi><mo>|</mo></mtd><mtd><mi>o</mi><mo>&lt;</mo><mn>0</mn></mtd></mtr></mtable></mrow><mspace width="1.4em"/><mtext>CLV</mtext><mo>=</mo><mi>s</mi><mo>·</mo><mo>(</mo><msub><mi>ℓ</mi><mi>b</mi></msub><mo>−</mo><msub><mi>ℓ</mi><mi>c</mi></msub><mo>)</mo></math></div>
        <p>A slice's edge is scored against the 51% no-skill baseline at best price; with many slices tested, the bar is the 95th percentile of the simulated maximum:</p>
        <div class="mbox"><math display="block"><mi>Z</mi><mo>=</mo><mfrac><mrow><mover><mi>p</mi><mo>^</mo></mover><mo>−</mo><mn>0.51</mn></mrow><msqrt><mrow><mn>0.25</mn><mo>/</mo><mi>n</mi></mrow></msqrt></mfrac><mspace width="1.2em"/><msup><mi>Z</mi><mo>*</mo></msup><mo>=</mo><msub><mi>Q</mi><mn>0.95</mn></msub><mrow><mo>(</mo><munder><mo>max</mo><mi>k</mi></munder><msubsup><mi>Z</mi><mi>k</mi><mtext>null</mtext></msubsup><mo>)</mo></mrow><mo>≈</mo><mn>3.0</mn></math></div>
        <p class="note">Random sides at the best price win about 51%.</p></div>
    </div></div>`,
  });
})();
