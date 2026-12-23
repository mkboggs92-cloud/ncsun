/* College baseball (NCAA D1) — master copy: Desktop\College Baseball\site\sports_cbase.js → site_repo/sports/cbase.js
   (cbase_publish.py copies it; edit the master). Generic feed: cbase_today.json, cbase_live.json, cbase_backtest.json, cbase_status.json.

   Built on NCSUN.generic() (sports/mlb.js); everything below the config reshapes the generic records for this tab only:
   the card is ordered by first pitch (soonest first, started games last), every pick carries its game, first-pitch time,
   doubleheader game number and how far it is still a bet, and the backtest log names the day and time of each game.

   Optional feed fields this module reads when the publisher writes them (all are ignored when absent):
     away, home     short school names ("Old Dominion", "Georgia Tech")
     dh             doubleheader game number, 1 or 2 (0 or missing: single game)
     site           neutral-site games only: where it is played ("Hoover, AL"); the matchup then reads "A vs B"
     floor_o        worst American price at the posted line (or moneyline) where EV is still >= 20%
     floor_line     totals only: worst line that is still >= 20% EV at the posted price
     sp             {a, h, a_st, h_st}: starters and "announced" | "projected"
     news, news_at  one-line note from the pregame news check, and when it ran ("YYYY-MM-DD HH:MM" ET)
     mt, temp       model total (runs) and first-pitch temperature (F)
     alt            [{bk, line, o}] the same bet at the other books when the pick posted */
