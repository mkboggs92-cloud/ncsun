/* College baseball (NCAA D1) — master copy: Desktop\College Baseball\site\sports_cbase.js → site_repo/sports/cbase.js
   (cbase_publish.py copies it; edit the master). Generic feed: cbase_today.json, cbase_live.json, cbase_backtest.json, cbase_status.json.

   Built on NCSUN.generic() (sports/mlb.js); everything below the config reshapes the generic records for this tab only:
   the card is ordered by first pitch (soonest first, started games last), every pick carries its game, first-pitch time,
   doubleheader game number and how far it is still a bet, and the backtest log names the day and time of each game.

   Optional feed fields this module reads when the publisher writes them (all are ignored when absent):
     away, home     short school names ("Old Dominion", "Georgia Tech")
     dh             doubleheader game number, 1 or 2 (0 or missing: single game)
     site           neutral-site games only: where it is played ("Hoover, AL"); the matchup then reads "A vs B"
     floor_o        worst American price at the posted line (or moneyline) where the edge is still RULE.hold
     floor_line     totals only: worst line that is still worth it at the posted price
     sp             {a, h, a_st, h_st}: starters and "announced" | "projected"
     news, news_at  one-line note from the pregame news check, and when it ran ("YYYY-MM-DD HH:MM" ET)
     mt, temp       model total (runs) and first-pitch temperature (F)
     alt            [{bk, line, o}] the same bet at the other books when the pick posted
     clv, cl        graded picks: our number against the same book's last one before first pitch, as a share of the stake (0.05 = 5% better), and {got, closed, diff} */
