/* NFL props: adapter for nfl_today.json, nfl_live.json, nfl_backtest.json, nfl_status.json, nfl_monitor.json, nfl_parlays.json
   (written by nfl_auto.py). [2026-12-24] one list: a receiving under and a DraftKings defense bet (sacks or tackles + assists) a game, a third only at 18% value. [2026-12-26] up to four bets when a game is on by itself. [2026-12-28] the third from 10%.
   [2026-12-25] In bad weather the best quarterback passing-yards under of the game joins (weather_bets.py, mk "pass").
   "This week" is drawn here (page below); the record, backtest and home cards use app.js. Phone first. */
(function () {
  const U = NCSUN.u, { $, esc, pct0, am, dateTxt, timeTxt, load, sgn, copyText } = U;
  const DOW = U.DOW, MON = U.MON, toDec = U.toDec, plural = U.plural;
  const BOOK = { draftkings: "DraftKings", fanduel: "FanDuel", betmgm: "BetMGM", williamhill_us: "Caesars", betrivers: "BetRivers", espnbet: "ESPN Bet", fanatics: "Fanatics" };
  const MKT = { rec: "Receptions", yds: "Receiving yards", tkl: "Tackles + assists", sack: "Sacks", pass: "Passing yards", td: "Anytime TD" };
  const WORD = { rec: "receptions", yds: "receiving yards", tkl: "tackles + assists", sack: "sacks", pass: "passing yards" };
  const SHORT = { rec: "rec", yds: "yds", tkl: "tackles + assists", sack: "sacks", pass: "pass yds" };
  const FAMS = ["Receiving", "Tackles", "Sacks", "Bad weather"], FAM = r => r.mk === "td" ? "Anytime TD (paper)" : r.mk === "tkl" ? "Tackles" : r.mk === "sack" ? "Sacks" : r.mk === "pass" ? "Bad weather" : "Receiving";
  const wxTxt = x => [x.r >= .03 ? x.t <= 33 ? "snow" : "rain" : "", `${x.t}°F`, x.w >= 8 ? `wind ${x.w} mph` : ""].filter(Boolean).join(", ");
  const POS = { QB: "Quarterbacks", WR: "Wide receivers", TE: "Tight ends", RB: "Running backs", FB: "Running backs", LB: "Linebackers", EDGE: "Edge rushers", DT: "Defensive tackles", CB: "Cornerbacks", S: "Safeties" };
  const minus = s => String(s).replace(/^-/, "−"), odds = o => minus(am(o));
  const uTxt = x => x === 0.5 ? "½u" : x === 0.25 ? "¼u" : (+x).toString() + "u";
  const u2 = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v || 0).toFixed(2) + "u";
  const n1 = x => x == null ? "–" : Math.abs(x) >= 20 ? String(Math.round(x)) : (+x).toFixed(1);
  // the worst price that is still a bet: 2 points of win chance below ours, never better than the posted price
  const minPrice = (p, dec) => { const q = (p || 0) - 0.02; if (q <= 0) return null; const d = Math.min(1 / q, dec || Infinity); return d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1)) };
  const chance = R => R.ph ?? R.p, decOf = R => R.dec || toDec(R.o), value = R => chance(R) && decOf(R) ? 100 * (chance(R) * decOf(R) - 1) : null;
  const betTxt = R => R.mk === "td" ? "Anytime TD" : `${R.sd === "under" ? "Under" : "Over"} ${R.ln} ${WORD[R.mk]}`;
  const actTxt = R => R.act == null ? null : R.mk === "td" ? (R.act > 0 ? "scored" : "no TD") : R.mk === "sack" ? (R.act === 1 ? "1 sack" : `${R.act || "no"} sacks`) : `${R.act} ${R.mk === "yds" || R.mk === "pass" ? "yds" : R.mk === "rec" ? (R.act === 1 ? "catch" : "catches") : R.act === 1 ? "tackle" : "tackles"}`;
  let D = {};                    // what load() read, for the page

  // what the book closed at next to what we took, in the fields the other sports use ("got -114, closed -122"); a moved line shows the two lines instead
  const closeOf = r => { const c = r.cl; if (!c) return null; const same = c.o != null; return { got: same ? am(c.was ?? r.o) : String(r.ln), closed: same ? am(c.o) : String(c.ln), diff: r.clv ? (r.clv > 0 ? "+" : "−") + Math.abs(100 * r.clv).toFixed(1) + "%" : "" } };

  // ---------------------------------------------------------------- one row -> the record app.js uses (home, record, backtest)
  function toRec(r) {
    const dec = decOf(r), worst = chance(r) && !r.paper ? minPrice(chance(r), dec) : null;
    return { d: r.d, t: r.kick || null, season: String(r.ses), ev: r.gm, pick: r.mk === "td" ? `${r.pk} anytime TD (paper)` : `${r.pk} ${r.sd} ${r.ln} ${SHORT[r.mk]}`, detail: [r.pos, r.tm].filter(Boolean).join(", "),
      mk: MKT[r.mk] || r.mk, tier: MKT[r.mk] || r.mk, o: r.o, bk: BOOK[r.bk] || r.bk, stake: r.su ?? 1, p: r.p, m: r.m, e: null, r: r.r || null, pl: r.r ? (r.u || 0) : null, act: actTxt(r), clv: r.clv ?? null, cl: closeOf(r),
      posted: r.locked || null, limit: worst != null ? `Take ${odds(worst)} or better` : null, worst, ord: r.slate === "Primetime" ? 1 : 0, raw: r };
  }
  // the reasons behind a bet, in words and bars
  function whyOf(R) {
    const c = R.cx || {}, w = (R.why || []).filter(x => !(["WR", "TE"].includes(R.pos) && /carr/.test(x.label || "")));
    const items = w.slice(0, 4).map(x => ({ label: x.label, v: x.v, pts: x.pts, txt: (x.pts > 0 ? "+" : "−") + Math.abs(x.pts).toFixed(0) + "%" }));
    let line = "";
    if (R.mk === "sack") line = c.mu != null ? `We project ${(+c.mu).toFixed(2)} sacks${c.sh ? ` on ${pct0(c.sh)} of the snaps` : ""}. ${R.ln < 0.5 ? "No sack wins, half a sack loses." : `${R.ln < 1 ? "One sack loses, half a sack wins." : ""}`}` : "";
    else if (R.mk === "tkl") line = c.mu != null ? `We project ${n1(c.mu)} tackles + assists${c.sh ? ` on ${pct0(c.sh)} of the snaps` : ""}${c.mm != null ? `. The line is priced for about ${n1(c.mm)}` : ""}.` : "";
    else if (R.mk === "pass") { const x = (c.fl || []).find(x => x.k === "wx"); line = x ? `Bad weather: ${wxTxt(x)}. That usually costs a quarterback about ${x.d}% of his yards, and the books take off only a third of it.` : "" }
    else if (c.mu != null) line = `We project ${n1(c.mu)} ${R.mk === "rec" ? "catches" : "yards"}${c.mm != null ? `. The line is priced for about ${n1(c.mm)}` : ""}.`;
    const notes = [line].filter(Boolean);
    const fl = c.fl || [], old = fl.find(x => x.k === "age"), rep = fl.some(x => x.k === "listed"), form = fl.find(x => x.k === "form");      // the facts in the price
    if (old && rep) notes.push(`He is ${old.n} and on the injury report. Lines run high for both.`);
    else if (old) notes.push(`He is ${old.n}. Lines run high for receivers 30 and older.`);
    else if (rep) notes.push("He is on the injury report. Lines run high for players who are, even when they play.");
    const wx = R.mk !== "pass" && fl.find(x => x.k === "wx"); if (wx) notes.push(`Bad weather: ${wxTxt(wx)}. Receivers' lines come down too little on days like this.`);
    if (form) notes.push(`He went over his line in ${form.o} of his last ${form.n} games. Lines run high after a run like that.`);
    if (R.note) notes.push(`News: ${R.note}`);
    if ((c.fl || []).some(x => x.k === "missed" || x.k === "exit")) notes.push("Coming off an injury: check that he is active and not limited.");
    return notes.length || items.length ? { head: "Why", notes, items } : null;
  }
  const cellsOf = r => { const R = r.raw, dec = decOf(R), v = value(R), c = [["Our chance", pct0(chance(R)), "to win"], ["Price needs", dec ? pct0(1 / dec) : "–", `at ${odds(R.o)}`]]; if (v != null) c.push(["Value", (v > 0 ? "+" : "−") + Math.abs(v).toFixed(0) + "%", "per unit bet", v > 0 ? "pos" : "neg"]); return c };

  // ---------------------------------------------------------------- the week's kickoff windows
  const etNow = () => { const p = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()).forEach(x => p[x.type] = x.value); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}` };
  const addMin = (d, t, k) => { const [y, mo, da] = d.split("-").map(Number), [h, mi] = t.split(":").map(Number), x = new Date(Date.UTC(y, mo - 1, da, h, mi) + k * 6e4), z = n => String(n).padStart(2, "0"); return `${x.getUTCFullYear()}-${z(x.getUTCMonth() + 1)}-${z(x.getUTCDate())} ${z(x.getUTCHours())}:${z(x.getUTCMinutes())}` };
  const dow = d => { const x = new Date(d + "T12:00:00"); return isNaN(x) ? "" : DOW[x.getDay()] };
  const kickTxt = (d, k) => `${dow(d)} ${timeTxt(k)}`;
  function windows(T) {
    const now = etNow(), W = new Map(), WS = T.windows || [], missed = new Set(T.missed || []);
    for (const w of WS) if (w.d && w.kick) W.set(w.d + " " + w.kick, { d: w.d, kick: w.kick, games: [...(w.games || [])], lock: w.lock });
    for (const g of T.slate || []) { const k = g.d + " " + g.kick; if (!W.has(k)) W.set(k, { d: g.d, kick: g.kick, games: [], lock: g.lock }); const x = W.get(k).games; if (!x.includes(g.gm)) x.push(g.gm) }
    return [...W.values()].sort((a, b) => a.d + a.kick < b.d + b.kick ? -1 : 1).map(w => {
      const ws = WS.find(x => x.d === w.d && x.kick === w.kick) || {}, at = `${w.d} ${w.kick}`, name = kickTxt(w.d, w.kick);
      const st = missed.has(name) || ws.status === "missed" ? "missed" : ws.status === "done" ? "done" : ws.status === "failed" ? "failed" : now < addMin(w.d, w.kick, -85) ? "ahead" : now < addMin(w.d, w.kick, -25) ? "locking" : "done";
      return Object.assign(w, { at, st, name, lockTxt: w.lock || kickTxt(...addMin(w.d, w.kick, -80).split(" ")), what: w.games.length <= 2 ? w.games.map(g => g.replace(/ @ /g, "\u00a0@\u00a0")).join(", ") : `${w.games.length} games` });
    });
  }

  // ---------------------------------------------------------------- "This week"
  const tally = rows => { let w = 0, l = 0, u = 0, k = 0; rows.forEach(r => { if (r.r === "W") w++; else if (r.r === "L") l++; u += r.pl || 0; if (r.r === "W" || r.r === "L") k += r.stake || 0 }); return { w, l, u, k, n: w + l } };
  const recU = t => `${t.w}-${t.l}, ${u2(t.u)}`;
  // [Dec 26, 2026] the book's own link: opens it with the bet (or all legs of a boost slip) on the slip. Gone at kickoff.
  // Mark: "could you launch the app though instead of the mobile site?" On an iPhone DraftKings' app claims its web link; FanDuel's opens by its own scheme; Caesars' claims the address with the state in it.
  const PHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const appLink = u => !PHONE ? u : u.replace(/^https:\/\/(?=va\.sportsbook\.fanduel\.com\/)/, "fanduelsportsbook://").replace(/^https:\/\/sportsbook\.caesars\.com\/\?(selectionIds=[^&]+)&dl=betslip$/, "https://sportsbook.caesars.com/us/va/bet/betslip?$1");
  const goLink = (u, label, cls) => /^https:\/\/(sportsbook\.(draftkings|caesars)|va\.sportsbook\.fanduel)\.com\//.test(u || "") ? `<a class="go${cls || ""}" href="${esc(appLink(u))}" rel="noopener">${esc(label)}</a>` : "";
  // [Dec 28, 2026, Mark: "there should be an add all button for each sportsbook that just preloads them all"] one button per book with every bet of this kickoff that can be had there (links.py loads); he types the stakes and places them
  const loadsOf = rs => rs.some(r => !r.r && r.status !== "live" && r.status !== "finished") ? (D.T.load || []).filter(x => x.d === rs[0].d && x.kick === rs[0].raw.kick) : [];
  const byHand = rs => rs.some(r => !r.r && r.status !== "live" && r.status !== "finished" && r.raw.mk === "tkl" && (r.raw.bk === "williamhill_us" || (r.raw.czx || {}).o != null)) ? "Caesars takes tackles only by hand: open the game there and look for tackles + assists." : "";
  const loadHTML = (L, rs) => { const tk = byHand(rs); if (!L.length) return tk ? `<p class="note">${tk}</p>` : ""; const say = x => (x.of === 1 ? "Load it" : x.n === x.of ? (x.n === 2 ? "Load both" : `Load all ${x.n}`) : `Load ${x.n} of ${x.of}`) + ` in ${BOOK[x.bk] || "the book"}`, dif = L.flatMap(x => (x.dif || []).map(y => `${esc(y.pk)} ${esc(y.sd)} ${+y.ln} at ${BOOK[x.bk]}${y.gt ? ` (good to ${odds(y.gt)})` : ""}`));
    return `<div class="nf-load">${L.map(x => goLink(x.lk, say(x), " wide")).join("")}<p class="note">${L.every(x => x.n === 1) ? "" : `Place them as singles, ${uTxt(rs[0].stake)} each, not as a parlay. `}Skip one if its price is worse than "good to".${L.length > 1 || L.some(x => x.n < x.of) ? " Take each bet at one book only." : ""}${dif.length ? ` Another number there: ${dif.join(", ")}.` : ""}${tk ? " " + tk : ""}</p></div>` };
  // [Dec 28, 2026, Mark: "for any pick we should have a load in Caesar's option even if it's not the best line and just call out the gap somewhere"] the same bet at Caesars (links.py): czr clears our bar there, czx
  // does not (past = worse than its good to). Tackles come with the number but without a link to the slip (sgo.py): they open Caesars' page of the game.
  // The same evening: "if the odds are close and available, go Caesar's. If it's a decent gap, put them both on there and call it out" (book_rule.py): what still stands at another book has a real gap (gap, past).
  const czLine = R => { const z = R.czr || R.czx; if (!z || z.o == null) return ""; const a = z.lk ? goLink(z.lk, "Load in Caesars", " in") : goLink(z.ev, "Open the game in Caesars", " in");
    return `<br>${z.gap || z.past ? '<b class="gap">Gap:</b> Caesars has ' : "Caesars: "}${z.ln === R.ln ? "" : `<b>${esc(R.sd)} ${+z.ln}</b> at `}${odds(z.o)}, ${z.past ? `<b class="neg">past good to (${odds(z.gt)})</b>` : `good to ${odds(z.gt)}`}${a ? `<br>${a}` : ""}` };
  function betHTML(r, soft) {
    const R = r.raw, live = r.status === "live", fin = r.status === "finished", cells = cellsOf(r), why = NCSUN.whyChart(whyOf(R)), res = r.r === "W" ? "w" : r.r === "L" ? "l" : r.r ? "p" : live ? "live" : fin ? "fin" : "open";
    const right = r.r ? `<b class="${res === "w" ? "pos" : res === "l" ? "neg" : ""}">${r.r === "W" ? "Won" : r.r === "L" ? "Lost" : r.r === "P" ? "Push" : "Void"}</b><span>${esc(r.act || "")}</span><small>${u2(r.pl)}</small>`
      : `<b class="mono">${odds(R.o)}</b>${!live && !fin && goLink(R.lk, r.bk, soft === true ? " soft" : "") || `<span>${esc(r.bk)}</span>${live || fin ? "" : goLink(R.gl, "Open game", soft === true ? " soft" : "")}`}<small>${r.worst != null ? `good to ${odds(r.worst)}` : ""}</small>`;
    return `<details class="nf-bet ${res}"><summary><span class="who"><b>${esc(R.pk)}</b><span>${esc(betTxt(R))}</span><small>${esc(R.gm)}${live ? ' · <i class="on">in progress</i>' : fin ? " · waiting on the result" : r.r ? ` · ${esc(kickTxt(R.d, R.kick))}` : ""}${res === "open" ? czLine(R) : ""}</small></span><span class="px">${right}</span></summary>
      <div class="body"><div class="nf-nums">${cells.map(c => `<div><small>${esc(c[0])}</small><b class="${c[3] || ""}">${esc(c[1])}</b><span>${esc(c[2])}</span></div>`).join("")}</div>${why}
      <p class="note">${uTxt(r.stake)} at ${esc(r.bk)} ${odds(R.o)}. Posted ${esc(U.stampTxt(R.locked))} ET and graded at this price.</p></div></details>`;
  }
  function slipHTML(e) {
    const v = e.view || {}, res = e.result === "W" ? "Won" : e.result === "L" ? "Lost" : e.result ? "Void" : "", n = x => x == null ? "–" : minus(x > 0 ? "+" + x : String(x)), need = v.need != null ? v.need : e.min0 > 2 ? Math.round((e.min0 - 1) * 100) : null;
    return `<article class="nf-slip${res ? " " + res.toLowerCase() : ""}"><header><b>${esc(v.book || BOOK[e.book] || "")}</b><span>${esc(e.kind === "cross" ? "different games" : e.gm || "")}</span>${res ? `<em class="tag ${res === "Won" ? "w" : res === "Lost" ? "l" : "small"}">${res}</em>` : ""}</header>
      <ol>${(v.legs || []).map(x => `<li>${esc(x)}</li>`).join("")}</ol>
      <div class="take"><small>With the boost on</small><b>${n(need)} or better</b></div>${v.note ? `<p class="note">${esc(v.note)}</p>` : ""}${!res && kickMs(e) > Date.now() ? goLink(v.lk, `Open this slip in ${v.book || BOOK[e.book] || "the app"}`, " wide") : ""}</article>`;
  }
  // Mark's own slips, owner view only (open the site once with #owner)
  const REAL_SLIPS = [
    { wk: 10, gm: "NE @ DET", bk: "Caesars", legs: "Sam LaPorta O4.5 rec + O42.5 yds; Jameson Williams O3.5 rec + O56.5 yds", am: 525, boost: 0.5, r: "L" },
    { wk: 11, gm: "IND @ HOU", bk: "Caesars", legs: "Nico Collins O4.5 rec + O71.5 yds; Tank Dell O2.5 rec + O38.5 yds", am: 400, boost: 0.33, r: "L" },
    { wk: 16, gm: "CIN @ IND", bk: "Caesars", legs: "Ashton Dulin O1.5 rec + O15.5 yds; Jonathan Taylor O3.5 rec + O24.5 yds", am: 550, boost: 0.3, r: "L" },
  ];
  // [Dec 26, 2026] nflverse counts the playoffs as weeks 19 to 22
  const ROUND = { 19: ["Wild-card round", "WC"], 20: ["Divisional round", "DIV"], 21: ["Championship round", "CONF"], 22: ["Super Bowl", "SB"] }, wkn = (w, short) => ROUND[w] ? ROUND[w][short ? 1 : 0] : `Week ${w}`;
  const ownSlips = () => !NCSUN.owner || !REAL_SLIPS.length ? "" : `<p class="note"><b>Your own slips</b><br>${REAL_SLIPS.map(s => `Week ${s.wk}, ${esc(s.gm)}, ${esc(s.bk)} +${s.am} with a ${Math.round(s.boost * 100)}% boost: ${s.r === "W" ? "won" : "lost"}`).join("<br>")}</p>`;
  const kickMs = e => { const m = /_(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)Z$/.exec(e.window || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : 0 };
  function slipRecord(P) {
    const s = P && P.record_shown; if (!s) return "";
    const one = (k, name) => s[k] && s[k].w + s[k].l ? `${name} ${s[k].w}-${s[k].l} (${minus((s[k].u33 >= 0 ? "+" : "") + (+s[k].u33).toFixed(1))}u with a 33% boost)` : "";
    const p = [one("sgp", "DraftKings"), one("fd", "FanDuel (since Week 16)"), one("czr", "Caesars")].filter(Boolean); return p.length ? `On paper since Week 10, one unit a slip: ${p.join(", ")}.` : "";
  }
  function page(d) {
    const { T, P, W } = D, M = d.meta || {}, now = etNow(), all = d.today.filter(r => r.raw.mk !== "td"), open = all.filter(r => !r.r).sort(NCSUN.byTime), done = all.filter(r => r.r).sort(NCSUN.byTime);
    const ahead = W.filter(w => w.st === "ahead" || w.st === "locking"), nx = ahead[0], over = W.length && !ahead.length && !open.length, wk = tally(done), run = d.live.filter(r => r.r === "W" || r.r === "L").sort(NCSUN.byTime), tot = tally(run), RS = T.record_from || {};
    const parts = [];
    // headline
    const lead = d.error ? "" : open.length ? `<b>${open.length} open ${plural(open.length, "bet")}</b>${nx ? `. Next bets ${esc(nx.lockTxt)}.` : "."}` : over ? `${T.week >= 19 ? "The " + wkn(T.week).replace("Wild", "wild").replace("Div", "div").replace("Champ", "champ") : wkn(T.week)} is done${wk.n ? `: ${recU(wk)}` : ""}.${T.week >= 22 ? " That was the last game of the season." : T.week >= 18 ? ` Next: the ${wkn(T.week + 1).replace("Wild", "wild").replace("Div", "div").replace("Champ", "champ")}.` : ` Week ${T.week + 1} posts Wednesday morning.`}` : nx ? `${wk.n ? `${recU(wk)} so far. ` : ""}Next bets: <b>${esc(nx.lockTxt)}</b>, ${esc(nx.what)}.` : "The next slate posts Wednesday morning.";
    parts.push(`<div class="nf-head"><div class="kicker">${esc(T.week ? `${T.season} · ${wkn(T.week)}` : "NFL props")}</div><h1>Under <em>the</em> lights</h1><p class="lede">${lead}</p></div>`);
    if (d.error) parts.push('<div class="banner err"><b>Couldn\'t load</b><span>The bets didn\'t load. Check your connection and refresh; nothing here should be read as "no bets".</span></div>');
    if (T.notice) parts.push(`<div class="banner"><b>Note</b><span>${esc(T.notice)}</span></div>`);
    const wd = T.withdrawn || []; if (wd.length) parts.push(`<div class="banner err"><b>Withdrawn</b><span>Don't bet: ${wd.map(x => esc(`${x.pk} ${String(x.lab || "").toLowerCase()}`)).join("; ")}.${wd[0].why ? " " + esc(wd[0].why) : ""}</span></div>`);
    // record
    const fams = FAMS.map(f => [f, tally(run.filter(r => FAM(r.raw) === f))]).filter(x => x[1].n);
    if (tot.n) parts.push(`<section class="nf-score panel" aria-label="Record"><div class="big"><small>All bets since Week ${RS.week || 1}</small><b>${tot.w}-${tot.l}</b><em class="${sgn(tot.u)}">${u2(tot.u)}</em></div>${NCSUN.spark(run.slice(-80), 190, 56).replace('class="sl"', 'class="sl" pathLength="1"')}
      <div class="big wk"><small>${wkn(T.week)}</small><b>${wk.n ? `${wk.w}-${wk.l}` : "–"}</b><em class="${sgn(wk.u)}">${wk.n ? u2(wk.u) : "no results yet"}</em></div>${fams.length > 1 ? `<ul>${fams.map(([f, t]) => `<li>${f} <b>${t.w}-${t.l}</b> <i class="${sgn(t.u)}">${u2(t.u)}</i></li>`).join("")}</ul>` : ""}</section>`);
    // the list
    if (open.length) {
      const g = new Map(); open.forEach(r => { const k = r.d + " " + r.t; if (!g.has(k)) g.set(k, []); g.get(k).push(r) });
      parts.push(`<section class="nf-list"><div class="nf-sec"><h2>Bets</h2><button class="ghost" data-nfcopy>Copy</button></div>${open.some(r => r.status !== "live" && r.status !== "finished" && r.raw.lk) ? '<p class="note">Tap the book to open it with the bet on the slip.</p>' : ""}${[...g.values()].map(rs => [rs, loadsOf(rs)]).map(([rs, L]) => `<div class="nf-win"><h3>${esc(kickTxt(rs[0].d, rs[0].t))}<span>${rs.length} ${plural(rs.length, "bet")} · ${uTxt(rs[0].stake)}${rs.length > 1 ? " each" : ""}</span></h3>${loadHTML(L, rs)}<div class="nf-rows">${rs.map(r => betHTML(r, L.length > 0)).join("")}</div></div>`).join("")}</section>`);
    }
    // boost slips
    const tw = ((P && P.this_week) || []).filter(e => e.top), fresh = e => !e.result && kickMs(e) > Date.now() - 4 * 36e5, so = tw.filter(fresh), sm = ((P && P.this_week) || []).filter(e => !e.top && e.view && e.kind !== "cross" && fresh(e)), sd = tw.filter(e => e.result), sr = slipRecord(P);
    const slips = so.length || sd.length || sr ? `<section class="nf-slips"><div class="nf-sec"><h2>Boost ${plural(so.length || 2, "slip")}</h2></div><p class="note">Only with a profit boost, any size. Turn the boost on: the slip has to show the price below or better. No boost, skip it.</p>${so.map(slipHTML).join("")}${sm.length ? `<details class="more"><summary>Another boost?<span>${sm.length} more ${plural(sm.length, "slip")}</span></summary><div class="inner">${sm.map(slipHTML).join("")}</div></details>` : ""}${sd.length ? `<details class="more"><summary>Graded this week<span>${sd.filter(e => e.result === "W").length}-${sd.filter(e => e.result === "L").length} on paper</span></summary><div class="inner">${sd.map(slipHTML).join("")}</div></details>` : ""}${sr ? `<p class="note">${esc(sr)}</p>` : ""}${ownSlips()}</section>` : "";
    if (so.length) parts.push(slips);
    // what is next
    if (ahead.length) parts.push(`<section class="nf-next"><div class="nf-sec"><h2>Coming up</h2></div><div class="nf-rows flat">${ahead.map((w, i) => `<div class="nf-line${i ? "" : " first"}"><b>${esc(w.name)}</b><span>${esc(w.what)}</span><em>${w.st === "locking" ? "posting now" : `bets ${esc(w.lockTxt.replace(/^\w+ /, ""))}`}</em></div>`).join("")}</div><p class="note">Bets post here and by email right after a game's inactives, about 80 minutes before kickoff.</p></section>`);
    // finished
    const none = W.filter(w => !ahead.includes(w) && !all.some(r => r.d === w.d && w.games.includes(r.ev) )), miss = none.filter(w => w.st === "missed" || w.st === "failed"), nobet = none.filter(w => w.st === "done");
    if (done.length || none.length) parts.push(`<section class="nf-done"><details${open.length ? "" : " open"}><summary><h2>Done this week</h2><span>${wk.n ? recU(wk) : "no bets"}</span></summary>${done.length ? `<div class="nf-rows">${done.map(r => betHTML(r)).join("")}</div>` : ""}${nobet.length ? `<p class="note">No bet: ${nobet.map(w => `${esc(w.what)} (${esc(w.name)})`).join(", ")}.</p>` : ""}${miss.length ? `<p class="note"><b>Missed, the computer was offline:</b> ${miss.map(w => `${esc(w.what)} (${esc(w.name)})`).join(", ")}.</p>` : ""}</details></section>`);
    if (!so.length && slips) parts.push(slips);
    if ((T.slate || []).some(g => (g.players || []).length)) parts.push(`<details class="more nf-proj"><summary>Projections<span>what the model expects from the top receivers in every game, not bets</span></summary><div class="inner">${T.slate.filter(g => (g.players || []).length).map(gameHTML).join("")}</div></details>`);
    parts.push(`<div class="nf-foot">${NCSUN.healthHTML(M.health)}<button class="ghost" data-go="nfl-live">Full record</button></div>`);
    return parts.join("");
  }
  const gameHTML = g => `<details class="nf-game"><summary><b>${esc(g.gm)}</b><span>${esc(kickTxt(g.d, g.kick))}</span></summary><div class="tbl"><table><thead><tr><th class="l">Player</th><th>Catches</th><th>Yards</th></tr></thead><tbody>${g.players.map(p => `<tr><td class="l"><b>${esc(p.n)}</b> <span class="note">${esc(p.pos)}, ${esc(p.tm)}</span></td><td class="mono">${(+p.rec).toFixed(1)}</td><td class="mono">${Math.round(p.yds)}</td></tr>`).join("")}</tbody></table></div></details>`;
  const CSS = `
#nfl-card.nf{display:grid;gap:22px;grid-template-columns:minmax(0,1fr)}
#nfl-card .nf-head .lede b{color:var(--ink)}
#nfl-card .nf-score{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px 18px;align-items:center;padding:14px 16px}
#nfl-card .nf-score .big{display:grid;gap:3px}#nfl-card .nf-score .wk{text-align:right}
#nfl-card .nf-score small{font:700 12px/1.2 var(--body);color:var(--ink2)}
#nfl-card .nf-score .big b{font:400 28px/1 var(--display);font-variant-numeric:tabular-nums}
#nfl-card .nf-score .big em{font:700 14px/1.2 var(--body);font-style:normal}
#nfl-card .nf-score svg.spark{width:100%;height:56px;min-width:0}#nfl-card .nf-score svg.spark path.sl{stroke-dasharray:1.02;stroke-dashoffset:1.02}
#nfl-card .nf-score ul{grid-column:1/-1;list-style:none;margin:0;padding:10px 0 0;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:4px 18px;font-size:14px;color:var(--ink2)}
#nfl-card .nf-score li b{color:var(--ink);font-weight:700}#nfl-card .nf-score li i{font-style:normal;font-weight:700}
#nfl-card .nf-sec{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:40px}
#nfl-card .nf-sec h2,#nfl-card .nf-done h2{font-size:21px;line-height:1.1}
#nfl-card section{min-width:0}
#nfl-card .nf-win{margin-top:8px}#nfl-card .nf-win+.nf-win{margin-top:20px}
#nfl-card .nf-win h3{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font:800 15px/1.2 var(--body);letter-spacing:0;text-transform:none;margin:0 2px 8px}
#nfl-card .nf-win h3 span{font-weight:500;font-size:14px;color:var(--ink2)}
#nfl-card .nf-rows{background:var(--panel);border:2px solid var(--ink);border-radius:var(--r);overflow:hidden;box-shadow:4px 4px 0 var(--ink)}
#nfl-card .nf-rows.flat,#nfl-card .nf-done .nf-rows{border-color:var(--line);box-shadow:none}
#nfl-card .nf-bet{position:relative;border-top:1px solid var(--line)}#nfl-card .nf-bet:first-child{border-top:0}
#nfl-card .nf-bet::before{content:"";position:absolute;inset:0 auto 0 0;width:5px;background:var(--cobalt)}
#nfl-card .nf-bet.w::before{background:var(--win)}#nfl-card .nf-bet.l::before{background:var(--loss)}#nfl-card .nf-bet.p::before,#nfl-card .nf-bet.fin::before{background:var(--ink2)}#nfl-card .nf-bet.live::before{background:var(--coral)}
#nfl-card .nf-bet summary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;padding:12px 14px 12px 20px;cursor:pointer;list-style:none}
#nfl-card .nf-bet summary::-webkit-details-marker{display:none}
#nfl-card .nf-bet .who,#nfl-card .nf-bet .px{display:grid;gap:2px;align-content:start}
#nfl-card .nf-bet .who b{font:800 17px/1.25 var(--body)}#nfl-card .nf-bet .who span{font-size:15.5px;line-height:1.35}
#nfl-card .nf-bet small{font-size:13px;line-height:1.4;color:var(--ink2)}#nfl-card .nf-bet .on{font-style:normal;font-weight:700;color:var(--coral-ink)}#nfl-card .nf-bet small .gap{font:inherit;font-weight:700;color:var(--coral-ink)}
#nfl-card .nf-bet .px{text-align:right;white-space:nowrap}#nfl-card .nf-bet .px b{font:800 17px/1.25 var(--body)}#nfl-card .nf-bet .px b.mono{font:500 20px/1.06 var(--mono)}#nfl-card .nf-bet .px span{font-size:14px;line-height:1.5}
#nfl-card a.go{display:block;justify-self:end;margin:3px 0 1px;padding:15px 14px 14px;border-radius:9px;background:var(--cobalt);color:var(--cobalt-ink);font:700 15px/1 var(--body);text-align:center;text-decoration:none}#nfl-card a.go.wide{justify-self:stretch;padding:15px 14px 14px}#nfl-card a.go.soft{background:none;color:var(--cobalt);box-shadow:inset 0 0 0 1.5px var(--cobalt)}#nfl-card .nf-bet .who small b{display:inline;font-size:inherit;font-weight:700;letter-spacing:inherit}#nfl-card .nf-load{display:grid;gap:8px;margin:0 0 12px}#nfl-card .nf-load a.go{margin:0}#nfl-card .nf-load .note{margin:0 2px;font-size:13.5px}#nfl-card a.go:active{opacity:.75}
#nfl-card a.go.in{display:inline-block;position:relative;margin:7px 0 3px;padding:9px 12px;font-size:13.5px;background:none;color:var(--cobalt);box-shadow:inset 0 0 0 1.5px var(--cobalt)}#nfl-card a.go.in::after{content:"";position:absolute;inset:-6px}
#nfl-card .nf-bet .body{display:grid;gap:12px;padding:2px 14px 14px 20px}
@media (hover:hover){#nfl-card .nf-bet summary:hover{background:var(--panel2)}}
#nfl-card .nf-nums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;background:var(--panel2);border-radius:10px;padding:10px 12px}
#nfl-card .nf-nums div{display:grid;gap:1px}#nfl-card .nf-nums small,#nfl-card .nf-nums span{font-size:12px;line-height:1.3;color:var(--ink2)}#nfl-card .nf-nums b{font:500 18px/1.2 var(--mono)}
#nfl-card .nf-line{display:grid;grid-template-columns:104px minmax(0,1fr) auto;gap:2px 10px;align-items:baseline;padding:10px 14px;border-top:1px solid var(--line);font-size:14.5px}
#nfl-card .nf-line:first-child{border-top:0}#nfl-card .nf-line b{font-weight:700}#nfl-card .nf-line span{color:var(--ink2)}#nfl-card .nf-line em{font-style:normal;color:var(--ink2);white-space:nowrap}
#nfl-card .nf-line.first{background:var(--panel2)}#nfl-card .nf-line.first em{color:var(--ink);font-weight:700}
#nfl-card .nf-next .note,#nfl-card .nf-slips>.note{margin:8px 2px 0;font-size:13.5px}#nfl-card .nf-slips>.nf-sec+.note{margin:0 2px 4px}#nfl-card .nf-list>.nf-sec+.note{margin:0 2px 10px;font-size:13.5px}
#nfl-card .nf-slip{margin-top:12px;border:2px dashed var(--sun);border-radius:var(--r);background:var(--panel);padding:13px 16px;display:grid;gap:8px}
#nfl-card .nf-slip.lost,#nfl-card .nf-slip.void{border-color:var(--line)}#nfl-card .nf-slip.won{border-color:var(--win)}
#nfl-card .nf-slip header{display:flex;gap:8px;align-items:baseline}#nfl-card .nf-slip header b{font:800 16px/1.2 var(--body)}#nfl-card .nf-slip header span{color:var(--ink2);font-size:14px}#nfl-card .nf-slip header em{margin-left:auto;font-style:normal}
#nfl-card .nf-slip ol{margin:0;padding:0;list-style:none;display:grid;gap:3px;font-size:15.5px;line-height:1.35}
#nfl-card .nf-slip .take{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 12px;border-top:1px dashed var(--line);padding-top:9px}
#nfl-card .nf-slip .take small{font-size:14px;line-height:1.3;color:var(--ink2)}#nfl-card .nf-slip .take b{font:500 18px/1.2 var(--mono)}#nfl-card .nf-slip .note{margin:0}
#nfl-card .nf-slips details.more{margin-top:12px}
#nfl-card .nf-done>details>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:40px;cursor:pointer;list-style:none;margin-bottom:8px}#nfl-card .nf-done>details>summary::-webkit-details-marker{display:none}
#nfl-card .nf-done>details>summary span{font:700 15px/1.2 var(--body)}#nfl-card .nf-done>details>summary span::after{content:"+";display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;border:2px solid var(--line);margin-left:10px;color:var(--ink2);font:700 14px/1 var(--body)}#nfl-card .nf-done>details[open]>summary span::after{content:"−"}
#nfl-card .nf-done .note{margin:10px 2px 0;font-size:13.5px}
#nfl-card .nf-game{border-top:1px solid var(--line)}#nfl-card .nf-game:first-child{border-top:0}#nfl-card .nf-game summary{display:flex;justify-content:space-between;gap:12px;padding:10px 2px;cursor:pointer;list-style:none;font-size:15px}#nfl-card .nf-game summary::-webkit-details-marker{display:none}#nfl-card .nf-game summary span{color:var(--ink2);font-size:14px}#nfl-card .nf-game .note{font-size:12.5px;margin:0}
#nfl-card .nf-proj .inner{gap:0}#nfl-card .nf-proj .inner>*,#nfl-card .nf-bet .body>*{min-width:0}#nfl-card .nf-game .tbl{background:none}#nfl-card .nf-game th,#nfl-card .nf-game td{padding-inline:4px;white-space:normal}
#nfl-card .nf-foot{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;justify-content:space-between}
@media (min-width:980px){#nfl-card.nf{grid-template-columns:minmax(0,1.5fr) minmax(320px,1fr);column-gap:30px;align-items:start}#nfl-card .nf-main,#nfl-card .nf-side{display:grid;gap:26px;min-width:0}#nfl-card.nf>.nf-head,#nfl-card.nf>.banner,#nfl-card.nf>.nf-foot{grid-column:1/-1}}
@media (max-width:420px){#nfl-card .nf-line{grid-template-columns:96px minmax(0,1fr) auto;font-size:14px;padding-inline:12px}#nfl-card .nf-score{gap:10px 12px}}
#nfl-live [data-live]{margin-top:22px}#nfl-live .nf-fam .tbl{background:none}#nfl-live .nf-fam table{font-size:15px}#nfl-live .nf-fam td,#nfl-live .nf-fam th{padding:7px 0}
#nfl-live .nf-weeks .wk{display:grid;grid-template-columns:64px minmax(0,1fr) auto 62px;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line);font-size:15px}#nfl-live .nf-weeks .lab-head+.wk{border-top:0}
#nfl-live .nf-weeks .sq{display:flex;flex-wrap:wrap;gap:3px}#nfl-live .nf-weeks .sq i{width:11px;height:11px;border-radius:3px;background:var(--line)}#nfl-live .nf-weeks .sq i.w{background:var(--win)}#nfl-live .nf-weeks .sq i.l{background:var(--loss)}
#nfl-live .nf-weeks em{font-style:normal;font-weight:700;text-align:right}
#nfl-how .ridemap{margin-top:26px}#nfl-how .panel.stop{padding-top:30px}#nfl-how .grid2,#nfl-how .grid2+.panel{margin-top:22px}#nfl-hood .hood{margin-top:22px}
#nfl-record [data-rec]{margin-top:22px}
#nfl-record .kpis>div:nth-child(5){display:none}#nfl-record .kpis>div:nth-child(4){border-right:0}#nfl-record .lab .tbl table:not(.heat):not(.log) :is(th,td):nth-child(7){display:none}
:is(#nfl-live,#nfl-record) table.log :is(th,td):nth-child(6){display:none}
@media (max-width:640px){:is(#nfl-live,#nfl-record) table.log tr{position:relative;gap:4px 10px}:is(#nfl-live,#nfl-record) table.log td:nth-child(2){padding-right:84px;line-height:1.35}:is(#nfl-live,#nfl-record) table.log td:is(:nth-child(8),:nth-child(9)){position:absolute;top:11px;margin:0;line-height:20px}:is(#nfl-live,#nfl-record) table.log td:nth-child(8){right:48px}:is(#nfl-live,#nfl-record) table.log td:nth-child(9){right:0;font-size:14px}}`;
  function drawPage(el, d) {
    const keep = new Set([...el.querySelectorAll("details[open]")].map((x, i) => i)), first = !el.classList.contains("nf"); el.classList.add("nf"); el.innerHTML = page(d);
    if (matchMedia("(min-width:980px)").matches) {        // two columns on a computer: the bets on the left, record, slips and projections on the right
      const L = document.createElement("div"), R = document.createElement("div"); L.className = "nf-main"; R.className = "nf-side"; const foot = $(".nf-foot", el);
      [...el.children].forEach(x => { if (x.matches(".nf-list,.nf-next,.nf-done")) L.appendChild(x); else if (x.matches(".nf-score,.nf-slips,.nf-proj")) R.appendChild(x) }); el.insertBefore(L, foot); el.insertBefore(R, foot);
    }
    if (!first) el.querySelectorAll("details").forEach((x, i) => { if (keep.has(i)) x.open = true });
    const b = $("[data-nfcopy]", el); if (b) b.onclick = () => copyText([`NFL ${wkn(D.T.week)}`].concat(d.today.filter(r => !r.r && r.raw.mk !== "td").sort(NCSUN.byTime).map(r => `${uTxt(r.stake)} ${r.raw.pk} ${betTxt(r.raw).toLowerCase()} · ${r.bk} ${am(r.o)}${r.worst != null ? ` (good to ${am(r.worst)})` : ""} · ${r.ev} ${kickTxt(r.d, r.t)}`)).join("\n"), b, "Copy");
  }

  // ---------------------------------------------------------------- the record page: by kind of bet, boost slips, the earlier weeks
  function famTable(rows) {
    const cv = NCSUN.clvStats ? NCSUN.clvStats(rows) : null, F = FAMS.map(f => [f, tally(rows.filter(r => FAM(r.raw) === f))]).filter(x => x[1].n), t = tally(rows), row = ([f, s], c) => `<tr class="${c || ""}"><td class="l"><b>${f}</b></td><td class="mono">${s.w}-${s.l}</td><td class="${sgn(s.u)}">${u2(s.u)}</td><td class="${sgn(s.u)}">${s.k ? (s.u >= 0 ? "+" : "−") + Math.abs(100 * s.u / s.k).toFixed(0) + "%" : "–"}</td></tr>`;
    return `<div class="panel nf-fam"><div class="lab-head"><h2>By kind of bet</h2><span class="note">since Week ${(D.T.record_from || {}).week || 1}, at the posted price and stake</span></div><div class="tbl"><table><thead><tr><th class="l">Bet</th><th>W-L</th><th>Units</th><th>Return</th></tr></thead><tbody>${F.map(x => row(x)).join("")}${F.length > 1 ? row(["All", t], "tot") : ""}</tbody></table></div>${cv && cv.n ? `<p class="note" style="margin:10px 0 0">By kickoff the price had moved our way on ${cv.beat} bets, against us on ${cv.worse}, and not at all on ${cv.tied}.</p>` : ""}</div>`;
  }
  function weeksHTML(rows) {
    const g = new Map(); rows.forEach(r => { const k = r.season + "|" + String(r.raw.wk).padStart(2, "0"); if (!g.has(k)) g.set(k, []); g.get(k).push(r) });
    return `<div class="panel nf-weeks"><div class="lab-head"><h2>Week by week</h2></div>${[...g.keys()].sort().reverse().map(k => { const x = g.get(k).sort(NCSUN.byTime), t = tally(x); return `<div class="wk"><b>${wkn(x[0].raw.wk, 1)}</b><span class="sq">${x.map(r => `<i class="${r.r === "W" ? "w" : r.r === "L" ? "l" : ""}" title="${esc(r.pick)}: ${r.r === "W" ? "won" : r.r === "L" ? "lost" : "no action"}"></i>`).join("")}</span><span class="mono">${t.w}-${t.l}</span><em class="${sgn(t.u)}">${u2(t.u)}</em></div>` }).join("")}</div>`;
  }
  function archiveHTML(v1, RS) {
    const g = (v1 || []).filter(r => r.r === "W" || r.r === "L"); if (!RS || !g.length) return "";
    const card = g.filter(r => r.raw.mk !== "td"), td = g.filter(r => r.raw.mk === "td"), wks = [...new Set(card.map(r => r.raw.wk))].sort((a, b) => a - b);
    return `<details class="more"><summary>Before Week ${RS.week}<span>${recU(tally(g))}, the first version of the model</span></summary><div class="inner"><p class="note">These bets were posted and made in Weeks 5 to 9. The model was rebuilt in Week 10 and the count started over; they stay here for the record.</p><div class="tbl"><table><thead><tr><th class="l">Week</th><th>Receiving</th><th>Touchdowns</th></tr></thead><tbody>${wks.map(w => `<tr><td class="l">Week ${w}</td><td class="mono">${recU(tally(card.filter(r => r.raw.wk === w)))}</td><td class="mono">${td.some(r => r.raw.wk === w) ? recU(tally(td.filter(r => r.raw.wk === w))) : "–"}</td></tr>`).join("")}</tbody></table></div></div></details>`;
  }

  if (!document.getElementById("nf-css")) { const s = document.createElement("style"); s.id = "nf-css"; s.textContent = CSS; document.head.appendChild(s) }
  const M = x => `<div class="mbox"><math display="block">${x}</math></div>`;
  NCSUN.register({
    id: "nfl", icon: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9.5" ry="6" transform="rotate(-35 12 12)"/><path d="M9 15l6-6M10 11.5l1.3 1.3M12.2 9.3l1.3 1.3M7.2 13.2l1.3 1.3"/></svg>', name: "NFL props", short: "NFL", tag: "NFL",
    kicker: "NFL props", h1: "Under <em>the</em> lights", lede: "Receiving, tackles and sacks props. One receiver bet and one defense bet a game, up to four when a game is on by itself, and a quarterback under when the weather is bad.",
    durationH: 3.5, seasonLabel: "2026", groupings: ["event"], defaultGroup: "event", groupName: "By game", minN: 30, defaultDim: "mk", searchHint: "Search a player or team",
    clvFront: true, clv: { fmt: c => c == null ? "–" : (c > 0 ? "+" : c < 0 ? "−" : "") + Math.abs(c * 100).toFixed(1) + "%", label: "our price against the closing one", title: "How much better the price we took was than the same book's price at kickoff" },
    car: '<ellipse cx="-12" cy="-19" rx="6.5" ry="4.6" fill="#6B3A1F" stroke="var(--ink)" stroke-width="1.6"/>',
    labels: { card: "This week", live: "2026 live", record: "Backtest" },
    liveKicker: "Real bets since Week 10 of 2026", liveLede: "Every bet posted here, graded at the book, price and stake it had when it posted. Receiving bets from Week 10, tackles, sacks and bad-weather quarterback bets from Week 16. Nothing from the backtest is mixed in.",
    finishedText: "Finished, waiting on the result", trendLabel: "All bets since Week 10", headline: r => r.raw.mk !== "td",
    liveEmpty: "The record starts with the first posted bet and grows every week.",
    recordHead: { kicker: "Backtest · 2023 to 2026 Week 14", label: "2023-2026",
      lede: "What today's rule would have bet: the best receiving bet and the best defense bet of a game at 5% value or more, a third one at 10%, up to four when a game is on by itself, and the best quarterback under when the weather is bad. Half a unit each, at prices that were really posted. Simulated, not a live record.",
      extra: `<div class="panel flat prose" style="margin-top:14px"><h3>How much to believe</h3><p>Plan on about half of this at best. The rules were tuned on these seasons, and the small push for receivers 30 and older, for players on the injury report and for players coming off a run of overs was added on December 23, 2026 after looking at them (older lines show the same). The bad-weather bets were found on these same games on December 25, 2026. The tackles and sacks models were built on 2023 and 2024 and held up on newer prices. Those prices start in the second half of 2023. The sacks prices of 2026 were added on December 31, 2026, after the rules were set, and those bets made 9%. The tackles bets use PFF's data, as the live ones do since December 28, 2026. The bar for a third bet came down from 18% to 10% on December 28, 2026, also after looking at these seasons. About one week in eight lost money.</p></div>` },
    dims: {
      mk: { n: "Bet", f: r => MKT[r.mk] || r.mk, order: ["Receptions", "Receiving yards", "Tackles + assists", "Sacks", "Passing yards"] },
      sd: { n: "Side", f: r => r.sd === "over" ? "Over" : "Under", order: ["Under", "Over"] },
      season: { n: "Season", f: r => String(r.ses) },
      value: { n: "Value", f: r => { const v = value(r); return v == null ? "–" : v < 5 ? "Under 5%" : v < 8 ? "5 to 8%" : v < 12 ? "8 to 12%" : v < 18 ? "12 to 18%" : "18% or more" }, order: ["Under 5%", "5 to 8%", "8 to 12%", "12 to 18%", "18% or more"] },
      price: { n: "Price", f: r => r.o <= -150 ? "-150 or shorter" : r.o <= -110 ? "-149 to -110" : r.o < 110 ? "-109 to +109" : "+110 or longer", order: ["-150 or shorter", "-149 to -110", "-109 to +109", "+110 or longer"] },
      slate: { n: "Kickoff", f: r => r.slate === "Primetime" ? "Standalone games" : "Sunday afternoon", order: ["Sunday afternoon", "Standalone games"] },
      pos: { n: "Position", f: r => POS[r.pos] || r.pos || "–", order: [...new Set(Object.values(POS))] },
      book: { n: "Book", f: r => BOOK[r.bk] || r.bk },
      ha: { n: "Home / away", f: r => String(r.op || "").startsWith("at ") ? "Away" : "Home", order: ["Home", "Away"] },
      phase: { n: "Part of the season", f: r => r.wk <= 6 ? "Weeks 1-6" : r.wk <= 12 ? "Weeks 7-12" : r.wk <= 18 ? "Weeks 13-18" : "Playoffs", order: ["Weeks 1-6", "Weeks 7-12", "Weeks 13-18", "Playoffs"] },
      month: { n: "Month", f: r => MON[+r.d.slice(5, 7) - 1], order: ["Sep", "Oct", "Nov", "Dec", "Jan", "Feb"] },
    },
    filters: ["mk", "sd", "season", "value", "price", "slate", "pos", "book", "phase"],
    badge: r => `<span class="tbadge">${esc(MKT[r.raw.mk])}</span>${r.stake !== 1 ? ` <span class="tbadge">${uTxt(r.stake)}</span>` : ""}`,
    cells: r => [["Bet at", odds(r.o), r.bk], ["Good to", r.worst != null ? odds(r.worst) : "–", "or better"]].concat(cellsOf(r)),
    why: r => whyOf(r.raw),
    async load() {
      const [today, live, status, par] = await Promise.all([load("nfl_today.json"), load("nfl_live.json"), load("nfl_status.json"), load("nfl_parlays.json").catch(() => null)]);
      const T = today || { picks: [], slate: [] }, RS = T.record_from || null;
      // a window's post rewrites nfl_today.json without results until the next grade: take them from the graded row of the same pick
      const gk = r => [r.ses, r.wk, r.pk, r.mk, r.sd].join("|"), graded = new Map((live || []).filter(r => r.r).map(r => [gk(r), r])), withRes = r => { const g = r.r ? null : graded.get(gk(r)); return g ? { ...r, r: g.r, act: g.act ?? r.act, u: g.u ?? r.u, clv: g.clv ?? r.clv, cl: g.cl ?? r.cl } : r };
      const picks = (T.picks || []).filter(r => !r.off && r.mk !== "td" && !r.paper).map(r => toRec(withRes(r))), all = (live || []).filter(r => !r.off && ["W", "L", "P", "Void"].includes(r.r)).map(toRec);
      const inRec = r => !RS || +r.season > RS.season || (+r.season === RS.season && (r.raw.wk || 0) >= RS.week);
      let W = []; try { W = windows(T) } catch (e) { console.error("nfl windows", e) }
      D = { T, P: par, W, v1: RS ? all.filter(r => !inRec(r)) : [], RS };
      const nx = W.find(w => w.st === "ahead" || w.st === "locking"), health = NCSUN.health(status, T.updated, 96, T.lines ? `${T.lines.toLocaleString()} lines priced this week` : "");
      return { today: picks, live: all.filter(r => inRec(r) && r.raw.mk !== "td" && !r.raw.paper), meta: { health, week: T.week || null, next: nx ? `next bets ${nx.lockTxt}` : "", cadence: "bets post 80 min before kickoff", emptyHead: "No open bets", empty: nx ? `Next bets ${nx.lockTxt}, ${nx.what}.` : "The next slate posts Wednesday morning.", stake: picks.length ? `${uTxt(picks[0].stake)} each` : null } };
    },
    async loadRecord() { const bt = await load("nfl_backtest.json"); return (bt || []).filter(r => r.mk !== "td" && ["W", "L", "P"].includes(r.r)).map(toRec) },
    afterCard(el, d) { const root = el.parentElement; try { drawPage(root, d); this.redrawCard = () => drawPage(root, d); this.onData = x => drawPage(root, x) } catch (e) { console.error("nfl page", e) } },
    afterLive(el, d) {
      const g = d.live.filter(r => r.r === "W" || r.r === "L"); if (g.length) el.insertAdjacentHTML("afterbegin", `<div class="grid2">${famTable(g)}${weeksHTML(d.live)}</div>`);
      const s = slipRecord(D.P); el.insertAdjacentHTML("beforeend", (s ? `<div class="panel flat prose"><h3>Boost slips</h3><p>${esc(s)} They are optional, need a profit boost, and are never part of the record above.</p></div>` : "") + archiveHTML(D.v1, D.RS));
    },
    how: `<div><div class="kicker">How it works</div><h1>One receiver bet, one <em>defense</em> bet</h1>
      <p class="lede">Three models price receiving lines, tackles and sacks. Each game gets its best receiving under and its best defense bet, as long as they are worth at least 5% at the posted price. A second defense bet joins when it is worth 10%. A game that is on by itself can have up to four bets. Everything else is passed.</p></div>
    <div class="ridemap">
      <div class="panel stop"><h3>Receiving unders</h3><p>Receptions and receiving yards for receivers, tight ends and backs. Books shade these lines toward the over, because that is what the public bets. Betting every under only breaks even, so the model looks for the players whose role, recent use, matchup and weather point below the line: cold rain takes about 12% off a receiver's catches, warm rain hardly anything. Three facts add a small extra push, because those lines run high: he is 30 or older, he is on the injury report, or he went over in most of his last five games.</p></div>
      <div class="panel stop"><h3>Tackles + assists</h3><p>DraftKings lines on defenders, over or under. The model estimates how many plays the defense will face, how many of them he will be on the field for, and how often he ends up in on the tackle. Since December 28 it also knows where he lines up and what he does there, from PFF's weekly data.</p></div>
      <div class="panel stop"><h3>Sacks</h3><p>DraftKings lines, unders only: overs lost money in the tests. The model weighs his recent pressure and sacks, his snaps, and how often this quarterback goes down.</p></div>
      <div class="panel stop"><h3>Bad weather</h3><p>Rain, wind and cold take 9 to 25% off a quarterback's yards, and the lines come down by only about a third of that. When a game is bad enough (8% or more), the better of the two quarterback passing-yards unders joins if it is worth 8%. It is one or two bets a week in winter and none on most days. Wide receivers' unders get a small push in the same games.</p></div>
      <div class="panel stop"><h3>Checked against the market</h3><p>No model is trusted on its own. Its number is mixed with the books' own price: 30% model for receiving, 50% for sacks, 80% for tackles. When the tackles model is far off a line, only part of the gap counts, because the line usually knows something then. Value is our win chance times the price, minus one.</p></div>
      <div class="panel stop"><h3>The list</h3><p>The best receiving under of a game, plus one defense bet: a sack under if one clears the bar, otherwise the tackles line with the biggest edge. Each needs 5% value; if one side has nothing, the game has one bet. The next best defense line of the game joins when it is worth 10%, about eight times in a full week, so a game can have three bets. When a game is on by itself it can have four. Five games a kickoff at most, half a unit each.</p></div>
      <div class="panel stop"><h3>Posted, then graded</h3><p>Bets post right after the inactives, about 80 minutes before kickoff, here and by email. Each has a button that opens the book's app with the bet on the slip, and one more loads all bets at that book. They are graded at the posted price even if the line moves. A player who sits out voids the bet, as at the book.</p></div>
    </div>
    <div class="grid2">
      <div class="panel flat prose"><h3>What it leaves alone</h3><ul>
        <li>Overs on receptions and yards, and overs on sacks.</li>
        <li>Lines with only one side posted.</li>
        <li>Any price from before the inactives are known.</li>
        <li>A second receiving bet in the same game, or two bets on the same player.</li></ul></div>
      <div class="panel flat prose"><h3>Boost slips</h3><p>A same-game parlay is only worth it with a profit boost, because the book's fee eats the edge otherwise. Each kickoff shows at most one slip for DraftKings, one for FanDuel and one for Caesars, with one price to take. It is the price after the boost, so it is the same for a boost of any size. They are tracked on paper and never count in the record.</p></div>
    </div>
    <div class="panel flat prose"><h3>What to expect</h3><p>About 32 bets in a full week, ten of them on receivers. The backtest made about 20% a bet; plan on half of that at best. Losing weeks are normal: one in eight even in the backtest, and a month below .500 can happen with a real edge.</p></div>`,
    hood: `<div><div class="kicker">Under the hood</div><h1>The <em>engine</em> room</h1>
      <p class="lede">The equations behind the list. Every input uses only games finished before the one being priced, and every backtest week was scored by a model that had never seen it.</p></div>
    <div class="hood">
      <div class="panel eq"><h3>01 · Removing the vig</h3>
        <p>Each book's two prices give a fair chance; the market's number is the median across books at the same line:</p>
        ${M(`<msub><mi>m</mi><mtext>over</mtext></msub><mo>=</mo><mfrac><mrow><mn>1</mn><mo>/</mo><msub><mi>d</mi><mi>o</mi></msub></mrow><mrow><mn>1</mn><mo>/</mo><msub><mi>d</mi><mi>o</mi></msub><mo>+</mo><mn>1</mn><mo>/</mo><msub><mi>d</mi><mi>u</mi></msub></mrow></mfrac>`)}</div>
      <div class="panel eq"><h3>02 · Receptions</h3>
        <p>The mean averages a form-anchored count model, targets times catch rate, and a smooth regression. The count is negative binomial, with a spread that grows with volume:</p>
        ${M(`<mi>μ</mi><mo>=</mo><mn>.425</mn><msub><mi>μ</mi><mtext>form</mtext></msub><mo>+</mo><mn>.425</mn><msub><mi>T̂</mi></msub><mo>·</mo><msub><mi>ĉ</mi></msub><mo>+</mo><mn>.15</mn><msub><mi>μ</mi><mtext>reg</mtext></msub><mo>,</mo><mspace width=".6em"/><mi>Y</mi><mo>∼</mo><mtext>NB</mtext><mo>(</mo><mi>μ</mi><mo>,</mo><mi>r</mi><mo>)</mo>`)}</div>
      <div class="panel eq"><h3>03 · Receiving yards</h3>
        <p>Three estimates at each line, mixed on the logit scale: a yards-to-mean distribution fitted out of sample, a direct over/under classifier, and a second classifier that also sees the predicted mean.</p>
        ${M(`<mtext>logit</mtext><mspace width=".2em"/><mi>p</mi><mo>=</mo><mn>.4</mn><msub><mi>z</mi><mtext>dist</mtext></msub><mo>+</mo><mn>.2</mn><msub><mi>z</mi><mtext>line</mtext></msub><mo>+</mo><mn>.4</mn><msub><mi>z</mi><mtext>stack</mtext></msub>`)}</div>
      <div class="panel eq"><h3>04 · Next man up</h3>
        <p>A player's share given who is active today: a league-wide role effect for the work left behind, plus his own history with and without that teammate:</p>
        ${M(`<msub><mi>ŝ</mi><mi>i</mi></msub><mo>=</mo><msub><mi>s</mi><mi>i</mi></msub><mo>·</mo><mo>(</mo><mn>1</mn><mo>+</mo><msub><mi>λ</mi><mrow><mtext>role</mtext></mrow></msub><mo>·</mo><msub><mi>v</mi><mtext>vacated</mtext></msub><mo>)</mo><mo>+</mo><msub><mi>w</mi><mi>i</mi></msub><mo>(</mo><msubsup><mi>s</mi><mi>i</mi><mtext>without</mtext></msubsup><mo>−</mo><msubsup><mi>s</mi><mi>i</mi><mtext>with</mtext></msubsup><mo>)</mo>`)}</div>
      <div class="panel eq"><h3>05 · Tackles + assists</h3>
        <p>Plays faced, times his share of the snaps, times how often a player in his spot is credited, by kind of play. The count is negative binomial, spread over the snap shares he could end up with:</p>
        ${M(`<mi>μ</mi><mo>=</mo><mi>N</mi><mo>·</mo><mi>s</mi><mo>·</mo><mi>τ</mi><mo>,</mo><mspace width=".6em"/><mi>P</mi><mo>(</mo><mi>Y</mi><mo>=</mo><mi>k</mi><mo>)</mo><mo>=</mo><munder><mo>∑</mo><mi>j</mi></munder><msub><mi>w</mi><mi>j</mi></msub><mspace width=".2em"/><mtext>NB</mtext><mo>(</mo><mi>k</mi><mo>;</mo><msub><mi>μ</mi><mi>j</mi></msub><mo>)</mo>`)}</div>
      <div class="panel eq"><h3>06 · Sacks</h3>
        <p>Expected sacks from his pressures, hits and sacks so far, his snaps, and the quarterback he faces. Half a sack counts as a half, as at DraftKings, so under 0.25 wins only with none:</p>
        ${M(`<mi>P</mi><mo>(</mo><mtext>under</mtext><mspace width=".3em"/><mn>0.25</mn><mo>)</mo><mo>=</mo><mi>P</mi><mo>(</mo><mi>S</mi><mo>=</mo><mn>0</mn><mspace width=".3em"/><mo>|</mo><mspace width=".3em"/><mi>λ</mi><mo>)</mo>`)}</div>
      <div class="panel eq"><h3>07 · Mixing with the market</h3>
        ${M(`<mtext>logit</mtext><mspace width=".2em"/><mi>p</mi><mo>=</mo><mi>w</mi><mspace width=".2em"/><mtext>logit</mtext><mspace width=".2em"/><mi>q</mi><mo>+</mo><mo>(</mo><mn>1</mn><mo>−</mo><mi>w</mi><mo>)</mo><mspace width=".2em"/><mtext>logit</mtext><mspace width=".2em"/><mi>m</mi>`)}
        <p class="note">q is the model, m the market. w = 0.30 for receptions and yards, 0.50 for sacks, 0.80 for tackles, where the gap logit q − logit m stops at ±0.6. Receiving also carries small terms on the over: home +0.06, away −0.06; 30 or older −0.10; on the injury report −0.10 (tackles too); −0.10 times the balance of his last n ≤ 5 lined games, (overs − unders) / (n + 2); and for wide receivers −1.0 times the share of the passing yards the weather costs.</p></div>
      <div class="panel eq"><h3>08 · Picking the bets</h3>
        ${M(`<mtext>value</mtext><mo>=</mo><mi>p</mi><mi>d</mi><mo>−</mo><mn>1</mn><mo>≥</mo><mn>.05</mn><mo>,</mo><mspace width=".6em"/><mtext>edge</mtext><mo>=</mo><mi>p</mi><mo>−</mo><mi>m</mi>`)}
        <p class="note">One receiving under and one defense bet a game: a sack under first, otherwise the biggest edge in tackles. The next best defense line, on another player, if its value is ≥ .10. A game with no other kickoff within 2.5 hours: more of them on the same terms, up to four bets. Five games a kickoff at most. Each game locks after its own inactives. In bad weather, with s the share of the passing yards it costs (.08 or more): the best quarterback under, logit p = logit m + 3s, if its value is ≥ .08.</p></div>
      <div class="panel eq"><h3>09 · Grading</h3>
        ${M(`<mi>π</mi><mo>=</mo><mrow><mo>{</mo><mtable><mtr><mtd><mi>d</mi><mo>−</mo><mn>1</mn></mtd><mtd><mtext>win</mtext></mtd></mtr><mtr><mtd><mo>−</mo><mn>1</mn></mtd><mtd><mtext>loss</mtext></mtd></mtr></mtable></mrow>`)}
        <p class="note">Times the stake. Pushes and inactive players return the bet. Tackles and sacks use the league's official credits on defensive plays, passing yards the official box score.</p></div>
    </div>`,
  });
})();
