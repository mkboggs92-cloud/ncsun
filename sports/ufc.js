/* UFC — adapter for ufc_today.json, ufc_live.json, ufc_backtest.json, ufc_status.json, ufc_paper.json, ufc_dfs.json, ufc_shadow.json,
   ufc_public.json (written by the UFC model's 9 AM / 5 PM runs). Rebuilt 2026-12-23: one kind of pick, one number (10%), at most two (three since Dec 28) a
   card; everything that is tracked but never bet sits in one "Model lab". The rule and the model's settings are read from the data files
   ("rule" in ufc_today.json, summary.rule / summary.model in ufc_backtest.json), so the text follows the code. 2026-12-26: the distance
   bet (distance.py, "distance" in ufc_today.json) runs as a trial; it turns into a second kind of pick when its rule says staked. */
(function () {
  const U = NCSUN.u, { $, esc, fmtU, pct, pct0, sgn, am, toDec, fair, dateTxt, daysTo, whenTxt, addDays, cap, load, copyText } = U;
  const BOOK = { FD: "FanDuel", DK: "DraftKings", CZR: "Caesars", MGM: "BetMGM", DraftKings: "DraftKings", Caesars: "Caesars", BetRivers: "BetRivers", best: "Best book" };
  const MK = { ML: "Moneyline", GTD: "Goes the distance", A_DEC: "Wins by decision", B_DEC: "Wins by decision", "O2.5": "Over 2.5 rounds", "O4.5": "Over 4.5 rounds", A_SUB: "Wins by submission", B_SUB: "Wins by submission" };
  const TIER = { ML: "Moneyline", DEC_A: "Decision · KO fade", DEC_B: "Decision", A_DEC: "Decision", B_DEC: "Decision", GTD: "Goes the distance", PAPER_DIST: "Distance trial", "O4.5": "Over 4.5 rounds", A_SUB: "Submission", B_SUB: "Submission" };
  const BADGE = { ML: "ml", DEC_A: "fade", DEC_B: "dec", A_DEC: "dec", B_DEC: "dec", GTD: "gtd" };
  // The bet rule. These are only defaults: ufc_today.json carries the model's own numbers (live.bet_rule) and overwrites them.
  const RULE = { min_ev: 0.10, take_ev: 0.07, max_dec: 5, min_fights: 2, per_card: 3, cap_since: "2026-12-28", stake: 1, since: "2026-12-23" };
  // The distance bet: "distance" in ufc_today.json (rule, fit, backtest and every coming fight FanDuel has priced). null until it loads.
  let DIST = null, BOOST = null;
  const DR = () => ({ min_ev: 0.15, take_ev: 0.10, max_dec: 5, per_card: 2, hours: 24, staked: false, ...((DIST || {}).rule || {}) });
  const isDist = r => r.mk === "GTD" && (r.rv || "") >= "2026-12-26";
  const p1 = v => +(100 * v).toFixed(1) + "%";
  const barPct = () => +(100 * RULE.min_ev).toFixed(1) + "%", maxPrice = () => am(Math.round((RULE.max_dec - 1) * 100));
  const NUM = ["no", "one", "two", "three", "four", "five"], num = n => NUM[n] || String(n);
  const tierOf = r => r.tier || ((r.mk || "ML") === "ML" ? "ML" : r.mk);
  const isProp = r => (r.mk || "ML") !== "ML";
  const isWithdrawn = r => r.mth === "superseded";
  const evOf = r => r.p != null && r.dec ? r.p * r.dec - 1 : null;       // expected value at the posted price
  // "Take X or better": the longest-odds favourite price that is still worth it. Moneylines: expected value of RULE.take_ev (a pick posts at
  // RULE.min_ev, then has a little room); the distance bet its own two numbers; older props a 5-point edge. Never better than the price the
  // pick was posted at.
  function worstOf(r) { if (!r.p) return null; const w = isDist(r) ? fair(r.p / (1 + DR().take_ev)) : isProp(r) ? fair(r.p - 0.05) : fair(r.p / (1 + RULE.take_ev)); return r.o != null && w != null && toDec(w) > toDec(r.o) ? r.o : w }
  const MON = U.MON, capD = s => cap(s).replace(/'S\b/g, "'s");       // "Women's Flyweight", not "Women'S"
  const LIGHT = ["flyweight", "bantamweight", "featherweight", "women's strawweight", "women's flyweight", "women's bantamweight", "women's featherweight"];
  const pts = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
  const pctS = (v, d = 1) => { if (v == null) return "–"; const t = Math.abs(100 * v).toFixed(d); return (+t === 0 ? "" : v > 0 ? "+" : "−") + t + "%"; };
  const evShort = ev => String(ev || "UFC").replace(/^UFC Fight Night:\s*/i, "");       // "Adesanya vs. Magomedov"; numbered cards keep their number
  const money = v => v == null ? "–" : "$" + Math.round(v).toLocaleString("en-US");
  const BK3 = [["FD", "fd"], ["DK", "dk"], ["CZR", "czr"]];
  // surname for tight spots: "Saint Denis", "dos Anjos", "Rosas Jr."
  const PART = /^(dos|das|de|da|do|del|della|di|du|van|von|der|den|la|le|st\.?|saint|san|santa|el|al|bin|ben|abu)$/i, SUFX = /^(jr\.?|sr\.?|ii|iii|iv)$/i;
  const short = n => { const t = String(n || "").trim().split(/\s+/); let e = t.length, x = ""; if (e > 1 && SUFX.test(t[e - 1])) x = " " + t[--e]; let i = e - 1; while (i > 1 && PART.test(t[i - 1])) i--; return t.slice(i, e).join(" ") + x };
  const pubTxt = (u, full) => !u ? "" : full
    ? `DraftKings public on this side: <b>${u.bets}%</b> of bets · <b>${u.handle}%</b> of money${u.handle - u.bets >= 15 ? " (bigger bettors on it)" : u.bets - u.handle >= 15 ? " (mostly small bets)" : ""} <span class="note">as of ${esc(u.at)} UTC</span>`
    : `DK ${u.bets}% bets · ${u.handle}% $`;
  let sideOf = new Map();   // "date|fighter" -> that fighter's side on the card (prices at the three books)
  function booksNow(r) {
    const side = sideOf.get(r.d + "|" + r.pk); if (!side || isProp(r)) return null;
    const worst = worstOf(r), wd = toDec(worst);
    const cells = BK3.map(([k, f]) => { const o = side[f]; const ok = o != null && (wd == null || toDec(o) >= wd - 1e-9); return { k, o, ok } });
    const live = cells.filter(c => c.o != null), good = live.filter(c => c.ok).sort((a, b) => toDec(b.o) - toDec(a.o) || (b.k === r.bk) - (a.k === r.bk));
    // [2026-12-28, Mark: "if the odds are close and available, go Caesar's. If it's a decent gap, put them both on there"] Caesars when it pays at most 3.5 cents a unit less than the best price (predict.CLOSE_EV)
    const cz = good.find(c => c.k === "CZR"), best = cz && (r.p || .5) * (toDec(good[0].o) - toDec(cz.o)) <= 0.035 + 1e-9 ? cz : good[0];
    return { cells, best: best || null, top: !best || best.o === good[0].o, gone: live.length > 0 && !good.length, worst };
  }
  const names2 = r => { const t = String(r.op || "").split(" vs "); return t.length === 2 ? `${short(t[0])} v ${short(t[1])}` : "" };      // a distance bet's two fighters
  const distName = r => names2(r) ? `${names2(r)} to go the distance` : r.lab || r.pk;                                                  // the emails use the same words
  // the book's own link (links.py): opens its app with the bet on the slip; for a distance bet FanDuel's page of the fight. Only on open picks.
  // On an iPhone each book's app wants its own form of the address (worked out on the NFL page the same day: DraftKings claims its web link).
  const PHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const appLink = u => !PHONE ? u : u.replace(/^https:\/\/(?=va\.sportsbook\.fanduel\.com\/addToBetslip)/, "fanduelsportsbook://").replace(/^https:\/\/sportsbook\.caesars\.com\/\?(selectionIds=[^&]+)&dl=betslip$/, "https://sportsbook.caesars.com/us/va/bet/betslip?$1");
  const goLink = (u, label) => /^https:\/\/(sportsbook\.(draftkings|caesars)|va\.sportsbook\.fanduel)\.com\//.test(u || "") ? `<a class="go" href="${esc(appLink(u))}" rel="noopener">${esc(label)}</a>` : "";
  const linkOr = (u, txt) => goLink(u, txt).replace('class="go"', 'class="bn"') || esc(txt);
  const goBook = (r, bn) => !r.lk || r.r || Date.now() > U.etDate(r.d, "18:00") ? null : [bn && bn.best && bn.best.k, r.bk].find(x => x && r.lk[x]) || null;
  const goBtn = (r, k) => k ? goLink(r.lk[k], isDist(r) ? `Open the fight at ${BOOK[k]}` : `Open the bet at ${BOOK[k]}`) : "";
  function toRec(r, paper) {
    const t = tierOf(r), worst = worstOf(r), bn = paper || r.r ? null : booksNow(r), ev = evOf(r);
    const gone = !!(bn && bn.gone), ex = [], go = paper || gone ? null : goBook(r, bn);
    if (!r.r && ev != null) ex.push(`Value <b style="color:var(--win)">${pctS(ev, 0)}</b>`);
    if (bn && bn.best && (bn.best.k !== r.bk || bn.best.o !== r.o)) ex.push(`${bn.top ? "Best now" : "Now"} <b>${linkOr(go === bn.best.k && r.lk[go], `${BOOK[bn.best.k]} ${am(bn.best.o)}`)}</b>`);
    return { d: r.d, ev: r.ev || "UFC", pick: isDist(r) ? distName(r) : r.lab || r.pk, detail: `${isProp(r) ? esc(r.op) : "vs " + esc(r.op)}${r.div ? " · " + esc(capD(r.div)) : ""}`, mk: MK[r.mk || "ML"] || r.mk, tier: TIER[t] || t,
      o: r.o, bk: BOOK[r.bk] || r.bk, stake: r.su || 1, p: r.p, m: r.m, e: null, r: r.r || null, pl: r.r ? (r.u || 0) : null, act: r.mth ? `${r.mth}${r.rnd ? " R" + r.rnd : ""}` : null, clv: isProp(r) ? null : r.clv ?? null,   // CLV on moneylines only (prop CLV starts ~-10% from the vig)
      posted: r.posted || null, paper: !!paper, id: paper ? ["ufc", "paper", r.d, r.lab || r.pk, r.mk, r.bk].join("|") : undefined, limit: gone ? `Price moved past ${am(bn.worst)} everywhere · pick stands at ${am(r.o)}` : worst != null ? `Take ${am(worst)} or better` : null, limitGone: gone, worst, extra: ex.join(" · ") + goBtn(r, go), raw: r.lk ? { ...r, lk: go === r.bk ? r.lk[go] : null, lks: r.lk, go } : r, cl: closeOf(r) };      // raw.lk: one address for the site's own bet-slip button (tap.js), which stands under the posted price
  }
  // what we got vs the closing price (moneylines; clv = price taken x fair closing chance - 1)
  function closeOf(r) { if (isProp(r) || !r.r || r.cd == null || r.clv == null) return null;
    const d = +r.cd; if (!(d > 1)) return null; const ca = d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1));
    return { got: am(r.o), closed: am(ca), diff: "CLV " + (r.clv > 0 ? "+" : "") + (r.clv * 100).toFixed(1) + "%" } }

  // ---------------------------------------------------------------- styles for the parts only this ride has (scoped to #ufc)
  const css = document.createElement("style"); css.textContent = `
#ufc .head-row{gap:12px}
#ufc [data-picks]{margin-top:18px}
#ufc [data-ctl]{margin-top:18px} #ufc [data-ctl] .viewtog,#ufc .slipsum{display:none}
#ufc [data-after]{margin-top:4px}
#ufc .nextup{display:grid;grid-template-columns:148px minmax(0,1fr) minmax(0,1.15fr);background:var(--panel);border:2px solid var(--ink);border-radius:var(--r);box-shadow:5px 5px 0 var(--ink);margin-top:16px;position:relative}
#ufc .nu-stub{display:grid;align-content:center;justify-items:center;gap:4px;text-align:center;padding:18px 10px;background:var(--sun);color:var(--sun-ink);border-right:2px dashed var(--ink);border-radius:12px 0 0 12px}
#ufc .nu-stub small{font:800 10.5px/1.2 var(--body);letter-spacing:.14em;text-transform:uppercase}
#ufc .nu-stub b{font:400 58px/.95 var(--display)}
#ufc .nu-stub b.w{font-size:24px;line-height:1.05}
#ufc .nextup .nt{position:absolute;left:140px;width:16px;height:16px;border-radius:50%;background:var(--sky);border:2px solid var(--ink)}
#ufc .nextup .nt.t{top:-9px;clip-path:inset(50% 0 0 0)} #ufc .nextup .nt.b{bottom:-9px;clip-path:inset(0 0 50% 0)}
#ufc .nu-main,#ufc .nu-near{padding:18px;display:grid;gap:12px;align-content:start;min-width:0}
#ufc .nu-main{align-content:center}
#ufc .nu-near{border-left:2px solid var(--line)}
#ufc .nu-main h2{font-size:clamp(21px,2.5vw,28px);line-height:1.04}
#ufc .nu-main h2 em{font-style:normal;color:var(--coral-ink)}
#ufc .nu-main p,#ufc .nu-near p{margin:0}
#ufc .slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px}
#ufc .slot{border:2px dashed var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:4px;min-width:0;background:var(--panel2)}
#ufc .slot small{font:800 10px/1.1 var(--body);letter-spacing:.12em;text-transform:uppercase;color:var(--ink2)}
#ufc .slot b{font:400 15px/1.15 var(--display);text-transform:uppercase;color:var(--ink2);overflow-wrap:anywhere}
#ufc .slot.on{border:2px solid var(--ink);background:var(--panel)} #ufc .slot.on b{color:var(--ink)}
#ufc .distbox{border-top:2px dashed var(--line);padding-top:12px;display:grid;gap:8px} #ufc .distbox h3{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
#ufc .distbox h3 .badge{font-size:10.5px}
.booksnow .bk3>div{align-content:start} .hm-bet summary a.go{display:none} a.bn{color:inherit;text-underline-offset:2px} #ufc a.bn{text-decoration:none;pointer-events:none} .hm-body a.go,.bs-body a.go{display:block;width:max-content;max-width:100%;margin:2px 0 12px;padding:11px 14px;border-radius:9px;background:var(--cobalt);color:var(--cobalt-ink);font:700 14px/1 var(--body);text-decoration:none} #ufc .body .goin{display:none}
#ufc a.go{display:block;width:max-content;max-width:100%;margin-top:7px;padding:11px 14px;border-radius:9px;background:var(--cobalt);color:var(--cobalt-ink);font:700 14px/1 var(--body);letter-spacing:0;text-transform:none;text-decoration:none} #ufc a.go:active{opacity:.75} #ufc .gorow{display:flex;flex-wrap:wrap;gap:8px} #ufc .gorow a.go{margin-top:0}
#ufc .boost .legs{list-style:none;margin:0;padding:0;display:grid;gap:4px} #ufc .boost .legs li{border-bottom:1px solid var(--line);padding:3px 0;font-size:15px}
#ufc .boost .take{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap} #ufc .boost .take small{font:800 10.5px/1.2 var(--body);letter-spacing:.1em;text-transform:uppercase;color:var(--ink2)} #ufc .boost .take b{font:400 22px/1.1 var(--display)}
#ufc .near{list-style:none;margin:0;padding:0;display:grid;gap:14px}
#ufc .near li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 12px;align-items:baseline}
#ufc .near b{font-weight:800;font-size:15px;line-height:1.2} #ufc .near small{display:block;font-size:12px;color:var(--ink2)}
#ufc .near .v{font:500 15px/1 var(--mono);white-space:nowrap}
#ufc .gauge{grid-column:1/-1;position:relative;height:12px;border-radius:6px;background:var(--panel2);border:1.5px solid var(--ink);margin-top:4px}
#ufc .gauge i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--cobalt)}
#ufc .gauge.neg i{background:var(--ink2);opacity:.55}
#ufc .gauge em{position:absolute;top:-6px;bottom:-6px;width:3px;border-radius:2px;background:var(--coral);transform:translateX(-50%)}
#ufc .gkey{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--ink2)} #ufc .gkey i{width:3px;height:14px;border-radius:2px;background:var(--coral);flex:none}
#ufc .labgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:12px;grid-auto-flow:dense}
#ufc .labt{border:2px solid var(--line);border-radius:12px;background:var(--panel);min-width:0}
#ufc .labt>summary{list-style:none;cursor:pointer;display:grid;gap:5px;padding:12px 14px;min-height:104px;align-content:start}
#ufc .labt>summary::-webkit-details-marker{display:none}
#ufc .labt>summary small{font:800 10.5px/1.2 var(--body);letter-spacing:.12em;text-transform:uppercase;color:var(--cobalt);display:flex;justify-content:space-between;gap:8px}
#ufc .labt>summary small::after{content:"+";font-size:15px;line-height:.8;color:var(--ink2)} #ufc .labt[open]>summary small::after{content:"−"}
#ufc .labt>summary b{font:400 21px/1.1 var(--display);text-transform:uppercase}
#ufc .labt>summary span{font-size:12.5px;line-height:1.35;color:var(--ink2)}
#ufc .labt[open]{grid-column:1/-1;border-color:var(--ink)} #ufc .labt[open]>summary{min-height:0}
#ufc .labt>.inner{padding:2px 14px 14px;display:grid;gap:12px;min-width:0}
#ufc .labt p{margin:0}
#ufc .labt table:not(.log){min-width:min(560px,100%)} #ufc .labt .rv{display:inline-block;min-width:58px;text-align:right;font-weight:800}
#ufc .chk{display:grid;gap:0} #ufc .chk>div{display:grid;grid-template-columns:minmax(0,1.1fr) auto auto;gap:3px 14px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}
#ufc .chk>div:first-child{border-top:0} #ufc .chk b{font-weight:800} #ufc .chk .mono{font-size:14px} #ufc .chk .note{grid-column:1/-1;margin:0}
#ufc .expb{display:grid;gap:14px;margin:0} #ufc .expb>div{display:grid;grid-template-columns:minmax(150px,210px) minmax(0,1fr) 84px;gap:4px 14px;align-items:center}
#ufc .expb dt{font-weight:800;line-height:1.25} #ufc .expb dt small{display:block;font:500 12px/1.3 var(--body);color:var(--ink2)}
#ufc .expb dd{margin:0} #ufc .expb .bar{height:18px;border-radius:5px;background:var(--panel2);position:relative;overflow:hidden} #ufc .expb .bar i{position:absolute;top:0;bottom:0;border-radius:5px}
#ufc .expb dd.v{font:400 20px/1 var(--display);text-align:right}
#ufc .facts{margin:0;padding-left:20px;display:grid;gap:8px;max-width:78ch}
#ufc .rulecard{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:0;border:2px solid var(--ink);border-radius:var(--r);background:#0F1736;color:#EEF2FF;overflow:hidden}
#ufc .rulecard div{padding:16px;border-right:1px dashed #4A5478} #ufc .rulecard div:last-child{border-right:0}
#ufc .rulecard b{display:block;font:400 28px/1 var(--display);color:#FFD15C} #ufc .rulecard span{display:block;font-size:13px;line-height:1.4;margin-top:8px;opacity:.9}
#ufc details.more.fold{border:2px solid var(--ink);border-radius:var(--r);box-shadow:5px 5px 0 var(--ink)}
#ufc details.more.fold>.panel{border:0;box-shadow:none;border-radius:0 0 12px 12px;padding-top:4px}
#ufc details.more.fold>.panel>.lab-head>h2{display:none}
#ufc .side.pick .nm .badge{white-space:nowrap}
#ufc .banner b{flex:none;white-space:nowrap}
#ufc .page{display:grid;gap:26px}
#ufc .ridemap{grid-template-columns:repeat(3,minmax(0,1fr));gap:26px 18px;padding-top:12px}
#ufc .panel.prose{align-content:start}
#ufc .hood{display:block;columns:2 440px;column-gap:22px} #ufc .hood>.eq{break-inside:avoid;margin:0 5px 22px 0}
#ufc [data-live],#ufc [data-rec],#ufc-dfs-body{margin-top:18px}
/* red corner red, blue corner blue */
#ufc .pv .ma{color:var(--coral-ink)} #ufc .pv .mb{color:var(--cobalt)} #ufc .pbar i.a{background:var(--coral)} #ufc .pbar i.b{background:var(--cobalt)} #ufc .side.a.pick .nm{color:var(--coral-ink)} #ufc .side.b.pick .nm{color:var(--cobalt)}
#ufc .tape{grid-column:1/-1;min-width:0;text-align:center}
#ufc .tape>summary{list-style:none;cursor:pointer;display:inline-block;font:800 11px/1 var(--body);letter-spacing:.1em;text-transform:uppercase;color:var(--ink2);padding:8px 12px;border-radius:999px}
#ufc .tape>summary::-webkit-details-marker{display:none} #ufc .tape>summary::after{content:"+";margin-left:7px;font-size:14px;line-height:0} #ufc .tape[open]>summary::after{content:"−"}
@media (hover:hover){#ufc .tape>summary:hover{color:var(--ink);background:var(--panel2)}}
#ufc .tp{max-width:620px;margin:6px auto 8px;border:2px solid var(--line);border-radius:12px;padding:4px 14px;background:var(--panel)}
#ufc .tp>div{display:grid;grid-template-columns:minmax(0,1fr) 150px minmax(0,1fr);gap:0 12px;align-items:center;padding:8px 0;border-top:1px solid var(--line)} #ufc .tp>div:first-child{border-top:0}
#ufc .tp small{font:700 10.5px/1.25 var(--body);letter-spacing:.07em;text-transform:uppercase;color:var(--ink2);text-align:center}
#ufc .tp .l{text-align:right} #ufc .tp .r{text-align:left} #ufc .tp .l,#ufc .tp .r{font-size:14px;font-variant-numeric:tabular-nums}
#ufc .tp .l.up{color:var(--coral-ink);font-weight:800} #ufc .tp .r.up{color:var(--cobalt);font-weight:800}
#ufc .tp5{display:inline-flex;gap:3px} #ufc .tp5 i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font:800 10px/1 var(--body);font-style:normal;color:#fff;background:#5B6690} #ufc .tp5 i.W{background:#0F7A45} #ufc .tp5 i.L{background:#C8283F}
#ufc .lede{text-wrap:pretty} #ufc .slip-ev{margin-bottom:8px}
#ufc .fold .prose{padding:0;min-width:0;align-content:start} #ufc .rules td.mono{white-space:nowrap} #ufc .fold .grid2{gap:14px 34px}
#ufc .pool-ctl :is(input[type=search],select){min-height:42px;box-sizing:border-box}
#ufc .clvbars{display:flex;gap:3px;height:92px;position:relative;align-items:stretch}
#ufc .clvbars::after{content:"";position:absolute;left:0;right:0;top:50%;height:2px;background:var(--ink);opacity:.35;transform:translateY(-50%)}
#ufc .clvbars span{flex:1 1 0;max-width:44px;position:relative;min-width:0}
#ufc .clvbars i{position:absolute;left:12%;right:12%} #ufc .clvbars i.up{bottom:50%;background:var(--win);border-radius:4px 4px 0 0} #ufc .clvbars i.dn{top:50%;background:var(--loss);border-radius:0 0 4px 4px}
@media (max-width:900px){#ufc .ridemap{grid-template-columns:1fr 1fr} #ufc .nextup{grid-template-columns:120px minmax(0,1fr)} #ufc .nextup .nt{display:none} #ufc .nu-near{grid-column:1/-1;border-left:0;border-top:2px solid var(--line)} #ufc .nu-stub{border-radius:12px 0 0 0}}
@media (max-width:640px){
 #ufc .ridemap{grid-template-columns:1fr} #ufc .panel.stop{padding-top:34px}
 #ufc [data-lg] :is(th,td){padding-inline:6px} #ufc .bands{min-width:0!important} #ufc .bands :is(th,td){padding-inline:5px} #ufc .bands th{white-space:normal;font-size:10px;letter-spacing:.06em} #ufc .bands :is(th,td):is(:nth-child(3),:nth-child(6)){display:none}
 #ufc .nextup{grid-template-columns:92px minmax(0,1fr);box-shadow:3px 3px 0 var(--ink)} #ufc .nu-stub{padding:14px 6px} #ufc .nu-stub b{font-size:40px} #ufc .nu-stub b.w{font-size:19px} #ufc .nu-stub small{font-size:9.5px;letter-spacing:.1em}
 #ufc .nu-main,#ufc .nu-near{padding:14px} #ufc .slots{grid-template-columns:1fr;gap:8px} #ufc .slot{padding:8px 10px;grid-template-columns:52px minmax(0,1fr);align-items:baseline} #ufc .slot b{font-size:14px} #ufc .slot .mono{grid-column:2}
 #ufc .tp{padding:2px 8px} #ufc .tp>div{grid-template-columns:minmax(0,1fr) 92px minmax(0,1fr);gap:0 8px} #ufc .tp small{font-size:9.5px;letter-spacing:.04em} #ufc .tp .l,#ufc .tp .r{font-size:13px} #ufc .tp5{gap:2px} #ufc .tp5 i{width:17px;height:17px;font-size:9px}
 #ufc .labgrid{gap:10px} #ufc .labt>summary{min-height:0} #ufc .labt table:not(.log) :is(th,td){padding-inline:5px;font-size:12.5px} #ufc .labt table:not(.log) th{font-size:9.5px;letter-spacing:.05em;white-space:normal} #ufc .labt .tbl{background:none}
 #ufc-lab-close :is(th,td):nth-child(4){display:none}
 #ufc .labt table.log td:nth-child(5){display:block;margin-left:auto} #ufc .labt .rv{min-width:0;margin-left:6px}
 #ufc .expb>div{grid-template-columns:minmax(0,1fr) auto} #ufc .expb dd.b{grid-column:1/-1;order:3} #ufc .expb dd.v{font-size:18px}
 #ufc .rulecard{grid-template-columns:1fr 1fr} #ufc .rulecard div{padding:12px} #ufc .rulecard b{font-size:22px} #ufc .rulecard div:nth-child(2n){border-right:0} #ufc .rulecard div:nth-child(n+3){border-top:1px dashed #4A5478}
 #ufc details.more.fold{box-shadow:3px 3px 0 var(--ink)}
}`;
  document.head.appendChild(css);

  // ---------------------------------------------------------------- the next card: countdown, pick slots, who is closest to a pick
  const G0 = -0.10, G1 = 0.20;       // gauge: expected value from -10% to +20%
  const gx = v => (100 * Math.max(0, Math.min(1, (v - G0) / (G1 - G0)))).toFixed(1);
  const nameParts = ev => { const m = String(ev || "").split(":"), t = m.length > 1 ? m.slice(1).join(":").trim() : String(ev || "UFC"), s = t.split(/\s+vs\.?\s+/i);
    return { series: m.length > 1 ? m[0].trim() : "UFC", html: s.length === 2 ? `${esc(s[0])} <em>vs</em> ${esc(s[1])}` : esc(t) } };
  // best side of every fight the rule could bet, by expected value at the best of the three books (ufc_today.json fights[].a/b.best)
  function nearest(evs, picks, n = 3) {
    const out = [], full = d => picks.filter(p => p.d === d && !isProp(p.raw)).length >= RULE.per_card;       // a full card can't take another pick
    evs.filter(e => !full(e.d)).forEach(e => (e.fights || []).forEach(f => { if (f.block || f.a.pick || f.b.pick) return;
      const c = [[f.a, f.b], [f.b, f.a]].filter(([s]) => s.best).sort((x, y) => y[0].best.ev - x[0].best.ev)[0];
      if (c) out.push({ d: e.d, n: c[0].n, opp: c[1].n, bk: c[0].best.bk, o: c[0].best.o, v: c[0].best.ev }) }));
    return out.sort((a, b) => b.v - a.v).slice(0, n);
  }
  let DPAPER = [];      // the distance trial's rows of ufc_paper.json
  // the distance bet on the next card: what posted, else who is closest once FanDuel has prices, else when to look
  const vs = f => `${esc(short(f.a))} v ${esc(short(f.b))}`;
  function distNext(e, picks) {
    if (!DIST) return ""; const R = DR(), on = R.staked, D = (DIST.fights || []).filter(f => f.d === e.d);
    const posted = on ? picks.filter(p => p.d === e.d && isDist(p.raw)).map(p => p.raw) : DPAPER.filter(r => r.d === e.d && !r.r);
    const head = `<h3>Goes the distance ${on ? "" : `<span class="badge">Trial, not bet</span>`}</h3>`, name = r => { const t = String(r.op || "").split(" vs "); return t.length === 2 ? `${esc(short(t[0]))} v ${esc(short(t[1]))}` : esc(r.op) };
    if (posted.length) return `<div class="distbox">${head}<div class="slots">${posted.map(r => `<div class="slot on"><small>${on ? "Pick" : "Trial"} · yes</small><b>${name(r)}</b><span class="mono">${am(r.o)} ${esc(BOOK[r.bk] || r.bk)}</span></div>`).join("")}</div></div>`;
    const c = D.filter(f => f.o <= Math.round(100 * (R.max_dec - 1))).slice(0, 2);
    return `<div class="distbox">${head}<p class="note">${c.length ? `Closest: ${c.map(f => `<b>${vs(f)}</b> ${am(f.o)}, value ${pctS(f.ev, 0)}`).join("; ")}. ` : ""}${daysTo(e.d) <= 0 && D.length ? "Nothing reached" : "Posts the day before the card, at"} +${p1(R.min_ev)}${daysTo(e.d) <= 0 && D.length ? " today." : " or more."}</p></div>`;
  }
  // where a sportsbook's profit boost is worth most on this card (ufc_today.json "boost", boost.py): shows from the evening before, never a pick.
  // One number, the price with the boost on, as on the NFL page.
  const legTxt = l => l.mk === "GTD" ? (t => t.length === 2 ? `<b>${esc(short(t[0]))} v ${esc(short(t[1]))}</b> to go the distance` : `<b>${esc(l.n)}</b>`)(String(l.n || "").split(" vs ")) : `<b>${esc(l.n)}</b> to win`;
  // the moneyline legs go on FanDuel's slip with one tap; a "goes the distance" leg has no such link, so its button opens the page of the fight
  const two = n => { const t = String(n || "").split(" vs "); return t.length === 2 ? `${short(t[0])} v ${short(t[1])}` : String(n || "") };
  function boostGo(c) {
    const ml = c.legs.filter(l => l.mk === "ML"), gd = c.legs.filter(l => l.mk === "GTD" && l.lk), on = c.lk && ml.length;
    const B = (on ? goLink(c.lk, ml.length === c.legs.length ? "Load the parlay at FanDuel" : `Load ${ml.map(l => short(l.n)).join(" and ")} at FanDuel`) : "") + gd.map(l => goLink(l.lk, `Open ${two(l.n)}`)).join("");
    return B ? `<div class="gorow">${B}</div>${gd.length ? `<p class="note">On the page of the fight, take “goes the distance”, yes.</p>` : ""}` : "";
  }
  function boostNext(e) {
    const c = BOOST && BOOST.card; if (!c || c.d !== e.d || Date.now() > U.etDate(e.d, "18:00")) return "";
    const R = BOOST.rec || [0, 0, 0], o = c.one;
    return `<div class="distbox boost"><h3>Got a profit boost? <span class="badge">Not a pick</span></h3>
      <p class="note">One parlay, three different fights:</p>
      <ul class="legs">${c.legs.map(l => `<li>${legTxt(l)}</li>`).join("")}</ul>
      <div class="take"><small>With the boost on</small><b>${am(c.need)} or better</b></div>
      ${boostGo(c)}
      <p class="note">Any book, any size of boost. Hits about 1 time in ${Math.round(1 / c.p)}. No boost, skip it.${o ? ` A token for one bet (boost, bonus bet, no sweat) belongs on ${legTxt(o)}.` : ""}</p>
      ${R[0] ? `<p class="note">So far ${R[1]} of ${R[0]} hit, ${R[2] >= 0 ? "+" : "−"}${Math.abs(R[2]).toFixed(1)}u with a ${Math.round(100 * BOOST.pct)}% boost at FanDuel. Not part of the record.</p>` : ""}</div>`;
  }
  function nextCard(evs, picks) {
    const e = evs[0]; if (!e) return "";
    const n = daysTo(e.d), t = nameParts(e.ev), mine = picks.filter(p => p.d === e.d && !isProp(p.raw)).sort((a, b) => (a.raw.posted || "") < (b.raw.posted || "") ? -1 : 1), near = nearest(evs, picks), nf = (e.fights || []).length;
    const slots = Array.from({ length: Math.max(RULE.per_card, mine.length) }, (_, i) => mine[i]);
    return `<div class="nextup"><span class="nt t"></span><span class="nt b"></span>
      <div class="nu-stub">${n <= 0 ? `<small>Fight day</small><b class="w">Today</b>` : n === 1 ? `<small>Next card</small><b class="w">Tomor&shy;row</b>` : `<small>Next card in</small><b>${n}</b><small>days</small>`}</div>
      <div class="nu-main"><div><div class="kicker" style="margin-bottom:8px">${esc(t.series)}</div><h2>${t.html}</h2></div>
        <p class="note">${esc(dateTxt(e.d))} · ${nf} fight${nf === 1 ? "" : "s"} with a line so far</p>
        <div class="slots">${slots.map((p, i) => p ? `<div class="slot on"><small>Pick ${i + 1}</small><b>${esc(p.pick)}</b><span class="mono">${am(p.o)} ${esc(p.bk)}</span></div>` : `<div class="slot"><small>Pick ${i + 1}</small><b>Open</b></div>`).join("")}</div>${distNext(e, picks)}</div>
      <div class="nu-near"><h3>Closest to a pick</h3>
        ${near.length ? `<ul class="near">${near.map(x => `<li><span><b>${esc(x.n)}</b><small>vs ${esc(x.opp)} · ${am(x.o)} ${esc(BOOK[x.bk] || x.bk)} · ${esc(dateTxt(x.d).replace(/^\w+, /, ""))}</small></span><span class="v ${x.v > 0 ? "pos" : ""}">${pctS(x.v)}</span>
          <span class="gauge${x.v < 0 ? " neg" : ""}" role="img" aria-label="Expected value ${pctS(x.v)}; a pick needs +${barPct()}"><i style="width:${gx(x.v)}%"></i><em style="left:${gx(RULE.min_ev)}%"></em></span></li>`).join("")}</ul>
        <p class="gkey"><i></i>Expected value at today's best price. A pick posts at +${barPct()}.</p>` : `<p class="note">${mine.length >= RULE.per_card ? "The spots on this card are taken." : "No fight with prices the rule can use yet. Books usually post most of a card two to three weeks out."}</p>`}${boostNext(e)}</div></div>`;
  }

  // ---------------------------------------------------------------- fight rows (full card)
  const BLOCK = { debut: "Debut · no pick", few: "Under two UFC fights · no pick", books: "One book so far · no pick", name: "Name not matched · no pick", data: "A rating is missing · no pick" };
  // tale of the tape (ufc_today.json fights[].tape, written by tape.py): closed until tapped, the better number in that corner's color
  const ftin = v => v ? `${Math.floor(v / 12)}'${v % 12}"` : "–", ago = d => d == null ? "–" : d < 60 ? `${d} days` : d < 730 ? `${Math.round(d / 30.44)} months` : `${(d / 365.25).toFixed(1)} years`;
  const pips = l => (l || []).map(([r, how, opp, d]) => `<i class="${esc(r)}" title="${esc(`${{ W: "Beat", L: "Lost to", D: "Drew with" }[r] || "No contest with"} ${opp}${how ? " by " + ({ KO: "knockout", Sub: "submission", Dec: "decision" }[how] || how) : ""}, ${dateTxt(d).replace(/^\w+, /, "")} ${d.slice(0, 4)}`)}">${r === "NC" ? "–" : esc(r)}</i>`).join("");
  function tape(f) {
    const T = f.tape; if (!T || !T.a || !T.b) return ""; const A = T.a, B = T.b, n1 = v => v == null ? "–" : v.toFixed(1);
    const row = (k, a, b, better = 0) => a === "–" && b === "–" ? "" : `<div><span class="l${better > 0 ? " up" : ""}">${a}</span><small>${k}</small><span class="r${better < 0 ? " up" : ""}">${b}</span></div>`;
    const cmp = (x, y, sign = 1) => x == null || y == null ? 0 : sign * Math.sign(x - y), wins = x => x.fin ? `${x.fin[0]} KO · ${x.fin[1]} sub · ${x.fin[2]} dec` : "–", l5 = x => x.l5 && x.l5.length ? `<span class="tp5">${pips(x.l5)}</span>` : "UFC debut";
    return `<details class="tape"><summary>Tale of the tape</summary><div class="tp">${row("UFC record", A.rec || "–", B.rec || "–")}${row("Last five", l5(A), l5(B))}${row("Wins by", wins(A), wins(B))}${row("Age", A.age ?? "–", B.age ?? "–", cmp(A.age, B.age, -1))}${row("Height", ftin(A.ht), ftin(B.ht))}${row("Reach", A.rch ? A.rch + '"' : "–", B.rch ? B.rch + '"' : "–", cmp(A.rch, B.rch))}${row("Stance", esc(A.st || "–"), esc(B.st || "–"))}${row("Strikes landed / min", n1(A.sl), n1(B.sl), cmp(A.sl, B.sl))}${row("Strikes taken / min", n1(A.sa), n1(B.sa), cmp(A.sa, B.sa, -1))}${row("Takedowns / 15 min", n1(A.td), n1(B.td), cmp(A.td, B.td))}${row("Time off", ago(A.off), ago(B.off))}</div></details>`;
  }

  function fightRow(f, picks) {
    const pa = f.a.p ?? 0.5, pb = 1 - pa, mk = f.a.mkt, bets = f.bets || [], hasPick = !!(f.a.pick || f.b.pick || bets.length);
    const propPicks = bets.length ? `<small>${bets.map(b => `<span class="badge">Pick · ${esc(TIER[b.tier] || MK[b.mk] || b.mk)} ${am(b.o)}</span>`).join(" ")}</small>` : "";
    const px = s => BK3.filter(([, k]) => s[k] != null).map(([b, k]) => `${b} <b>${am(s[k])}</b>`).join(" · ") || "no line";
    const side = (s, cls) => `<div class="side ${cls}${s.pick ? " pick" : ""}"><span class="nm">${esc(s.n)}${s.pick ? ` <span class="badge">Pick ${am(s.pick.o)}</span>` : ""}</span>
      <span class="px">${px(s)}</span><span class="px">fair ${am(fair(s.p))}</span>${s.pub ? `<span class="px pub" title="DraftKings public: share of bets / share of money">${pubTxt(s.pub)}</span>` : ""}${s.ufc != null ? `<span class="px">${s.ufc} UFC fight${s.ufc === 1 ? "" : "s"}</span>` : ""}</div>`;
    const tags = [f.tf ? "Title fight" : f.rd >= 5 ? "5 rounds" : "3 rounds", capD(f.div), BLOCK[f.block] || (f.debut ? BLOCK.debut : "")].filter(Boolean).join(" · ");
    const meth = f.pgtd != null ? `<span class="meth"><span>Distance <b>${pct0(f.pgtd)}</b></span>${f.pdec_a != null ? `<span>${esc(short(f.a.n))} dec <b>${pct0(f.pdec_a)}</b></span>` : ""}${f.pdec_b != null ? `<span>${esc(short(f.b.n))} dec <b>${pct0(f.pdec_b)}</b></span>` : ""}</span>`
      : f.ko != null ? `<span class="meth"><span>KO <b>${pct0(f.ko)}</b></span><span>Sub <b>${pct0(f.sub)}</b></span><span>Dec <b>${pct0(f.dec)}</b></span></span>` : "";
    const lean = (f.why_a && f.why_a.length) || (f.why_b && f.why_b.length) ? `<div class="lean">
      <div><i class="dot" style="background:var(--coral)"></i><b>${esc(short(f.a.n))}</b><span>${(f.why_a || []).map(x => esc(x.label)).join(" · ") || "–"}</span></div>
      <div><i class="dot" style="background:var(--cobalt)"></i><b>${esc(short(f.b.n))}</b><span>${(f.why_b || []).map(x => esc(x.label)).join(" · ") || "–"}</span></div></div>` : "";
    return `<div class="fight${hasPick ? " has-pick" : ""}">${side(f.a, "a")}<div class="mid"><span class="pv"><span class="ma">${pct0(pa)}</span><span class="mb">${pct0(pb)}</span></span>
      <span class="pbar" role="img" aria-label="${esc(f.a.n)} ${pct0(pa)}, ${esc(f.b.n)} ${pct0(pb)}${mk != null ? `; market ${pct0(mk)}` : ""}"><i class="a" style="width:calc(${(pa * 100).toFixed(1)}% - 1px)"></i><i class="b" style="flex:1"></i>${mk != null ? `<span class="mk" style="left:${(mk * 100).toFixed(1)}%" title="Market ${pct0(mk)}"></span>` : ""}</span>
      <small>${esc(tags)}</small>${propPicks}${meth}${f.watch ? `<small><span class="badge watch">Prop watch</span></small><span class="meth">${esc(f.watch)}</span>` : ""}</div>${side(f.b, "b")}${lean}${tape(f)}</div>`;
  }

  // ---------------------------------------------------------------- DFS (DraftKings classic)
  const fkey = x => [x.name, x.opp].sort().join("|");
  const finOf = x => (x.p_ko || 0) + (x.p_sub || 0);
  const SORTS = { proj: ["Projection", x => x.proj], value: ["Value (pts per $1k)", x => x.value ?? -1], salary: ["Salary", x => x.salary ?? -1], p90: ["Ceiling (90th pct)", x => x.p90], p_win: ["Win chance", x => x.p_win], fin: ["Finish chance", finOf], fight: ["Fight order", null] };
  const SAL = [["all", "Any salary", () => true], ["9", "$9,000+", s => s >= 9000], ["8", "$8,000-8,900", s => s >= 8000 && s < 9000], ["7", "$7,000-7,900", s => s >= 7000 && s < 8000], ["6", "Under $7,000", s => s < 7000]];
  function dfsView(el, data) {
    const slates = ((data && data.slates) || []).filter(s => s && s.pool && s.pool.length);
    if (!slates.length) { el.innerHTML = `<div class="banner"><b>Soon</b><span>No DraftKings slate is loaded yet. Projections show up here about a week before each card, lineups once DraftKings posts salaries.</span></div>`; return }
    let si = slates.findIndex(s => daysTo(s.date) >= 0); if (si < 0) si = slates.length - 1;
    let sortK = "proj", dir = -1, q = "", onlyIn = false, sal = "all"; const open = new Set();
    function lineupCard(s, lu, byId, maxR, shared) {
      const L = (lu.ids || []).map(id => byId.get(id)).filter(Boolean), capv = s.cap || 50000, left = capv - lu.salary;
      const lo = lu.p10 ?? lu.proj, hi = lu.p90 ?? lu.proj, P = v => Math.max(0, Math.min(100, v / maxR * 100)).toFixed(1);
      return `<article class="panel lu" aria-label="${esc(lu.label)}">
        <div class="lu-head"><span class="lu-rank">${lu.rank}</span><div class="lu-title"><h2>${esc(lu.label || "Lineup " + lu.rank)}</h2><span>${L.length} fighters · one per fight</span></div>
          <div class="lu-proj"><b>${lu.proj.toFixed(1)}</b><small>projected pts</small></div></div>
        <div class="lu-meta"><div><small class="subh">Salary used</small><b>${money(lu.salary)}</b><div class="meter" role="img" aria-label="${money(lu.salary)} of ${money(capv)}"><i style="width:${Math.min(100, lu.salary / capv * 100).toFixed(1)}%"></i></div><span>${money(left)} left of ${money(capv)}</span></div>
          <div><small class="subh">Likely range</small><b>${lo.toFixed(0)} to ${hi.toFixed(0)}</b><div class="rng" role="img" aria-label="10th to 90th percentile ${lo.toFixed(0)} to ${hi.toFixed(0)}, projection ${lu.proj.toFixed(0)}"><i style="left:${P(lo)}%;width:${(P(hi) - P(lo)).toFixed(1)}%"></i><em style="left:${P(lu.proj)}%"></em></div><span>8 in 10 simulated nights</span></div></div>
        <div class="lu-list">${L.map(x => `<div class="lu-row"><span class="sal">${money(x.salary)}</span><span class="who"><b>${esc(x.name)}${shared.has(x.id) ? '<span class="both">both</span>' : ""}</b><span>vs ${esc(x.opp)} · ${am(x.ml)} · ${pct0(x.p_win)} to win</span></span><span class="pp"><b>${x.proj.toFixed(1)}</b><span>${x.p10.toFixed(0)}-${x.p90.toFixed(0)}</span></span></div>`).join("")}</div>
        <div class="lu-foot">${lu.note ? `<p class="note">${esc(lu.note)}</p>` : '<span style="flex:1"></span>'}<button class="ghost" data-copy="${lu.rank}">Copy names</button>${lu.ids.every(id => (byId.get(id) || {}).dk_id) ? `<button class="ghost" data-csv="${lu.rank}">DK upload CSV</button>` : ""}</div></article>`;
    }
    function poolRows(s) {
      const live = s.salaries === "live", order = new Map(); s.pool.forEach((x, i) => { const k = fkey(x); if (!order.has(k)) order.set(k, order.size) });
      const qq = q.trim().toLowerCase(), sf = (SAL.find(x => x[0] === sal) || SAL[0])[2];
      let rows = s.pool.filter(x => (!qq || x.name.toLowerCase().includes(qq) || String(x.opp).toLowerCase().includes(qq)) && (!onlyIn || (x.in || []).length) && (!live || sal === "all" || (x.salary != null && sf(x.salary))));
      if (sortK === "fight") rows = rows.slice().sort((a, b) => order.get(fkey(a)) - order.get(fkey(b)) || b.proj - a.proj);
      else { const f = SORTS[sortK][1]; rows = rows.slice().sort((a, b) => dir * (f(a) - f(b)) || b.proj - a.proj) }
      const topV = live ? new Set(s.pool.slice().sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 5).map(x => x.id)) : new Set();
      const th = (k, lbl, cls = "") => `<th class="${cls}" data-k="${k}" ${sortK === k ? `aria-sort="${dir < 0 ? "descending" : "ascending"}"` : ""} scope="col"><button class="sortb" type="button">${lbl}</button></th>`;
      if (!rows.length) return '<p class="note">No fighters match.</p>';
      return `<table class="pool"><thead><tr><th class="l" scope="col">Fighter</th>${live ? th("salary", "Salary") : ""}${th("proj", "Proj")}${th("p90", "Range", "c-rng")}${live ? th("value", "Value") : ""}${th("p_win", "Win")}${th("fin", "Finish", "c-fin")}<th class="c-ml" scope="col">ML</th></tr></thead><tbody>
        ${rows.map(x => { const o = open.has(x.id), inn = x.in || []; return `<tr class="fx${inn.length ? " in1" : ""}" data-id="${esc(x.id)}" tabindex="0" aria-expanded="${o}">
          <td class="nm"><b>${esc(x.name)}${inn.map(n => `<span class="lt" title="In lineup ${n}">L${n}</span>`).join("")}</b><span>vs ${esc(x.opp)}${x.rounds >= 5 ? " · 5 rds" : ""}</span></td>
          ${live ? `<td class="mono">${x.salary != null ? `<span class="sl">${money(x.salary)}</span><span class="ss">${(x.salary / 1000).toFixed(1)}k</span>` : "TBD"}</td>` : ""}<td class="mono"><b>${x.proj.toFixed(1)}</b></td>
          <td class="c-rng mono">${x.p10.toFixed(0)}-${x.p90.toFixed(0)}</td>${live ? `<td class="mono${topV.has(x.id) ? " hi" : ""}">${x.value != null ? x.value.toFixed(2) : "–"}</td>` : ""}
          <td>${pct0(x.p_win)}</td><td class="c-fin">${pct0(finOf(x))}</td><td class="c-ml mono">${am(x.ml)}</td></tr>
          ${o ? `<tr class="det"><td colspan="${live ? 8 : 6}">${detail(x)}</td></tr>` : ""}` }).join("")}</tbody></table>`;
    }
    function detail(x) {
      const seg = (v, c) => `<i style="width:${(v * 100).toFixed(1)}%;background:${c}"></i>`, lose = Math.max(0, 1 - x.p_win);
      const f = (lbl, v, sub) => `<div><small>${lbl}</small><b>${v}</b>${sub ? `<span class="note" style="margin:0">${sub}</span>` : ""}</div>`;
      return `<div class="det-g">
        <div style="grid-column:1/-1"><small>How the win comes</small><div class="mbar" role="img" aria-label="KO ${pct0(x.p_ko)}, submission ${pct0(x.p_sub)}, decision ${pct0(x.p_dec)}, loses ${pct0(lose)}">${seg(x.p_ko, "var(--coral)")}${seg(x.p_sub, "var(--sun)")}${seg(x.p_dec, "var(--cobalt)")}${seg(lose, "var(--line)")}</div>
          <span class="note" style="margin:0"><b style="color:var(--coral-ink);font:inherit">KO ${pct0(x.p_ko)}</b> · Sub ${pct0(x.p_sub)} · <b style="color:var(--cobalt);font:inherit">Dec ${pct0(x.p_dec)}</b> · loses ${pct0(lose)} · wins in round 1 ${pct0(x.p_r1)}</span></div>
        ${f("In a win", x.pts_win != null ? x.pts_win.toFixed(1) + " pts" : "–")}${f("In a loss", x.pts_loss != null ? x.pts_loss.toFixed(1) + " pts" : "–")}
        ${f("Minutes", x.mins != null ? x.mins.toFixed(1) : "–", `of ${(x.rounds || 3) * 5} scheduled`)}${f("Sig. strikes", x.sig != null ? x.sig.toFixed(1) : "–")}
        ${f("Takedowns", x.td != null ? x.td.toFixed(1) : "–")}${f("Control", x.ctrl != null ? x.ctrl.toFixed(1) + " min" : "–")}${f("Knockdowns", x.kd != null ? x.kd.toFixed(2) : "–")}
        ${f("Moneyline", am(x.ml), esc(x.fight || ""))}</div>
        ${x.pts_win != null && x.pts_loss != null ? `<p class="note">Projection: ${pct0(x.p_win)} × ${x.pts_win.toFixed(1)} + ${pct0(lose)} × ${x.pts_loss.toFixed(1)} ≈ <b>${(x.p_win * x.pts_win + lose * x.pts_loss).toFixed(1)}</b>. Volumes are expected totals across the whole simulated fight.</p>` : ""}`;
    }
    const stamp = t => { const m = /^(\d{4}-\d\d-\d\d) (\d\d):(\d\d)/.exec(t || ""); return m ? `${dateTxt(m[1])}, ${(+m[2] % 12) || 12}:${m[3]} ${+m[2] < 12 ? "AM" : "PM"} ET` : t || "–" };
    function explain(s) {
      const rules = data.rules && data.rules.length ? data.rules : null;
      return `<details class="more fold"><summary>Scoring and projections<span>how points are won and where the numbers come from</span></summary><div class="panel"><div class="grid2">
        <div class="prose"><h3>How it's scored</h3><p>Six fighters under a ${money(s.cap || 50000)} cap. Points come from work in the cage plus a win bonus, biggest for an early finish. A loser still scores volume.</p>
          ${rules ? `<div class="tbl"><table class="rules"><thead><tr><th class="l">Action</th><th>Points</th></tr></thead><tbody>${rules.map(r => `<tr><td class="l">${esc(r[0])}</td><td class="mono">${esc(r[1])}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>
        <div class="prose"><h3>How it's projected</h3>${(data.how || []).map(p => `<p>${esc(p)}</p>`).join("")}</div></div></div></details>`;
    }
    function draw() {
      const s = slates[si], live = s.salaries === "live", byId = new Map(s.pool.map(x => [x.id, x])), lus = live ? (s.lineups || []) : [];
      const maxR = Math.max(1, ...lus.map(l => l.p90 ?? l.proj)) * 1.04;
      const cnt = new Map(); lus.forEach(l => (l.ids || []).forEach(id => cnt.set(id, (cnt.get(id) || 0) + 1))); const shared = new Set([...cnt].filter(([, n]) => n > 1).map(([id]) => id));
      const nf = new Set(s.pool.map(fkey)).size;
      el.innerHTML = `${slates.length > 1 ? `<div class="slates" role="group" aria-label="Slate">${slates.map((x, i) => `<button class="chip" data-slate="${i}" aria-pressed="${i === si}"><b>${esc(x.event)}</b><small>${esc(dateTxt(x.date))} · ${x.salaries === "live" ? "salaries live" : "salaries pending"}</small></button>`).join("")}</div>` : ""}
        <div class="sec-h"><h2>${esc(s.event)}</h2><span class="note">${esc(dateTxt(s.date))}${whenTxt(s.date) ? " · " + whenTxt(s.date) : ""} · ${nf} fight${nf === 1 ? "" : "s"} · ${s.pool.length} fighters</span></div>
        ${live && lus.length ? `<div class="lus">${lus.map(l => lineupCard(s, l, byId, maxR, shared)).join("")}</div>`
          : live ? `<div class="banner"><b>Building</b><span>Salaries are posted. Lineups appear here after the next model run.</span></div>`
          : `<div class="banner"><b>Pending</b><span>DraftKings hasn't posted salaries for this card yet. The two lineups appear here when it does. Projections are below.</span></div>`}
        <div class="panel poolp"><div class="lab-head"><h2>Player pool</h2><span class="note">Tap a fighter for the method split and stat line</span></div>
          <div class="pool-ctl"><label class="f">Fighter<input type="search" id="dfs-q" placeholder="Search a fighter" value="${esc(q)}"></label>
            <label class="f">Sort by<select id="dfs-sort">${Object.entries(SORTS).filter(([k]) => live || (k !== "value" && k !== "salary")).map(([k, v]) => `<option value="${k}" ${k === sortK ? "selected" : ""}>${v[0]}</option>`).join("")}</select></label>
            ${live ? `<label class="f">Salary<select id="dfs-sal">${SAL.map(x => `<option value="${x[0]}" ${x[0] === sal ? "selected" : ""}>${x[1]}</option>`).join("")}</select></label>` : ""}
            ${lus.length ? `<button class="ghost toggle" id="dfs-in" aria-pressed="${onlyIn}">In a lineup</button>` : ""}</div>
          <div class="tbl" id="dfs-pool">${poolRows(s)}</div>
          <p class="note">${live ? "Value is projected points per $1,000 of salary; the five best are green. " : ""}Range is the 10th to 90th percentile. Finish is the chance to win by KO or submission. ML is the DraftKings moneyline where posted.</p></div>
        ${explain(s)}<p class="note">Projections updated ${esc(stamp(data.updated))}. For entertainment; DFS contests put real money at risk.</p>`;
      const pool = $("#dfs-pool", el), redraw = () => pool.innerHTML = poolRows(s);
      $("#dfs-q", el).addEventListener("input", e => { q = e.target.value; redraw() });
      $("#dfs-sort", el).addEventListener("change", e => { sortK = e.target.value; dir = -1; redraw() });
      const ss = $("#dfs-sal", el); if (ss) ss.addEventListener("change", e => { sal = e.target.value; redraw() });
      const ib = $("#dfs-in", el); if (ib) ib.onclick = () => { onlyIn = !onlyIn; ib.setAttribute("aria-pressed", onlyIn); redraw() };
      el.querySelectorAll("[data-slate]").forEach(b => b.onclick = () => { si = +b.dataset.slate; open.clear(); if (slates[si].salaries !== "live" && (sortK === "value" || sortK === "salary")) sortK = "proj"; draw() });
      el.querySelectorAll("[data-csv]").forEach(b => b.onclick = () => { const lu = lus.find(l => String(l.rank) === b.dataset.csv); if (!lu) return;
        const csv = "F,F,F,F,F,F\n" + lu.ids.map(id => byId.get(id).dk_id).join(",") + "\n";
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `dk_lineup_${s.date}_${lu.rank}.csv`; document.body.appendChild(a); a.click(); a.remove(); });
      el.querySelectorAll("[data-copy]").forEach(b => b.onclick = () => { const lu = lus.find(l => String(l.rank) === b.dataset.copy); if (!lu) return;
        copyText(`${s.event} · DraftKings classic · ${lu.label}\n` + lu.ids.map(id => byId.get(id)).filter(Boolean).map(x => `${x.name} (${money(x.salary)})`).join("\n") + `\nSalary ${money(lu.salary)} · projected ${lu.proj.toFixed(1)}`, b, "Copy names") });
      const sel = $("#dfs-sort", el);
      pool.addEventListener("click", e => {
        const h = e.target.closest("th[data-k]"); if (h) { const k = h.dataset.k; if (sortK === k) dir = -dir; else { sortK = k; dir = -1 } sel.value = k; redraw(); return }
        const tr = e.target.closest("tr.fx"); if (tr) { const id = tr.dataset.id; open.has(id) ? open.delete(id) : open.add(id); redraw(); const n = pool.querySelector(`tr.fx[data-id="${CSS.escape(id)}"]`); if (n) n.focus({ preventScroll: true }) }
      });
      pool.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr.fx")) { e.preventDefault(); e.target.click() } });
    }
    draw();
  }


  // ---------------------------------------------------------------- live record
  const clvTxt = c => { if (c == null) return "–"; const t = Math.abs(c * 100).toFixed(1); return (t === "0.0" ? "" : c > 0 ? "+" : "−") + t + "%" };
  // mean, n and standard error
  const mse = a => { const x = a.filter(v => v != null && isFinite(v)); if (!x.length) return null; const m = x.reduce((p, q) => p + q, 0) / x.length;
    const sd = x.length > 1 ? Math.sqrt(x.reduce((p, q) => p + (q - m) * (q - m), 0) / (x.length - 1)) : null; return { n: x.length, m, se: sd == null ? null : sd / Math.sqrt(x.length) } };
  const isV2 = r => String(r.mk || "").startsWith("V2_");
  const isGraded = r => r.r === "W" || r.r === "L";
  const bydate = (a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0;
  // status pill in the engine's .tag style: g = fine, a = review, r = stop, n = collecting
  const pill = (s, txt) => `<span class="tag${s === "g" ? " w" : s === "r" ? " l" : s === "n" ? " small" : ""}"${s === "a" ? ' style="color:var(--coral-ink)"' : ""}>${esc(txt)}</span>`;
  const WRAP = 'style="white-space:normal;min-width:104px"';
  const head2 = (h, note) => `<div class="lab-head"><h2>${h}</h2>${note ? `<span class="note">${note}</span>` : ""}</div>`;
  const resTag = r => r.r ? `<span class="tag ${r.r === "W" ? "w" : r.r === "L" ? "l" : "small"}">${esc(r.r)}</span>` : '<span class="tag small">Open</span>';

  // Closing-line value: the headline for the live record. Units cannot tell a 3% edge from zero for years; the closing line can in a few dozen picks.
  function clvPanel(rows) {
    const ml = rows.filter(r => !isProp(r) && isGraded(r)), C = mse(ml.map(r => r.clv)), B = mse(ml.map(r => r.cb)), P = mse(ml.map(r => r.cs));
    const tile = (lbl, s) => `<div><small>${lbl}</small><b class="${!s ? "" : s.m >= 0 ? "pos" : "neg"}">${s ? clvTxt(s.m) : "–"}</b><span>${s ? `${s.se != null ? `± ${(100 * s.se).toFixed(1)}% · ` : ""}${s.n} picks` : "no closes yet"}</span></div>`;
    const z = C && C.se ? C.m / C.se : 0, n = C ? C.n : 0;
    const verdict = !C ? "Closing prices appear after each card is graded." : n < 20 ? `Too early to call: ${n} pick${n === 1 ? "" : "s"} with a closing price so far.`
      : z > 2 ? "Beating the close by more than two standard errors: the edge is showing where it should." : z < -2 ? "Behind the close by more than two standard errors: the market knows something the model doesn't."
      : C.m >= 0 ? "Ahead of the close, but still within two standard errors of zero." : "Behind the close, but still within two standard errors of zero.";
    const g = ml.filter(r => r.clv != null).slice().sort(bydate).slice(-40), mx = Math.max(0.05, ...g.map(r => Math.abs(r.clv)));
    const bars = g.map(r => `<span title="${esc(r.lab || r.pk)}, ${esc(dateTxt(r.d))}: ${clvTxt(r.clv)}"><i class="${r.clv >= 0 ? "up" : "dn"}" style="height:${Math.max(3, Math.abs(r.clv) / mx * 50).toFixed(1)}%"></i></span>`).join("");
    return `<div class="panel clvp" id="ufc-clvp" style="display:grid;gap:14px">${head2("Beating the <em>close</em>", "did the price we took beat where the market settled?")}
      <div class="kpis">${tile("Market average", C)}${tile("Same book", B)}${tile("Pinnacle", P)}</div>
      ${bars ? `<div><div class="clvbars" role="img" aria-label="Closing-line value of the last ${g.length} moneyline picks, oldest to newest">${bars}</div><p class="note">One bar per moneyline, oldest to newest. Up means we got the better price.</p></div>` : ""}
      <p style="margin:0"><b>${esc(verdict)}</b></p>
      <details class="notes" style="margin:0"><summary>How to read this</summary><div><p>The closing price is the best estimate a fight ever gets, so a pick that keeps beating it has an edge, whatever the scoreboard says that week.</p><p>Units take years to settle that question: with a real 3% edge, about four seasons in ten still lose money. The closing line needs a few dozen picks. Below zero after 20 picks means a review, after 40 it means stop.</p></div></details></div>`;
  }

  // ---------------------------------------------------------------- Model lab: tracked and graded, never bet
  const labTile = (id, name, big, sub, inner, cls) => `<details class="labt" id="ufc-lab-${id}"><summary><small>${esc(name)}</small><b class="${cls || ""}">${big}</b><span>${sub}</span></summary><div class="inner">${inner}</div></details>`;
  const lead = t => `<p class="prose" style="font-size:14px;color:var(--ink2)">${t}</p>`;
  const small = (rows, res) => `<div class="tbl"><table class="log"><thead><tr><th class="l">Date</th><th class="l">Pick</th><th class="l">Fight</th><th>Price</th><th>${res}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const smRow = (r, pick, fight, val, cls) => `<tr><td class="mono">${esc(dateTxt(r.d).replace(/^\w+, /, ""))}</td><td class="l"><b>${esc(pick)}</b></td><td class="l">${fight}</td><td class="mono">${am(r.o)}</td><td>${resTag(r)} <b class="rv ${cls}">${val}</b></td></tr>`;

  // Safety checks on the posted moneylines (set Oct 26, before the results): green = fine or too early, amber = look for a cause, red = stop betting.
  const TRIP_FROM = "2026-10-19";
  function safety(rows) {
    const g = rows.filter(r => r.rv && r.rv >= TRIP_FROM && isGraded(r) && !isProp(r)).sort(bydate), c = mse(g.map(r => r.clv)), n = c ? c.n : 0, m = c ? c.m : null;
    const u = g.reduce((a, r) => a + (r.u || 0), 0), q = Math.sqrt(g.length); let cum = 0, pk = 0, dd = 0; g.forEach(r => { cum += r.u || 0; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum) });
    const T = [];
    T.push(["Closing line", clvTxt(m), n < 20 ? "g" : (n >= 40 && m < 0) || m < -0.01 ? "r" : m < 0 ? "a" : "g", n < 20 ? `Too early (${n} of 20 picks).` : "", "Review below zero after 20 picks. Stop below −1% after 20, or below zero after 40."]);
    T.push(["Units", fmtU(u), g.length && u < -1.65 * q && !(m > 0) ? "r" : g.length && u < -1.15 * q ? "a" : "g", "", `Review below ${(-1.15 * q).toFixed(1)}u at ${g.length} ${g.length === 1 ? "pick" : "picks"}. Stop below ${(-1.65 * q).toFixed(1)}u if the closing line isn't positive either.`]);
    T.push(["Drop from the peak", dd ? `−${dd.toFixed(1)}u` : "0u", dd >= 25 ? "r" : dd >= 15 ? "a" : "g", "", "Review at 15 units, stop at 25."]);
    if (DR().staked) {      // the distance bet: only results can judge it. With a real 10% edge a 15-unit drop comes about once in 14 first seasons (simulated Dec 26 2026)
      const h = rows.filter(r => isDist(r) && isGraded(r)).sort(bydate); let c2 = 0, p2 = 0, d2 = 0; h.forEach(r => { c2 += r.u || 0; p2 = Math.max(p2, c2); d2 = Math.max(d2, p2 - c2) });
      T.push(["Distance bets", d2 ? `−${d2.toFixed(1)}u` : "0u", d2 >= 25 ? "r" : d2 >= 15 ? "a" : "g", h.length ? `Drop from their own peak, ${h.length} graded.` : "Drop from their own peak, none graded yet.", "About 8 units is normal in a year. Review at 15, stop at 25."]);
    }
    const W = T.some(t => t[2] === "r") ? "r" : T.some(t => t[2] === "a") ? "a" : "g", L = { g: "OK", a: "Review", r: "Stop" };
    return labTile("safety", "Safety checks", { g: "All clear", a: "Review", r: "Stop" }[W], `${T.length} limits on the live record, ${g.length} ${g.length === 1 ? "pick" : "picks"} in`,
      lead(`Limits written down before the results came in, so a bad run can't talk anyone into or out of anything. They count moneylines posted since Oct 19${DR().staked ? "; the distance bets have a limit of their own, because the closing line can't judge them" : ""}.`)
      + `<div class="chk">${T.map(t => `<div><b>${t[0]}</b><span class="mono">${esc(t[1])}</span>${pill(t[2], L[t[2]])}<p class="note">${esc([t[3], t[4]].filter(Boolean).join(" "))}</p></div>`).join("")}</div>`, W === "g" ? "" : "neg");
  }

  // Live v backtest (livecheck.py -> "check" in ufc_today.json): every fight counts, not only picks, so it answers within about five cards.
  function checkTile(K) {
    if (!K || !K.exp) return "";
    const n = K.n || 0, q = n ? K.to / n : 0, P = x => Math.round(100 * x) + "%", ready = n >= 30, low = ready && q < K.exp - 1.65 * Math.sqrt(K.exp * (1 - K.exp) / n);
    const row = (lab, a, b) => `<tr><td class="l" ${WRAP}><b>${lab}</b></td><td class="mono">${a}</td><td class="mono">${b}</td></tr>`;
    return labTile("check", "Live v backtest", ready ? (low ? "Behind" : "On track") : `${n} of 30`, n ? `the line moved the model's way in ${K.to} of ${n} fights, ${P(K.exp)} expected` : `fights so far. The line should move the model's way in ${P(K.exp)} of them`,
      lead(`The fastest test of the model, because every fight counts, not only the picks. When the model is 5 points or more away from the first price we see, the line should then move its way. In the backtest it did ${P(K.exp)} of the time, and between ${P(K.lo)} and ${P(K.hi)} in every year since 2018. Half would mean the edge is gone. Five cards are enough to tell.`)
      + `<div class="tbl"><table><thead><tr><th class="l">Test</th><th>Live</th><th>Backtest</th></tr></thead><tbody>${row("Line moved the model's way", n ? P(q) : "–", P(K.exp))}${row("Share of the gap it closed", K.pull != null ? P(K.pull) : "–", P(K.exp_pull))}${row("Same fight, live number v backtest number", K.same != null ? `${K.same.toFixed(1)} apart` : "–", "under 3")}</tbody></table></div>`, low ? "neg" : "");
  }

  // The third moneyline on a card, allowed since RULE.cap_since. What a full card has no room for is still logged (ufc_paper.json), not shown.
  function thirdPick(live) {
    if (RULE.per_card < 3) return ""; const C = new Map();
    (live || []).filter(r => !isWithdrawn(r) && !isProp(r)).sort((a, b) => (a.posted || "") < (b.posted || "") ? -1 : 1).forEach(r => { if (!C.has(r.d)) C.set(r.d, []); C.get(r.d).push(r) });
    const all = [...C.values()].flatMap(x => x.slice(2)).filter(r => (r.posted || "") >= RULE.cap_since).sort(bydate).reverse(), g = all.filter(isGraded), w = g.filter(r => r.r === "W").length, u = g.reduce((a, r) => a + (r.u || 0), 0), c = mse(g.map(r => r.clv));
    return labTile("third", "Third picks", g.length ? `${w}-${g.length - w}` : all.length ? `${all.length} open` : "None yet", g.length ? `${fmtU(u)}${c ? `, ${clvTxt(c.m)} vs the close` : ""}` : "the third moneyline on a card, allowed since Dec 28",
      lead(`Until December 28, 2026 a card took two moneylines at most. Now a third posts too when it is worth ${barPct()} or more, about seven more bets a year. In the replay of 2023 to 2026 third picks made 17% (28 bets) and beat the closing line, about as good as the first two. In 2021 and 2022 they only broke even, so they are counted here on their own. They are part of the record like every other pick.`)
      + (all.length ? small(all.slice(0, 20).map(r => smRow(r, r.lab || r.pk, "vs " + esc(r.op), r.r ? fmtU(r.u || 0) : "–", sgn(r.u || 0))).join(""), "Result") : ""), g.length ? sgn(u) : "");
  }

  // Closing-line model (closeline.py -> ufc_shadow.json): never posts. Switch only if, after >= 60 graded shadow picks, its total CLV-units beat the
  // rule's on the same cards by more than 2 SE (paired by card). Nothing switches by itself.
  function shadowTile(S) {
    if (!S || !S.rules) return "";
    const R = S.rules, V = S.vs_prod || {}, D = S.decision || { min_n: 60 }, u = v => v == null ? "–" : (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2) + "u";
    const row = (k, lab) => { const r = R[k] || {}, v = V[k], c = r.clv; return `<tr><td class="l" ${WRAP}><b>${lab}</b></td><td>${r.graded || 0}</td><td class="mono">${c ? clvTxt(c.m) : "–"}</td><td class="mono">${c ? u(c.units) : "–"}</td><td class="mono">${v ? `${u(v.diff)}${v.se != null ? ` ± ${v.se.toFixed(2)}` : ""}` : "–"}</td></tr>` };
    const n = (R.c3 || {}).graded || 0, v = V.c3 || {};
    return labTile("close", "Closing-line model", v.met ? "Ahead" : v.ready ? "No gain" : `${n} of ${D.min_n}`, "a second model that predicts where each line will close",
      lead(`It picks prices it expects to move by at least 2%, on the same quotes the real rule sees. It replaces the rule only if, after ${D.min_n} graded picks, its total closing-line value is ahead on the same cards by more than two standard errors.`)
      + `<div class="tbl"><table><thead><tr><th class="l">Rule</th><th>Graded</th><th>Vs close</th><th>In units</th><th>Against the live rule</th></tr></thead><tbody>${row("c3", "Closing-line model")}${row("union", "Either one")}${row("prod", "Live rule, no card limit")}</tbody></table></div>`);
  }

  // Public vs money: DraftKings ticket % and handle % from the last snapshot before each fight (ufc_public.json). Changes no pick.
  function publicTile(P) {
    if (!P || !P.n_fights) return "";
    const B = P.buckets || {}, T = P.veto_tix || 70, pk = P.picks || [], g = pk.filter(isGraded), on = g.filter(r => r.public), off = g.filter(r => !r.public), sumU = x => x.reduce((a, r) => a + (r.u || 0), 0);
    const rec = x => { const w = x.filter(r => r.r === "W").length, c = mse(x.map(r => r.clv)); return `${w}-${x.length - w}${c ? `, ${clvTxt(c.m)} vs the close` : ""}` };
    const rowB = (lbl, b) => !b || !b.n ? "" : `<tr><td class="l" ${WRAP}><b>${lbl}</b></td><td class="mono">${b.w}-${b.l}</td><td class="mono">${pct0(b.win)}</td><td class="mono">${pct0(b.fair)}</td><td class="mono ${sgn(b.roi)}">${pctS(b.roi)}</td></tr>`;
    return labTile("public", "Public money", `${P.n_fights} fights`, `our picks with the public ${fmtU(sumU(on))}, the rest ${fmtU(sumU(off))}`,
      lead(`Share of bets and share of money on each side at DraftKings, just before the fight. So far every group has won about as often as the closing price said, so nothing here changes a pick. A rule needs about 100 of our own picks to prove itself; ${g.length} are in.`)
      + `<div class="kpis"><div><small>Favorite's share</small><b>${P.fav_tix != null ? Math.round(P.fav_tix) + "%" : "–"}</b><span>of bets, ${P.fav_cash != null ? Math.round(P.fav_cash) + "%" : "–"} of the money</span></div><div><small>Our picks, public side</small><b class="${sgn(sumU(on))}">${on.length ? fmtU(sumU(on)) : "–"}</b><span>${T}%+ of bets on us · ${on.length ? rec(on) : "none"}</span></div><div><small>Our other picks</small><b class="${sgn(sumU(off))}">${off.length ? fmtU(sumU(off)) : "–"}</b><span>${off.length ? rec(off) : "none"}</span></div></div>
      <div class="tbl"><table><thead><tr><th class="l">Backing</th><th>W-L</th><th>Won</th><th>Close said</th><th>ROI</th></tr></thead><tbody>${rowB("Side with most bets", B.tickets)}${rowB("Side with most money", B.money)}${rowB("Money ahead of bets by 10+", B.sharp)}${rowB("Bets ahead of money by 10+", B.square)}${rowB("Against a 70%+ crowd", B.fade70)}${rowB("Every favorite", B.fav)}</tbody></table></div>`);
  }

  // The distance bet (distance.py): rule, backtest by year, what it logged, and FanDuel's prices for the coming card.
  function distTile(paper, live) {
    if (!DIST) return ""; const R = DR(), B = DIST.bt || {}, on = R.staked, all = (on ? live : (paper || []).filter(r => r.tier === "PAPER_DIST")).filter(r => !isWithdrawn(r) && isDist(r)).sort(bydate).reverse(), g = all.filter(isGraded);
    const w = g.filter(r => r.r === "W").length, u = g.reduce((a, r) => a + (r.u || 0), 0), Y = B.years || [], F = (DIST.fights || []).slice(0, 14), c = DIST.climate;
    const mood = c == null ? "" : Math.abs(c) < 0.02 ? "Lately fights have gone as long as the model expects." : `Lately fights have gone the distance ${c > 0 ? "more" : "less"} often than the model expects (${pts(100 * c)} points), so the number is ${c > 0 ? "raised" : "lowered"} a little.`;
    return labTile("distance", "Goes the distance", g.length ? `${w}-${g.length - w}` : on ? "Live" : "Trial", g.length ? `${fmtU(u)}${on ? "" : " if they had been bet"}` : `${B.n || 0} bets in the replay, ${fmtU(B.u || 0)}`,
      lead(`Books price long fights too low. Since 2021 FanDuel gave the average UFC fight a ${pct0(DIST.priced)} chance of going the distance, and ${pct0(DIST.went)} did, most likely because people like to bet on finishes. This ${on ? "bet" : "trial"} takes "yes" at FanDuel when its price, the finish model and the last few cards agree that it is worth ${p1(R.min_ev)} or more. At most ${num(R.per_card)} a card, ${am(Math.round(100 * (R.max_dec - 1)))} or shorter, posted the day before the card. The price hardly moves after that.`)
      + (Y.length ? `<div class="tbl"><table><thead><tr><th class="l">Replay</th><th>Bets</th><th>Won</th><th>Units</th></tr></thead><tbody>${Y.map(y => `<tr><td class="l"><b>${y[0]}</b></td><td>${y[1]}</td><td>${y[2]}</td><td class="${sgn(y[3])}">${fmtU(y[3])}</td></tr>`).join("")}<tr><td class="l"><b>All</b></td><td>${B.n}</td><td>${B.w}</td><td class="${sgn(B.u)}"><b>${fmtU(B.u)}</b></td></tr></tbody></table></div>` : "")
      + lead(`Every year uses only what was known before it, at FanDuel's closing price: ${pctS(B.roi, 0)} a bet, give or take ${Math.round(100 * (B.se || 0))}, and the worst drop was ${Math.abs(B.dd || 0).toFixed(1)} units. Plan on 5 to 15%. Most of these lose: they win about ${pct0(B.said)} and need ${pct0(B.need)}. ${mood}`)
      + (F.length ? `<div class="tbl"><table><thead><tr><th class="l">Coming up</th><th>FanDuel yes</th><th>Our chance</th><th>Value</th></tr></thead><tbody>${F.map(f => `<tr><td class="l"><b>${vs(f)}</b></td><td class="mono">${am(f.o)}</td><td class="mono">${pct0(f.p)}</td><td class="mono ${f.ev > 0 ? "pos" : ""}">${pctS(f.ev, 0)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="note">FanDuel posts these prices about three days before a card.</p>`)
      + (all.length ? small(all.slice(0, 20).map(r => smRow(r, "Goes the distance", esc(r.op), r.r ? fmtU(r.u || 0) : "–", sgn(r.u || 0))).join(""), "Result") : "") + oldProps(paper), g.length ? sgn(u) : "");
  }
  // one line for the prop ideas logged from November to December 2026 (props.py, stopped 2026-12-26)
  function oldProps(paper) {
    const one = new Set(), bare = r => String(r.lab || r.pk).replace(/ \[v2.*?\]/, ""), g = (paper || []).filter(r => !isWithdrawn(r) && r.tier !== "PAPER_DIST" && (isProp(r) || isV2(r)) && isGraded(r)).filter(r => { const k = [r.d, bare(r), r.op].join("|"); return one.has(k) ? false : one.add(k) });
    if (!g.length) return ""; const w = g.filter(r => r.r === "W").length;
    return `<p class="note">Older prop ideas (submissions, decisions, over 4.5 rounds) went ${w}-${g.length - w} on paper and were dropped on Dec 26.</p>`;
  }
  // Mark's own bets (output/my_bets.csv): the price actually taken next to the posted one. Only when something is logged.
  function mineTile(rows) {
    rows = rows.filter(r => r.my).sort(bydate).reverse(); if (!rows.length) return "";
    const Mm = mse(rows.map(r => r.my.clv)), D = mse(rows.map(r => r.my.dp));
    return labTile("mine", "Prices taken", D ? pctS(D.m) : "–", `against the posted price, ${rows.length} bets logged`,
      `<div class="tbl"><table><thead><tr><th class="l">Date</th><th class="l">Pick</th><th>Posted</th><th>Taken</th><th>Difference</th><th>Vs close</th></tr></thead><tbody>${rows.map(r => { const m = r.my; return `<tr><td class="mono">${esc(r.d)}</td><td class="l"><b>${esc(r.lab || r.pk)}</b></td><td class="mono">${am(r.o)} ${esc(r.bk)}</td><td class="mono">${am(m.o)} ${esc(m.bk || "")}</td><td class="mono ${sgn(m.dp || 0)}">${pctS(m.dp)}</td><td class="mono ${sgn(m.clv || 0)}">${clvTxt(m.clv)}</td></tr>` }).join("")}</tbody></table></div>${Mm ? `<p class="note">Average against the close at the prices taken: ${clvTxt(Mm.m)}.</p>` : ""}`);
  }

  // ---------------------------------------------------------------- backtest: what it says, what the closing line says, what to plan on
  let btSum = null;   // ufc_backtest.json summary, set by loadRecord
  function btSummary(S) {
    if (!S || !S.ml || !S.ml.n) return "";
    const A = S.ml, E = S.expect || { lo: 0.05, hi: 0.15 }, yr = e => (S.years || []).find(y => Math.abs(y.edge - e) < 1e-9) || {}, ym = yr(0.1), n = S.bets_per_year;
    const D = S.distance && S.distance.n ? S.distance : null;      // the distance bet's replay (distance.py), in the bet list as well
    const top = Math.max(A.roi, A.roi_clv, E.hi, D ? D.roi : 0) * 1.04, W = v => (100 * Math.max(0, v) / top).toFixed(1);
    const row = (lab, sub, a, b, col, txt) => `<div><dt>${lab}<small>${sub}</small></dt><dd class="b"><div class="bar"><i style="left:${W(a)}%;width:${(W(b) - W(a)).toFixed(1)}%;background:${col}"></i></div></dd><dd class="v">${txt}</dd></div>`;
    const band = b => !b || !b.n ? "" : `<tr><td class="l" ${WRAP}><b>${esc(b.lab)}</b></td><td>${b.n}</td><td class="mono ${sgn(b.u)}">${fmtU(b.u)}</td><td class="mono ${sgn(b.roi)}">${pctS(b.roi)}</td><td class="mono">${pctS(b.roi_clv)}</td><td class="mono">${pct0(b.hit)} v ${pct0(b.hit_close)}</td></tr>`;
    const sub = t => D ? `<h3 class="subh" style="margin:0">${t}</h3>` : "";
    const dist = !D ? "" : `${sub("Goes the distance")}
      <dl class="expb">${row("The backtest", "luck included", 0, D.roi, "var(--cobalt)", pctS(D.roi, 0))}${row("Plan on this", "live, per pick", 0.05, 0.15, "var(--coral)", "5-15%")}</dl>
      <ul class="facts"><li>These won <b>${pct0(D.w / D.n)}</b> of the time where the price needs ${pct0(D.need)}. Most of them lose; the winners pay long.</li>
        <li>The closing line can't judge this bet, because the closing price is what is off. Only results can. At about 35 picks a year, a drop of 8 units at some point is normal even with a real edge.</li></ul>`;
    return `<div class="panel" id="ufc-btsum" style="display:grid;gap:16px">${head2("What to <em>expect</em>", "return per bet")}
      ${sub("Moneylines")}<dl class="expb">${row("The backtest", "luck included", 0, A.roi, "var(--cobalt)", pctS(A.roi, 0))}${row("The closing line", "what the same prices were worth", 0, A.roi_clv, "var(--win)", pctS(A.roi_clv))}${row("Plan on this", "live, per pick", E.lo, E.hi, "var(--coral)", `${Math.round(100 * E.lo)}-${Math.round(100 * E.hi)}%`)}</dl>
      <ul class="facts"><li>The picks won <b>${pct0(A.hit)}</b> of the time where the closing price said ${pct0(A.hit_close)}. Part of that gap is luck, and the rule was chosen on some of these years.</li>
        <li>Why more than the closing line says: a bare model with nothing tuned earns the same in the replay, and since 2010 the model has kept knowing something the last price did not.</li>
        ${n && ym.sd ? `<li>At about <b>${n} picks a year</b>, a real 10% edge is worth ${fmtU(ym.u)} a season, give or take ${ym.sd.toFixed(0)}u. About ${Math.round(10 * ym.p_lose)} seasons in 10 lose money anyway.</li>` : ""}
        </ul>${dist}
      <div class="tbl"><table class="bands" style="min-width:560px"><thead><tr><th class="l">${D ? "Bet" : "Price"}</th><th>Bets</th><th>Units</th><th>ROI</th><th>Closing line</th><th>Won v expected</th></tr></thead><tbody>${(S.bands || []).map(band).join("")}${band(Object.assign({}, A, { lab: D ? "All moneylines" : "All picks" }))}${D ? band({ n: D.n, u: D.u, roi: D.roi, roi_clv: null, hit: D.w / D.n, hit_close: D.need, lab: "Goes the distance" }) : ""}</tbody></table></div></div>`;
  }

  // status steps the pipeline flags stale (age_h over its own limit); the engine's health line shows failed steps and an old "updated" stamp.
  // export and publish write the file that carries their own status, so they can never look fresh in it.
  function staleSteps(status) {
    const st = Object.entries(status || {}).filter(([k, v]) => v && typeof v === "object" && v.stale === true && v.ok !== false && k !== "grade_export" && k !== "publish");
    return st.length ? `${st.map(([k]) => k.replace(/_/g, " ")).join(", ")} ${st.length === 1 ? "hasn't" : "haven't"} run on time` : "";
  }
  // wrap one of the engine's panels in a closed row with its own title
  function fold(panel, title, note) { if (!panel) return null; const d = document.createElement("details"); d.className = "more fold"; d.innerHTML = `<summary>${esc(title)}<span>${esc(note)}</span></summary>`; panel.replaceWith(d); d.append(panel); return d }

  // ---------------------------------------------------------------- how it works / under the hood (numbers from the data files where they exist)
  const n0 = v => v == null ? "" : (+v).toLocaleString("en-US");
  function howHTML(M, S) {
    const BR = { pct: 0.3, fav: 0.03, ml: 0.10, dist: 0.31, sober: 0.35, bonus: [0.73, 0.35, 0.12], ...((BOOST || {}).replay || {}) }, cts = v => Math.round(100 * v);      // boost.py REPLAY
    return `<div class="page"><div><div class="kicker">The idea</div><h1>Beat the <em>opener</em></h1>
      <p class="lede">A UFC line is at its softest the day a book first posts it. The model prices the fight that day, checks FanDuel, DraftKings and Caesars, and posts a pick only when one of them pays at least ${barPct()} more than the fair price.</p></div>
    <div class="rulecard" role="group" aria-label="The rule"><div><b>${barPct()}</b><span>expected value or better at one of the three books</span></div><div><b>${RULE.per_card} a card</b><span>at most, first to qualify gets the spot</span></div><div><b>${RULE.stake} unit</b><span>on every pick${DR().staked ? "" : ", moneylines only"}</span></div><div><b>${RULE.min_fights}+ fights</b><span>in the UFC for both fighters, and a price of ${maxPrice()} or shorter</span></div></div>
    <div class="ridemap">
      <div class="panel stop"><h3>Everything on record</h3><p>Round-by-round stats from UFC fights since 1994, full pro records from regional shows, rankings going into each fight, missed weights, short-notice swaps and past closing lines. A fight is priced only with what was known before it.</p></div>
      <div class="panel stop"><h3>One number per fighter</h3><p>How the market priced past fights, how each round went and how good the opponents were, rolled into one strength rating. Old fights fade, and a win grows in value when that opponent keeps winning.</p></div>
      <div class="panel stop"><h3>Two models, averaged</h3><p>Boosted trees and a logistic regression read ${M.inputs || "about 90"} inputs: strength, age, reach, striking, grappling, layoffs and more. They learn from how one-sided ${M.fights ? n0(M.fights) : "8,000"} past fights were, not only from who got the decision.</p></div>
      <div class="panel stop"><h3>The market gets a vote</h3><p>The model's chance is blended with the book's own price. The weights come from earlier years: the model counts most on a fresh line and less as the fight gets close.</p></div>
      <div class="panel stop"><h3>The pick</h3><p>When a price pays ${barPct()} over fair and the card has room, it posts. The pick says how far the price can drop before you skip it. Bet it the same day: prices usually hold for hours, not days.</p></div>
      <div class="panel stop"><h3>Picks stand</h3><p>Every pick is graded at its posted price, whatever the line does next. Only a cancelled fight or a new opponent takes one down.</p></div>
    </div>
    ${DR().staked ? `<div class="panel flat prose" style="max-width:none"><h3>The second bet: goes the distance</h3><p style="max-width:86ch">Books price long fights too low, most likely because people like to bet on finishes. A separate model takes "yes" at FanDuel when that is worth ${p1(DR().min_ev)} or more: at most ${num(DR().per_card)} a card, 1 unit, posted the day before the card. The price hardly moves after that, so any time before the first fight is fine. Most of these lose; the winners pay long. Record and replay: Live record and Backtest.</p></div>` : ""}
    ${`<div class="panel flat prose" style="max-width:none"><h3>Got a profit boost or a bonus bet?</h3><p style="max-width:86ch">A ${Math.round(100 * BR.pct)}% boost is worth more than any edge here, if it goes on the right bet. With it, a big favorite is worth about ${pct0(BR.fav)} of the stake, our best moneyline ${pct0(BR.ml)}, a "goes the distance" bet ${pct0(BR.dist)}, and three of our legs in one parlay ${pct0(BR.sober)}. FanDuel often gives one on numbered cards, for a parlay of three or more legs from any fights. The best three show on the Fight card from the evening before, with the price the slip has to show once the boost is on and a button that loads them at FanDuel. Without a boost, skip the parlay.</p><p style="max-width:86ch">A bonus bet pays only the winnings, so it belongs on a long price: about ${cts(BR.bonus[0])} cents on the dollar on a "goes the distance" bet, ${cts(BR.bonus[1])} on our best moneyline, ${cts(BR.bonus[2])} on a big favorite.</p></div>`}
    <div class="grid2">
      <div class="panel flat prose"><h3>What it leaves alone</h3><ul>
        <li>Debuts, and fighters with one UFC fight. There is too little to go on.</li>
        <li>Prices worth less than ${barPct()}. The bar was 5% until December 2026. In a replay of 2023 to 2026, picks worth 5% to 7% only matched the closing line, while those above 10% beat it by about 5%.</li>
        <li>${DR().staked ? `Other props. They got worse prices than the close when they were bet.` : `Props. They got worse prices than the close when they were bet. One idea runs as a trial: "goes the distance" at long prices (Live record, Model lab).`}</li>
        <li>Ideas that added nothing once tested: style matchups, the official rankings, public betting splits, gyms, travel, altitude, cage size, home crowds and earlier line moves.</li></ul></div>
      <div class="panel flat prose"><h3>How the backtest stays honest</h3><ul>
        <li>Each year is predicted by models trained only on earlier fights. Blends and corrections are fitted on earlier years too.</li>
        <li>Bets are graded at the real opening price at FanDuel or BetMGM, vig included, at most ${num(RULE.per_card)} a card.</li>
        <li>With the inputs shuffled, the edge disappears. A bare model with nothing tuned earns the same as this one.</li>
        <li>It is still a simulation. The backtest tab shows what the closing line says those bets were worth, which is a lot less.</li>
        <li>Whether the live model still acts like the backtested one is checked on every fight: Live record, Model lab.</li></ul></div>
    </div></div>`;
  }

  const M_ = x => `<div class="mbox"><math display="block">${x}</math></div>`;
  const r2 = (v, d = 2) => v == null ? "–" : String(+(+v).toFixed(d));
  function hoodHTML(M) {
    const w = M.w_lgb ?? 0.45, s = M.soft ?? 0.4, H = M.strength || {}, B = M.blend || {};
    const tr = (a, b) => `<tr><td>${a}</td><td class="mono">${b}</td></tr>`;
    return `<div class="page"><div><div class="kicker">Under the hood</div><h1>The <em>engine</em> room</h1>
      <p class="lede">The equations behind a pick. A fight's inputs use only fights completed before it, and each backtest year is scored by models that never saw it.</p></div>
    <div class="hood">
      <div class="panel eq"><h3>01 · Removing the vig</h3>
        <p>Find the exponent <i>k</i> that makes a book's two implied chances add up to one.</p>
        ${M_(`<msubsup><mi>π</mi><mi>a</mi><mi>k</mi></msubsup><mo>+</mo><msubsup><mi>π</mi><mi>b</mi><mi>k</mi></msubsup><mo>=</mo><mn>1</mn><mo>,</mo><mspace width=".6em"/><msub><mi>m</mi><mi>a</mi></msub><mo>=</mo><msubsup><mi>π</mi><mi>a</mi><mi>k</mi></msubsup><mo>,</mo><mspace width=".6em"/><mi>π</mi><mo>=</mo><mn>1</mn><mo>/</mo><mi>d</mi>`)}
        <p class="note"><i>d</i> is the decimal price, <i>m</i> the market's fair chance.</p></div>

      <div class="panel eq"><h3>02 · Strength rating</h3>
        <p>One ridge fit over every past bout with a closing price, a round-by-round performance or a result:</p>
        ${M_(`<munder><mo>min</mo><mi>r</mi></munder><munder><mo>∑</mo><mi>j</mi></munder><msub><mi>w</mi><mi>j</mi></msub><msup><mrow><mo>(</mo><msub><mi>r</mi><mi>a</mi></msub><mo>−</mo><msub><mi>r</mi><mi>b</mi></msub><mo>−</mo><msub><mi>y</mi><mi>j</mi></msub><mo>)</mo></mrow><mn>2</mn></msup><mo>+</mo><mi>λ</mi><msup><mrow><mo>‖</mo><mi>r</mi><mo>‖</mo></mrow><mn>2</mn></msup><mo>,</mo><mspace width=".6em"/><msub><mi>w</mi><mi>j</mi></msub><mo>=</mo><msub><mi>c</mi><mi>j</mi></msub><mo>·</mo><msup><mn>2</mn><mrow><mo>−</mo><msub><mi>age</mi><mi>j</mi></msub><mo>/</mo><mi>h</mi></mrow></msup>`)}
        <p class="note">Half-life <i>h</i>: ${r2(H.hl_line ?? 0.9)} years for closing prices, ${r2(H.hl_perf ?? 2)} for performances, ${r2(H.hl_res ?? 7)} for results. Fighters are corrected for age around a peak of ${r2(H.age_peak ?? 32.4, 1)}, and everything is solved again for each event date. A Bradley-Terry rating over all pro bouts and FightMatrix's ratings and ranks go in beside it.</p></div>

      <div class="panel eq"><h3>03 · Win model</h3>
        <p>Each fight is fed both ways, so swapping corners never changes a number. The two models are averaged:</p>
        ${M_(`<mi>q</mi><mo>=</mo><mn>${r2(w)}</mn><mspace width=".2em"/><msub><mi>q</mi><mtext>trees</mtext></msub><mo>+</mo><mn>${r2(1 - w)}</mn><mspace width=".2em"/><msub><mi>q</mi><mtext>logistic</mtext></msub><mo>,</mo><mspace width=".8em"/><mi>y</mi><mo>=</mo><mn>${r2(1 - s)}</mn><mspace width=".2em"/><mtext>result</mtext><mo>+</mo><mn>${r2(s)}</mn><mspace width=".2em"/><mtext>performance</mtext>`)}
        <div class="tbl"><table><tbody>
          ${tr("Inputs · training fights", `${M.inputs || "–"} · ${n0(M.fights) || "–"}`)}
          ${tr("Trees · learning rate · seeds averaged", `${n0(M.trees) || "–"} · ${r2(M.lr, 4)} · ${M.seeds || "–"}`)}
          ${tr("Leaves · minimum fights per leaf", `${M.leaves || "–"} · ${M.min_leaf || "–"}`)}
          ${tr("Row · column sampling", `${r2(M.row)} · ${r2(M.col)}`)}
          ${tr("L2 · L1 penalty", `${r2(M.l2, 1)} · ${r2(M.l1, 1)}`)}
          ${tr("Logistic penalty C", r2(M.lr_C, 4))}</tbody></table></div>
        <p class="note">Performance is the share of rounds won, scored with weights fitted to judges' scorecards. It is part of what the model learns to predict, never an input.${M.through ? ` Trained through ${esc(dateTxt(M.through).replace(/^\w+, /, ""))}.` : ""}</p></div>

      <div class="panel eq"><h3>04 · Calibration</h3>
        <p>Fitted on predictions for years the model had not seen, with a term for the age gap:</p>
        ${M_(`<mtext>logit</mtext><mspace width=".2em"/><mover><mi>q</mi><mo>^</mo></mover><mo>=</mo><mi>a</mi><mo>+</mo><mi>b</mi><mspace width=".2em"/><mtext>logit</mtext><mspace width=".2em"/><mi>q</mi><mo>+</mo><mi>c</mi><mo>·</mo><mi>Δ</mi><mtext>age</mtext>`)}
        <p class="note"><i>a</i> is the red corner's edge. It is used only once the corners are known and averaged out before that.</p></div>

      <div class="panel eq"><h3>05 · Market blend</h3>
        <p>The model's chance and the book's fair chance, weighted:</p>
        ${M_(`<mtext>logit</mtext><mspace width=".2em"/><mi>p</mi><mo>=</mo><msub><mi>b</mi><mn>1</mn></msub><mspace width=".2em"/><mtext>logit</mtext><mspace width=".2em"/><mi>m</mi><mo>+</mo><msub><mi>b</mi><mn>2</mn></msub><mspace width=".2em"/><mtext>logit</mtext><mspace width=".2em"/><mover><mi>q</mi><mo>^</mo></mover>`)}
        <p class="note">Fitted separately by how long the line has been up, starting from "trust the market", so the model earns only the weight it shows on unseen fights.${B.open && B.close ? ` At FanDuel the model's weight <i>b</i><sub>2</sub> goes from ${r2(B.open[1])} on day one to ${r2(B.close[1])} at the close.` : ""}</p></div>

      <div class="panel eq"><h3>06 · The pick</h3>
        ${M_(`<mtext>pick</mtext><mo>⇔</mo><mi>p</mi><mi>d</mi><mo>−</mo><mn>1</mn><mo>≥</mo><mn>${RULE.min_ev.toFixed(2)}</mn><mo>,</mo><mspace width=".5em"/><mi>d</mi><mo>≤</mo><mn>${RULE.max_dec}</mn>`)}
        <p class="note">At least two books must price the fight (or FanDuel posts it first), both fighters need ${num(RULE.min_fights)} UFC fights, and a card takes ${num(RULE.per_card)} picks at most. "Take X or better" is where expected value falls to ${+(100 * RULE.take_ev).toFixed(1)}%: below that, the replay found no edge over the closing line.</p></div>

      <div class="panel eq"><h3>07 · Grading</h3>
        <p>One unit at decimal price <i>d</i>, and the closing-line value with the fair closing chance <i>c</i>:</p>
        ${M_(`<mtext>win</mtext><mo>=</mo><mi>d</mi><mo>−</mo><mn>1</mn><mo>,</mo><mspace width=".6em"/><mtext>loss</mtext><mo>=</mo><mo>−</mo><mn>1</mn><mo>,</mo><mspace width="1.2em"/><mtext>CLV</mtext><mo>=</mo><mi>c</mi><mo>·</mo><mi>d</mi><mo>−</mo><mn>1</mn>`)}
        <p class="note">Draws, no contests and cancelled fights are void.</p></div>

      <div class="panel eq"><h3>08 · Method model</h3>
        <p>A second pair of models gives each fighter's chance to win by knockout, submission or decision, and when the fight ends.</p>
        <p class="note">It drives the DraftKings projections, the method splits on the fight card and ${DR().staked ? "the distance bet" : "the distance trial"}. Moneylines don't use it.</p></div>
    </div></div>`;
  }
  const withModel = f => el => { el.innerHTML = '<p class="note">Loading…</p>'; load("ufc_backtest.json").then(b => { const S = (b && b.summary) || {}; if (S.rule) { Object.assign(RULE, S.rule); if (S.rule.gtd) DIST = { ...DIST, rule: S.rule.gtd }; } el.innerHTML = f(S.model || {}, S) }, () => { el.innerHTML = f({}, {}) }) };
  const ledeTxt = () => DR().staked ? `Two kinds of pick, ${RULE.stake} unit each: moneylines worth ${barPct()} or more, at most ${num(RULE.per_card)} a card, which post weeks ahead, and "goes the distance" at FanDuel, which posts the day before a card. Take a moneyline the same day.`
    : `One kind of pick: a moneyline for ${RULE.stake} unit, at most ${num(RULE.per_card)} a card. It posts when a book pays at least ${barPct()} more than the fair price. Take it the same day: prices usually hold for hours, not days.`;

  // ---------------------------------------------------------------- fight night on Home, the live bar and the live board: the round, how a fight ended and, for a distance bet, the chance to win now
  // ESPN's public scoreboard, as Home does it for the other sports. A name is matched in full or by the surnames of both fighters.
  const FN = { by: new Map(), at: 0 }, plainN = t => String(t || "").normalize("NFD").toLowerCase().replace(/[^a-z ]/g, "").replace(/ (jr|sr|ii|iii|iv|v)$/, "").trim(), lastN = t => t.split(" ").pop();
  const pairN = r => (isDist(r.raw) ? String(r.raw.op || "").split(" vs ") : [r.raw.pk, r.raw.op]).map(plainN).filter(Boolean);
  function boutOf(r) {
    const ns = pairN(r); let best = null, top = 0, tie = false;
    (FN.by.get(r.d) || []).forEach(f => { const v = ns.reduce((t, n) => t + (f.ps.some(p => p.n === n) ? 2 : f.ps.some(p => lastN(p.n) === lastN(n)) ? 1 : 0), 0); if (v > top) { best = f; top = v; tie = false } else if (v && v === top) tie = true });
    return tie ? null : best }
  async function fightScores(rs) {
    const t = U.etToday(), days = [...new Set(rs.filter(r => r.d <= t && r.d >= U.addDays(t, -1) && !(boutOf(r) || {}).done).map(r => r.d))]; if (!days.length || Date.now() - FN.at < 4e4) return FN.at;
    const js = await Promise.all(days.map(d => fetch(`https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates=${d.replace(/-/g, "")}`).then(x => x.ok ? x.json() : null).catch(() => null))); if (!js.some(Boolean)) return FN.at;
    js.forEach((j, i) => { if (j) FN.by.set(days[i], (j.events || []).flatMap(e => e.competitions || []).map(c => { const v = c.status || {}, ty = v.type || {}, how = /Winner (.+)$/.exec((c.details || []).map(x => (x.type || {}).text || "").find(x => /Winner/.test(x)) || "");
      return { ps: (c.competitors || []).map(x => ({ n: plainN((x.athlete || {}).displayName), w: x.winner === true })), state: ty.state, done: !!ty.completed, how: how ? how[1].replace(/kotko/i, "KO/TKO") : "", rd: v.period || 0, clock: v.displayClock || "", of: (((c.format || {}).regulation || {}).periods) || 3 } })) });
    return FN.at = Date.now() }
  // how much of a fight's risk of a finish is behind it halfway through each round (5,917 fights since 2015): the chance to go the distance now = the chance before the fight ^ the rest.
  // Three-round fights: within 3 points of what happened, long and short prices alike.
  const RISK = { 3: [.21, .61, .89], 5: [.13, .39, .63, .80, .94] };
  function fightLive(r) {
    const dist = isDist(r.raw), f = isProp(r.raw) && !dist ? null : boutOf(r); if (!f) return null; if (f.state === "pre") return { pre: true };
    const score = r.ev, won = f.ps.find(p => p.w);
    if (f.done) { let res = null; const [a, b] = pairN(r), end = `${f.how}${!f.how || /dec/i.test(f.how) ? "" : `, round ${f.rd}`}`;
      if (dist) res = f.rd >= f.of && f.clock === "5:00" && !/ko|sub|disq/i.test(f.how) ? "W" : won && !/dec/i.test(f.how) ? "L" : null;      // stopped early without a winner by finish: the book decides
      else if (won) { const me = f.ps.find(p => p.n === a) || f.ps.find(p => p.n !== b && (lastN(p.n) === lastN(a) || lastN(p.n) !== lastN(b))); res = me ? me.w ? "W" : "L" : null }
      return { fin: true, txt: "Final", score, short: end, res } }
    const l = { txt: f.rd ? `Round ${f.rd}, ${f.clock}` : "Up next", score }, K = RISK[f.of >= 5 ? 5 : 3];
    if (dist && r.p) { l.win = r.p ** (1 - (f.rd ? K[Math.min(f.rd, K.length) - 1] : 0)); l.left = 0 }
    return l }

  NCSUN.register({
    id: "ufc", clvFront: true, icon: '<svg viewBox="0 0 24 24"><path d="M8.5 3h7l5 5v8l-5 5h-7l-5-5V8z"/><path d="M9 14.5c0-2 1.3-3 3-3s3 1 3 3v2H9z"/><path d="M12 8.5v3"/></svg>', name: "UFC", short: "UFC", tag: "Fights",
    kicker: "UFC picks", h1: "Fight <em>night</em>", lede: ledeTxt(),
    defaultTime: "18:00", durationH: 7, seasonLabel: "2026-27",
    groupings: ["event"], defaultGroup: "event", groupName: "By card", tierOrder: ["Moneyline", "Decision · KO fade", "Decision", "Goes the distance"],
    minN: 30, defaultDim: "season", searchHint: "Search a fighter",
    clv: { fmt: c => c == null ? "–" : (c > 0 ? "+" : "") + (c * 100).toFixed(1) + "%", label: "moneylines, avg vs close", title: "Average fair closing probability times price taken, minus 1" },
    car: '<circle cx="-12" cy="-19" r="5.5" fill="#F4DDB8" stroke="var(--ink)" stroke-width="1.6"/><path d="M-17 -21 Q-12 -24 -7 -21" fill="none" stroke="var(--coral)" stroke-width="1.6"/>',
    labels: { card: "Fight card", live: "Live record", record: "Backtest" }, stops: ["card", "live", "record", "dfs", "how", "hood"],
    liveKicker: "Since October 2026 · real picks only", liveLede: "Every pick posted here, graded at the price shown when it posted. October includes eight props.",
    liveGroup: { label: "Card by card", col: "Card", key: r => r.d + "|" + r.ev, name: r => `${evShort(r.ev)} · ${dateTxt(r.d).replace(/^\w+, /, "").replace(" ", "\u00a0")}`, short: r => (isDist(r.raw) ? names2(r.raw).replace(" v ", "-") + " distance" : r.raw.tier === "GTD" ? "Distance" : short(String(r.raw.pk).replace(/ by (decision|submission|ko\/tko)$/i, "")) + (isProp(r.raw) ? " dec" : "")) },
    liveEmpty: "The record starts with the first posted pick and grows after each event.",
    recordHead: { kicker: "Simulated · 2022 to 2026", label: "2022-2026", lede: "Today's rules replayed on past cards: moneylines since 2023 at the real opening price, distance bets since mid-2022 at FanDuel's closing price. Each year is predicted by models trained only on earlier fights. A simulation, not a live record." },
    dims: {
      season: { n: "Season", f: r => r.d.slice(0, 4) },
      tier: { n: "Bet type", f: r => TIER[tierOf(r)] || tierOf(r), order: ["Moneyline", "Decision · KO fade", "Decision", "Goes the distance"] },
      side: { n: "Favorite / underdog", f: r => r.dec < 2 ? "Favorite" : "Underdog", order: ["Favorite", "Underdog"] },
      price: { n: "Price", f: r => r.o <= -300 ? "-300 or shorter" : r.o <= -200 ? "-299 to -200" : r.o <= -140 ? "-199 to -140" : r.o < 100 ? "-139 to -101" : r.o <= 150 ? "+100 to +150" : r.o <= 400 ? "+151 to +400" : "+401 or longer", order: ["-300 or shorter", "-299 to -200", "-199 to -140", "-139 to -101", "+100 to +150", "+151 to +400", "+401 or longer"] },
      value: { n: "Expected value", f: r => { const v = evOf(r); return v == null ? "Not known" : v < 0.1 ? "Under 10%" : v < 0.12 ? "10-12%" : v < 0.15 ? "12-15%" : v < 0.2 ? "15-20%" : "20% or more" }, order: ["Under 10%", "10-12%", "12-15%", "15-20%", "20% or more", "Not known"] },
      gender: { n: "Division", f: r => String(r.div || "").startsWith("women") ? "Women's" : "Men's", order: ["Men's", "Women's"] },
      weight: { n: "Weight group", f: r => { const d = String(r.div || ""); return d.includes("heavy") ? "Light heavy + heavy" : (d.includes("middle") || d.includes("welter")) ? "Welter + middle" : d.includes("light") ? "Lightweight" : LIGHT.includes(d) ? "Fly to feather" : "Catchweight" }, order: ["Fly to feather", "Lightweight", "Welter + middle", "Light heavy + heavy", "Catchweight"] },
      div: { n: "Weight class", f: r => capD(r.div || "Unknown") },
      rounds: { n: "Scheduled rounds", f: r => (r.tf ? "Title fight" : r.rd >= 5 ? "5-round main event" : "3 rounds"), order: ["3 rounds", "5-round main event", "Title fight"] },
      exp: { n: "Newer fighter's UFC fights", f: r => r.nf <= 2 ? "Two or fewer" : r.nf <= 5 ? "3 to 5" : "6 or more", order: ["Two or fewer", "3 to 5", "6 or more"] },
      ending: { n: "How it ended", f: r => ({ KO: "KO/TKO", SUB: "Submission", DEC: "Decision" }[r.mth] || "Other"), order: ["KO/TKO", "Submission", "Decision", "Other"] },
      book: { n: "Book", f: r => BOOK[r.bk] || r.bk },
      clv: { n: "Against the close", f: r => r.clv == null ? "No close" : r.clv > 0 ? "Beat the close" : "Worse than close", order: ["Beat the close", "Worse than close", "No close"] },
      month: { n: "Month", f: r => MON[+r.d.slice(5, 7) - 1], order: MON },
    },
    filters: ["tier", "season", "side", "price", "value", "gender", "weight", "rounds", "exp", "ending", "book"],
    badge: r => r.paper ? `<span class="tbadge paper">Paper · ${esc(r.tier)}</span>` : `<span class="tbadge ${BADGE[tierOf(r.raw)] || ""}">${esc(r.tier)}</span>`,
    cells: r => { const v = evOf(r.raw); return [["Bet at", am(r.o), r.bk], ["Fair price", r.p ? am(fair(r.p)) : "–", r.p ? pct0(r.p) + (isProp(r.raw) ? " chance" : " to win") : "not priced"], ["Value", pctS(v), "per unit", (v || 0) > 0 ? "pos" : ""], ["Market", r.m != null ? am(fair(r.m)) : "–", r.m != null ? pct0(r.m) + " fair" : "no fair line"], ["Good to", r.worst != null ? am(r.worst) : "–", "worst price"]] },
    details: r => { const bn = r.r || r.paper ? null : booksNow(r.raw); let h = r.raw.pub ? `<p class="pubsplit">${pubTxt(r.raw.pub, true)}</p>` : "";
      if (r.raw.go && (isDist(r.raw) || !r.raw.lk)) h += `<div class="goin">${goBtn({ ...r.raw, lk: r.raw.lks }, r.raw.go)}</div>`;      // Home and a bet's sheet: the site's own button covers a moneyline whose best price is where it was posted
      if (bn) h += `<div class="booksnow"><span class="subh">Prices at the last run</span><div class="bk3">${bn.cells.map(c => `<div class="${c.o == null ? "" : c.ok ? "ok" : "past"}${BOOK[c.k] === r.bk ? " mine" : ""}"><small>${esc(BOOK[c.k])}</small><b>${am(c.o)}</b><span>${c.o == null ? "no line" : c.ok ? "still good" : "too short"}${BOOK[c.k] === r.bk ? " · posted here" : ""}</span></div>`).join("")}</div></div>`;
      return h },
    why: r => { const w = r.raw.why; if (!w || !w.items || !w.items.length) return null; const t = tierOf(r.raw), dec = t === "DEC_A" || t === "DEC_B"; const F = [];
      if (w.p != null) F.push(`Model <b>${pct0(w.p)}</b>${w.base != null && Math.abs(w.base - 0.5) > 0.001 ? ` <span>(base ${pct0(w.base)})</span>` : ""}`);
      if (r.m != null) F.push(`Market <b>${pct0(r.m)}</b>`);
      if (r.p != null && r.raw.dec) F.push(`${w.p != null ? "Blended" : "Our chance"} <b>${pct0(r.p)}</b>, and the price needs ${pct0(1 / r.raw.dec)}`);
      const foot = F.join(" · ") + (dec && w.ko != null ? `<br>Model KO chance <b>${pct0(w.ko)}</b>` : "");
      return { head: "Why the model likes it", sub: "points for / against", items: w.items.map(x => ({ label: x.label, v: x.v, pts: x.pts, txt: pts(x.pts) })), foot } },
    groupHead: (r, rs) => { const d = r.d, n = rs.filter(x => !x.paper && !isProp(x.raw)).length, k = rs.filter(x => !x.paper && isDist(x.raw)).length;
      return `<div class="slip-ev"><h2>${esc(evShort(r.ev))}</h2><span class="note">${esc([dateTxt(d) + (whenTxt(d) ? " · " + whenTxt(d) : ""), k ? `${n} of ${RULE.per_card} moneylines, ${k} to go the distance` : `${n} of ${RULE.per_card} picks`].join(" · "))}</span></div>` },
    scores: fightScores, liveOf: fightLive,
    async load() {
      const [today, live, status, paper] = await Promise.all([load("ufc_today.json"), load("ufc_live.json"), load("ufc_status.json"), load("ufc_paper.json")]);
      const T = today || { events: [], picks: [] }, evs = (T.events || []).slice().sort((a, b) => a.d < b.d ? -1 : 1);
      if (T.rule) Object.assign(RULE, T.rule);
      DIST = T.distance || null; BOOST = T.boost || null; DPAPER = (paper || []).filter(r => r.tier === "PAPER_DIST" && !isWithdrawn(r));
      sideOf = new Map(); evs.forEach(e => (e.fights || []).forEach(f => { sideOf.set(e.d + "|" + f.a.n, f.a); sideOf.set(e.d + "|" + f.b.n, f.b) }));
      const bout = r => { const e = evs.find(x => x.d === r.d), nm = r.mk === "GTD" ? String(r.op || "").split(" vs ")[0] : r.pk, i = e ? (e.fights || []).findIndex(f => f.a.n === nm || f.b.n === nm) : -1; return i < 0 ? 99 : -i };      // a card lists its main event first
      const picks = (T.picks || []).filter(r => !isWithdrawn(r)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : bout(a) - bout(b) || ((a.posted || "") < (b.posted || "") ? -1 : 1)).map(r => toRec(r, false));       // soonest card first, then the first fight of the night
      const openPaper = (paper || []).filter(r => !r.r && !isWithdrawn(r)).map(r => toRec(r, true));
      const lv = (live || []).filter(r => !isWithdrawn(r) && ["W", "L", "D", "NC", "Void"].includes(r.r)).map(r => toRec(r, false));
      const nx = evs.find(e => daysTo(e.d) >= 0) || evs[0];
      const meta = {
        kicker: nx ? `Next up: ${dateTxt(nx.d)} · ${nx.ev}` : null, copyTitle: "picks", lede: esc(ledeTxt()), summary: "",
        emptyHead: "No picks", empty: "No price is good enough right now. Most picks show up one to three weeks before a card.",
        health: NCSUN.health(status, T.updated, 36, "Checked at 9 AM and 5 PM ET"), next: nx ? `${nx.ev.replace(/^UFC /, "UFC ").split(":")[0]} ${whenTxt(nx.d)}` : "", cadence: "9 AM and 5 PM ET",
        events: evs, openPaper, paperAll: paper || [], check: T.check,
      };
      meta.health.what = "Prices updated";
      const ss = staleSteps(status); if (ss) meta.health.stale = meta.health.stale ? meta.health.stale + "; " + ss : ss;
      meta.liveRaw = lv.map(r => r.raw); meta.openRaw = picks.map(r => r.raw);
      return { today: picks.concat(openPaper), live: lv, meta };
    },
    async loadRecord() { const bt = await load("ufc_backtest.json"); const rows = Array.isArray(bt) ? bt : (bt && bt.bets) || [];
      btSum = bt && !Array.isArray(bt) ? bt.summary : null;
      return rows.filter(r => !isWithdrawn(r)).map(r => toRec(r, false)) },
    recordDraw(body, rows) {
      NCSUN.lab(body, rows, "ufc-bt", "2022-2026", NCSUN.byId.ufc);
      const P = [...body.children].filter(x => x.classList.contains("panel")), h = btSummary(btSum);      // the ride, slice lab, bet log
      if (h && P[0]) P[0].insertAdjacentHTML("afterend", h);
      const f = body.querySelector("details.filters"); if (f) f.open = false;
      fold(P[2], "Every bet", `${rows.length} simulated picks, newest first`);
    },
    afterCard(el, d) {
      const m = { ...d.meta, events: d.meta.events.filter(e => daysTo(e.d) >= 0) }, picks = d.today.filter(r => !r.paper && !r.r); let html = nextCard(m.events, picks);      // last night's card stays in the file until the next run
      html += m.events.length ? `<div class="sec-h"><h2>Full card</h2><span class="note">Every fight with a line: prices, the model's chance, how it might end</span></div>` + m.events.map((e, i) => { const np = picks.filter(p => p.d === e.d).length;
        return `<details class="more"${i === 0 ? " open" : ""}><summary>${esc(evShort(e.ev))}<span>${esc(dateTxt(e.d))} · ${e.fights.length} fight${e.fights.length === 1 ? "" : "s"} with a line${np ? ` · ${np} pick${np > 1 ? "s" : ""}` : ""}</span></summary><div class="inner"><div class="fightcard">${e.fights.map(f => fightRow(f, picks)).join("")}</div></div></details>` }).join("")
        + `<div class="legend"><span><i style="background:var(--coral)"></i>Red corner</span><span><i style="background:var(--cobalt)"></i>Blue corner</span><span><span class="tick"></span>The market's chance</span><span>Bars blend the model with the market. "Fair" is the break-even price.</span></div>`
        : `<div class="banner" style="margin-top:16px"><b>Quiet</b><span>No UFC lines are posted for the next 45 days yet.</span></div>`;
      html += `<div id="ufc-teaser"></div>`;
      el.innerHTML = html;
      load("ufc_dfs.json").then(dd => { const sl = ((dd && dd.slates) || []).filter(s => s && s.pool && s.pool.length && daysTo(s.date) >= 0).sort((a, b) => a.date < b.date ? -1 : 1)[0]; if (!sl) return;
        const lu = sl.salaries === "live" && sl.lineups && sl.lineups[0];
        $("#ufc-teaser", el).innerHTML = `<div class="teaser"><span class="tbadge">DFS</span>${lu ? `<span>Best DraftKings lineup for <b>${esc(sl.event)}</b></span><span class="big">${lu.proj.toFixed(1)}</span><span>projected pts · ${money(lu.salary)}</span>` : `<span>DraftKings projections for <b>${esc(sl.event)}</b> are up. Lineups post when salaries do.</span>`}<button class="ghost" data-go="ufc-dfs">See lineups</button></div>` });
    },
    afterLive(el, d) {
      const raw = d.meta.liveRaw || [], paper = d.meta.paperAll, L = $("[data-lab]", el), cards = $("[data-lg]", el);
      el.insertAdjacentHTML("afterbegin", clvPanel(raw));
      if (L) {      // the engine drew: tiles, the ride, slice lab, bet log -> cards after the ride, the long parts folded
        const q = L.querySelector.bind(L); L.querySelector = s => q(s) || el.querySelector(s);      // the hub moves the tiles and the ride out of the lab afterwards, and its filters then looked for them inside only (found Dec 26)
        const P = [...L.children].filter(x => x.classList.contains("panel")); if (cards && P[0]) P[0].after(cards);
        const s = $("select", L); if (s && [...s.options].some(o => o.value === "tier")) { s.value = "tier"; s.dispatchEvent(new Event("change")) }
        const log = fold(P[2], "Every pick", `${raw.filter(isGraded).length} graded, newest first`), lab = fold(P[1], "Slice lab", "split the record by price, division, book and more"); if (log && lab) lab.before(log);
      }
      el.insertAdjacentHTML("beforeend", `<div class="panel" id="ufc-modlab" style="display:grid;gap:14px">${head2("Model <em>lab</em>", DR().staked ? "how the picks are checked" : "tracked and graded, never bet")}<div class="labgrid">${checkTile(d.meta.check)}${safety(raw)}${thirdPick(raw.concat(d.meta.openRaw || []))}<span data-shadow hidden></span><span data-public hidden></span>${distTile(paper, raw.concat(d.meta.openRaw || []))}${mineTile(raw.concat(d.meta.openRaw || []))}</div></div>`);
      const put = (sel, f) => x => { const s = $(sel, el), h = f(x); if (s) h ? s.outerHTML = h : s.remove() };
      load("ufc_shadow.json").then(put("[data-shadow]", shadowTile), () => {}); load("ufc_public.json").then(put("[data-public]", publicTile), () => {});
    },
    extras: { dfs: { label: "DFS", kicker: "DraftKings · UFC classic", h1: "DFS <em>lineups</em>", lede: "The two best six-fighter lineups under the salary cap, built from the same fight model as the picks. Below them, every fighter on the slate, sortable.", draw: el => { el.innerHTML = '<p class="note">Loading the slate…</p>'; load("ufc_dfs.json").then(dd => dfsView(el, dd)) } } },
    how: withModel(howHTML), hood: withModel(hoodHTML),
  });
})();
