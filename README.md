# Nothing Can Stop Us Now Betting

Static site (GitHub Pages, deploy from `main` at `/`). No build step: `index.html` loads `app.js`, one module per model under `sports/`, and the JSON files next to it.

## How the site is put together

| Piece | What it is |
|---|---|
| `index.html` | the shell: styles, header (one mascot per ride), Home, and an empty container per model |
| `app.js` | the engine. Normalizes every model's bets into one record, and renders everything from it: Home, the card, live record, backtest, Slice Lab, coaster chart, bet log, bet cards, routing |
| `home.js` | the Home page (Dec 23, 2026): bets by start time with one card per game, live scores, results, every model's record. If it is missing or fails, the older Home inside `app.js` draws instead |
| `flags.js` | switches for the files below, one per feature. 0 turns a part off and nothing else has to change (Dec 24, 2026) |
| `flow.js` | what ties the tabs together: page changes that slide, section tabs that stay in view, "next" at the end of a page, the live bar on every tab, keyboard and swipe, and the sheet that opens for any bet |
| `viz.js` | the charts every tab shares: the ride you can drag, the Slice Lab's "Dots", "Skill or luck", and a hoops game minute by minute |
| `ask.js` | "Ask the record": a question in plain words, matched in the browser to every graded bet. Nothing is sent anywhere. `#ask=unders%20in%20december` links to an answer |
| `extra.js` | the picture of today's bets to share, and the hoops win chance as a surface in 3D |
| `live.js` | the live board: every bet that is on, side by side, full screen |
| `pages.js` | small pieces for single pages: "What it said, what happened" (backtests with a stated chance), "Try the rule" (How pages), the sentence about a day's swings (Home), formulas that fit a phone (`fitMath`: two side by side go under each other, one that is still too wide gets smaller) |
| `ways.js` | a chance as things that can happen: "50 ways it ends" in a bet's sheet and "How tonight ends" on Home |
| `road.js` | "The road ahead" on the live pages: where the next bets can take the record |
| `replay.js` | "Replay": a finished day of hoops bets again in half a minute, from the scores in `ncaab_flow.json` |
| `preview.js` | before a game: a sheet for every NFL game of the week (tap it under "Coming up"), and each UFC fight 50 times. Draws from outside, so `sports/nfl.js` and `sports/ufc.js` stay as they are |
| `lines.js` | where the line went since it opened, in the sheet of every hoops bet of this season, and "now -8.5" next to "good to" on a bet that has not started (Caesars' own number while the bets are made there, with its bet-slip link: `c` in the file is `[number, price, link]`); "After we bet" on the season page: how far our number was ahead of the market's, all bets at once. From `ncaab_lines.json` |
| `tap.js` | one tap to the bet slip (Dec 26, 2026): the book's own link on every open bet that has one (`raw.lk`, for referee bets `ref.lk`, for hoops also the newest one in `ncaab_lines.json`), under the price on Home, on the hoops cards, in a bet's sheet, and as one button for the whole hoops card. On an iPhone it opens the book's app, anywhere else its website. No link once the game is on or the book's number is past "good to". UFC's bets bring their own link inside their text (`sports/ufc.js`, `goLink`): on Home and in the sheet it becomes the same button. Since Dec 28 a bet posted at another book has a second button that loads it in Caesars, past "good to" or not, with Caesars' number next to ours. A model brings it with its pick: `czr` or `czx` = `{ln, o, gt, past, lk}` (Caesars' line, price, how far it is good there, is it past that, the bet-slip link), or `{ev}` = Caesars' page of the game for what the feed does not have (NFL tackles and sacks); UFC's comes from `lk.CZR` and the fight's prices |
| `boost.js` | "Got a profit boost?" on Home, under the open bets: for a boost of any size the one to four open bets it is worth most on, what they pay and what a unit on them is worth on average, and the button that fills the slip. Link `#boost` |
| `slip.html` | the page the links in the emails go through: it hands the bets to the book's app on an iPhone and to its website anywhere else (made by the NFL side, used by hoops too) |
| `bell.js`, `sw.js`, `alert.html` | alerts on the phone (Dec 28, 2026): every model's new bets on the lock screen the moment they are posted, one tap to the bet, one more to the book's app. The PC sends them itself (`ncsun\phone_push.py`, web push; the other models' bets are read from their today files here by `ncsun_phonewatch.py`, paper picks and the football sheet left out); `bell.js` turns them on (`#alerts`, only inside the installed app on an iPhone) and makes the code that hands the phone to the PC, `alert.html` is what a tap opens (the bet travels in the address, after the #, packed when the list is long), with a second button for Caesars when the bet is at another book, `sw.js` shows alerts on older phones and writes down what came; it has no fetch handler. An iPhone shows them by itself, and a tap only brings an app that was still open to the front: `came.js` then looks up what came in (`alerts.json`) and opens it |
| `phone.json` | fingerprints of the phones the PC can reach, so the page knows whether its own is one of them. Written by the PC |
| `alerts.json` | the last alerts that went out, for `came.js`. Written by the PC with every alert |
| `why.js` | how a hoops bet of the new card got from 50% to its win chance, group by group, in the bet's sheet, and its reasons also after the game. From `ncaab_why.json`; "How the card was picked" on hoops Today: every game the model scored that day, a dot each. From `ncaab_slate.json` |
| `pulse.js` | the NFL page while games are on: score and clock, count so far, where it is heading and the chance to win now on every open bet. Draws on the rows of `sports/nfl.js` from outside |
| `women.js` | women's college hoops, on trial: one more stop on the hoops tab (`sp.extras`), board, record on paper, past seasons. Link `#women` |
| `half.js` | halftime totals on hoops Today: for every game at the half, our number for the game's points against DraftKings' live one, worked out in the browser from ESPN's play list and live odds. Asked only while the card is on the screen and games are on. Link `#halftime`. On trial: the bets that count are the PC's (`ncsun_halfwatch.py`) |
| `bowls.js` | bowl season on the football tab (December 10 to the title game): every bowl still to come with channel, DraftKings' line now and at the open, the chance to win its prices give, live scores, and the playoff bracket. From ESPN's public scoreboard, asked only when somebody opens the tab. Draws from outside, `sports/cfb.js` stays as it is |
| `tv.js` | the channel of every game with a bet and of the NFL games coming up, from ESPN's public scoreboard (asked once per day and sport) |
| `story.js` | "Follow one bet": a bet from the morning's board to the season's line, one picture at a time on a full screen (hoops up to eight; NFL, UFC and baseball the edge, why, the end and the season). Also `#story`, `#story=nfl`, `#story=2026-12-23|st. john` |
| `season.js` | "The season in pictures": every bet so far as a mark, the units, who earned them, by how much the games beat our number, where the market went after we bet, a thousand seasons without an edge, the road from here. For all models (`#season`) or one (`#season=nfl`); uses the player in `story.js` |
| `mine.js` | "My bets": your own tickets, stakes, prices and cash-outs. Kept in your browser only, never sent |
| `park.js`, `teams.json` | the pictures on Home (Dec 23, 2026): the park at the top, team flags, the score box and the "heading for" strip on live bets, the season pass. Home asks for each piece and is plain without this file. "Ride the season in 3D" fetches `ride3d.js` (150 KB compressed) on the first tap: a coaster in the browser's own 3D, drawn with three.js (MIT licence); its source and build line are in `ncsun\_home1223\ride_src` on the PC. `teams.json` holds abbreviations and colours (schools as the hoops card spells them, NFL by abbreviation) |
| `sports/ncaab.js`, `ufc.js`, `nfl.js`, `cfb.js`, `mlb.js` | one adapter per model: how to read its files, its slicing dimensions, its "why" chart, its extras (UFC full card + DFS, NFL slate projections, CFB win totals), and its How-it-works / Under-the-hood text |
| `activity.json`, `hub_status.json` | written by the hub (below): the Home page's activity log and the hub heartbeat |

Every ride has the same stops: **Card · Live · Backtest (or All seasons) · How it works · Under the hood**, plus any extras the module declares. Hashes: `#ufc`, `#ufc-live`, `#nfl-record`, … Home is `#` or `#home`.

## What every page gets without asking (Dec 24, 2026)

- **A sheet for any bet.** Put `${NCSUN.tie(r)}` inside the opening tag of whatever stands for one bet (a row, a card) and a tap opens it: price, close, result, the module's own `cells` / `details` / `why`, and other bets on the same game. The bet log, Home's results and the hoops pages have it.
- **Slice Lab dots.** Drawn from the module's `dims`: losses to the left, wins to the right. The solid wins are the profit (units divided by the average win), hollow ones are wins that are missing.
- **Skill or luck** on the live page, from 20 graded bets on. "No edge" is every bet at its fair chance (`m` when the feed has it, else the price less half the usual margin); "as planned" is the return we plan on live (`PLAN` in `viz.js`), well under each backtest.
- **Ask** knows a new model's bets from the same records; `dims` are not needed. Names come from the feed (`raw.tm/op`, `aw/hm/pk`, `away/home`, `pk/op`).
- **The live bar** uses the module's `scores` / `liveOf`, like Home.
- **50 ways it ends**, in the sheet of every bet with a chance (`p`): 50 equally likely results around the line. Hoops uses the spread of finals in `ncaab_ingame.json`, NFL and baseball a count or yardage curve that gives exactly the stated chance, fights a plain grid. While a game is on the dots move with the score.
- **How tonight ends**, on Home from two open bets on: every record the day can still finish on. Bets that have not started count at the return we plan on (`PLAN` in `ways.js`, the same numbers as in `viz.js`), live ones at their live chance.
- **The road ahead**, on the live page: the return we plan on, give or take our doubt about it, over the bets still to come (`S` in `road.js`: number of bets, usual price, stake). A page without results yet shows it too.
- **What it said, what happened** and **Try the rule** need `p` in the backtest and a line in `RULE` (`pages.js`).
- **One tap to the bet slip**: put the book's own web link into the bet's `raw.lk` (The Odds API gives it with `includeLinks=true`, no extra credits) and Home, the sheet and the boost finder show it. Leave it out when there is none.
- **Got a profit boost?** takes every open bet with a chance (`p`) and a price; `KEEP` in `boost.js` is the share of the model's edge it counts on.
- **My bets** works for every real bet that has an `id`; nothing to do.
- **NFL props have a live chance** (`nflNow` in `ways.js`): the market's fair chance at the line before the game, what the player has so far, the share of a normal game still to come and the score. Fitted on 2023-24, checked on 2025-26 (12,000 receptions and 12,600 yards props): said 65%, came 66%; said 85%, came 86%. Tackles and sacks use the same shape, not checked against lines.
- Links and buttons to things that are not a page: `#season`, `#story`, `#bowls`, `#boost`, `#alerts`, `#board`, `#mybets`, `#replay=2026-12-19`, `#game=HOU@PHI`, `#ride`, or `data-act="board"` on a button. Ask finds them too.
- Keys: `/` ask, `1` to `6` pages of a tab, `[` and `]` tabs, `h` home, `b` live board, `m` my bets, `?` the list.

## How a model shows up on Home

Home reads the same records as every other page (`load()` → `today`, `live`, `meta`), so a new model needs nothing extra. These are optional and make it better:

| In the module | What Home does with it |
|---|---|
| `meta.next`, `meta.nextAt` | "next bets Thu 6:55 PM"; `nextAt` is `"2026-12-24 18:55"` in Eastern time and also feeds the line under the headline (NFL's comes from `next_lock` in `nfl_today.json`) |
| `trendLabel` with "since ..." | a record that starts later than the season says so next to the name (NFL: "since Week 10") |
| `hand: true` | shown as hand picks and left off the combined record and ride |
| `scores(bets)`, `liveOf(bet)` | live scores. `scores` fetches what these open bets need and returns a time stamp; `liveOf` returns `{pre, fin, txt: "2nd half 5:21", score: "New Mexico 60, Boise St. 51", short: "111 points", now: "3 catches", win: 0.98, worth: 187, res: "W"/"L"/"P"}` or null. Hoops has its own in `sports/ncaab.js`; NFL props and UFC moneylines use the ones in `home.js` until their own module brings them; baseball has none yet, so its bets say "In progress" |
| `gameKey(bet)` | bets with the same key share a card |
| `ev` as "Away at Home" | both teams in `teams.json`: their flags on the card. `score` as "Idaho 30, Arizona St. 47": the score box |
| `rng` in what `liveOf` returns | `[low, middle, high]` of where the game is likely to end (10%, 50%, 90%): points for totals, the picked team's margin for spreads. Drawn against our number as "Heading for ..." (hoops) |

A final score counts as a result on Home right away (when `liveOf` gives `res`); the pipeline's own grade replaces it when it posts.

**An open page keeps itself current.** Every two minutes, while the page is in front, `app.js` reads each model's `<id>_today.json` (or the files in `watch`) again. When one has changed it loads that model again and calls its `onData(data)` if it has one (hoops Today, NFL This week); Home always redraws. A page without `onData` gets a "The bets changed. Refresh" button.

**The iPhone widget** ("Tonight's Bets", Dec 23 2026; source and notes in `Basketball\ncsun\_widget`) reads `ncaab_today`, `ncaab_refs`, `ncaab_tomorrow`, `ncaab_live`, `ncaab_ingame`, `nfl_today`, `nfl_live`, `ufc_today`, `ufc_live`, `cbase_today` and `cbase_live` (`.json`) straight from this site, by the same rules as Home. Keep the field names in those files: a renamed one goes missing on the phone too. A new model shows up there only after the widget has been told about its files.

## Data files (unchanged: each model's pipeline writes exactly what it wrote before)

| File | Written by | When |
|---|---|---|
| `ncaab_today.json`, `ncaab_live.json` | PC, `Basketball\ncsun\daily.py` → `publish_site.py` | 4:40 AM on game days |
| `ncaab_refs.json` | PC, the referee tracker (`ncsun_refwatch.py` → `ncsun\ref_feed.py`) | when a referee bet appears, is called off, or is graded |
| `ncaab_ingame.json` | in-game model (`ncsun\cashout`), read by the hoops page during games | when that model is refit |
| `ncaab_flow.json` | PC, `ncsun\flow_feed.py` (called at the end of `daily.py`): the score every 30 seconds of every hoops game we bet, from the play-by-play we already keep | every morning after the card |
| `ncaab_lines.json` | PC, `ncsun\line_feed.py` (called by `lines_logger.py` after every hourly snapshot and at the end of `daily.py`): the middle of the big books for our side of every hoops bet, from about a day before tip to tip-off | hourly, 9 AM to 9 PM ET, and every morning |
| `ncaab_why.json` | PC, `ncsun\why_feed.py` (same calls): how much each group of terms added to the win chance of every bet of the new card, and its reasons, from what the model wrote down when it made the bet | after the morning card and hourly, 9 AM to 9 PM ET |
| `wcbb.json`, `wcbb_backtest.json` | PC, `ncsun\w_feed.py` (hourly, and by the women's tracker after a bet or a result): women's games with a DraftKings number, ours, the bets and record on paper; the second file is the backtest at closing numbers, made once (Dec 26, 2026) | hourly, 9 AM to 9 PM ET |
| `ncaab_half.json` | PC, `ncsun\half_feed.py` (called by `lines_logger.py` hourly, at the end of `daily.py`, and by the halftime tracker after a bet or a result): what the halftime section needs to work out its numbers in the browser, and the record on paper | hourly, 9 AM to 9 PM ET |
| `ncaab_slate.json` | PC, `ncsun\slate_feed.py` (end of `daily.py`): the win chance of every game the model scored on the last hoops day, and which became bets | every morning with games |
| `ncaab_btflow.json` | made by hand in a Claude session with the backtest: the win chance every minute of each backtest bet. It carries a checksum of `ncaab_backtest.json`; a new backtest file needs a new one, otherwise the chart stays away | with the backtest |
| `ncaab_backtest.json` | made by hand in a Claude session: the current card replayed on 2022-23 to 2025-26 | when the card's rule changes |
| `ncaab_backtest_czr.json`, `ncaab_btflow_czr.json` | the same two files at Caesars' own numbers, used while the switch `czr` in `flags.js` is 1 (since Dec 26, 2026 the bets are made at Caesars) | with the two above |
| `ufc_today/live/backtest/status/paper/dfs.json` | `ufc_model\v2\ufcmodel\publish_site.py` | 9 AM and 5 PM ET |
| `nfl_today/live/backtest/status.json` | `Basketball\nfl_model\publish_site.py` via `nfl_auto.py` | prep, each lock window, grade |
| `cfb_picks.json`, `cfb_totals.json` | `Basketball\cfb_sync.py` from the "Nothing Can Stop Us Now Bets" Google Sheet | when the sheet changes |
| `activity.json`, `hub_status.json` | `Basketball\ncsun_hub.py` | every 10 min (commits only when something happened, or hourly) |

The UFC publisher's optional `--js` flag used to copy `ufc.js` to the repo root; that file is now `sports/ufc.js` and is edited by hand, so don't use `--js`.

## Adding a model (MLB next spring, or anything else)

Write four files in the generic feed shape and the tab appears on its own (the site probes `<id>_status.json`):

- `<id>_today.json` → `{"updated": "YYYY-MM-DD HH:MM", "picks": [row…]}`
- `<id>_live.json` → `[row…]` (graded picks this season), `<id>_backtest.json` → `[row…]`
- `<id>_status.json` → `{"step": {"ok": true, "at": "…", "msg": ""}}`

A row: `{"d": "2027-04-03", "t": "19:05", "ev": "NYY at BOS", "pick": "Red Sox -130", "detail": "moneyline", "mk": "Moneyline", "tier": "A", "o": -130, "bk": "FanDuel", "p": 0.60, "m": 0.56, "e": 4.1, "why": [{"label": "…", "v": "…", "pts": 2.3}], "posted": "2027-04-03 09:10", "r": "W", "pl": 0.77, "act": "5-3", "clv": null}` (`r`/`pl`/`act` only once graded). `sports/mlb.js` already registers the tab with `NCSUN.generic({...})`; give it real dims and prose when the model is ready. The hub reads the same files with `generic_recs("mlb")`.

## The hub: notifications

`Basketball\ncsun_hub.py` runs every 10 minutes (task "NCSUN hub", registered by `ncsun_hub_register.py`). It reads the files above, keeps `ncsun_hub_state.json`, and sends Pushover pushes (keys in `ncsun_hub_secrets.json`) for: new bets, bets starting, bets graded (batched per model, with the day's record), a model whose run failed or went stale (alerted once, re-alerted after 24 h), a morning digest at 7 AM (what's open, plus anything held overnight) and an evening digest at 11 PM (how the day went). Pushes between 11 PM and 7 AM wait for the morning digest; run alerts go out immediately. `python ncsun_hub.py --dry` shows what it would do without sending, writing or pushing.

## Setup on a new PC

```
git clone https://github.com/<you>/<repo>.git C:\Users\mkbog\Desktop\Basketball\ncsun\site_repo
```
Then `python ncsun_hub_register.py` from the Basketball folder (once), and fill in `ncsun_hub_secrets.json`.

## Changes, Nov 22 2026

- **Alerts are email** (Gmail, the hoops model's credentials). New picks and line changes go out the moment the hub sees them, quiet hours or not; grades that land overnight follow the 7 AM digest in full. Every line says how far it is still a bet; hoops and UFC grades say what we got and where the line closed.
- **Subscribers**: `Basketball\ncsun_subscribers.json` (private, never in this repo), managed with `python ncsun_subs.py add|set|remove|list`. Each person picks sports and `all` (every pick + results) or `digest` (one morning email). They never get run alerts or paper picks.
- **Pick keys are stable** (sport, day, game, selection): a new line, price or book is an "updated" notice.
- **Run problems** alert once per distinct problem; standing ones are listed in the morning digest. A data file that fails to parse is a run problem.
- **`activity.json` is pick events only.** The Home activity log, raw run-problem text, dollar stakes and own slips are drawn only in the owner view: open the site once with `#owner` (`#owner-off` to hide). This changes what is drawn; the files themselves are public.
- **Get picks** page (`#get`): what the site is, how to read a pick, the closing line, and picks by email.
- **Closing line**: every graded hoops and UFC card shows got / closed; hoops Live has a "Beating the close" panel; Home tiles and the trend strip show it. Home's combined track is models only (CFB hand picks shown apart).
- **Guards**: `.git/hooks/pre-commit` (source: `Basketball\ncsun_ops\pre-commit`) refuses broken JSON, NaN and backup files; it is per-clone, so re-install it after a fresh clone with `python ncsun_ops_install.py`. `.github/workflows/watchdog.yml` opens an issue ("NCSUN laptop quiet") when `hub_status.json` is 100+ minutes old.
- **Tab files have masters in the model folders**: `nfl_model\site\sports_nfl.js` → `sports/nfl.js`, `ufc_model\v2\site\sports_ufc.js` → `sports/ufc.js`. Edit the master, or the next model run puts the old one back.

## Changes, Dec 24 2026 (every tab)

- New: `flags.js`, `flow.js`, `viz.js`, `ask.js`, `extra.js`, `live.js`, `pages.js`, `ways.js`, `road.js`, `mine.js`, `replay.js`, `preview.js`, `lines.js`, `why.js`, `story.js`, `season.js`, `tv.js`, `pulse.js`, `bowls.js`, `tap.js`, `boost.js`, `bell.js`, `came.js`, `sw.js`, `alert.html`, `ncaab_lines.json`, `ncaab_why.json`, `ncaab_slate.json`, `ncaab_flow.json`, `ncaab_btflow.json`. On the PC `python ncsun_site1224.py status | off | on`, or one part: `off dots`. Source copies and the list of small edits to the older files: `ncsun\_site1224`.
- `app.js`: every tab and link goes through one function (`NCSUN.go`), live pages show the record and the ride first on every sport, the ride has less empty space, filters start folded.
- `sports/cfb.js`: no empty "Wins" column on Win totals. College football pages have the same gap under the title as the others.

## Changes, Dec 23 2026 (Home)

- New Home in `home.js`; pages keep themselves current (`NCSUN.refresh` in `app.js`). To put the old Home back: `python ncsun_home1223.py off` in the Basketball folder (or remove the `home.js` line from `index.html`).
- `sports/nfl.js` got one word-sized change (`this.onData` in `afterCard`), in the master (`nfl_model\site\sports_nfl.js`) and here.
- A model whose today file fails to load now says so instead of looking like a day without bets.
- The small record charts (`NCSUN.spark`) draw all the way to their last point.
- Pictures (`park.js`): the park shows real things. The track is every bet on the combined record, the flag at its end the units; the wheel has one cabin per bet today (yellow to come, orange live, green won, red lost); the sky follows the time in New York, the moon is the real one. The 3D ride is the same season from the front seat: a gate for every day, a lamp for every bet, a loop after the best days, today's bets on the wheel at the end, and a clip to share. No pictures: `python ncsun_home1223.py graphics off` (or remove the `park.js` line from `index.html`).
