/* College baseball (NCAA D1) — master copy: Desktop\College Baseball\site\sports_cbase.js → site_repo/sports/cbase.js
   (cbase_publish.py copies it; edit the master). Generic feed: cbase_today.json, cbase_live.json, cbase_backtest.json, cbase_status.json. */
(function () {
  const gp = r => { const g = r.raw && r.raw.gp; return g == null ? "–" : g < 3 ? "Games 1-2" : g < 10 ? "Games 3-9" : g < 25 ? "Games 10-24" : "Games 25+" };
  NCSUN.register(NCSUN.generic({
    id: "cbase", name: "College Baseball", short: "College baseball", tag: "Diamond",
    icon: '<svg viewBox="0 0 24 24"><path d="M12 3l9 9-9 9-9-9z"/><circle cx="12" cy="12" r="2.2"/></svg>',
    kicker: "College baseball · totals and moneylines", h1: "Diamond <em>card</em>", defaultTime: "15:00", durationH: 3.5, seasonLabel: "2027",
    car: '<path d="M-12 -26 l6.5 6.5 -6.5 6.5 -6.5 -6.5z" fill="#fff" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/><circle cx="-12" cy="-19.5" r="1.6" fill="var(--coral)"/>',
    cadence: "every 30 minutes on game days, 10 AM to 7:30 PM ET", note: "Checks the board every 30 minutes on game days, Feb to June", maxHours: 36,
    empty: "No college baseball bets right now. The season opens Feb 13, 2027; picks post here as lines go up.",
    labels: { card: "Today's card", live: "2027 live", record: "Backtest" },
    bar: 0.0,
    recordHead: { kicker: "Out-of-sample backtest · 2025 and 2026", label: "2025-2026",
      lede: "The live loop replayed on two seasons of odds history: the first price that clears the bar at DraftKings, FanDuel or Caesars, one bet a game, eight a day at most. Simulated, not a live record; expect live results below it." },
    dims: {
      tier: { n: "Side", f: r => r.tier || "–", order: ["Under", "Over", "Home ML", "Away ML"] },
      gp: { n: "Season stage", f: gp, order: ["Games 1-2", "Games 3-9", "Games 10-24", "Games 25+", "–"] },
      edge: { n: "Expected value", f: r => r.e == null ? "–" : r.e < 20 ? "16-20%" : r.e < 25 ? "20-25%" : "25%+", order: ["16-20%", "20-25%", "25%+", "–"] },
    },
    override: {
      lede: "Totals and moneylines from the inning-by-inning model. One bet a game, 1 unit a pick, eight a day at most. Take the listed price or better at DraftKings, FanDuel or Caesars; first-posted lines move, so bet them when they post.",
      searchHint: "Search a team",
      liveKicker: "Every pick posted here, graded at the price it locked",
      liveEmpty: "The record starts with the first posted card on opening weekend, Feb 13, 2027.",
      trendLabel: "Card so far",
    },
    how: `<div><div class="kicker">The theory</div><h1>Three hundred teams. <em>One</em> lazy number.</h1>
      <p class="lede">College baseball has about 300 Division I teams, dozens of games a day and very little money behind the lines. Books post totals from a thin model and copy each other. We rebuild every game from the play-by-play, rate each team against the schedule it actually played, and simulate the game inning by inning.</p></div>
    <div class="ridemap">
      <div class="panel stop"><h3>Luck-free ratings</h3><p>Every team's offense and pitching, adjusted for opponents and rebuilt each morning. Runs are rated on what a team's hits, walks and strikeouts should have produced, so a lucky inning barely moves it.</p></div>
      <div class="panel stop"><h3>Who's pitching</h3><p>A rotation model picks the likely starter (right two times in three, more on weekends) and the game is priced across the three most likely arms. A news check looks for the announced starter before each bet.</p></div>
      <div class="panel stop"><h3>The bullpen</h3><p>How good the relievers are, how many outs they've thrown in the last three days, and whether the two best arms are used up. Sunday and midweek games lean on the pen far more than Friday.</p></div>
      <div class="panel stop"><h3>The setting</h3><p>Park, temperature and wind at first pitch, travel, the game's slot in the series, and the run rule, which now ends one game in seven early. The market barely prices cold weather.</p></div>
      <div class="panel stop"><h3>The card</h3><p>The game is simulated 4,000 times. A pick posts only when its expected value clears 16% at the first price that qualifies. One bet a game, a total or a moneyline, never both. Eight a day at most.</p></div>
    </div>
    <div class="grid2">
      <div class="panel flat prose"><h3>What it doesn't bet</h3><ul>
        <li>Neutral-site games and the postseason (conference tournaments onward).</li>
        <li>Moneylines longer than +250.</li>
        <li>A second bet on a game it already has. A doubleheader is two games.</li>
        <li>Any book other than DraftKings, FanDuel and Caesars.</li>
      </ul></div>
      <div class="panel flat prose"><h3>What to expect</h3><ul>
        <li>Mostly unders. The market prices college totals high, most of all early in the season and in the cold.</li>
        <li>Moneylines are mostly home teams, often underdogs.</li>
        <li>About a third of days lose. The backtest's worst stretch was 10 units.</li>
        <li>First-posted lines carry low limits and move. The price you get matters; every pick shows how far it is still a bet.</li>
      </ul></div>
    </div>`,
    hood: `<div><div class="kicker">Under the hood · model specification</div><h1>The <em>engine</em> room</h1>
      <p class="lede">What the model is built from and how it is checked. Everything is computed point-in-time: a game's inputs use only games played before that date and prices posted before first pitch.</p></div>
    <div class="hood">
      <div class="panel eq"><h3>01 · Data</h3>
        <p>Play-by-play for every Division I game since 2019, rebuilt into plate appearances and pitcher lines; official box scores from 2024; rosters with one identity per player across transfers; MLB draft-prospect lists; weather at first pitch; and about 24,000 odds snapshots across every book.</p></div>
      <div class="panel eq"><h3>02 · Team ratings</h3>
        <p>Offense and run prevention are solved together by ridge regression against the opponents faced, as of each date. The season starts from last year's rating and a team's own games take over within about six games.</p>
        <div class="mbox"><math display="block"><msub><mi>y</mi><mrow><mi>t</mi><mo>,</mo><mi>g</mi></mrow></msub><mo>=</mo><mi>μ</mi><mo>+</mo><msub><mtext>off</mtext><mi>t</mi></msub><mo>+</mo><msub><mtext>prev</mtext><mi>o</mi></msub><mo>+</mo><mi>h</mi><mo>·</mo><msub><mtext>home</mtext><mi>g</mi></msub><mo>+</mo><mi>ε</mi></math></div>
        <p class="note">Runs are rated on expected runs from linear weights of a team's events, which removes sequencing luck. Rate stats (wOBA, strikeouts, walks, power, swinging strikes) are rated the same way.</p></div>
      <div class="panel eq"><h3>03 · Runs model</h3>
        <p>Each side's runs per nine innings come from five LightGBM Poisson models with different seeds, averaged, blended 75/25 with a Poisson regression on the same 121 inputs. Each season is predicted from earlier seasons only.</p>
        <p class="note">Inputs: ratings, the starter (strikeouts, walks, ground balls, swinging strikes, newcomer priors by class and program), bullpen quality and fatigue, the last lineup's hitters, park, weather, travel, series slot.</p></div>
      <div class="panel eq"><h3>04 · Game simulation</h3>
        <p>Runs are drawn inning by inning from a negative binomial, starter innings then bullpen innings, with the run rule, a home team that doesn't bat in the ninth, seven-inning doubleheaders and extra innings. That gives a full distribution of total runs and a win probability.</p></div>
      <div class="panel eq"><h3>05 · Price and expected value</h3>
        <p>The simulated chance of the over is calibrated on earlier seasons; the moneyline blends the simulation with the market's own price. Expected value at American odds with payout <i>b</i>, win chance <i>q</i> and push chance <i>p</i><sub>push</sub>:</p>
        <div class="mbox"><math display="block"><mtext>EV</mtext><mo>=</mo><mo>(</mo><mn>1</mn><mo>−</mo><msub><mi>p</mi><mtext>push</mtext></msub><mo>)</mo><mo>(</mo><mi>q</mi><mi>b</mi><mo>−</mo><mo>(</mo><mn>1</mn><mo>−</mo><mi>q</mi><mo>)</mo><mo>)</mo></math></div>
        <p class="note">A pick needs EV of 16% or more. Graded the way each book grades: DraftKings voids a total when the run rule ends a game before it is decided.</p></div>
      <div class="panel eq"><h3>06 · Honesty checks</h3>
        <p>Every input is rebuilt from data available before the game and compared with the backtest's value. The backtest uses predicted starters, not the ones who actually pitched, and replays the live loop on real odds history. An independent audit fixed sportsbook grading and odds matched to the wrong day. The bar and the daily cap were chosen with 2025-26 in view, so live results should come in lower.</p></div>
    </div>`,
  }));
})();