(function () {
  if (!document.getElementById("cbase-css")) document.head.insertAdjacentHTML("beforeend", `<style id="cbase-css">
  @media (min-width:641px){#cbase table.log td:nth-child(3){white-space:normal;min-width:190px}#cbase table.log td:nth-child(2){white-space:normal;min-width:120px}}
  /* the matchup line of a pick: the date is already in the badge, so only the teams and the gauge show here */
  #cbase [data-picks] .bet .sub{font-size:0;width:100%}#cbase [data-picks] .bet .sub .cbm{font-size:14px}
  /* model number against the book's number, on one fixed scale for every card */
  .cbg{display:none}#cbase .cbg{display:block;margin-top:9px;width:min(236px,100%)}@media (min-width:641px){#cbase .cbg{width:min(320px,100%)}}
  #cbase .bdg{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}.cbi{font:600 12.5px/1 var(--body);color:var(--ink2);white-space:nowrap}.cbi.soon{color:var(--coral-ink);font-weight:800}
  .cbg-t{position:relative;display:block;height:8px;border-radius:4px;background:var(--panel2);box-shadow:inset 0 0 0 1px var(--line)}
  .cbg-t i{position:absolute;top:0}.cbg-t .f{height:8px;border-radius:4px;background:color-mix(in srgb,var(--cobalt) 34%,var(--panel2))}
  .cbg-t .l{width:3px;height:16px;top:-4px;margin-left:-1.5px;border-radius:2px;background:var(--ink)}
  .cbg-t .m{width:14px;height:14px;top:-3px;margin-left:-7px;border-radius:50%;background:var(--cobalt);box-shadow:0 0 0 2px var(--panel)}
  .cbg-k{display:flex;flex-wrap:wrap;gap:2px 14px;margin-top:8px;font:600 12.5px/1.3 var(--body);color:var(--ink2)}
  .cbg-k>span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}.cbg-k b{color:var(--ink);font-weight:800}
  .cbg-k i{display:inline-block;flex:none}.cbg-k .m{width:9px;height:9px;border-radius:50%;background:var(--cobalt)}.cbg-k .l{width:3px;height:12px;border-radius:2px;background:var(--ink)}
  /* a season on one strip: a column a week, a square a day */
  @media (max-width:640px){#cbase .kpis b{font-size:20px;white-space:nowrap}}#cbase section.view>div{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;align-content:start}#cbase [data-after]:empty{display:none}#cbase .slip-ev{margin-bottom:10px}.cbstar{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.bdg:has(.cbstar)+b::before{content:"★";margin-right:.28em;color:var(--coral-ink)}#cbase .cbg-w{width:100%;max-width:520px;margin-top:16px}#cbase .prose{align-content:start}.cbs{display:grid;gap:14px}.cbs-w{display:grid;gap:18px 28px;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr))}.cbs-g{display:grid;grid-template-columns:22px minmax(0,1fr);gap:4px 6px;align-items:stretch}
  .cbs-m{grid-column:2;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:3px;font:700 11px/1 var(--body);color:var(--ink2);height:12px}.cbs-m span{white-space:nowrap;overflow:visible;width:0}
  .cbs-d{display:grid;grid-template-rows:repeat(7,minmax(0,1fr));gap:3px;font:700 10px/1 var(--body);color:var(--ink2)}.cbs-d span{display:grid;place-items:center start}
  .cbs-c{display:grid;grid-auto-flow:column;grid-template-rows:repeat(7,auto);grid-auto-columns:minmax(0,1fr);gap:3px}
  .cbs-c button,.cbs-c span{display:block;width:100%;aspect-ratio:1;border:0;padding:0;margin:0;border-radius:4px;background:var(--panel2);min-height:0;position:relative}
  .cbs-c span.off{background:transparent}.cbs-c button{cursor:pointer;background:color-mix(in srgb,var(--c) var(--k),var(--panel))}
  .cbs-c button.neg::after{content:"";position:absolute;left:24%;right:24%;top:calc(50% - 1px);height:2px;border-radius:1px;background:var(--panel)}
  .cbs-c button.neg.lt::after{background:var(--loss)}
  .cbs-c button[aria-pressed="true"]{outline:2px solid var(--ink);outline-offset:1px;z-index:1}@media (hover:hover){.cbs-c button:hover{outline:2px solid var(--ink2);outline-offset:1px;z-index:1}}
  .cbs-h{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;font-size:13.5px;color:var(--ink2)}.cbs-h b{font:400 18px/1 var(--display);color:var(--ink)}.cbs-h em{font-style:normal;font-weight:800}
  .cbs-h em.pos{color:var(--win)}.cbs-h em.neg{color:var(--loss)}
  .cbc{display:flex;gap:2px;height:14px;margin-top:14px;max-width:520px}.cbc i{display:block;border-radius:4px;min-width:3px}.cbc .up,.cbg-k .cu{background:var(--win)}.cbc .eq,.cbg-k .ce{background:color-mix(in srgb,var(--ink2) 38%,var(--panel))}.cbc .dn,.cbg-k .cd{background:var(--loss)}.cbg-k .cu,.cbg-k .ce,.cbg-k .cd{width:11px;height:11px;border-radius:3px}
  .cbs-l{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;font-size:12.5px;color:var(--ink2)}.cbs-l i{display:inline-block;width:13px;height:13px;border-radius:3px;vertical-align:-2px;margin-right:5px;position:relative}
  .cbs-l i.neg::after{content:"";position:absolute;left:3px;right:3px;top:5.5px;height:2px;background:var(--panel)}
  </style>`);
  const U = NCSUN.u, { esc, am, sgn, pct0, timeTxt, dateTxt, stampTxt, etDate, etToday, addDays, plural, copyText } = U, fmtU = v => U.fmtU(Math.abs(v) < .05 ? 0 : v);     // no "-0.0u"
  const RULE = {"bar": 28, "hold": 15, "cap": 8, "bets": 1060, "roi": 39, "dd": 5.0, "lose": 23, "rl": 40, "open": "Feb 19, 2027", "s0": "02-19", "s1": "06-28", "star": 40, "star_n": 368, "days": 197, "star_roi": 50, "rest_roi": 32, "beat": 60, "lost": 11, "chk": {"n": 5236, "won": 3095, "wind": {"2025": 0.14, "2026": 0.25}, "whatif": {"all": [876, 28.0], "half": [512, 27.2]}}};     // written by cbase_publish.py (card_rules.json, the backtest)
  const HOLD = RULE.hold / 100, CAP = RULE.cap, OPEN = RULE.open, WORD = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"][CAP] || String(CAP), Word = WORD[0].toUpperCase() + WORD.slice(1);
  const gp = r => { const g = r.gp != null ? r.gp : (r.raw && r.raw.gp); return g == null ? "–" : g < 3 ? "Games 1-2" : g < 10 ? "Games 3-9" : g < 25 ? "Games 10-24" : "Games 25+" };
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dow = d => d ? DOW[new Date(d + "T12:00:00").getDay()] : "";
  const pay = o => o > 0 ? o / 100 : 100 / -o;
  const toAm = b => b >= 1 ? Math.ceil(b * 100) : -Math.floor(100 / b);          // payout per unit -> American, rounded toward the bettor
  const isStar = x => !!RULE.star && x.e != null && +x.e >= RULE.star - .05;          // the biggest edges carry a star (card_rules.json)
  const pctClv = c => c == null ? "–" : (c > 0 ? "+" : c < 0 ? "−" : "") + Math.abs(100 * c).toFixed(1) + "%";
  const isTot = x => x.mk === "Total", lineOf = x => parseFloat(String(x.pick).split(" ")[1]);
  // "Old Dominion Monarchs at Georgia Tech Yellow Jackets (doubleheader game 1)" -> teams + game number
  function game(x) {
    const m = /^(.*?)\s*\(doubleheader game (\d)\)\s*$/.exec(x.ev || ""), ev = m ? m[1] : (x.ev || ""), parts = ev.split(" at ");
    const dh = +x.dh || (m ? +m[2] : 0), away = x.away || parts[0] || "", home = x.home || parts.slice(1).join(" at ") || "";
    return { away, home, dh, name: x.site ? `${away} vs ${home} (${x.site})` : `${away} at ${home}`, dhTxt: dh ? `doubleheader game ${dh}` : "" };
  }
  // how far the pick is still a bet. From the feed when it is there; otherwise worked out here only where it is exact
  // (a half-run total: no push, and the model's chance does not depend on the price). Moneylines and whole-number totals need the feed.
  function floorOf(x) {
    let o = x.floor_o ?? null, calc = false;
    if (o == null && isTot(x) && x.p && lineOf(x) % 1 !== 0) { o = toAm((HOLD + 1 - x.p) / x.p); calc = true }
    if (o != null && x.o != null && pay(o) > pay(x.o)) o = x.o;                 // never "worse" than the price that posted
    return { o, line: x.floor_line ?? null, calc };
  }
  const sideWord = x => String(x.pick).split(" ")[0];
  // one number to check at the window: the worst total at about the posted price, or the worst price for a team
  function limitTxt(x) {
    const f = floorOf(x); if (isTot(x) && f.line != null && f.line !== lineOf(x)) return `Good ${sideWord(x) === "Under" ? "down" : "up"} to ${f.line}`;
    return f.o == null ? "Listed price or better" : `Good to ${am(f.o)}`;
  }
  // model against the book on one fixed scale (5 to 20 runs, or 10% to 90%), so the gap means the same thing on every card
  function gauge(x) {
    const t = isTot(x), a = t ? x.mt : x.p != null ? x.p * 100 : null, b = t ? lineOf(x) : x.m != null ? x.m * 100 : null; if (a == null || b == null || isNaN(a) || isNaN(b)) return "";
    const lo = t ? 5 : 10, hi = t ? 20 : 90, X = v => 100 * (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo), xa = X(+a), xb = X(b), A = t ? (+a).toFixed(1) : Math.round(a) + "%", B = t ? String(b) : Math.round(b) + "%";
    return `<span class="cbg" role="img" aria-label="${t ? `Model total ${A} runs, line ${B}` : `Model chance ${A}, the price needs ${B}`}"><span class="cbg-t"><i class="f" style="left:${Math.min(xa, xb).toFixed(1)}%;width:${Math.abs(xa - xb).toFixed(1)}%"></i><i class="l" style="left:${xb.toFixed(1)}%"></i><i class="m" style="left:${xa.toFixed(1)}%"></i></span><span class="cbg-k"><span><i class="m"></i>Model <b>${A}</b></span><span><i class="l"></i>${t ? "Line" : "Price needs"} <b>${B}</b></span></span></span>`;
  }
  const until = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m} min` : m < 600 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${Math.round(m / 60)} h` };
  const statusOf = r => r.r ? "graded" : !r.start ? "posted" : Date.now() < r.start.getTime() ? "posted" : Date.now() < r.start.getTime() + (r.hours || 3.5) * 36e5 ? "live" : "finished";
  const BUCKET = { posted: ["Bet now", 0], live: ["Started", 1], finished: ["Finished", 2], graded: ["Graded", 3], void: ["Graded", 3] };
  // one record, reshaped. where: "today" | "live" | "record"
  function shape(r, where) {
    const x = r.raw, g = game(x);
    r.g = g; r.evp = x.e; r.e = null;                                             // the engine labels r.e "pts"; ours is EV in percent, shown by this module
    r.id = ["cbase", r.d, r.t, g.name, g.dh, r.pick].join("|");                  // two games of a doubleheader can carry the same pick at the same book
    r.start = r.d ? etDate(r.d, r.t || "15:00") : null; r.cl = r.r && x.cl || null;
    r.ev = g.name + (g.dh ? ` · ${g.dhTxt}` : "");
    const full = `${g.name} · ${dow(r.d)}${r.t ? " " + timeTxt(r.t) + " ET" : ""}${g.dh ? " · " + g.dhTxt : ""}`;
    if (where !== "today") r.ev = full;
    if (where === "record") return r;
    // data-ev holds the plain name: Home leaves out the game when the detail already has it, and "Texas A&M" is not "Texas A&amp;M" to it
    r.detail = `<span class="cbm" data-ev="${String(r.ev).replace(/"/g, "&quot;")}">${esc(r.ev)}</span>${r.r ? "" : gauge(x)}`;
    if (r.r && r.act && /^\d+-\d+$/.test(r.act)) { const [a, h] = r.act.split("-"); r.act = `${g.away} ${a}, ${g.home} ${h}` }
    if (!r.r) r.limit = limitTxt(x);
    return r;
  }
  const byStart = (a, b) => (a.start ? a.start.getTime() : 9e15) - (b.start ? b.start.getTime() : 9e15) || (a.g.dh - b.g.dh);
  // the clock moves while the page is open: started games drop out of "Bet now", the countdown and the summary follow
  function tick(d) {
    let changed = false; const now = Date.now();
    d.today.forEach(r => { const st = statusOf(r); if (st !== r.status) { r.status = st; changed = true }
      const ms = r.start ? r.start.getTime() - now : null, isNew = r.posted && now - etDate(r.posted.slice(0, 10), r.posted.slice(11, 16)).getTime() < 45 * 6e4;
      const ex = st !== "posted" || ms == null ? "" : `<span class="cbi${ms < 36e5 ? " soon" : ""}">in ${until(ms)}</span>${isNew ? '<span class="cbi soon">New</span>' : ""}`;
      if (ex !== r.count) { r.count = ex; changed = true } });
    const open = d.today.filter(r => r.status === "posted").sort(byStart), started = d.today.filter(r => !r.r && r.status !== "posted").length, m = d.meta;
    m.summary = d.today.length ? [m.paused ? "new picks are paused" : "", open.length ? `next first pitch ${timeTxt(open[0].t)} ET` : "every game has started", started && open.length ? `${started} started` : ""].filter(Boolean).join(" · ") : "";
    return changed;
  }
  function emptyTxt(updated) {
    const t = etToday(), md = t.slice(5), p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()), hm = +p.find(x => x.type === "hour").value * 60 + +p.find(x => x.type === "minute").value;
    const chk = updated && updated.slice(0, 10) === t ? ` Board last checked ${timeTxt(updated.slice(11, 16))} ET.` : "";
    if (md < RULE.s0 || md > RULE.s1) { const [m, dd, y] = OPEN.replace(",", "").split(" "), od = `${y}-${String(MONTH.indexOf(m) + 1).padStart(2, "0")}-${dd.padStart(2, "0")}`, n = gap(t, od);
      return { head: n > 1 ? `${n} days to opening day` : n === 1 ? "Opening day is tomorrow" : "Out of season", empty: `The first picks post ${dateTxt(od)}, ${y}. Until then, the Backtest stop shows how the last two seasons would have gone.`, more: "" } }
    if (hm < 600) return { empty: "No picks yet today. Prices are checked every 30 minutes from 10 AM ET, and a pick posts here the moment one is good enough. Most are up by 2 PM.", more: " More can post until 7:30 PM ET." };
    if (hm <= 19 * 60 + 35) return { empty: `No picks so far today.${chk} Prices are checked every 30 minutes until 7:30 PM ET, so one can still post. Some days have none.`, more: " More can post until 7:30 PM ET." + chk };
    return { empty: `No more picks today.${chk} The next check is at 10 AM ET on the next game day.`, more: " The last check of the day was at 7:30 PM ET." };
  }

  const MD = etToday().slice(5), OFF = MD < RULE.s0 || MD > RULE.s1;
  const sp = NCSUN.generic({
    id: "cbase", name: "College Baseball", short: "Baseball", tag: "Diamond",
    icon: '<svg viewBox="0 0 24 24"><path d="M12 3l9 9-9 9-9-9z"/><circle cx="12" cy="12" r="2.2"/></svg>',
    kicker: "College baseball · totals and moneylines", h1: "Diamond <em>card</em>", defaultTime: "15:00", durationH: 3.5, seasonLabel: "2027",
    car: '<path d="M-12 -26 l6.5 6.5 -6.5 6.5 -6.5 -6.5z" fill="#fff" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/><circle cx="-12" cy="-19.5" r="1.6" fill="var(--coral)"/>',
    cadence: "every 30 minutes on game days, 10 AM to 7:30 PM ET", note: OFF ? "" : "Prices checked every 30 minutes, 10 AM to 7:30 PM ET", maxHours: OFF ? 1e6 : 36,                       // no "stale" warning between seasons
    empty: `The first picks post on opening day, ${OPEN}.`,
    labels: { card: "Today's card", live: "2027 live", record: "Backtest" },
    bar: 0.0, clv: { fmt: pctClv, label: "average, against the book's last number", title: "What our number was worth against the same book's closing number, as a share of the stake" },
    recordHead: { kicker: "Simulated backtest · 2025 and 2026 · not a live record", label: "2025-2026",
      lede: `Two seasons of real odds, replayed as if the model had been running: the first price good enough at DraftKings, FanDuel or Caesars, one pick a game, ${WORD} a day at most. Nobody placed these bets.` },
    dims: {
      tier: { n: "Bet type", f: r => r.tier || "–", order: ["Under", "Over", "Home ML", "Away ML", "Home run line fav", "Home run line dog", "Away run line fav", "Away run line dog"] },
      gp: { n: "Season stage", f: gp, order: ["Games 1-2", "Games 3-9", "Games 10-24", "Games 25+", "–"] },
      edge: { n: "Edge when posted", f: r => r.e == null ? "–" : isStar(r) ? `★ ${RULE.star}%+` : r.e < 34 ? `${RULE.bar}-34%` : `34-${RULE.star || 100}%`, order: [`${RULE.bar}-34%`, `34-${RULE.star || 100}%`, `★ ${RULE.star}%+`, "–"] },
      dow: { n: "Day of week", f: r => { const k = dow(r.d); return k === "Fri" || k === "Sat" || k === "Sun" ? k : k ? "Midweek" : "–" }, order: ["Fri", "Sat", "Sun", "Midweek", "–"] },
      close: { n: "Against the close", f: r => r.clv == null ? "–" : r.clv >= .005 ? "Beat the close" : r.clv <= -.005 ? "Worse than the close" : "Same as the close", order: ["Beat the close", "Same as the close", "Worse than the close", "–"] },
      lead: { n: "Posted before first pitch", f: r => { if (!r.posted || !r.d || !r.t) return "–"; const h = (etDate(r.d, r.t) - etDate(r.posted.slice(0, 10), r.posted.slice(11, 16))) / 36e5; return h < 0 ? "–" : h < 2 ? "Under 2 hours" : h < 5 ? "2-5 hours" : "5+ hours" }, order: ["Under 2 hours", "2-5 hours", "5+ hours", "–"] },
    },
    override: {
      icon: '<svg viewBox="0 0 24 24"><path d="M12 3l9 9-9 9-9-9z"/><circle cx="12" cy="12" r="2.2"/></svg>',   // generic() does not copy cfg.icon
      lede: "1 unit each, soonest first. If the number has moved past the one on the card, skip it.",
      searchHint: "Search a team",
      liveKicker: "Every pick, graded at the price it posted",
      liveLede: "Graded at the book, line and price shown when each pick posted, 1 unit each. Nothing from the backtest is mixed in.",
      liveEmpty: `The record starts on opening day, ${OPEN}.`,
      trendLabel: "2027 so far", finishedText: "Final · graded overnight",
      groupings: ["event", "book"], groupName: "By time", evInSub: false, defaultDim: "tier",
      groupKey: r => r.status === "posted" ? "Bet now, earliest first pitch first" : r.status === "live" ? "Started, too late to bet" : r.status === "finished" ? "Finished, waiting on a grade" : "Graded",
      groupHead: (r, rs) => { const b = BUCKET[r.status] || BUCKET.posted, n = rs.length;
        const note = { posted: `${n} ${plural(n, "pick")}, soonest first${rs.some(x => isStar(x.raw)) ? " · ★ biggest edges" : ""}`, live: `${n} in progress · too late to bet`, finished: `${n} waiting on a grade`, graded: `${n} graded`, void: `${n} graded` }[r.status];
        return `<div class="slip-ev" data-ord="${b[1]}"><h2>${esc(b[0])}</h2><span class="note">${esc(note)}</span></div>` },
      // the badge leads with what orders the card: first pitch. The headline already says Under / Over / the team.
      badge: r => `<span class="tbadge${r.status === "posted" && r.start && r.start - Date.now() < 36e5 ? " gtd" : ""}">${r.t ? esc(timeTxt(r.t)) + " ET" : "Time TBA"}</span>${isStar(r.raw) ? `<span class="cbstar">Star pick, edge ${RULE.star}% or more</span>` : ""}${r.g && r.g.dh ? `<span class="tbadge fade">DH game ${r.g.dh}</span>` : ""}${r.count || ""}`,
      cells: r => { const x = r.raw, f = floorOf(x), c = [["Bet at", am(r.o), r.bk]];
        if (f.o != null) c.push(["Still a bet to", am(f.o), isTot(x) ? `at ${r.pick}` : "or better"]);
        if (isTot(x) && f.line != null && f.line !== lineOf(x)) c.push(["Worst line", `${sideWord(x)} ${f.line}`, `at ${am(r.o)} or better`]);
        if (isTot(x) && (x.mt != null || (x.why && x.why[0]))) c.push(["Model total", x.mt != null ? Number(x.mt).toFixed(1) : String(x.why[0].v).split(" ")[0], `runs · line ${lineOf(x)}`]);
        if (r.p) c.push([isTot(x) ? `${sideWord(x)} chance` : x.mk === "Run line" ? "Cover chance" : "Win chance", pct0(r.p), r.m != null ? `needs ${pct0(r.m)}` : ""]);
        if (r.evp != null) c.push(["Edge", `+${Math.round(r.evp)}%`, `needs ${RULE.bar}%`, "pos"]);
        return c },
      details: r => { const x = r.raw, s = x.sp, h = [];
        if (s && (s.a || s.h)) { const one = (n, st) => n ? `${esc(n)} <span class="note" style="margin:0">(${st === "announced" ? "announced" : "projected"})</span>` : "not known"; h.push(`<p class="note" style="margin:0"><b>Starters</b> · ${esc(r.g.away)}: ${one(s.a, s.a_st)} · ${esc(r.g.home)}: ${one(s.h, s.h_st)}</p>`) }
        if (x.news) h.push(`<p class="note" style="margin:0"><b>News check${x.news_at ? " " + esc(timeTxt(String(x.news_at).slice(11, 16))) + " ET" : ""}</b> · ${esc(x.news)}</p>`);
        if (x.temp != null) h.push(`<p class="note" style="margin:0"><b>Weather</b> · ${Math.round(x.temp)}°F at first pitch${r.g.dh ? " · a doubleheader is two separate games; this bet is on game " + r.g.dh + " only" : ""}</p>`);
        else if (r.g.dh) h.push(`<p class="note" style="margin:0">A doubleheader is two separate games. This bet is on game ${r.g.dh} only: check the start time at the book before you bet.</p>`);
        if (!r.r && x.alt && x.alt.length) h.push(`<p class="note" style="margin:0"><b>Other books when it posted</b> · ${x.alt.map(a => `${esc(a.bk)} ${a.line != null ? esc(sideWord(x) + " " + a.line) + " " : ""}${am(a.o)}`).join(" · ")}</p>`);
        if (!r.r && floorOf(x).o == null) h.push(`<p class="note" style="margin:0">Take the listed ${isTot(x) ? "line and price" : "price"} or better. If it has moved against you, pass.</p>`);
        return h.join("") },
      why: r => { const x = r.raw, w = (x.why || []).slice(1), t = isTot(x), n = [];
        if (t && x.mt != null) n.push(`The model makes it ${Number(x.mt).toFixed(1)} runs, ${Math.abs(x.mt - lineOf(x)).toFixed(1)} ${x.mt < lineOf(x) ? "under" : "over"} the line.`);
        w.forEach(y => { if (/^Wind/.test(y.label)) n.push(`Wind at this park: ${y.v}.`) });
        if (r.p && r.m != null) n.push(`In the model ${t ? "the " + sideWord(x).toLowerCase() : "this side"} wins ${pct0(r.p)} of the time. The price needs ${pct0(r.m)} to break even.`);
        return n.length ? { head: "Why", notes: n } : null },
      liveGroup: null, clvFront: true,
    },
    how: `<div class="panel flat prose"><h3>How to bet a pick</h3><ul>
        <li><b>Take the book, the line and the price shown,</b> 1 unit each. A better number at any of DraftKings, FanDuel or Caesars is fine too.</li>
        <li><b>Check the number in the pill.</b> "Good down to 12" means the under is still a bet at 12 or higher for about the posted price. "Good to +190" is the shortest price worth taking on a team. Past that, skip it.</li>
        <li><b>Sooner is better, but you don't have to sit by the phone.</b> About 85% of a day's picks are up by 12:30 PM ET. In the backtest, betting only at 12:30 and 5 PM, and only what was still inside its number, kept 88% of the units at the same return. Once a game starts the pick is closed.</li>
        ${RULE.star ? `<li><b>A star marks the biggest edges,</b> ${RULE.star}% or more, ${RULE.star_n / RULE.days < 2.5 ? "one or two" : "about " + Math.round(RULE.star_n / RULE.days)} a day. In the backtest they made ${RULE.star_roi}% a bet and the rest ${RULE.rest_roi}%. If you want fewer bets, start with those.</li>` : ""}
        <li><b>A doubleheader is two games.</b> "DH game 2" is a bet on the second game only.</li>
      </ul></div>
    <div><div class="kicker">The theory</div><h1>Three hundred teams. <em>One</em> lazy number.</h1>
      <p class="lede">College baseball has about 300 Division I teams, dozens of games a day and very little money behind the lines. Books post totals from a thin model and copy each other. We rebuild every game from the play-by-play, rate each team against the schedule it actually played, and work out the whole range of final scores inning by inning.</p></div>
    <div class="ridemap">
      <div class="panel stop"><h3>Luck-free ratings</h3><p>Every team's offense and pitching, adjusted for opponents, parks and weather, and rebuilt each morning. Runs are rated on what a team's hits, walks and strikeouts should have produced, so one lucky inning barely moves it.</p></div>
      <div class="panel stop"><h3>The arms</h3><p>A rotation model picks the likely starter (right two times in three) and the game is priced across the three most likely ones; a news check looks for the announced starter before each pick. Then the bullpen: how good it is, how much it has thrown in three days, and whether the two best arms are used up.</p></div>
      <div class="panel stop"><h3>The setting</h3><p>The park the game is really played in, and the forecast wind (the average of six weather models), temperature and air pressure over the first three hours, with the wind read by the way each field faces (from maps) and that park's own history. Also travel, the slot in the series, and the run rule, which ends about one game in eight early.</p></div>
      <div class="panel stop"><h3>The pick</h3><p>Every half hour the model prices each game's total, moneyline and run line at three books. The first price with an edge of ${RULE.bar}% or better posts as a pick. One pick a game, ${WORD} a day at most, best first.</p></div>
    </div>
    <div class="grid2">
      <div class="panel flat prose"><h3>What it skips</h3><ul>
        <li>Games under a roof, and neutral parks it can't place. It has shown no edge there.</li>
        <li>Virginia's college teams, which can't be bet in Virginia.</li>
        <li>Totals on a game with no weather forecast.</li>
        <li>Any price longer than +250.</li>
      </ul></div>
      <div class="panel flat prose"><h3>What to expect</h3><ul>
        <li><b>Mostly unders.</b> The market prices college totals high, most of all early in the season and in the cold.</li>
        <li><b>Losing days.</b> About one betting day in ${RULE.lose < 23 ? "five" : RULE.lose < 29 ? "four" : "three"} loses. The backtest's worst stretch was ${Math.round(RULE.dd)} units.</li>
        ${RULE.beat ? `<li><b>A quick answer on whether it works.</b> In the backtest ${RULE.beat}% of picks got a better number than the same book's last one and ${RULE.lost}% a worse one. Picking at random gives about a third each. Fifty live picks will show which it is, long before the win-loss record can.</li>` : ""}
        <li><b>Less than the backtest.</b> It made ${RULE.roi}% a bet on seasons the rules were tuned on. Plan on something like 15% to 30%, and less if you miss the posted price.</li>
      </ul></div>
    </div>`,
    hood: `<div><div class="kicker">Under the hood · model specification</div><h1>The <em>engine</em> room</h1>
      <p class="lede">What the model is built from and how it is checked. Everything is computed point-in-time: a game's inputs use only games played before that date and prices posted before first pitch.</p></div>
    <div class="hood">
      <div class="panel eq"><h3>01 · Data</h3>
        <p>Play-by-play for every Division I game since 2019, rebuilt into plate appearances and pitcher lines and checked against the official box scores (hits, strikeouts, steals and the starter's runs agree in 99 team-games of 100); rosters with one identity per player across transfers; MLB draft-prospect lists; archived weather forecasts for the hours of each game; the city and park of every neutral-site game; and about 24,000 odds snapshots across every book.</p></div>
      <div class="panel eq"><h3>02 · Team ratings</h3>
        <p>Offense and run prevention are solved together by ridge regression against the opponents faced, as of each date. The season starts from last year's rating and a team's own games take over within about eight games. Park, wind and temperature are priced from earlier seasons and taken out first, so a team isn't credited for its ballpark.</p>
        <div class="mbox"><math display="block"><msub><mi>y</mi><mrow><mi>t</mi><mo>,</mo><mi>g</mi></mrow></msub><mo>=</mo><mi>μ</mi><mo>+</mo><msub><mtext>off</mtext><mi>t</mi></msub><mo>+</mo><msub><mtext>prev</mtext><mi>o</mi></msub><mo>+</mo><mi>h</mi><mo>·</mo><msub><mtext>home</mtext><mi>g</mi></msub><mo>+</mo><mi>ε</mi></math></div>
        <p class="note">Runs are rated on expected runs from linear weights of a team's events, which removes sequencing luck. Rate stats (wOBA, strikeouts, walks, power, swinging strikes) are rated the same way.</p></div>
      <div class="panel eq"><h3>03 · Runs model</h3>
        <p>Each side's runs per nine innings come from three kinds of model weighted equally: boosted trees, boosted trees on top of a Poisson regression, and ten small neural nets, all on the same 131 inputs. Each season is predicted from earlier seasons only.</p>
        <p class="note">Inputs: ratings, the starter (strikeouts, walks, ground balls, swinging strikes, newcomer priors by class and program), bullpen quality and fatigue, the last lineup's hitters, park, weather, travel, series slot.</p></div>
      <div class="panel eq"><h3>04 · Game simulation</h3>
        <p>Runs in each half inning follow a negative binomial, starter innings then bullpen innings, with the run rule, a home team that doesn't bat in the ninth, seven-inning doubleheaders and extra innings. The chance of every final score is worked out exactly, with no random draws, which gives the full distribution of total runs, the margin and the win probability.</p></div>
      <div class="panel eq"><h3>05 · Price and expected value</h3>
        <p>The simulated chance of the over is calibrated on earlier seasons and leans a little the way the books have moved the number since the morning; the moneyline blends the simulation with the market's own price. Expected value at American odds with payout <i>b</i>, win chance <i>q</i> and push chance <i>p</i><sub>push</sub>:</p>
        <div class="mbox"><math display="block"><mtext>EV</mtext><mo>=</mo><mo>(</mo><mn>1</mn><mo>−</mo><msub><mi>p</mi><mtext>push</mtext></msub><mo>)</mo><mo>(</mo><mi>q</mi><mi>b</mi><mo>−</mo><mo>(</mo><mn>1</mn><mo>−</mo><mi>q</mi><mo>)</mo><mo>)</mo></math></div>
        <p class="note">A pick needs ${RULE.bar}% or more; that number is what the site calls the edge. DraftKings voids a total when the run rule ends a game before it is decided, so the chance of that comes off an under there and is added to an over.</p></div>
      <div class="panel eq"><h3>06 · Honesty checks</h3>
        <p>Every input is rebuilt from data available before the game and compared with the backtest's value. The backtest uses predicted starters, not the ones who actually pitched, and replays the live loop on real odds history. In December a second set of code, written from scratch, rebuilt the card from the raw odds files and final scores and got the same return; it also caught the replay reading prices 14 minutes old, which is fixed. The live program, run on all 116 game days of 2026, gave the backtest's prices and 496 of its 510 bets. A stripped-down version that only knows final scores, the park and the weather made nearly as much per bet, so the edge doesn't hang on one fancy input. The bar and the daily limit were chosen with 2025-26 in view, so live results should come in lower.</p></div>
    </div>`,

  });

  // ---------------------------------------------------------------- feeds: reshape, order by first pitch
  const load0 = sp.load, rec0 = sp.loadRecord;
  sp.load = async function () {
    const d = await load0.call(sp), today = await U.load("cbase_today.json");
    // two rows for the same teams on the same day are the two games of a doubleheader: number them by first pitch when the feed has no dh
    const seen = {}; d.today.concat(d.live).forEach(r => { const k = r.d + "|" + game(r.raw).name; (seen[k] = seen[k] || []).push(r) });
    Object.values(seen).forEach(rs => { if (rs.length > 1 && rs.every(r => !game(r.raw).dh)) rs.sort((a, b) => (a.t || "") < (b.t || "") ? -1 : 1).forEach((r, i) => r.raw.dh = i + 1) });
    d.today.forEach(r => { r.hours = 3.5; shape(r, "today") }); d.live.forEach(r => shape(r, "live"));
    const rank = r => r.r ? 3 : BUCKET[statusOf(r)][1];
    d.today.sort((a, b) => rank(a) - rank(b) || byStart(a, b));
    const e = emptyTxt(today && today.updated); const pz = !OFF && today && today.paused && String(today.updated).slice(0, 10) === etToday() ? today.paused : "";          // something is wrong on our side: say so
    d.meta.empty = pz ? `${pz} It is tried again every 30 minutes.` : e.empty; d.meta.more = e.more; d.meta.emptyHead = pz ? "New picks are paused" : e.head || "No bets yet"; d.meta.paused = pz;
    d.meta.check = today && today.check; d.meta.copyTitle = "today's card"; d.meta.updated = today && today.updated; d.meta.kicker = `${dateTxt(etToday())} · college baseball`;
    // between seasons: a real day from the backtest, so the tab shows what a card looks like: 5 or 6 picks with all three bet types, the one closest to an average day (picked again by itself after a refit)
    if (OFF && !d.today.length) (window.requestIdleCallback || (f => setTimeout(f, 600)))(() => NCSUN.record(sp).then(bt => { const by = {}; bt.forEach(r => (by[r.d] = by[r.d] || []).push(r)); const all = Object.keys(by), avg = NCSUN.stats(bt).u / all.length, off = k => Math.abs(NCSUN.stats(by[k]).u - avg);
      const day = all.filter(k => by[k].length > 4 && by[k].length < 7 && new Set(by[k].map(r => r.raw.mk)).size > 2).sort((a, b) => off(a) - off(b) || (a < b ? 1 : -1))[0], ex = (by[day] || []).slice().sort(byStart).map(r => Object.assign({}, r, { status: "graded", ev: r.g.name, detail: `<span class="cbm">${esc(r.g.name)}</span>${gauge(r.raw)}` })); if (!ex.length) return;
      const s = NCSUN.stats(ex); d.meta.exampleHTML = `<div class="banner" style="margin-top:18px"><b>Example</b><span>Here's how a card looks: the ${ex.length} backtest picks from ${esc(dateTxt(day))}, ${day.slice(0, 4)}. That day went ${NCSUN.recTxt(s)}, ${fmtU(s.u)}. The average day in the backtest was ${fmtU(avg)}.</span></div><div style="margin-top:18px">${NCSUN.cardList(ex, "event", sp).replace(/<h2>Graded<\/h2><span class="note">[^<]*<\/span>/, `<h2>${esc(dateTxt(day))}</h2><span class="note">from the backtest</span>`)}</div>`; if (sp.redrawCard) sp.redrawCard() }).catch(() => { }));
    tick(d); return d;
  };
  sp.loadRecord = async function () { return (await rec0.call(sp)).map(r => shape(r, "record")) };

  // ---------------------------------------------------------------- card extras: live clock, started games last, copy text, yesterday, new-pick check
  const copyCard = d => { const open = d.today.filter(r => r.status === "posted").sort(byStart);
    return [`College baseball, ${dateTxt(etToday())}. 1 unit each, soonest first.`, ""]
      .concat(open.map((r, i) => `${i + 1}. ${isStar(r.raw) ? "★ " : ""}${timeTxt(r.t)} ET · ${r.g.name}${r.g.dh ? " (DH game " + r.g.dh + ")" : ""} · ${r.pick} ${am(r.o)} ${r.bk}${floorOf(r.raw).o != null ? " · " + limitTxt(r.raw).replace("Good to", "good to") : ""}`))
      .concat(open.length ? [] : ["Nothing left to bet: every game on the card has started."]).join("\n") };
  sp.afterCard = function (after, d) {
    const view = after.closest("section") || after.parentElement, picks = view.querySelector("[data-picks]"), copy = view.querySelector("[data-copy]");
    const order = () => picks.querySelectorAll(".books").forEach(b => { const k = [...b.children], o = x => { const h = x.querySelector(".slip-ev[data-ord]"); return h ? +h.dataset.ord : null };
      if (k.some(x => o(x) == null)) return; const s = k.slice().sort((x, y) => o(x) - o(y)); if (s.some((x, i) => x !== k[i])) s.forEach(x => b.appendChild(x)) });
    new MutationObserver(order).observe(picks, { childList: true, subtree: true });
    const redraw = () => { if (sp.redrawCard && !picks.querySelector("details.bet[open]")) sp.redrawCard() };
    tick(d); redraw(); order();
    setInterval(() => { if (!document.hidden && tick(d)) redraw() }, 30000);
    if (copy) copy.onclick = e => copyText(copyCard(d), e.target, "Copy card");
    // the last graded day, so a morning visit answers "how did yesterday go" without leaving the card
    const g = d.live.filter(r => r.status === "graded" || r.status === "void"), last = g.map(r => r.d).sort().pop();
    if (last) { const rs = g.filter(r => r.d === last).sort(byStart), s = NCSUN.stats(rs), y = last === addDays(etToday(), -1);
      after.insertAdjacentHTML("beforeend", `<section class="hsec" style="margin-top:26px"><div class="lab-head"><h2>${y ? "Yesterday" : "Last card"}</h2><span class="note">${esc(dateTxt(last))} · graded at the posted price</span></div><div class="dayblk"><div class="dayhead"><b>${NCSUN.recTxt(s)}</b><span><em class="${sgn(s.u)}">${fmtU(s.u)}</em> on ${rs.length} ${plural(rs.length, "bet")}</span></div><div class="brows">${rs.map(rowTxt).join("")}</div></div><p><button class="ghost" data-go="cbase-live">Day by day and the full record</button></p></section>`) }
    // picks post all afternoon: look for a changed card every few minutes and offer it, instead of leaving a stale page up
    const sig = t => JSON.stringify(((t && t.picks) || []).map(p => [p.d, p.t, p.ev, p.pick, p.o, p.bk, p.r || ""]));
    let have = null; U.load("cbase_today.json").then(t => have = sig(t));
    const iv = setInterval(() => { if (document.hidden || have == null) return;
      fetch("cbase_today.json?_=" + Date.now(), { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(t => { if (!t || sig(t) === have || view.querySelector("[data-newcard]")) return;
        const n = (t.picks || []).length - JSON.parse(have).length;
        picks.insertAdjacentHTML("beforebegin", `<div class="banner" data-newcard style="margin-bottom:14px"><b>${n > 0 ? `${n} new ${plural(n, "pick")}` : "Card updated"}</b><span>The card changed at ${esc(timeTxt(String(t.updated || "").slice(11, 16)) || "the last check")} ET. <button class="ghost" onclick="location.reload()">Show the current card</button></span></div>`); clearInterval(iv) }).catch(() => { }) }, 4 * 60000);
  };

  // ---------------------------------------------------------------- the season strip: a column a week (Monday on top), a square a day
  const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], wd = d => (new Date(d + "T12:00:00").getDay() + 6) % 7, gap = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
  const recU = rs => { const s = NCSUN.stats(rs); return { s, txt: `${NCSUN.recTxt(s)}, ${fmtU(s.u)}` } };
  function strip(rows, title) {
    const by = new Map(); rows.forEach(r => { if (r.d && r.r) { if (!by.has(r.d)) by.set(r.d, []); by.get(r.d).push(r) } }); const ds = [...by.keys()].sort(); if (!ds.length) return "";
    const d0 = addDays(ds[0], -wd(ds[0])), n = Math.max(18, Math.floor(gap(d0, ds[ds.length - 1]) / 7) + 1), all = recU(rows); let cells = "", months = "", seen = "";
    for (let w = 0; w < n; w++) { let m = ""; for (let k = 0; k < 7; k++) { const d = addDays(d0, 7 * w + k), rs = by.get(d); if ((w === 0 && k === 0) || d.slice(8) === "01") { const t = MONTH[+(w === 0 && k === 0 ? ds[0] : d).slice(5, 7) - 1]; if (t !== seen) { m = seen = t } }
        if (!rs) { cells += `<span class="${d < ds[0] ? "off" : ""}"></span>`; continue }
        const u = recU(rs), v = u.s.u, a = Math.abs(v), q = a < .05 ? 0 : a < 1 ? 38 : a < 2.5 ? 58 : a < 4.5 ? 80 : 100;
        cells += `<button type="button" tabindex="-1" data-day="${d}" aria-pressed="false" class="${v < -.05 ? "neg" + (q < 50 ? " lt" : "") : ""}" style="--c:var(${v < 0 ? "--loss" : "--win"});--k:${q}%" title="${esc(dateTxt(d))}: ${u.txt}" aria-label="${esc(dateTxt(d))}: ${u.txt}"></button>` }
      months += `<span>${m}</span>` }
    return `<div data-strip><div class="cbs-h"><b>${esc(title)}</b><span>${rows.length.toLocaleString()} ${plural(rows.length, "bet")} · ${NCSUN.recTxt(all.s)} · <em class="${sgn(all.s.u)}">${fmtU(all.s.u)}</em>${all.s.n >= 30 ? ` · ${(all.s.roi * 100).toFixed(0)}% a bet` : ""}</span></div>
      <div class="cbs-g" style="margin-top:9px;max-width:${n * 34 + 28}px"><div></div><div class="cbs-m" aria-hidden="true">${months}</div><div class="cbs-d" aria-hidden="true"><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span>S</span></div><div class="cbs-c" role="group" aria-label="${esc(title)}, day by day">${cells}</div></div></div>`;
  }
  const rowTxt = (r, i) => { const m = /^(\d+)-(\d+)$/.exec(r.act || ""); return NCSUN.betRow(m && r.g ? Object.assign({}, r, { act: `${r.g.away} ${m[1]}, ${r.g.home} ${m[2]}` }) : r, i).replace(/<b>Baseball<\/b> · /, "") };
  // panel with one strip per season; tapping a square (or the arrow keys) shows that day's bets underneath
  function stripPanel(groups, head, open) {
    const el = document.createElement("div"), all = groups.flatMap(g => g[1]); el.className = "panel"; el.innerHTML = `<div class="lab-head"><h2>${esc(head)}</h2><span class="note">Tap a day to see its bets</span></div><div class="cbs" style="margin-top:12px"><div class="cbs-w">${groups.map(g => strip(g[1], g[0])).join("")}</div>
      <div class="cbs-l"><span><i style="background:var(--win)"></i>Won the day</span><span><i class="neg" style="background:var(--loss)"></i>Lost the day</span><span>Deeper means more units</span></div><div data-read aria-live="polite"></div></div>`;
    const btn = [...el.querySelectorAll("[data-day]")], read = el.querySelector("[data-read]"); let cur = -1;
    const pickDay = (i, focus) => { if (i < 0 || i >= btn.length) return; if (cur >= 0) { btn[cur].setAttribute("aria-pressed", "false"); btn[cur].tabIndex = -1 } cur = i; const b = btn[i], d = b.dataset.day, rs = all.filter(r => r.d === d).sort(byStart), u = recU(rs); b.setAttribute("aria-pressed", "true"); b.tabIndex = 0; if (focus) b.focus({ preventScroll: true });
      read.innerHTML = `<div class="dayblk"><div class="dayhead"><b>${esc(dateTxt(d))}${groups.length > 1 ? ", " + d.slice(0, 4) : ""}</b><span>${NCSUN.recTxt(u.s)} · <em class="${sgn(u.s.u)}">${fmtU(u.s.u)}</em></span></div><div class="brows">${rs.map(rowTxt).join("")}</div></div>` };
    el.addEventListener("click", e => { const b = e.target.closest("[data-day]"); if (b) pickDay(btn.indexOf(b)) });
    el.addEventListener("keydown", e => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (k && e.target.dataset.day) { e.preventDefault(); pickDay(cur + k, true) } });
    if (btn.length) { if (open) pickDay(btn.length - 1); else btn[btn.length - 1].tabIndex = 0 } return el;
  }
  // the model on every game with a total, bet or not: with 30 to 40 games a day it says sooner than the bets whether it works
  function checkPanel(n, won, txt) {
    const p = 100 * won / n, X = v => 4 * (Math.min(70, Math.max(45, v)) - 45), a = X(p), b = X(50), el = document.createElement("div"); el.className = "panel";
    el.innerHTML = `<div class="lab-head"><h2>Every lined game</h2><span class="note">Bet or not</span></div><div class="cbg cbg-w" role="img" aria-label="The side the model leaned to won ${p.toFixed(0)}%, a coin flip wins 50%"><span class="cbg-t"><i class="f" style="left:${Math.min(a, b).toFixed(1)}%;width:${Math.abs(a - b).toFixed(1)}%"></i><i class="l" style="left:${b}%"></i><i class="m" style="left:${a.toFixed(1)}%"></i></span><span class="cbg-k"><span><i class="m"></i>Model's side won <b>${p.toFixed(0)}%</b></span><span><i class="l"></i>Coin flip <b>50%</b></span></span></div><p class="note" style="margin-top:10px">${txt}</p>`; return el;
  }
  // the closing number: did the market end up agreeing with us? The quickest read on whether live picks are the backtest's kind of picks
  function closePanel(rows, txt) {
    const c = rows.filter(r => r.clv != null), n = c.length; if (n < 10) return null; const b = c.filter(r => r.clv >= .005).length, w = c.filter(r => r.clv <= -.005).length, P = v => Math.round(100 * v / n), el = document.createElement("div"); el.className = "panel";
    el.innerHTML = `<div class="lab-head"><h2>Against the closing number</h2><span class="note">Same book, last price before first pitch</span></div><div class="cbc" role="img" aria-label="${P(b)}% beat the close, ${P(w)}% were worse"><i class="up" style="flex:${b}"></i><i class="eq" style="flex:${n - b - w}"></i><i class="dn" style="flex:${w}"></i></div><div class="cbg-k"><span><i class="cu"></i>Beat it <b>${P(b)}%</b></span><span><i class="ce"></i>Same <b>${100 - P(b) - P(w)}%</b></span><span><i class="cd"></i>Worse <b>${P(w)}%</b></span></div><p class="note" style="margin-top:10px">${txt(P(b), P(w), c.reduce((a, r) => a + r.clv, 0) / n, n)}</p>`; return el;
  }
  const C0 = RULE.chk, base = C0 ? Math.round(100 * C0.won / C0.n) : 58, heldTxt = () => C0 && C0.wind ? Object.entries(C0.wind).map(([y, v]) => `${Math.round(100 * v)}% in ${y}`).join(" and ") : "";
  sp.afterLive = function (body, d) {
    const g = d.live.filter(r => r.status === "graded" || r.status === "void"), lab = body.querySelector("[data-lab]"); if (!g.length || !lab) return;
    const ride = lab.querySelector(".kpis + .panel"), st = stripPanel([[RULE.open.slice(-4) + " so far", g]], "Day by day", true), c = d.meta && d.meta.check; (ride || lab.firstElementChild).insertAdjacentElement("afterend", st);
    const cp = closePanel(g, (b, w, a, n) => `Our number was worth ${pctClv(a)} of the stake against where the same book closed, on average.${RULE.beat ? ` In the two-season test ${RULE.beat}% beat the close and ${RULE.lost}% were worse.` : ""}${n < 50 ? " Give it 50 picks." : ""}`); if (cp) st.insertAdjacentElement("afterend", cp);
    if (c && c.n >= 20) (cp || st).insertAdjacentElement("afterend", checkPanel(c.n, c.won, `${c.won.toLocaleString()} of ${c.n.toLocaleString()} totals went the way the model leaned. In the two-season test it was ${base}%.${c.n < 500 ? " It takes about 500 games to tell a working model from luck." : ""}${c.wind && heldTxt() ? ` The books' first totals of the day now hold ${Math.round(100 * c.wind.share)}% of what the wind does to scoring (${heldTxt()}). The higher that goes, the fewer picks there are.` : ""}`));
  };

  // ---------------------------------------------------------------- backtest: say what it is before the numbers
  sp.recordDraw = function (body, g) {
    const s = NCSUN.stats(g), days = new Map(); g.forEach(r => days.set(r.d, (days.get(r.d) || 0) + (r.pl || 0)));
    let c = 0, pk = 0, dd = 0; g.forEach(r => { c += r.pl || 0; pk = Math.max(pk, c); dd = Math.max(dd, pk - c) });
    const lose = [...days.values()].filter(v => v < 0).length, nd = days.size, tot = s.n + s.p, Y = [...new Set(g.map(r => r.d.slice(0, 4)))].sort();
    body.innerHTML = `<div class="banner"><b>Simulated</b><span>${tot.toLocaleString()} bets nobody placed. The rules were chosen with these two seasons in view, so expect less live: something like +15% to +30% a bet, not ${(s.roi * 100).toFixed(0)}%.</span></div><div class="stack" data-l></div>
      <details class="more"><summary>How to read this <span>prices, bad runs, repeat matchups</span></summary><div class="inner prose"><ul>
        <li><b>The price is the catch.</b> Every bet is graded at the price on the board when the rule took it. Limits are low and lines move, so you will miss some and get worse numbers on others.</li>
${C0 && C0.whatif ? `        <li><b>The books are learning.</b> Their first totals of the day held ${heldTxt()} of what the wind does to scoring. With all of it in, this test would still have made ${C0.whatif.all[1] > 0 ? "+" : ""}${C0.whatif.all[1].toFixed(0)}% a bet on ${C0.whatif.all[0].toLocaleString()} bets. With their totals halfway to the model's, ${C0.whatif.half[0].toLocaleString()} bets. Sharper books mean fewer picks first, not losing ones.</li>
` : ""}        <li><b>It is bumpy.</b> ${lose} of ${nd} betting days lost (about ${Math.round(lose / nd * 100)}%), and the worst run gave back ${dd.toFixed(1)} units.</li>
        <li><b>One bet a game.</b> The same teams meet Friday, Saturday and Sunday, and the model often likes the same side each day. A doubleheader is two games; those rows say which one.</li>
        <li><b>Scores read away team first.</b></li></ul></div></details>`;
    const L = body.querySelector("[data-l]"); NCSUN.lab(L, g, "cbase-bt", (sp.recordHead || {}).label || "2025-2026", sp);
    const ride = L.querySelector(".kpis + .panel"), st = stripPanel(Y.map(y => [y, g.filter(r => r.d.slice(0, 4) === y)]), "Day by day", false); if (ride) ride.insertAdjacentElement("afterend", st);
    const cp = closePanel(g, (b, w, a) => `After a pick, the line usually came our way: our number was worth ${pctClv(a)} of the stake against where the same book closed. That is the sign to watch for in 2027.`); if (ride && cp) st.insertAdjacentElement("afterend", cp);
    if (ride && C0) (cp || st).insertAdjacentElement("afterend", checkPanel(C0.n, C0.won, `Every game with a total in both seasons, not just the ones bet: ${C0.won.toLocaleString()} of ${C0.n.toLocaleString()} went the way the model leaned.`));
  };
  NCSUN.register(sp);
})();
