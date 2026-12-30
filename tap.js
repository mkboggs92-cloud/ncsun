/* One tap to the bet slip. [Dec 26, 2026]
   With every line the PC also saves the books' own bet-slip links (ncsun/betlinks.py, no extra credits). Here they sit where the book's name was: under the price on Home and the
   hoops cards, in a bet's sheet, on the boost finder, and as one button for the whole card. On an iPhone they open the book's app, anywhere else its website; slip.html does the
   same for the emails. Caesars' link stays the same when its number moves, so the slip shows the number of that moment; DraftKings' and FanDuel's belong to one number.
   Nothing is placed: he types the stake and places it. No link: once the game is on, past "good to", or when the PC had none; then everything looks as before. Switch: tap in flags.js.
   [Dec 28, 2026, Mark: "for any pick we should have a load in Caesar's option even if it's not the best line and just call out the gap somewhere"] A bet posted at another book has a second button that loads it in
   Caesars, past "good to" or not, with Caesars' number next to ours. A model brings it with its pick: czr or czx = {ln, o, gt: good to there, past, lk}, or {ev: Caesars' page of the game} for what our feed does not
   have from Caesars (NFL tackles and sacks). UFC's is its price of the fight at the last run.
   That evening: "if the odds are close and available, go Caesar's. If it's a decent gap, put them both on there and call it out." So a bet at another book now has a real gap. NFL tackles come with Caesars' number
   but without a link to the slip (sgo.py): ev, its page of the game, stands in for lk, or nothing. A bet listed at Caesars itself has that page as gl. [Dec 29: Mark tried it, it opens the game in the app] */
