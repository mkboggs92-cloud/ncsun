/* College baseball (NCAA D1) — master copy: Desktop\College Baseball\site\sports_cbase.js → site_repo/sports/cbase.js
   (cbase_publish.py copies it). Generic feed: cbase_today.json, cbase_live.json, cbase_backtest.json, cbase_status.json. */
(function () {
  const gp = r => { const g = r.raw && r.raw.gp; return g == null ? "–" : g < 3 ? "Games 1-2" : g < 10 ? "Games 3-9" : g < 25 ? "Games 10-24" : "Games 25+" };
  NCSUN.register(NCSUN.generic({
    id: "cbase", name: "College Baseball", short: "CBB", tag: "Diamond",
    icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M7 5.5c3 3.5 3 9.5 0 13M17 5.5c-3 3.5-3 9.5 0 13"/></svg>',
    kicker: "NCAA D1 baseball · totals and moneylines", h1: "Diamond <em>card</em>", defaultTime: "15:00", durationH: 3.5, seasonLabel: "2027",
    cadence: "every 30 min on game days, 10 AM – 7:30 PM", note: "Runs every 30 minutes on game days (Feb – Jun)", maxHours: 36,
    empty: "No college baseball bets right now. The season opens Feb 13, 2027; picks post here as lines go up.",
    recordHead: { kicker: "Out-of-sample backtest", lede: "2025-26, replayed the way the live loop bets: first price that clears the bar, at DraftKings, FanDuel or Caesars, eight a day at most. Simulated, not a live record." },
    dims: {
      side: { n: "Side", f: r => r.tier || "–", order: ["Under", "Over", "Home", "Away"] },
      gp: { n: "Season stage", f: gp, order: ["Games 1-2", "Games 3-9", "Games 10-24", "Games 25+", "–"] },
      edge: { n: "Edge", f: r => r.e == null ? "–" : r.e < 20 ? "16-20%" : r.e < 25 ? "20-25%" : "25%+", order: ["16-20%", "20-25%", "25%+", "–"] },
    },
    how: `<div><div class="kicker">The theory</div><h1>Three hundred teams, <em>one</em> lazy number</h1>
<p class="lede">College baseball has about 300 Division I teams, dozens of games a day and very little money behind the lines. Books post totals from a thin model and copy each other. We rebuild every game from the play-by-play, rate every team against the schedule it actually played, and simulate the game inning by inning.</p>
<p><b>What the model knows.</b> Opponent-adjusted offense and pitching for every team, built from expected runs rather than raw runs, so a lucky inning doesn't move the rating. The likely starting pitcher (a rotation model that gets the starter right two times in three; the game is priced across the three most likely starters), the bullpen's quality and how tired it is, park, weather at first pitch, travel, series game, and the run rule, which now ends one game in seven.</p>
<p><b>What we bet.</b> One bet per game — a total or a moneyline, never both — only when the model's expected value clears 16% at DraftKings, FanDuel or Caesars, at the first price that qualifies (first-posted lines are the softest). At most eight a day. Unders dominate: the market prices college totals high and doesn't adjust for cold weather.</p>
<p><b>Before each bet.</b> A news check searches for the announced starters, postponements and venue changes, and re-prices the game if the starter differs from the projection.</p></div>`,
    hood: `<div><div class="kicker">Under the hood</div><h1>How the <em>sausage</em> is made</h1>
<p><b>Data.</b> Play-by-play and box scores for every D1 game 2019-26 (sportsdataverse), official pitching lines, rosters with career identities across transfers, MLB draft-prospect lists, game-time weather, and 24,000 odds snapshots across every book.</p>
<p><b>Model.</b> Team ratings are ridge-regressed against opponents by date (last season's rating as the prior). A five-seed LightGBM ensemble with a Poisson GLM predicts each side's runs per nine innings; an inning-by-inning simulation (starter then bullpen, run rule, seven-inning doubleheaders, extra innings) turns that into a distribution of totals and a win probability. Totals probabilities are calibrated on earlier seasons; moneylines blend the simulation with the market.</p>
<p><b>Honesty checks.</b> Walk-forward only (each season predicted from earlier ones). Every input is rebuilt from data available before the game and checked against the backtest. An independent audit fixed sportsbook grading (DraftKings voids run-rule totals only when undecided) and odds matched to the wrong day. Thresholds were picked with 2025-26 in view, so expect live results below the backtest.</p></div>`,
  }));
})();