(function () {
  // scoped to #cbase: long game names wrap in the bet log instead of pushing Result/Units off the panel
  if (!document.getElementById("cbase-css")) document.head.insertAdjacentHTML("beforeend", '<style id="cbase-css">@media (min-width:641px){#cbase table.log td:nth-child(3){white-space:normal;min-width:190px}#cbase table.log td:nth-child(2){white-space:normal;min-width:120px}}</style>');
  const U = NCSUN.u, { esc, am, fmtU, sgn, pct0, timeTxt, dateTxt, stampTxt, etDate, etToday, addDays, plural, copyText } = U;
  const BAR = 0.20, CAP = 8, OPEN = "Feb 13, 2027";
  const gp = r => { const g = r.gp != null ? r.gp : (r.raw && r.raw.gp); return g == null ? "–" : g < 3 ? "Games 1-2" : g < 10 ? "Games 3-9" : g < 25 ? "Games 10-24" : "Games 25+" };
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dow = d => d ? DOW[new Date(d + "T12:00:00").getDay()] : "";
  const pay = o => o > 0 ? o / 100 : 100 / -o;
  const toAm = b => b >= 1 ? Math.ceil(b * 100) : -Math.floor(100 / b);          // payout per unit -> American, rounded toward the bettor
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
    if (o == null && isTot(x) && x.p && lineOf(x) % 1 !== 0) { o = toAm((BAR + 1 - x.p) / x.p); calc = true }
    if (o != null && x.o != null && pay(o) > pay(x.o)) o = x.o;                 // never "worse" than the price that posted
    return { o, line: x.floor_line ?? null, calc };
  }
  const sideWord = x => String(x.pick).split(" ")[0];
  function limitTxt(x) {
    const f = floorOf(x); if (f.o == null) return "Listed price or better";
    return `Good to ${am(f.o)}` + (isTot(x) && f.line != null && f.line !== lineOf(x) ? `, or ${sideWord(x)} ${f.line} at ${am(x.o)}` : "");
  }
  const until = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m} min` : m < 600 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${Math.round(m / 60)} h` };
  const statusOf = r => r.r ? "graded" : !r.start ? "posted" : Date.now() < r.start.getTime() ? "posted" : Date.now() < r.start.getTime() + (r.hours || 3.5) * 36e5 ? "live" : "finished";
  const BUCKET = { posted: ["Bet now", 0], live: ["Started", 1], finished: ["Finished", 2], graded: ["Graded", 3], void: ["Graded", 3] };
  // one record, reshaped. where: "today" | "live" | "record"
  function shape(r, where) {
    const x = r.raw, g = game(x);
    r.g = g; r.evp = x.e; r.e = null;                                             // the engine labels r.e "pts"; ours is EV in percent, shown by this module
    r.id = ["cbase", r.d, r.t, g.name, g.dh, r.pick].join("|");                  // two games of a doubleheader can carry the same pick at the same book
    r.start = r.d ? etDate(r.d, r.t || "15:00") : null;
    r.ev = g.name + (g.dh ? ` · ${g.dhTxt}` : "");
    const full = `${g.name} · ${dow(r.d)}${r.t ? " " + timeTxt(r.t) + " ET" : ""}${g.dh ? " · " + g.dhTxt : ""}`;
    if (where !== "today") r.ev = full;
    if (where === "record") return r;
    r.detail = `${r.ev} · ${isTot(x) ? "total runs" : x.mk === "Run line" ? "run line" : "moneyline"}`;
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
      const ex = st !== "posted" || ms == null ? "" : `${isNew ? '<b style="color:var(--coral-ink)">New</b> · ' : ""}First pitch in <b${ms < 36e5 ? ' style="color:var(--coral-ink)"' : ""}>${until(ms)}</b>`;
      if (ex !== r.extra) { r.extra = ex; changed = true } });
    const open = d.today.filter(r => r.status === "posted").sort(byStart), started = d.today.filter(r => !r.r && r.status !== "posted").length, m = d.meta;
    m.summary = d.today.length ? [open.length ? `${open.length} still to bet, next first pitch ${timeTxt(open[0].t)} ET` : "every game has started", started && open.length ? `${started} started` : "", `${d.today.length} of ${CAP} daily bets used`].filter(Boolean).join(" · ") : "";
    return changed;
  }
  function emptyTxt(updated) {
    const t = etToday(), md = t.slice(5), p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()), hm = +p.find(x => x.type === "hour").value * 60 + +p.find(x => x.type === "minute").value;
    const chk = updated && updated.slice(0, 10) === t ? ` Board last checked ${timeTxt(updated.slice(11, 16))} ET.` : "";
    if (md < "02-13" || md > "06-24") return { head: "Out of season", empty: `College baseball is out of season. The first card posts on opening day, ${OPEN}; the backtest and the method are on the other stops.`, more: "" };
    if (hm < 600) return { empty: "No bets yet today. The board is checked every 30 minutes from 10 AM to 7:30 PM ET on game days, and a bet posts here the moment the model takes it.", more: " More can post until 7:30 PM ET." };
    if (hm <= 19 * 60 + 35) return { empty: `No bets so far today.${chk} The board is checked every 30 minutes until 7:30 PM ET, so a bet can still post; some days have none.`, more: " More can post until 7:30 PM ET." + chk };
    return { empty: `No more bets today.${chk} The next check is at 10 AM ET on the next game day.`, more: " The last check of the day was at 7:30 PM ET." };
  }

  const MD = etToday().slice(5), OFF = MD < "02-13" || MD > "06-24";
  const sp = NCSUN.generic({
    id: "cbase", name: "College Baseball", short: "Baseball", tag: "Diamond",
    icon: '<svg viewBox="0 0 24 24"><path d="M12 3l9 9-9 9-9-9z"/><circle cx="12" cy="12" r="2.2"/></svg>',
    kicker: "College baseball · totals and moneylines", h1: "Diamond <em>card</em>", defaultTime: "15:00", durationH: 3.5, seasonLabel: "2027",
    car: '<path d="M-12 -26 l6.5 6.5 -6.5 6.5 -6.5 -6.5z" fill="#fff" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/><circle cx="-12" cy="-19.5" r="1.6" fill="var(--coral)"/>',
    cadence: "every 30 minutes on game days, 10 AM to 7:30 PM ET", note: "Board checked every 30 minutes on game days, 10 AM to 7:30 PM ET, mid-February to late June", maxHours: OFF ? 1e6 : 36,                       // no "stale" warning between seasons
    empty: `College baseball is out of season. The first card posts on opening day, ${OPEN}.`,
    labels: { card: "Today's card", live: "2027 live", record: "Backtest" },
    bar: 0.0,
    recordHead: { kicker: "Simulated backtest · 2025 and 2026 · not a live record", label: "2025-2026",
      lede: "The live loop replayed on two seasons of odds history at DraftKings, FanDuel and Caesars: great prices taken at once, the rest decided about 90 minutes before first pitch, one bet a game, eight a day at most. Nobody placed these bets. Expect live results below it; the panel underneath says why and by how much." },
    dims: {
      tier: { n: "Bet type", f: r => r.tier || "–", order: ["Under", "Over", "Home ML", "Away ML", "Home run line fav", "Home run line dog", "Away run line fav", "Away run line dog"] },
      gp: { n: "Season stage", f: gp, order: ["Games 1-2", "Games 3-9", "Games 10-24", "Games 25+", "–"] },
      edge: { n: "Model EV when posted", f: r => r.e == null ? "–" : r.e < 30 ? "20-30%" : r.e < 40 ? "30-40%" : "40%+", order: ["20-30%", "30-40%", "40%+", "–"] },
      dow: { n: "Day of week", f: r => { const k = dow(r.d); return k === "Fri" || k === "Sat" || k === "Sun" ? k : k ? "Midweek" : "–" }, order: ["Fri", "Sat", "Sun", "Midweek", "–"] },
      lead: { n: "Posted before first pitch", f: r => { if (!r.posted || !r.d || !r.t) return "–"; const h = (etDate(r.d, r.t) - etDate(r.posted.slice(0, 10), r.posted.slice(11, 16))) / 36e5; return h < 0 ? "–" : h < 2 ? "Under 2 hours" : h < 5 ? "2-5 hours" : "5+ hours" }, order: ["Under 2 hours", "2-5 hours", "5+ hours", "–"] },
    },
    override: {
      icon: '<svg viewBox="0 0 24 24"><path d="M12 3l9 9-9 9-9-9z"/><circle cx="12" cy="12" r="2.2"/></svg>',   // generic() does not copy cfg.icon
      lede: "Bet each pick at the listed line and price or better, 1 unit each, earliest first pitch first. One bet a game, eight a day at most. The best prices post right away; the rest post about 90 minutes before first pitch, once the day's board is ranked. Every pick says how far it is still a bet.",
      searchHint: "Search a team",
      liveKicker: "Every pick posted here, graded at the price it posted",
      liveLede: "Every pick posted on this tab, graded at the book, line and price shown when it posted, 1 unit each. Scores read away team first. Nothing from the backtest is mixed in.",
      liveEmpty: `The record starts with the first posted card on opening weekend, ${OPEN}.`,
      trendLabel: "2027 so far", finishedText: "Final · graded overnight",
      groupings: ["event", "book"], groupName: "By first pitch", evInSub: false, defaultDim: "tier",
      groupKey: r => r.status === "posted" ? "Bet now, earliest first pitch first" : r.status === "live" ? "Started, too late to bet" : r.status === "finished" ? "Finished, waiting on a grade" : "Graded",
      groupHead: (r, rs) => { const b = BUCKET[r.status] || BUCKET.posted, n = rs.length;
        const note = { posted: `${n} ${plural(n, "pick")} · earliest first pitch first · 1 unit each`, live: `${n} in progress · too late to bet`, finished: `${n} waiting on a grade`, graded: `${n} graded`, void: `${n} graded` }[r.status];
        return `<div class="slip-ev" data-ord="${b[1]}"><h2>${esc(b[0])}</h2><span class="note">${esc(note)}</span></div>` },
      // the badge leads with what orders the card: first pitch. The headline already says Under / Over / the team.
      badge: r => `<span class="tbadge${r.status === "posted" && r.start && r.start - Date.now() < 36e5 ? " gtd" : ""}">${r.t ? esc(timeTxt(r.t)) + " ET" : "Time TBA"}</span>${r.g && r.g.dh ? `<span class="tbadge fade">DH game ${r.g.dh}</span>` : ""}`,
      cells: r => { const x = r.raw, f = floorOf(x), c = [["Bet at", am(r.o), r.bk]];
        if (f.o != null) c.push(["Still a bet to", am(f.o), isTot(x) ? `at ${r.pick}` : "worst price to take"]);
        if (isTot(x) && f.line != null && f.line !== lineOf(x)) c.push(["Worst line", `${sideWord(x)} ${f.line}`, `at ${am(r.o)} or better`]);
        if (isTot(x) && (x.mt != null || (x.why && x.why[0]))) c.push(["Model total", x.mt != null ? Number(x.mt).toFixed(1) : String(x.why[0].v).split(" ")[0], `runs · line ${lineOf(x)}`]);
        if (r.p) c.push([isTot(x) ? `${sideWord(x)} chance` : x.mk === "Run line" ? "Cover chance" : "Win chance", pct0(r.p), r.m != null ? `needs ${pct0(r.m)}` : ""]);
        if (r.evp != null) c.push(["Model EV", `+${Math.round(r.evp)}%`, "bar is 20%", "pos"]);
        return c },
      details: r => { const x = r.raw, s = x.sp, h = [];
        if (s && (s.a || s.h)) { const one = (n, st) => n ? `${esc(n)} <span class="note" style="margin:0">(${st === "announced" ? "announced" : "projected"})</span>` : "not known"; h.push(`<p class="note" style="margin:0"><b>Starters</b> · ${esc(r.g.away)}: ${one(s.a, s.a_st)} · ${esc(r.g.home)}: ${one(s.h, s.h_st)}</p>`) }
        if (x.news) h.push(`<p class="note" style="margin:0"><b>News check${x.news_at ? " " + esc(timeTxt(String(x.news_at).slice(11, 16))) + " ET" : ""}</b> · ${esc(x.news)}</p>`);
        if (x.temp != null) h.push(`<p class="note" style="margin:0"><b>First pitch</b> · ${Math.round(x.temp)}°F${r.g.dh ? " · a doubleheader is two separate games; this bet is on game " + r.g.dh + " only" : ""}</p>`);
        else if (r.g.dh) h.push(`<p class="note" style="margin:0">A doubleheader is two separate games. This bet is on game ${r.g.dh} only: check the start time at the book before you bet.</p>`);
        if (!r.r && x.alt && x.alt.length) h.push(`<p class="note" style="margin:0"><b>Other books when it posted</b> · ${x.alt.map(a => `${esc(a.bk)} ${a.line != null ? esc(sideWord(x) + " " + a.line) + " " : ""}${am(a.o)}`).join(" · ")}</p>`);
        if (!r.r && floorOf(x).o == null) h.push(`<p class="note" style="margin:0">Take the listed ${isTot(x) ? "line and price" : "price"} or better. If it has moved against you, pass.</p>`);
        return h.join("") },
      // reasons read in the pick's favour: an under 3.6 runs below the line is +3.6 for the under, not a red bar
      why: r => { const x = r.raw, w = x.why && x.why[0]; if (!w) return null;
        const t = isTot(x), v = Math.abs(w.pts), under = sideWord(x) === "Under";
        return { head: "Why the model likes it", items: [{ label: t ? "Model total vs the line" : "Model win chance vs the price", v: w.v, pts: v, txt: t ? `${v.toFixed(1)} ${under ? "under" : "over"}` : `+${v.toFixed(1)} pts` }],
          foot: r.p ? `Model <b>${pct0(r.p)}</b>${r.m != null ? ` · the price needs <b>${pct0(r.m)}</b>` : ""} to break even` : "" } },
      liveGroup: { label: "Day by day", col: "Game day", note: "by game day · 1 unit a bet, graded at the posted price", key: r => r.d, name: r => dateTxt(r.d),
        short: r => isTot(r.raw) ? `${r.g.name}${r.g.dh ? " G" + r.g.dh : ""}: ${r.pick}` : `${r.pick}${r.g.dh ? " G" + r.g.dh : ""} ${am(r.o)}` },
    },
    how: `<div class="panel flat prose"><h3>How to bet a pick</h3><ul>
        <li><b>Work down the card.</b> Picks are listed by first pitch, soonest first. Bet them in that order, 1 unit each.</li>
        <li><b>Match the book, the line and the price.</b> "Under 12.5, -112, FanDuel" is the number that posted. The same line at a better price, or a better line, is fine at any of DraftKings, FanDuel or Caesars.</li>
        <li><b>Check how far it is still a bet.</b> "Good to -135, or Under 12 at -112" means the bet holds at Under 12.5 down to -135, or at Under 12 if the price is -112 or better. Past that, pass. Where a pick says only "Listed price or better", take the posted number or nothing.</li>
        <li><b>Bet when it posts.</b> Limits are low and lines move. Most prices last an hour or two, some only minutes. Once a game starts the pick is closed.</li>
        <li><b>Doubleheaders are two games.</b> A pick marked "DH game 2" is a bet on the second game only. Match the start time at the book.</li>
        <li><b>Picks arrive all afternoon.</b> The board is checked every 30 minutes from 10 AM to 7:30 PM ET, and about three picks in ten wait until roughly 90 minutes before first pitch, so a 7 PM game can post at 5:30. The card page offers the new card when it changes; email is faster.</li>
      </ul></div>
    <div><div class="kicker">The theory</div><h1>Three hundred teams. <em>One</em> lazy number.</h1>
      <p class="lede">College baseball has about 300 Division I teams, dozens of games a day and very little money behind the lines. Books post totals from a thin model and copy each other. We rebuild every game from the play-by-play, rate each team against the schedule it actually played, and work out the whole range of final scores inning by inning.</p></div>
    <div class="ridemap">
      <div class="panel stop"><h3>Luck-free ratings</h3><p>Every team's offense and pitching, adjusted for the opponents, the parks and the weather it played in, and rebuilt each morning. Runs are rated on what a team's hits, walks and strikeouts should have produced, so a lucky inning barely moves it.</p></div>
      <div class="panel stop"><h3>Who's pitching</h3><p>A rotation model picks the likely starter (right two times in three, more on weekends) and the game is priced across the three most likely arms. A news check looks for the announced starter before each bet.</p></div>
      <div class="panel stop"><h3>The bullpen</h3><p>How good the relievers are, how many outs they've thrown in the last three days, and whether the two best arms are used up. Sunday and midweek games lean on the pen far more than Friday.</p></div>
      <div class="panel stop"><h3>The setting</h3><p>The park the game is really played in, neutral sites included, and the forecast wind and temperature over the first two and a half hours, read through that park's own wind profile. Also travel, the game's slot in the series, and the run rule, which now ends about one game in eight early.</p></div>
      <div class="panel stop"><h3>The card</h3><p>Every half hour the day's games are ranked by expected value. At 30% or better the pick posts at once; a game between 20% and 30% waits until about 90 minutes before first pitch and posts if it is still among the best left (run lines need 25%). One bet a game: a total, a moneyline or a run line, never two. Eight a day at most.</p></div>
    </div>
    <div class="grid2">
      <div class="panel flat prose"><h3>What it doesn't bet</h3><ul>
        <li>Games under a roof, or at a neutral park it can't place. The model has shown no edge there.</li>
        <li>Moneylines and run lines longer than +250.</li>
        <li>A second bet on a game it already has. A doubleheader is two games.</li>
        <li>Any book other than DraftKings, FanDuel and Caesars.</li>
      </ul></div>
      <div class="panel flat prose"><h3>What to expect</h3><ul>
        <li>Mostly unders. The market prices college totals high, most of all early in the season and in the cold.</li>
        <li>Moneylines are mostly home teams, often underdogs. About one pick in thirty-five is a run line.</li>
        <li>About one betting day in four loses. The backtest's worst stretch was 6 units.</li>
        <li>The backtest made 36% a bet. That is a replay, tuned on the seasons it was tested on; plan on something nearer 12% to 18% live, and less if you miss the posted price.</li>
        <li>Limits are low and lines move. The price you get matters more than anything else on this page.</li>
      </ul></div>
    </div>`,
    hood: `<div><div class="kicker">Under the hood · model specification</div><h1>The <em>engine</em> room</h1>
      <p class="lede">What the model is built from and how it is checked. Everything is computed point-in-time: a game's inputs use only games played before that date and prices posted before first pitch.</p></div>
    <div class="hood">
      <div class="panel eq"><h3>01 · Data</h3>
        <p>Play-by-play for every Division I game since 2019, rebuilt into plate appearances and pitcher lines; official box scores from 2024; rosters with one identity per player across transfers; MLB draft-prospect lists; archived weather forecasts for the hours of each game; the city and park of every neutral-site game; and about 24,000 odds snapshots across every book.</p></div>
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
        <p>The simulated chance of the over is calibrated on earlier seasons; the moneyline blends the simulation with the market's own price. Expected value at American odds with payout <i>b</i>, win chance <i>q</i> and push chance <i>p</i><sub>push</sub>:</p>
        <div class="mbox"><math display="block"><mtext>EV</mtext><mo>=</mo><mo>(</mo><mn>1</mn><mo>−</mo><msub><mi>p</mi><mtext>push</mtext></msub><mo>)</mo><mo>(</mo><mi>q</mi><mi>b</mi><mo>−</mo><mo>(</mo><mn>1</mn><mo>−</mo><mi>q</mi><mo>)</mo><mo>)</mo></math></div>
        <p class="note">A pick needs EV of 20% or more. DraftKings voids a total when the run rule ends a game before it is decided, so the chance of that comes off an under there and is added to an over.</p></div>
      <div class="panel eq"><h3>06 · Honesty checks</h3>
        <p>Every input is rebuilt from data available before the game and compared with the backtest's value. The backtest uses predicted starters, not the ones who actually pitched, and replays the live loop on real odds history. An independent audit fixed sportsbook grading and odds matched to the wrong day. The bar and the daily cap were chosen with 2025-26 in view, so live results should come in lower.</p></div>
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
    const e = emptyTxt(today && today.updated); d.meta.empty = (today && today.empty) || e.empty; d.meta.more = e.more; d.meta.emptyHead = e.head || "No bets yet";
    d.meta.copyTitle = "today's card"; d.meta.updated = today && today.updated;
    tick(d); return d;
  };
  sp.loadRecord = async function () { return (await rec0.call(sp)).map(r => shape(r, "record")) };

  // ---------------------------------------------------------------- card extras: live clock, started games last, copy text, yesterday, new-pick check
  const copyCard = d => { const open = d.today.filter(r => r.status === "posted").sort(byStart);
    return [`College baseball · ${dateTxt(etToday())} · 1 unit each · listed line and price or better · earliest first pitch first`, ""]
      .concat(open.map((r, i) => `${i + 1}. ${timeTxt(r.t)} ET · ${r.g.name}${r.g.dh ? " (DH game " + r.g.dh + ")" : ""} · ${r.pick} ${am(r.o)} ${r.bk}${floorOf(r.raw).o != null ? " · " + limitTxt(r.raw).replace("Good to", "good to") : ""}`))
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
      after.insertAdjacentHTML("beforeend", `<section class="hsec" style="margin-top:26px"><div class="lab-head"><h2>${y ? "Yesterday" : "Last card"}</h2><span class="note">${esc(dateTxt(last))} · graded at the posted price · scores read away, home</span></div><div class="dayblk"><div class="dayhead"><b>${NCSUN.recTxt(s)}</b><span><em class="${sgn(s.u)}">${fmtU(s.u)}</em> on ${rs.length} ${plural(rs.length, "bet")}</span></div><div class="brows">${rs.map(NCSUN.betRow).join("")}</div></div><p><button class="ghost" data-go="cbase-live">Day by day and the full record</button></p></section>`) }
    // picks post all afternoon: look for a changed card every few minutes and offer it, instead of leaving a stale page up
    const sig = t => JSON.stringify(((t && t.picks) || []).map(p => [p.d, p.t, p.ev, p.pick, p.o, p.bk, p.r || ""]));
    let have = null; U.load("cbase_today.json").then(t => have = sig(t));
    const iv = setInterval(() => { if (document.hidden || have == null) return;
      fetch("cbase_today.json?_=" + Date.now(), { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(t => { if (!t || sig(t) === have || view.querySelector("[data-newcard]")) return;
        const n = (t.picks || []).length - JSON.parse(have).length;
        picks.insertAdjacentHTML("beforebegin", `<div class="banner" data-newcard style="margin-bottom:14px"><b>${n > 0 ? `${n} new ${plural(n, "pick")}` : "Card updated"}</b><span>The card changed at ${esc(timeTxt(String(t.updated || "").slice(11, 16)) || "the last check")} ET. <button class="ghost" onclick="location.reload()">Show the current card</button></span></div>`); clearInterval(iv) }).catch(() => { }) }, 4 * 60000);
  };

  // ---------------------------------------------------------------- backtest: say what it is before the numbers
  sp.recordDraw = function (body, g) {
    const s = NCSUN.stats(g), days = new Map(); g.forEach(r => days.set(r.d, (days.get(r.d) || 0) + (r.pl || 0)));
    let c = 0, pk = 0, dd = 0; g.forEach(r => { c += r.pl || 0; pk = Math.max(pk, c); dd = Math.max(dd, pk - c) });
    const lose = [...days.values()].filter(v => v < 0).length, nd = days.size, tot = s.n + s.p;
    body.innerHTML = `<div class="grid2">
      <div class="panel flat prose"><h3>Read this first</h3><ul>
        <li><b>Simulated.</b> ${tot.toLocaleString()} bets the live loop would have posted in 2025 and 2026: ${s.w} won, ${s.l} lost, ${s.p} pushed, ${fmtU(s.u)} at 1 unit each (${(s.roi * 100).toFixed(1)}% a bet). No money was on them.</li>
        <li><b>Expect less live: roughly +12% to +18%.</b> The 20% bar, the eight-a-day cap and the timing rule were chosen with these two seasons in view, and an audit of the method puts live results in that range.</li>
        <li><b>The price is the catch.</b> Every bet is graded at the price on the board when the rule took it. Limits are low and lines move, so you will miss some and get worse numbers on others.</li>
        <li><b>It is bumpy.</b> ${lose} of ${nd} betting days lost (about ${Math.round(lose / nd * 100)}%), and the worst run gave back ${dd.toFixed(1)} units.</li>
      </ul></div>
      <div class="panel flat prose"><h3>Same matchup twice?</h3><ul>
        <li><b>One bet a game, always.</b> No game here has both a total and a moneyline, or two bets on the same market.</li>
        <li><b>A series is three games.</b> The same teams meet Friday, Saturday and Sunday, and the model often likes the same side each day. Each row in the bet log names its own game day and first pitch.</li>
        <li><b>A doubleheader is two games</b> on one day. Those rows say "doubleheader game 1" or "game 2".</li>
        <li><b>Scores read away team first</b>, the same order as the game name.</li>
      </ul></div></div><div class="stack" data-l></div>`;
    NCSUN.lab(body.querySelector("[data-l]"), g, "cbase-bt", (sp.recordHead || {}).label || "2025-2026", sp);
  };
  NCSUN.register(sp);
})();