(function () {
  "use strict";
  const F = window.NCSUN_FLAGS || {}; if (!F.tap) return;
  const { esc } = NCSUN.u, PHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const fd = x => x.length === 1 ? "marketId=" + x[0].split(":")[0] + "&selectionId=" + x[0].split(":")[1] : x.map((y, n) => { const [m, s] = y.split(":"); return `marketId[${n}]=${m}&selectionId[${n}]=${s}` }).join("&");
  const BK = {
    czr: { name: "Caesars", re: /^https:\/\/sportsbook\.caesars\.com\/[^?]*\?selectionIds=([0-9a-f,-]{36,})(?:&|$)/, ids: m => m[1].split(","), web: x => `https://sportsbook.caesars.com/?selectionIds=${x.join(",")}&dl=betslip`, app: x => `https://sportsbook.caesars.com/us/va/bet/betslip?selectionIds=${x.join(",")}` },
    dk: { name: "DraftKings", re: /^https:\/\/sportsbook\.draftkings\.com\/\?outcomes=([\w.%~+-]{4,})(?:&|$)/, ids: m => m[1].split("+"), web: x => `https://sportsbook.draftkings.com/?outcomes=${x.join("+")}` },
    fd: { name: "FanDuel", re: /^https:\/\/(?:va\.)?sportsbook\.fanduel\.com\/addToBetslip\?(.+)$/, ids: m => { const q = [...new URLSearchParams(m[1])], a = q.filter(x => /^marketId/.test(x[0])), b = q.filter(x => /^selectionId/.test(x[0])); return a.length === b.length ? a.map((x, i) => x[1] + ":" + b[i][1]) : [] }, web: x => "https://va.sportsbook.fanduel.com/addToBetslip?" + fd(x), app: x => "fanduelsportsbook://va.sportsbook.fanduel.com/addToBetslip?" + fd(x) }
  };
  const parse = u => { for (const b in BK) { const m = BK[b].re.exec(u || ""), x = m ? BK[b].ids(m) : []; if (x.length) return { b, x } } return null };
  const href = l => (PHONE && BK[l.b].app || BK[l.b].web)(l.x), link = (l, label, cls, say) => `<a class="tp${cls ? " " + cls : ""}" href="${esc(href(l))}" rel="noopener"${say ? ` aria-label="${esc(say)}"` : ""}>${esc(label)}</a>`;
  // the link of one bet that can still be made, or null
  function of(r) {
    if (!r || r.r || r.sim || r.paper || r.status === "live" || r.status === "finished" || !r.start || r.start.getTime() <= Date.now()) return null;
    const own = NCSUN.lineOwn ? NCSUN.lineOwn(r) : null; if (own && own.gone) return null; return parse(own && own.u) || parse(r.ref ? r.ref.lk : r.raw && r.raw.lk) }
  // the same bet at Caesars when it was posted at another book: {l: its link, or g: its page of the game; t: the numbers, v: the verdict, bad: past "good to"}, or null
  const am = o => (o > 0 ? "+" : "\u2212") + Math.abs(o), dec = o => o > 0 ? 1 + o / 100 : 1 + 100 / -o, GAME = /^https:\/\/sportsbook\.caesars\.com\/us\/va\/bet\/[a-z]{3,20}\/[0-9a-f-]{36}\/[a-z0-9-]{3,90}$/;
  const game = r => r && !r.r && !r.sim && !r.paper && r.status !== "live" && r.status !== "finished" && r.start && r.start.getTime() > Date.now() && GAME.test((r.raw || {}).gl || "") ? r.raw.gl : "";      // a bet at Caesars without a slip link (NFL tackles)
  let UF = null; const ufc = () => NCSUN.u.load("ufc_today.json").then(j => UF = j, () => { }); ufc(); setInterval(ufc, 60000);      // the file the UFC page has read anyway
  const fight = x => { for (const e of (UF || {}).events || []) if (e.d === x.d) for (const f of e.fights || []) for (const s of [f.a, f.b]) if (s && s.n === x.pk) return s; return null };
  function beside(r) {
    if (!r || !r.bk || r.bk === "Caesars" || r.r || r.sim || r.paper || r.status === "live" || r.status === "finished" || !r.start || r.start.getTime() <= Date.now()) return null; const x = r.raw || {}; let z = x.czr || x.czx || r.ref && r.ref.czx;
    if (r.sport === "ufc") { const u = (x.mk || "ML") === "ML" && x.lks && x.lks.CZR, s = u && fight(x), g = own(r); if (!u || g && g.name === "Caesars") return null; z = { lk: u, o: s ? s.czr : null }; const top = s && [["FanDuel", s.fd], ["DraftKings", s.dk]].filter(q => q[1] != null).sort((a, b) => dec(b[1]) - dec(a[1]))[0]; if (top && (top[1] !== r.o || top[0] !== r.bk)) z.vs = `${am(top[1])} at ${top[0]}`;      // the price has moved since it was posted: the best one now
      z.past = z.o != null && r.worst != null && dec(z.o) < dec(r.worst) - 1e-9 }
    if (!z) return null; const l = parse(z.lk), W = r.worst != null ? r.worst : r.ref ? r.ref.good : null, hoops = r.sport === "ncaab", num = v => !hoops || v > 60 ? String(v) : v ? am(v) : "PK", w = z.gt != null ? am(z.gt) : W != null ? hoops ? num(W) : am(W) : "", g = !l && GAME.test(z.ev || "") ? z.ev : null; if (!l && z.o == null) return g ? { g, t: "No number in our feed", v: w ? "good to " + w : "", bad: false } : null;
    const oth = z.ln != null && x.ln != null && z.ln !== x.ln ? `${x.sd ? x.sd + " " : ""}${num(+z.ln)}` : ""; if (z.o == null) return { l, t: "Price not in our feed", v: w ? "good to " + w : "", bad: false };
    return { ...(l ? { l } : g ? { g } : {}), n: oth ? `${oth} at ${am(z.o)}` : am(z.o), t: oth ? `${oth} at ${am(z.o)}` : `${am(z.o)} vs ${z.vs || am(r.o)}`, v: z.past === 2 ? "too expensive" : z.past ? `past good to ${w}` : `still good${oth && w ? " to " + w : ""}`, bad: z.past || false } }
  // under the first button (a bet's sheet; app.js puts it on the cards of UFC and baseball): loads it in Caesars and says the gap
  // an Illinois school without Caesars' number: our feeds may lack it, the app may have it (the same list in ncsun/focus.py)
  const IL = /^(bradley|depaul|uic|siue?|chicago st|illinois|(southern|northern|eastern|western) illinois|loyola chi(cago)?|northwestern(?! st))\b/, unseen = r => !!r && r.sport === "ncaab" && !!r.bk && r.bk !== "Caesars" && !r.r && !r.sim && !r.paper && !!r.start && r.start.getTime() > Date.now()
    && String(r.ev || "").split(/ at | vs\.? /).some(n => IL.test(n.toLowerCase().replace(/\bstate\b/g, "st").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim()));
  const second = r => { const z = beside(r); if (!z && unseen(r)) return '<p class="note">Caesars’ number is missing for this game (Illinois school). Look in the app: the same “good to” counts there.</p>'; if (z && !z.g && !z.l) return `<p class="note">Caesars: ${esc(z.t)}${z.v ? `, <b class="${z.bad ? "neg" : "pos"}">${esc(z.v)}</b>` : ""}</p>`; return z ? `<a class="czb" href="${esc(z.g || href(z.l))}" rel="noopener">${z.g ? "Open the game in Caesars" : "Load in Caesars"}<small>${esc(z.t)}${z.v ? `, <b class="${z.bad ? "neg" : z.n ? "pos" : ""}">${esc(z.v)}</b>` : ""}</small></a>` : "" };
  const gapTxt = r => { const z = beside(r); return !z ? unseen(r) ? "Caesars: look in the app" : "" : z.g && !z.n ? "no Caesars number" : !z.n ? "" : `Caesars <b>${esc(z.n)}</b>${z.bad ? `, <span class="warn">${z.bad === 2 ? "too expensive" : "past it"}</span>` : ""}` };
  // several bets of one book on one slip, or null when one of them has no link or belongs to another book
  const join = rs => { const L = rs.map(of); return L.length && L.every(l => l && l.b === L[0].b) ? { b: L[0].b, x: L.flatMap(l => l.x) } : null };
  // one button a book for books that can take two or more of the open bets: [link, how many it takes, how many there are, the book's name]. [Dec 28, 2026, Mark: "there should be an add all button for each sportsbook
  // that just preloads them all"] Caesars first, with every bet that is still inside "good to" there, wherever it is listed (its link stays the same when a number moves); another book with the bets listed there
  function groups(rs) {
    const A = rs.filter(r => !r.r && r.start && r.start.getTime() > Date.now()), G = new Map(), put = l => { const k = BK[l.b].name; if (!G.has(k)) G.set(k, []); G.get(k).push(l) };
    A.forEach(r => { const l = of(r), z = l && l.b === "czr" ? null : beside(r); if (l) put(l); if (z && z.l && !z.bad) put(z.l) });
    return [...G.entries()].filter(([, L]) => L.length > 1).sort((x, y) => (y[0] === "Caesars") - (x[0] === "Caesars") || y[1].length - x[1].length).map(([bk, L]) => [{ b: L[0].b, x: L.flatMap(y => y.x) }, L.length, A.length, bk]) }
  const many = (n, of) => `Load ${n < of ? `${n} of ${of}` : n === 2 ? "both" : "all " + n}`;
  const load = rs => { const g = groups(rs); return g.length ? `<div class="tp-all">${g.map(([l, n, of, bk]) => link(l, `${many(n, of)} in ${bk}`, "fill wide")).join("")}<p class="note">Place them as singles, 1 unit each, not as a parlay${g.length > 1 ? ", and each bet at one book only" : ""}. The slip shows the number of that moment: skip one that is past its “good to”.</p></div>` : "" };
  // the same for the row of buttons under Home's list: hoops only, NFL bets are loaded by kickoff on their own page
  const all = rs => { const h = rs.filter(r => r.sport === "ncaab"), mix = h.length < rs.length ? " hoops" : ""; return groups(h).map(([l, n, of, bk]) => link(l, `${many(n, of)}${mix} in ${bk}`, "fill pill")).join("") };
  // UFC's picks bring their own link inside their text (sports/ufc.js, goLink): on Home it goes into the button, where the other bets have theirs
  const GO = /(?: · )?<a class="go" href="([^"]+)"[^>]*>([^<]*)<\/a>/, own = r => { const m = !r.r && GO.exec(r.extra || ""), b = m && Object.values(BK).find(b => m[2].includes(b.name)); return b ? { href: m[1], say: m[2], name: b.name } : null };
  const pair = (r, a) => { const z = beside(r); return z && (z.g || z.l) ? `<i class="tp2">${a || `<i>${esc(r.bk)}</i>`}<a class="tp" href="${esc(z.g || href(z.l))}" rel="noopener" aria-label="${esc(z.g ? `Open the game in Caesars: ${r.pick}` : `Load ${r.pick} in Caesars, ${z.t}, ${z.v}`)}">Caesars</a></i>` : a };
  NCSUN.tap = { of, join, load, all, parse, beside, second, text: r => [own(r) ? r.extra.replace(GO, "") : r.extra || "", gapTxt(r)].filter(Boolean).join(" · "),
    mini: (r, label) => { const l = of(r), g = l ? null : own(r); return pair(r, g ? `<a class="tp" href="${g.href}" rel="noopener" aria-label="${g.say}: ${esc(r.pick)}">${g.name}</a>` : l ? link(l, label || BK[l.b].name, "", `${label || BK[l.b].name}: open ${r.pick} on the bet slip`) : game(r) ? `<a class="tp" href="${esc(game(r))}" rel="noopener" aria-label="${esc(`Open the game in Caesars: ${r.pick}`)}">Caesars</a>` : "") },
    slip: (rs, cls) => { const l = join(rs); return l ? link(l, rs.length > 1 ? `Open this slip in ${BK[l.b].name}` : `Open it in ${BK[l.b].name}`, cls || "fill wide") : "" } };
  // in a bet's sheet, under its headline: gone by itself once the game starts
  NCSUN.tapInto = (el, r) => { if (!el) return; const g = own(r); let h = NCSUN.tap.slip([r]) || (g ? `<a class="tp fill wide" href="${g.href}" rel="noopener">${g.say}</a>` : game(r) ? `<a class="tp fill wide" href="${esc(game(r))}" rel="noopener">Open the game in Caesars</a><p class="note">Caesars takes tackles only by hand: look for tackles + assists there.</p>` : ""), z = second(r); h += z; if (el._h !== h) { el._h = h; el.innerHTML = h } };
  document.head.insertAdjacentHTML("beforeend", `<style id="tap-css">
.czb{display:flex;flex-direction:column;align-items:center;gap:5px;width:100%;box-sizing:border-box;margin-top:9px;padding:12px 14px;border-radius:9px;color:var(--cobalt);box-shadow:inset 0 0 0 1.5px var(--cobalt);font:700 15.5px/1 var(--body);text-align:center;text-decoration:none}.czb small{font:600 13.5px/1.25 var(--body);letter-spacing:0;text-transform:none;color:var(--ink2)}.czb small b{font-weight:800}.czb:hover{background:color-mix(in srgb,var(--cobalt) 9%,transparent)}.czb:active{transform:translate(1px,1px)}.tp2{display:inline-grid;gap:8px;justify-items:stretch;font-style:normal;text-align:center}.tp2 i{font-style:normal}.tp2 .tp,.hm-px .tp2 .tp{margin:0}.hm-px .tp2{margin-top:5px}.bet .line .czb{width:auto;min-width:210px;margin:0}
.tp{position:relative;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;border-radius:9px;padding:9px 11px;color:var(--cobalt);box-shadow:inset 0 0 0 1.5px var(--cobalt);font:700 13px/1 var(--body);letter-spacing:0;text-align:center;text-decoration:none;white-space:nowrap}
.tp::after{content:"";position:absolute;inset:-7px}.tp:hover{background:color-mix(in srgb,var(--cobalt) 9%,transparent)}.tp:active{transform:translate(1px,1px)}
.tp.fill{background:var(--cobalt);color:var(--cobalt-ink);box-shadow:none}.tp.fill:hover{filter:brightness(1.07)}.tp.wide{display:flex;width:100%;padding:15px 14px;font-size:15.5px}
.tp.pill{border-radius:999px;padding:13px 18px;font-weight:800;font-size:13px}
.tp-all{display:grid;gap:8px;margin:0 0 16px;max-width:520px}.tp-all .note{margin:0}
.hm-px .tp{margin-top:5px;font-size:13px}.bs-tap:empty{display:none}.bs-tap:not(:empty)~.bs-body .goin{display:none}.bs-tap{margin:2px 0 14px;max-width:420px}.hc-price .tp{padding:8px 11px}
@media (forced-colors:active){.tp,.czb{border:1px solid}}
</style>`);
})();
