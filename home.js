/* Home: every model on one page. Bets by start time, one card a game, live scores while they play, results as soon as a game ends,
   each model's record, and the combined ride. [Dec 23, 2026] It replaces the Home inside app.js, which stays as the fallback: when this file
   is missing or fails, the old one draws.
   What Home reads from a model (README, "How a model shows up on Home"). Everything here is optional:
     meta.next / meta.nextAt   "next bets Thu 6:55 PM" / "2026-12-24 18:55" (ET): when its next bets post
     trendLabel                "All bets since Week 10": a record that does not cover the whole season says so
     scores(bets), liveOf(bet) live scores: fetch what is needed and return a time stamp; then where one bet stands, as
                               { pre, fin, txt: "2nd half 5:21", score: "New Mexico 60, Boise St. 51", now: "3 catches", win: .98, worth: 187, res: "W" | "L" | "P" }
     gameKey(bet)              bets with the same key share a card */
(function () {
  "use strict";
  const U = NCSUN.u, { $, esc, fmtU, pct, am, sgn, dateTxt, timeTxt, etToday, addDays, plural, payout, load, copyText } = U, stats = NCSUN.stats, rec = NCSUN.recTxt;
  const gx = (f, ...a) => { const G = NCSUN.gfx; if (!G) return ""; try { return G[f](...a) || "" } catch (e) { console.error("park.js", f, e); return "" } };      // the graphics (park.js); without that file the page is plain
  const spOf = r => NCSUN.byId[r.sport], nameOf = s => s.name.replace(/^College B/, "College b"), cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : "";

  // ---------------------------------------------------------------- NFL props: score, clock and the player's line so far, from ESPN's public pages
  const N = { games: new Map(), box: new Map(), at: 0 }, ESPN = "https://site.api.espn.com/apis/site/v2/sports/", API = ESPN + "football/nfl/";
  const get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null), abb = x => ({ WSH: "WAS", LAR: "LA" })[x] || x;
  const plain = s => String(s || "").normalize("NFD").toLowerCase().replace(/[^a-z ]/g, "").replace(/ (jr|sr|ii|iii|iv|v)$/, "").trim();
  const STAT = { rec: ["receiving", "receptions", "catch", "catches"], yds: ["receiving", "receivingYards", "yard", "yards"], tkl: ["defensive", "totalTackles", "tackle", "tackles"], sack: ["defensive", "sacks", "sack", "sacks"], pass: ["passing", "passingYards", "yard", "yards"] };
  // Who is who in ESPN's box score: his ESPN id, else the name, else last name and first letter in his team (ESPN has Joshua Metellus and Cam Bynum, the bets have Josh and Camryn).
  const last = n => n.split(" ").slice(1).join(" ");
  const people = ps => ps.flatMap(t => (t.statistics || []).flatMap(s => (s.athletes || []).map(p => { const a = p.athlete || {}; return { g: s.name, id: String(a.id || ""), n: plain(a.displayName), tm: abb((t.team || {}).abbreviation), v: Object.fromEntries((s.keys || []).map((k, i) => [k, parseFloat(p.stats[i])])) } })));
  const him = (b, x, g) => { const n = plain(x.pk), L = b.m.filter(p => !x.tm || p.tm === x.tm), z = [...new Map(L.filter(p => p.n[0] === n[0] && last(p.n) === last(n)).map(p => [p.id, p])).values()], w = x.eid && b.m.find(p => p.id === String(x.eid)) || L.find(p => p.n === n) || (z.length === 1 ? z[0] : null); return { w, p: w && b.m.find(p => p.id === w.id && p.g === g) } };
  // ESPN's tackles include kicks and punts, DraftKings' do not. They are in the play list: "M.Price to MIN 24 for 21 yards (J.Magee; C.Yankoff)."
  const onKicks = d => { const seen = new Set(), o = []; [...((d || {}).previous || []), (d || {}).current].forEach(z => ((z || {}).plays || []).forEach(p => { const t = String(p.text || "").split("REVERSED.").pop(); if (seen.has(p.id) || !/\b(kicks|punts) (onside )?-?\d+ yard|\b(punt|field goal) is\b/i.test(t) || /- No Play/i.test(t)) return; seen.add(p.id); for (const m of t.matchAll(/for (?:-?\d+ yards?|no gain) \(([^()]+)\)/g)) o.push(...m[1].split(/[;,]/)) })); return o };
  const kicksOf = (b, w) => b.k.filter(x => { const m = /^\s*([A-Za-z]+)\.\s?(.+)$/.exec(x); return m && m[1][0].toLowerCase() === w.n[0] && plain(m[2]) === last(w.n) }).length;
  async function nflScores(rs) {
    const key = r => r.d + "|" + r.ev, open = rs.filter(r => STAT[r.raw.mk] && r.start && Date.now() > r.start.getTime() - 6e4 && r.d >= addDays(etToday(), -1));
    const need = open.filter(r => { const g = N.games.get(key(r)); return !g || !g.done || !(N.box.get(g.id) || {}).done }); if (!need.length || Date.now() - N.at < 4e4) return N.at;
    const days = [...new Set(need.map(r => r.d))], js = await Promise.all(days.map(d => get(`${API}scoreboard?dates=${d.replace(/-/g, "")}`))); if (!js.some(Boolean)) return N.at;
    js.forEach((j, i) => ((j && j.events) || []).forEach(e => { const c = (e.competitions || [])[0], s = e.status || {}, ty = s.type || {}; if (!c) return; const t = w => c.competitors.find(x => x.homeAway === w), h = t("home"), a = t("away"); if (!h || !a) return;
      const H = abb(h.team.abbreviation), A = abb(a.team.abbreviation); N.games.set(`${days[i]}|${A} @ ${H}`, { id: e.id, state: ty.state, done: !!ty.completed, half: /HALF/.test(ty.name || ""), per: s.period || 1, clock: s.displayClock || "", score: `${A} ${+a.score || 0}, ${H} ${+h.score || 0}` }) }));
    const gs = new Map(need.map(r => N.games.get(key(r))).filter(g => g && g.state !== "pre").map(g => [g.id, g]));
    await Promise.all([...gs.values()].map(async g => { const b = N.box.get(g.id); if (b && (b.done || !g.done && Date.now() - b.at < 11e4)) return; const j = await get(`${API}summary?event=${g.id}`), ps = j && j.boxscore && j.boxscore.players; if (!ps) return;
      N.box.set(g.id, { done: g.done, at: Date.now(), m: people(ps), k: onKicks(j.drives) }) }));
    return N.at = Date.now() }
  function nflLive(r) {
    const x = r.raw, g = N.games.get(r.d + "|" + r.ev), S = STAT[x.mk]; if (!g || !S) return null; if (g.state === "pre") return { pre: true };
    const o = { fin: g.done, txt: g.done ? "Final" : g.half ? "Halftime" : g.per > 4 ? `Overtime ${g.clock}` : `${["1st", "2nd", "3rd", "4th"][g.per - 1]} quarter ${g.clock}`, score: g.score };
    const ck = /(\d+):(\d+)/.exec(g.clock || ""); o.el = g.done || g.per > 4 ? 1 : g.half ? .5 : Math.min(1, ((g.per - 1) * 900 + 900 - (ck ? +ck[1] * 60 + +ck[2] : 900)) / 3600);      // share of the game gone
    const b = N.box.get(g.id); if (!b || g.done && !b.done) return o; const { w, p } = him(b, x, S[0]); let v = p ? p.v[S[1]] : null; if (v > 0 && x.mk === "tkl" && x.bk !== "fanduel") v = Math.max(0, v - kicksOf(b, w));
    if (v == null || isNaN(v)) { if (!g.done && (w || x.eid)) o.now = `0 ${S[3]}`; return o }      // not in the box score: nothing yet, or he sat out. After the game that is for the official grade.
    o.now = `${v} ${v === 1 ? S[2] : S[3]}`; const over = x.sd === "over"; if (v > x.ln) o.res = over ? "W" : "L"; else if (g.done) o.res = v === x.ln ? "P" : over ? "L" : "W"; return o }
  if (NCSUN.byId.nfl && !NCSUN.byId.nfl.liveOf) Object.assign(NCSUN.byId.nfl, { scores: nflScores, liveOf: nflLive });

  // ---------------------------------------------------------------- UFC moneylines: the round, and who won and how as soon as the fight ends
  const F = { by: new Map(), at: 0 };
  async function ufcScores(rs) {
    const fight = r => F.by.get(r.d + "|" + plain(r.raw.pk)), open = rs.filter(r => (r.raw.mk || "ML") === "ML" && r.d <= etToday() && r.d >= addDays(etToday(), -1) && !(fight(r) || {}).done); if (!open.length || Date.now() - F.at < 4e4) return F.at;
    const days = [...new Set(open.map(r => r.d))], js = await Promise.all(days.map(d => get(`${ESPN}mma/ufc/scoreboard?dates=${d.replace(/-/g, "")}`))); if (!js.some(Boolean)) return F.at;
    js.forEach((j, i) => ((j && j.events) || []).forEach(e => (e.competitions || []).forEach(c => { const s = c.status || {}, ty = s.type || {}, how = /Winner (.+)$/.exec(((c.details || []).map(x => (x.type || {}).text || "").find(x => /Winner/.test(x))) || ""), ps = (c.competitors || []).map(x => ({ n: plain(x.athlete && x.athlete.displayName), w: x.winner === true }));
      ps.forEach(p => F.by.set(`${days[i]}|${p.n}`, { state: ty.state, done: !!ty.completed, res: ps.some(x => x.w) ? p.w ? "W" : "L" : null, how: how ? how[1].replace(/kotko/i, "KO/TKO") : "", rd: s.period || 1, clock: s.displayClock || "" })) })));
    return F.at = Date.now() }
  function ufcLive(r) {
    const f = (r.raw.mk || "ML") === "ML" ? F.by.get(r.d + "|" + plain(r.raw.pk)) : null; if (!f) return null; if (f.state === "pre") return { pre: true };
    return f.done ? { fin: true, txt: "Final", score: clean(r.ev), short: f.how ? `${f.how}${/dec/i.test(f.how) ? "" : `, round ${f.rd}`}` : "", res: f.res } : { txt: `Round ${f.rd}, ${f.clock}`, score: clean(r.ev) } }
  if (NCSUN.byId.ufc && !NCSUN.byId.ufc.liveOf) Object.assign(NCSUN.byId.ufc, { scores: ufcScores, liveOf: ufcLive });

  // ---------------------------------------------------------------- where a bet stands: wait, live, done (final score known, not graded yet), over (finished, no score) or graded
  function stand(r) {
    if (r.r) return { ph: "graded", res: r.r, pl: r.pl || 0 }; const s = spOf(r), t = Date.now(), at = r.start ? r.start.getTime() : null; let l = null; try { l = s.liveOf ? s.liveOf(r) : null } catch (e) { console.error(e) }
    if (l && l.pre || at == null) return { ph: "wait" }; const pl = l && l.res ? (l.res === "W" ? payout(r.o) : l.res === "L" ? -1 : 0) * (r.stake ?? 1) : null;
    if (l && l.fin) return l.res ? { ph: "done", res: l.res, pl, l } : { ph: "over", l }; if (l) return { ph: "live", l, res: l.res || null, pl };
    return { ph: t < at ? "wait" : t < at + r.hours * 36e5 ? "live" : "over" } }

  // ---------------------------------------------------------------- when each model posts next
  const nowET = () => { const p = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()).forEach(x => p[x.type] = x.value); return `${etToday()} ${p.hour}:${p.minute}` };
  function nextAt(s) {
    const m = s.data.meta || {}, now = nowET(), up = x => x && x > now ? x : null; if (m.nextAt) return up(m.nextAt); if (s.id === "nfl") return up(extra.nflLock);
    if (s.id === "ncaab" && !m.brk && m.date >= addDays(etToday(), -4)) { const t = etToday(); return now < `${t} 05:15` ? `${t} 05:15` : now < `${t} 21:05` ? `${t} 21:05` : `${addDays(t, 1)} 05:15` } return null }
  const dayAt = x => { const [d, t] = x.split(" "), n = U.daysTo(d); return `${n === 0 ? "" : n === 1 ? "tomorrow " : n < 7 ? dateTxt(d).split(",")[0] + " " : dateTxt(d).replace(/^\w+, /, "") + ", "}${timeTxt(t)}` };
  const nextTxt = s => { const m = s.data.meta || {}, at = nextAt(s); return at ? `next bets ${dayAt(at)}` : s.id === "ncaab" && !m.brk ? "" : m.next || (m.emptyHead && !/^No /.test(m.emptyHead) ? m.emptyHead.toLowerCase() : "") };

  // ---------------------------------------------------------------- pieces
  const ico = s => `<i class="hm-ico" aria-hidden="true">${s.icon || '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/></svg>'}</i>`;
  const isTotal = r => /^(Over|Under) [\d.]+$/.test(r.pick), clean = s => String(s || "").replace(/ @ /g, " at ");
  const uTxt = x => x === 0.5 ? "½ unit" : x === 0.25 ? "¼ unit" : x === 1 ? "" : `${x} units`;
  const shortPick = r => r.pick.replace("tackles + assists", "tkl + ast").replace(/ (under|over) (\S+) (.+)$/, (m, a, b, c) => ` ${a}\u00a0${b}\u00a0${c.replace(/ /g, "\u00a0")}`);
  const goodTo = r => (r.limit || "").replace(/^Take (.+) or better$/, "Good to $1");
  const key = r => { const s = spOf(r), k = s.gameKey ? s.gameKey(r) : null; return `${r.sport}|${k || [r.d, r.t, r.ev].join("|")}` };
  function betHTML(r) {
    const s = spOf(r), st = stand(r), l = st.l || {}, on = st.ph === "live", tag = (r.ref ? '<span class="hm-tag">Ref bet</span>' : "") + (NCSUN.mineTag ? NCSUN.mineTag(r) : ""), u = uTxt(r.stake ?? 1), hand = s.hand, px = `${am(r.o)}${r.bk && !hand ? ` ${esc(r.bk)}` : ""}`;
    const right = st.res ? `<b class="${st.res === "W" ? "pos" : st.res === "L" ? "neg" : ""}">${{ W: "Won", L: "Lost", P: "Push" }[st.res]}</b><span>${esc(l.now || "")}</span>`
      : on && l.win != null ? `<b class="${l.win >= 11 / 21 ? "pos" : "neg"}">${l.win > .995 ? "99+" : l.win < .005 ? "&lt;1" : Math.round(+(100 * l.win).toFixed(1))}%</b><span>to win now</span>`
        : on && l.now ? `<b>${esc(l.now.split(" ")[0])}</b><span>${esc(l.now.split(" ").slice(1).join(" "))}</span>` : `<b class="px">${am(r.o)}</b><span>${hand ? "hand pick" : NCSUN.tap && NCSUN.tap.mini(r) || esc(r.bk || "")}</span>`;
    const foe = r.sport === "ufc" ? String(r.detail || "").split(" · ")[0] : "", sub = on || st.res ? [foe, l.worth != null ? `Worth <b>${(l.worth / 100).toFixed(2)}u</b> per unit bet` : st.res || l.now ? px : "", l.worth != null ? "" : u] : [foe, goodTo(r) ? `<span class="${r.limitGone ? "warn" : "hm-good"}">${esc(goodTo(r))}</span>` : "", NCSUN.lineNow && !hand ? NCSUN.lineNow(r) : "", NCSUN.tap && NCSUN.tap.text ? NCSUN.tap.text(r) : r.extra || "", u], why = r.r ? "" : NCSUN.betBody(r);
    const top = `<span class="hm-what"><b class="${r.pick.length > 24 ? "long" : ""}">${esc(shortPick(r))}</b>${tag}<small>${sub.filter(Boolean).join(" · ")}</small></span><span class="hm-px">${right}</span>${on && !st.res ? gx("strip", r, l) : ""}`;
    return why ? `<details class="hm-bet" data-k="${esc(r.id)}"><summary>${top}</summary><div class="hm-body">${why}${NCSUN.openBet ? `<button type="button" class="ghost hm-all"${tie(r)}>${r.sport === "ncaab" && st.ph !== "wait" ? "How it's going" : "Open the bet"}</button>` : ""}</div></details>` : `<div class="hm-bet"><div class="hm-sum">${top}</div></div>` }
  // one card per game: its name (or the live score), then every bet we have on it
  function gameHTML(rs) {
    const r = rs.find(x => !x.ref) || rs[0], s = spOf(r), l = rs.map(x => stand(x)).find(x => x.ph === "live"), sc = l && l.l;
    return `<article class="hm-game${l ? " live" : ""}">${(!l || sc) && gx("head", r.sport, clean(r.ev), sc, ico(s), l && NCSUN.tvTag ? NCSUN.tvTag(r) : "") || `<header>${ico(s)}${l ? `<span class="hm-on">Live</span><span>${esc(sc ? sc.txt : "In progress")}</span><b>${esc(sc ? sc.score : clean(r.ev))}</b>` : `<span>${esc(clean(r.ev))}</span>`}</header>`}${rs.map(betHTML).join("")}${!l && NCSUN.tvTag ? NCSUN.tvTag(r) : ""}</article>` }
  function boardHTML(open, today) {
    const days = new Map(); open.forEach(r => { const d = r.d || "~"; if (!days.has(d)) days.set(d, new Map()); const T = days.get(d), t = r.t || "~"; if (!T.has(t)) T.set(t, new Map()); const G = T.get(t), k = key(r); if (!G.has(k)) G.set(k, []); G.get(k).push(r) });
    const name = d => d === "~" ? "This week" : d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : d < today ? "Last night" : dateTxt(d), many = days.size > 1 || !days.has(today);
    return [...days.entries()].map(([d, T]) => { const n = [...T.values()].reduce((a, G) => a + [...G.values()].reduce((x, y) => x + y.length, 0), 0);
      return `${many ? `<div class="hm-day"><h2>${esc(name(d))}</h2><span>${n} ${plural(n, "bet")}</span></div>` : ""}<ol class="hm-tl${d === "~" ? " flat" : ""}">${[...T.entries()].map(([t, G]) => { const gs = [...G.values()], on = gs.some(g => g.some(r => stand(r).ph === "live")); return `<li class="${on ? "on" : ""}">${t === "~" ? d === "~" ? "" : `<div class="hm-time">${[...G.values()].some(g => g[0].sport === "ufc") ? "Fight night" : "Time not set"}</div>` : `<div class="hm-time">${esc(timeTxt(t))}</div>`}${gs.map(safe(gameHTML)).join("")}</li>` }).join("")}</ol>` }).join("") }

  const safe = f => x => { try { return f(x) } catch (e) { console.error("home", e); return "" } };
  const tally = rs => stats(rs.map(r => [r, stand(r)]).filter(x => x[1].res).map(([r, s]) => ({ r: s.res, pl: s.pl, stake: r.stake })));
  // one finished bet, on one or two short lines
  function rowHTML(r) {
    const s = spOf(r), st = stand(r), l = st.l || {}, x = r.raw || {}, res = st.res, tot = isTotal(r), sum = /^(\d+)-(\d+)$/.exec(r.act || ""), hoops = r.sport === "ncaab";
    const vs = hoops ? tot ? clean(r.ev) : `${x.ha === "A" ? "at" : "vs"} ${x.op || ""}` : r.sport === "ufc" ? String(r.detail || "").replace(/ · .*$/, "") : r.sport === "nfl" ? "" : tot ? clean(r.ev).replace(/ · .*$/, "") : "";
    const what = r.r ? hoops && tot ? `${r.ref ? r.act : sum ? +sum[1] + +sum[2] : r.act} points` : r.act || "" : l.now || l.short || (l.score ? `${l.score}, waiting on the grade` : "Waiting on the grade"), ch = res ? { W: "W", L: "L", P: "P" }[res] || "–" : "…";
    const more = [what, r.sport === "nfl" || !vs && !tot && !hoops ? clean(r.ev) : "", r.ref ? "ref bet" : ""].filter(Boolean).map(esc).concat(r.r && r.cl ? [`<span class="${sgn(r.clv)}">closed ${esc(r.cl.closed)}</span>`] : []);
    return `<li class="${res || "q"}"${tie(r)}><i title="${{ W: "Won", L: "Lost", P: "Push" }[res] || "Waiting on the grade"}">${ch}</i><span><span><b>${esc(r.pick)}</b>${vs ? " " + esc(vs) : ""}</span><small>${more.join(" · ")}</small></span><em class="${sgn(st.pl || 0)}">${res ? fmtU(st.pl || 0) : ico(s)}</em></li>` }
  function dayHTML(d, rs, name, keep) {
    const s = tally(rs), cv = NCSUN.clvStats(rs.filter(r => r.cl)), few = rs.length <= keep + 2 ? rs.length : keep, li = rs.map(safe(rowHTML));
    return `<section class="hm-res"><header><b>${esc(name)}</b><span>${rec(s)}</span><em class="${sgn(s.u)}">${fmtU(s.u)}</em>${cv.n ? `<small>beat the close ${cv.beat} of ${cv.n}</small>` : ""}${NCSUN.picture && s.n + s.p ? `<button type="button" class="picb" data-pic="done:${d}" aria-label="Picture of these results to share" title="Picture to share"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5 12 3.5l4 4M5 12.5V20h14v-7.5"/></svg></button>` : ""}${NCSUN.replayBtn ? NCSUN.replayBtn(d, rs) : ""}</header>${tales.get(d) ? `<p class="hm-story">${tales.get(d)}</p>` : ""}<ul>${li.slice(0, few).join("")}</ul>${few < li.length ? `<details data-k="day${d}"><summary>Show ${li.length - few} more</summary><ul>${li.slice(few).join("")}</ul></details>` : ""}</section>` }
  function rideHTML(s) {
    const d = s.data, m = d.meta || {}, g = d.live.filter(r => r.status === "graded").sort(NCSUN.byTime), st = stats(g), open = d.today.filter(r => !r.paper && !r.r && ["wait", "live"].includes(stand(r).ph)), lv = open.filter(r => stand(r).ph === "live").length, late = d.error || (m.health || {}).ok === false;
    const since = s.hand ? "hand picks" : (/since .+$/i.exec(s.trendLabel || "") || [""])[0], line = [lv ? `<b>${lv} live</b>` : "", open.length > lv ? `<b>${open.length - lv} to come</b>` : "", d.error ? "didn't load" : late ? '<b class="neg">updates running late</b>' : "", d.error ? "" : esc(nextTxt(s))].filter(Boolean).join(" · ");
    return `<li><a href="#${s.id}" data-go="${s.id}">${ico(s)}<span class="nm"><b>${esc(nameOf(s))}</b>${since ? `<small>${esc(since)}</small>` : ""}</span><span class="rc"><b>${g.length ? rec(st) : "–"}</b><em class="${sgn(st.u)}">${g.length ? fmtU(st.u) : ""}</em></span><span class="ln"><span>${cap1(line) || "Nothing open"}</span>${g.length > 1 ? NCSUN.spark(g.slice(-40), 92, 28) : ""}</span></a></li>` }

  // ---------------------------------------------------------------- the page
  // the live bar and its sheet (flow.js) show the same bets, scores and cards as this page
  const pull = async () => { const open = bets().filter(r => !r.r); await Promise.all(sportsOn().filter(s => s.scores).map(s => { const rs = open.filter(r => r.sport === s.id); return rs.length ? s.scores(rs) : null })) };
  const css = () => { if (!$("#hm-css")) document.head.insertAdjacentHTML("beforeend", `<style id="hm-css">${CSS}</style>`); gx("css") }, tie = r => NCSUN.tie ? NCSUN.tie(r) : "";
  NCSUN.board = { css, pull, stand, shortPick, boardHTML: (o, d) => boardHTML(o, d), dayHTML: (d, rs, n, k) => dayHTML(d, rs, n, k), bets: () => bets(), byStart: (a, b) => byStart(a, b) };
  const tales = new Map(); async function tell(ds, of) { for (const d of ds) { if (tales.has(d)) continue; const rs = of(d); if (!rs.length || rs.some(r => stand(r).ph !== "graded")) continue; tales.set(d, ""); try { const t = await NCSUN.tale(rs); if (t) { tales.set(d, t); if (!$("#home").hidden) paint() } } catch (e) { console.error("tale", e) } } }
  let seen = null; function since(R) {
    try { const now = Date.now(), k = "ncsun_seen"; if (!seen) { const s = JSON.parse(localStorage.getItem(k) || "null"); seen = !s ? { prev: null } : now - s.t > 3 * 36e5 ? { prev: { t: s.t, w: s.w, l: s.l, u: s.u } } : { prev: s.prev || null } }
      localStorage.setItem(k, JSON.stringify({ t: now, w: R.w, l: R.l, u: R.u, prev: seen.prev })); const p = seen.prev, w = p ? R.w - p.w : 0, l = p ? R.l - p.l : 0, x = $("#hm-since"); if (!x) return;
      const at = p && new Date(p.t), days = p ? (now - p.t) / 864e5 : 0; x.innerHTML = p && w >= 0 && l >= 0 && w + l > 0 && days < 60 ? `Since your last visit, ${days < 6 ? at.toLocaleDateString("en-US", { weekday: "short" }) + " " + at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}: <b>${w}-${l}</b> <b class="${sgn(R.u - p.u)}">${fmtU(R.u - p.u)}</b>` : "" } catch (e) { } }
  const extra = { nflLock: null }, shown = {}, size = () => innerWidth < 600 ? 0 : innerWidth < 980 ? 1 : 2; let el = null, chart = "", copy = "", was = -1, ticked = false;
  function put(id, html) {      // redraw one part, and only when it changed; whatever was open stays open
    if (shown[id] === html) return; shown[id] = html; const x = $("#" + id), open = new Set([...x.querySelectorAll("details[data-k][open]")].map(d => d.dataset.k)); x.innerHTML = html; x.querySelectorAll("details[data-k]").forEach(d => { if (open.has(d.dataset.k)) d.open = true }) }
  const sportsOn = () => NCSUN.sports.filter(s => !s.hidden && s.data);
  const bets = () => sportsOn().flatMap(s => s.data.today.concat(s.data.live.filter(r => !s.data.today.some(t => t.id === r.id)))).filter(r => !r.paper);
  const byStart = (a, b) => (a.start ? a.start.getTime() : 9e15) - (b.start ? b.start.getTime() : 9e15) || (a.ord || 0) - (b.ord || 0);
  function paint() {
    was = size(); const sp = sportsOn(), all = bets(), today = etToday(), yday = addDays(today, -1), P = new Map(all.map(r => [r, stand(r)])), is = (...x) => r => x.includes(P.get(r).ph);
    const open = all.filter(is("wait", "live")).sort(byStart), live = open.filter(is("live")), wait = open.filter(is("wait")), fin = all.filter(r => r.d && r.d >= addDays(today, -6) && is("graded", "done", "over")(r) && r.status !== "void");
    const tod = wait.filter(r => r.d === today), word = tod.length && tod.every(r => r.t && r.t >= "17:00") ? "tonight" : "today";
    NCSUN.homeMascot = (live[0] || wait[0] || fin.slice().sort(NCSUN.byTime).pop() || {}).sport; if (!$("#home").hidden) NCSUN.mascot("home");
    // headline
    const n = x => `${x} ${plural(x, "bet")}`, soon = sp.map(s => [nextAt(s), s]).filter(x => x[0]).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(0, 2), nx = soon.map(([at, s]) => `${s.id === "nfl" ? "NFL props" : s.short.length > 3 ? s.short.toLowerCase() : s.short} ${dayAt(at)}`).join(", "), w0 = tod[0] || wait[0];
    const T = tally(fin.filter(r => r.d === today)), tmr = addDays(today, 1), tm = wait.filter(r => r.d === tmr), clock = r => r.t ? `${timeTxt(r.t)} ET`.replace(/ /g, "\u00a0") : "", take = "Past “good to”, skip it.", next = nx ? `Next bets: ${nx}.` : "";
    const [h1, lede] = sp.length && sp.every(s => s.data.error) ? ["Couldn't <em>load</em>", ""]
      : live.length ? [`${live.length} live <em>now</em>`, tod.length ? `${tod.length} more ${word}${tod[0].start && tod[0].start.getTime() < Date.now() ? ", about to start" : clock(tod[0]) ? `, ${tod.length > 1 ? "the next " : ""}at ${clock(tod[0])}` : ""}.` : tm.length ? `${tm.length} more tomorrow${clock(tm[0]) ? `, the first at ${clock(tm[0])}` : ""}.` : next]
        : tod.length ? [`${T.n ? `${tod.length} more` : n(tod.length)} <em>${word}</em>`, `${tod[0].start && tod[0].start.getTime() < Date.now() ? "About to start. " : clock(tod[0]) ? `${tod.length > 1 ? `The ${T.n ? "next" : "first"} starts` : "It starts"} at ${clock(tod[0])}. ` : ""}${take}`]
          : wait.length ? [`${n(wait.length)} <em>${w0.d === tmr ? "tomorrow" : "waiting"}</em>`, `${!w0.d || w0.d === tmr && !w0.t ? "" : `The first is ${w0.d === tmr ? "" : dateTxt(w0.d)}${w0.t ? `${w0.d === tmr ? "" : ","} at ${clock(w0)}` : ""}. `.replace("is  at", "is at")}${take}`]
            : ["No bets <em>right now</em>", next || "Each model shows below when it posts next."];
    put("home-kicker", esc(dateTxt(today))); put("home-h1", h1); $("#home-lede").textContent = lede; if (NCSUN.replayCta) NCSUN.replayCta(!open.length);
    const lost = sp.length > 0 && sp.every(s => s.data.error); ["#hm-score", ".hm-s2", ".hm-s3"].forEach(q => $(q).hidden = lost);
    // today, yesterday (or the last day with results), everything
    const last = fin.filter(r => r.d < today && P.get(r).res).map(r => r.d).sort().pop(), Y = tally(fin.filter(r => r.d === last)), models = sp.filter(s => !s.hand), run = models.flatMap(s => s.data.live.filter(r => r.status === "graded" && (!s.headline || s.headline(r)))).sort(NCSUN.byTime), R = stats(run), cv = NCSUN.clvStats(run);
    const cell = (a, s, none) => `<div><small>${a}</small><b>${s && s.n + s.p ? rec(s) : "–"}</b><em class="${s && s.n ? sgn(s.u) : ""}">${s && s.n + s.p ? fmtU(s.u) : none}</em></div>`;
    put("hm-score", cell("Today", T, open.some(r => r.d === today) ? "none yet" : "no bets") + cell(last === yday ? "Yesterday" : last ? dateTxt(last).split(",")[0] : "Yesterday", Y, "no bets") + cell("All models", R, "none yet"));
    const wd = [today, tmr].find(d => all.some(r => r.d === d)) || (wait[0] || {}).d, wh = all.filter(r => r.d && r.d === wd).sort(byStart), cum = [0]; run.forEach(r => cum.push(cum[cum.length - 1] + (r.pl || 0)));
    gx("scene", { cum, rows: run, note: models.map(s => [s, (/since .+$/i.exec(s.trendLabel || "") || [""])[0]]).filter(x => x[1]).map(([s, t]) => `${s.short} ${t}`).join(", "), bets: wh.map(r => { const s = P.get(r); return { p: r.pick, t: `${r.pick}, ${clean(r.ev)}`, st: s.res || (s.ph === "wait" ? "wait" : s.ph === "live" ? "live" : "P") } }), sign: wh.length ? wd === today ? word : wd === tmr ? "tomorrow" : dateTxt(wd).split(",")[0] : "no bets", won: !open.length && T.n > 1 && T.u > 0, ready: ticked });
    // bets
    const failed = sp.filter(s => s.data.error), err = failed.length ? `<div class="banner err"><b>Couldn't load</b><span>${failed.map(s => esc(nameOf(s))).join(", ")} didn't load, so ${failed.length === sp.length ? "there is nothing to show yet" : "those bets are missing here"}. Check your connection and refresh.</span></div>` : "";
    put("hm-bets", err + (open.length ? boardHTML(open, today) + `<div class="hm-foot"><span>Eastern time. ${open.every(r => (r.stake ?? 1) === 1) ? "One unit each." : "One unit each unless it says otherwise."}${live.some(r => P.get(r).l) ? " Scores update by themselves." : ""}</span>${wait.length || live.length ? `<span style="display:flex;flex-wrap:wrap;gap:8px">${NCSUN.tap ? NCSUN.tap.all(wait) : ""}${live.length && NCSUN.liveBoard ? '<button class="ghost" data-board>Live board</button>' : ""}${NCSUN.picture && wait.length ? '<button class="ghost" data-pic="open">Picture</button>' : ""}${wait.length ? '<button class="ghost" data-hmcopy>Copy list</button>' : ""}${NCSUN.mineAll ? NCSUN.mineAll() : ""}</span>` : ""}</div>` : ""));
    if (NCSUN.boost) try { NCSUN.boost($("#hm-boost")) } catch (e) { console.error("boost", e) }
    if (NCSUN.night) try { NCSUN.night($("#hm-night")) } catch (e) { console.error("night", e) } if (NCSUN.mineHome) try { NCSUN.mineHome($("#hm-mine")) } catch (e) { console.error("mine", e) }
    copy = [`${dateTxt(today)}: ${n(wait.length)}, 1 unit each${wait.some(r => (r.stake ?? 1) !== 1) ? " unless marked" : ""}`].concat(wait.map(r => `${r.d && r.d !== today ? dateTxt(r.d).replace(/^(\w+), .*/, "$1 ") : ""}${r.t ? timeTxt(r.t) + "  " : ""}${r.pick}${isTotal(r) || spOf(r).id === "nfl" ? ` (${clean(r.ev)})` : ""}  ${spOf(r).hand ? "" : r.bk + " "}${am(r.o)}${goodTo(r) ? ", " + goodTo(r).toLowerCase() : ""}${uTxt(r.stake ?? 1) ? ", " + uTxt(r.stake) : ""}`)).join("\n");
    // models, results
    put("hm-rides", `<ul>${sp.map(safe(rideHTML)).join("")}</ul>`);
    const days = [...new Set(fin.map(r => r.d))].sort().reverse(), of = d => fin.filter(r => r.d === d).sort(NCSUN.byTime).reverse(), dn = d => d === today ? "Today" : d === yday ? "Yesterday" : dateTxt(d), top = days.slice(0, days[0] === today ? 2 : 1), rest = days.slice(top.length);
    put("hm-results", days.length ? top.map(d => dayHTML(d, of(d), dn(d), was === 2 ? 8 : 6)).join("") + (rest.length ? `<details class="hm-older" data-k="older"><summary>Earlier this week<span>${rest.length} ${plural(rest.length, "day")}, ${rec(tally(fin.filter(r => rest.includes(r.d))))}</span></summary>${rest.map(d => dayHTML(d, of(d), dn(d), 99)).join("")}</details>` : "") + (fin.some(is("done")) ? '<p class="note">Finals count here right away. The official grade and the closing line post in the morning.</p>' : "") : '<p class="note">No results in the last week.</p>');
    since(R); if (NCSUN.tale) setTimeout(() => tell(days.slice(0, 3), of), 900);
    // the ride
    const sig = run.length + "|" + R.u.toFixed(2) + "|" + !was; $("#hm-ride").hidden = run.length < 2;
    if (sig !== chart && run.length > 1) { chart = sig; const since = models.map(s => [s, (/since .+$/i.exec(s.trendLabel || "") || [""])[0]]).filter(x => x[1]);
      $("#hm-k").innerHTML = `<div><small>Record</small><b>${rec(R)}</b><span>${pct(R.wp)}; 52.4% breaks even</span></div><div><small>Units</small><b class="${R.u >= 0 ? "pos" : "neg"}">${fmtU(R.u)}</b><span>at the posted prices</span></div><div><small>Return</small><b class="${R.roi >= 0 ? "pos" : "neg"}">${R.roi >= 0 ? "+" : "−"}${Math.abs(100 * R.roi).toFixed(1)}%</b><span>per unit bet</span></div><div><small>Vs the close</small><b>${cv.beat}-${cv.worse}</b><span>better vs worse number</span></div>`;
      $("#hm-note").textContent = `Every model's bets this season in date order${since.length ? `; ${since.map(([s, t]) => `${s.short} ${t}`).join(", ")}` : ""}.${sp.some(s => s.hand && s.data.live.length) ? " Hand picks are not on it." : ""}${NCSUN.luckOf && run.length > 99 && R.u > 0 ? ` Someone with no edge does this well ${NCSUN.inN(NCSUN.luckOf(run).p)}.` : ""}`; NCSUN.coaster($("#h-chart"), run, null); const ps = gx("pass", run), q = $("#hm-pass"); q.hidden = !ps; if (ps) q.querySelector(".panel").innerHTML = ps }
    if (NCSUN.owner && !$("#h-activity").innerHTML) NCSUN.activity() }

  async function tick() {      // scores when a game is on; the clock moves bets from waiting to live to finished either way
    if (document.hidden || !el || $("#home").hidden) return;
    try { await pull() } catch (e) { console.error("scores", e) } paint(); ticked = true }
  NCSUN.home = function (root) {
    try {
      if (!el) { el = root; $("#v-home h1").id = "home-h1"; css();
        if (!$("#hm-score")) root.insertAdjacentHTML("beforebegin", '<div id="hm-score"></div>');
        gx("mount", $("#v-home > div"), $("#hm-score")); NCSUN.homePaint = () => { if (el && !$("#home").hidden) paint() };
        root.innerHTML = `<div class="hm-cols"><div class="hm-l"><section id="hm-bets" aria-label="Open bets"></section><section id="hm-ride" hidden><div class="hm-h"><h2>All models, <em>one ride</em></h2>${NCSUN.recap ? '<button type="button" class="fb-go" data-act="season"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg><span>In pictures</span></button>' : ""}</div><div class="kpis" id="hm-k"></div><div class="panel"><div id="h-chart"></div><p class="note" id="hm-note"></p></div></section><section id="hm-pass" hidden><div class="hm-h"><h2>Season <em>pass</em></h2><p class="note">One hole a day: green days are up, red days down, darker for more units. Tap one.</p></div><div class="panel"></div></section></div><div class="hm-r"><section id="hm-boost" aria-label="Best use of a profit boost" hidden></section><section id="hm-night" aria-label="How the day can end" hidden></section><section id="hm-mine" aria-label="My bets" hidden></section><section class="hm-s2"><div class="hm-h"><h2>The <em>models</em></h2></div><div id="hm-rides"></div></section><section class="hm-s3"><div class="hm-h"><h2>Results</h2><span class="note" id="hm-since"></span></div><div id="hm-results"></div></section></div></div><p class="note hm-end">A free hobby project. Every bet is posted before the game and graded in public.</p><div id="h-activity"></div>`;
        root.addEventListener("click", e => { const b = e.target.closest("[data-hmcopy]"); if (b) copyText(copy, b, "Copy list") });
        setInterval(tick, 45e3); document.addEventListener("visibilitychange", () => { if (!document.hidden) tick() }); addEventListener("resize", () => { if (el && size() !== was) paint() }) }
      Promise.all(NCSUN.sports.filter(s => !s.hidden).map(s => NCSUN.data(s)).concat(load("nfl_today.json").then(T => { extra.nflLock = T && T.next_lock || null }))).then(() => { paint(); tick() }).catch(fail);
    } catch (e) { fail(e) } };
  function fail(e) { console.error("home", e); gx("unmount"); if (el) { el.innerHTML = ""; el = null } const h = $("#v-home h1"), sc = $("#hm-score"), cs = $("#hm-css"); if (sc) sc.remove(); if (cs) cs.remove(); if (h) h.innerHTML = "Right <em>now</em>"; NCSUN.oldHome() }

  const CSS = `
#v-home{gap:18px}#home-body{gap:22px;padding-top:0}
#home .lede{margin-top:8px}
#hm-score{display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) minmax(0,1.3fr);background:#0F1736;color:#EEF2FF;border:2px solid var(--ink);border-radius:var(--r);overflow:hidden}
#hm-score>div{display:flex;flex-wrap:wrap;align-items:baseline;gap:5px 10px;padding:12px 16px;border-right:1px dashed #4A5478;min-width:0}#hm-score>div:last-child{border-right:0}
#hm-score small{flex-basis:100%;font:700 12px/1.2 var(--body);color:#B9C3E8}#hm-score b{flex-basis:100%;white-space:nowrap;font:400 24px/1 var(--display);font-variant-numeric:tabular-nums}#hm-score em{font:800 15px/1 var(--body);font-style:normal;color:#B9C3E8}#hm-score em.pos{color:#4FDB96}#hm-score em.neg{color:#FF8A70}
.hm-cols{display:grid;gap:30px;grid-template-columns:minmax(0,1fr)}.hm-l,.hm-r{display:contents}#hm-bets{order:1}.hm-s2{order:2}.hm-s3{order:3}#hm-ride{order:4}
.hm-cols section{min-width:0}#hm-ride,.hm-s2,.hm-s3{display:grid;gap:12px;align-content:start}#hm-ride[hidden]{display:none}
.hm-h h2{font-size:21px;line-height:1.1}
.hm-day{display:flex;align-items:baseline;gap:12px;margin:0 0 12px}.hm-day h2{font-size:21px;line-height:1.1}.hm-day span{color:var(--ink2);font-size:14px}.hm-tl+.hm-day{margin-top:26px}
.hm-tl{list-style:none;margin:0;padding:0 0 0 30px;position:relative;display:grid;gap:18px}
.hm-tl::before{content:"";position:absolute;left:5px;top:10px;bottom:6px;width:12px;border-inline:2.5px solid var(--track);background:repeating-linear-gradient(180deg,var(--track) 0 2.5px,transparent 2.5px 12px);opacity:.55}
.hm-tl>li{position:relative;display:grid;gap:10px;min-width:0}
.hm-tl>li::before{content:"";position:absolute;left:-29px;top:0;width:22px;height:22px;border-radius:50%;background:var(--sun);border:2.5px solid var(--ink);box-sizing:border-box}.hm-tl>li.on::before{background:var(--coral)}
.hm-tl.flat{padding-left:0}.hm-tl.flat::before,.hm-tl.flat>li::before{display:none}
.hm-time{font:400 17px/22px var(--display)}
.hm-game{background:var(--panel);border:2px solid var(--ink);border-radius:14px;box-shadow:4px 4px 0 var(--ink);min-width:0;overflow:hidden}.hm-game.live{border-color:var(--coral);box-shadow:4px 4px 0 var(--coral)}
.hm-game>header{display:flex;align-items:center;gap:8px;padding:10px 14px 0;font:700 14px/1.3 var(--body);color:var(--ink2)}
.hm-ico{flex:none;display:inline-grid;place-items:center;width:20px;height:20px;font-style:normal}.hm-ico svg{width:100%;height:100%;fill:none;stroke:var(--cobalt);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.hm-game.live>header{flex-wrap:wrap;gap:5px 9px;padding:9px 14px;background:color-mix(in srgb,var(--coral) 12%,var(--panel));font-size:14.5px}.hm-game.live>header b{color:var(--ink);font-weight:800}
.hm-on{display:inline-flex;align-items:center;gap:6px;font:800 11px/1 var(--body);color:#fff;background:#D23A1E;border-radius:999px;padding:5px 9px}.hm-on::before{content:"";width:7px;height:7px;border-radius:50%;background:#fff;animation:pulse 1.8s ease-in-out infinite}
.hm-bet+.hm-bet{border-top:1px dashed var(--line)}
.hm-bet>summary,.hm-sum{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 14px;padding:9px 14px 12px;align-items:start}.hm-bet>summary{list-style:none;cursor:pointer}.hm-bet>summary::-webkit-details-marker{display:none}
@media (hover:hover){.hm-bet>summary:hover{background:var(--panel2)}}
.hm-what{display:flex;flex-wrap:wrap;align-items:center;gap:5px 9px;min-width:0}.hm-what>b{font:400 20px/1.1 var(--display);text-transform:uppercase;overflow-wrap:anywhere}.hm-what>b.long{font-size:16.5px;line-height:1.15}
.hm-tag{font:800 11px/1 var(--body);color:var(--sun-ink);background:var(--sun);border-radius:999px;padding:4px 8px}
.hm-what small{flex-basis:100%;font-size:14px;line-height:1.45;color:var(--ink2)}.hm-what small b{color:var(--ink);font-weight:800}.hm-good{font-weight:700;color:var(--ink)}.hm-what .warn{color:var(--loss);font-weight:700}
.hm-px{display:grid;justify-items:end;gap:4px;text-align:right;white-space:nowrap}.hm-px b{font:800 19px/1.15 var(--body);font-variant-numeric:tabular-nums}.hm-px b.px{font:500 21px/1.1 var(--mono)}.hm-px span{font-size:13px;line-height:1.3;color:var(--ink2)}
.hm-bet>summary .hm-px span::after{content:"+";display:inline-grid;place-items:center;width:18px;height:18px;margin-left:7px;border-radius:50%;border:1.5px solid var(--line);font:700 12px/1 var(--body);color:var(--cobalt);vertical-align:-3px}.hm-bet[open]>summary .hm-px span::after{content:"−"}
.hm-body{display:grid;gap:12px;padding:0 14px 14px}
.hm-end{margin:0;text-align:center;font-size:13.5px}
.hm-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;margin-top:14px;font-size:13.5px;color:var(--ink2)}
#hm-bets:empty{display:none}
#hm-rides ul,.hm-res ul{list-style:none;margin:0;padding:0}
#hm-rides{background:var(--panel);border:2px solid var(--ink);border-radius:var(--r);box-shadow:4px 4px 0 var(--ink);overflow:hidden}
#hm-rides li+li{border-top:1px solid var(--line)}
#hm-rides a{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:3px 11px;align-items:center;padding:11px 14px;color:inherit;text-decoration:none}
@media (hover:hover){#hm-rides a:hover{background:var(--panel2)}}
#hm-rides .hm-ico{width:22px;height:22px}#hm-rides .nm{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px}#hm-rides .nm b{font:800 15.5px/1.25 var(--body)}#hm-rides .nm small{font-size:12.5px;color:var(--ink2)}
#hm-rides .rc{display:flex;align-items:baseline;gap:9px;justify-content:flex-end}#hm-rides .rc b{font:400 18px/1 var(--display);font-variant-numeric:tabular-nums}#hm-rides .rc em{font:800 14px/1 var(--body);font-style:normal;min-width:50px;text-align:right}
#hm-rides .ln{grid-column:2/-1;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:28px;font-size:13.5px;line-height:1.35;color:var(--ink2)}#hm-rides .ln b{color:var(--coral-ink)}#hm-rides .ln b.neg{color:var(--loss)}#hm-rides svg.spark{flex:none;width:92px;height:28px}
#hm-results{display:grid;gap:16px}
.hm-res{background:var(--panel);border:2px solid var(--ink);border-radius:var(--r);box-shadow:4px 4px 0 var(--ink);overflow:hidden}
.hm-res>header{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 10px;padding:11px 14px;border-bottom:1px solid var(--line);background:var(--panel2)}.hm-res>header b{font:800 15.5px/1.2 var(--body)}.hm-res>header span{font:500 15px/1.2 var(--mono)}.hm-res>header em{font:800 15px/1.2 var(--body);font-style:normal}.hm-res>header small{margin-left:auto;font-size:13px;color:var(--ink2)}
.hm-res li{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:2px 11px;align-items:center;padding:8px 14px}.hm-res li+li,.hm-res details ul{border-top:1px solid var(--line)}
.hm-res li>i{display:grid;place-items:center;width:22px;height:22px;border-radius:6px;font:800 12px/1 var(--body);font-style:normal;color:#fff;background:var(--ink2)}.hm-res li.W>i{background:#0F7A45}.hm-res li.L>i{background:#C8283F}.hm-res li.q>i{background:var(--panel2);color:var(--ink2)}
.hm-res li>span{display:grid;gap:1px;min-width:0;font-size:15px;line-height:1.35;color:var(--ink2)}.hm-res li b{font-weight:800;color:var(--ink)}.hm-res li small{font-size:13px;line-height:1.35;color:var(--ink2)}.hm-res li small .pos{color:var(--win)}.hm-res li small .neg{color:var(--loss)}.hm-res li>em{font:800 14.5px/1 var(--body);font-style:normal;font-variant-numeric:tabular-nums}
#home em.pos,#home .hm-px b.pos{color:var(--win)}#home em.neg,#home .hm-px b.neg{color:var(--loss)}#home #hm-score em.pos{color:#4FDB96}#home #hm-score em.neg{color:#FF8A70}
.hm-res>details>summary,.hm-older>summary{list-style:none;cursor:pointer;padding:12px 14px;font:800 14px/1.2 var(--body);color:var(--cobalt)}.hm-res>details>summary{border-top:1px solid var(--line)}.hm-res>details>summary::-webkit-details-marker,.hm-older>summary::-webkit-details-marker{display:none}.hm-res>details[open]>summary{display:none}
.hm-older{display:grid;border:2px solid var(--line);border-radius:var(--r);background:var(--panel)}.hm-older>summary{display:flex;justify-content:space-between;gap:12px;color:var(--ink)}.hm-older>summary span{font-weight:500;color:var(--ink2)}.hm-older[open]{border:0;background:none}.hm-older[open]>summary{padding-inline:2px}.hm-older .hm-res{margin-top:12px;box-shadow:none;border-color:var(--line)}
#hm-ride .kpis{grid-template-columns:repeat(4,minmax(0,1fr))}#hm-ride .kpis small{letter-spacing:0;text-transform:none;font-size:12px;opacity:.85}#hm-ride .kpis b{font-size:24px}#hm-ride .kpis span{display:block;margin-top:5px;font-size:12.5px;line-height:1.3}
@media (min-width:980px){#v-home{grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:26px 34px;align-items:end}#hm-score[hidden]{display:none}#home-body{grid-column:1/-1}.hm-cols{grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:34px;align-items:start}.hm-l,.hm-r{display:grid;gap:34px;min-width:0;align-content:start}}
@media (min-width:980px) and (max-width:1180px){#hm-score b{font-size:20px}}
@media (max-width:640px){#v-home{gap:16px}#home-body{gap:20px}#hm-score>div{padding:10px 12px;gap:5px 7px}#hm-score b{font-size:20px}#hm-score em{font-size:14px}.hm-tl{padding-left:28px}.hm-game,.hm-res,#hm-rides{box-shadow:3px 3px 0 var(--ink)}.hm-game.live{box-shadow:3px 3px 0 var(--coral)}.hm-bet>summary,.hm-sum{column-gap:8px}.hm-what{gap:5px 7px}.hm-what>b{font-size:18px}.hm-tag{padding:4px 7px;font-size:10.5px}#hm-rides svg.spark{width:78px}#hm-ride .kpis{grid-template-columns:1fr 1fr}#hm-ride .kpis div:nth-child(2){border-right:0}#hm-ride .kpis div:nth-child(-n+2){border-bottom:1px dashed #4A5478}#hm-ride .kpis b{font-size:22px}}
@media (max-width:379px){.hm-tl{padding-left:0}.hm-tl::before,.hm-tl>li::before{display:none}}
@media (prefers-reduced-motion:reduce){.hm-on::before{animation:none}}`;
})();
