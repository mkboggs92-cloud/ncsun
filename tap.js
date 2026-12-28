/* One tap to the bet slip. [Dec 26, 2026]
   With every line the PC also saves the books' own bet-slip links (ncsun/betlinks.py, no extra credits). Here they sit where the book's name was: under the price on Home and the
   hoops cards, in a bet's sheet, on the boost finder, and as one button for the whole card. On an iPhone they open the book's app, anywhere else its website; slip.html does the
   same for the emails. Caesars' link stays the same when its number moves, so the slip shows the number of that moment; DraftKings' and FanDuel's belong to one number.
   Nothing is placed: he types the stake and places it. No link: once the game is on, past "good to", or when the PC had none; then everything looks as before. Switch: tap in flags.js. */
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
  // several bets of one book on one slip, or null when one of them has no link or belongs to another book
  const join = rs => { const L = rs.map(of); return L.length && L.every(l => l && l.b === L[0].b) ? { b: L[0].b, x: L.flatMap(l => l.x) } : null };
  // one button a book for books with two or more open bets: [link, how many of the book's bets have one, how many there are, the book's name]
  function groups(rs) {
    const G = new Map(); rs.forEach(r => { if (!r.r && r.start && r.start.getTime() > Date.now()) { if (!G.has(r.bk)) G.set(r.bk, []); G.get(r.bk).push(r) } });
    return [...G.entries()].map(([bk, x]) => { const L = x.map(of).filter(Boolean); return L.length > 1 && L.every(y => y.b === L[0].b) ? [{ b: L[0].b, x: L.flatMap(y => y.x) }, L.length, x.length, bk] : null }).filter(Boolean) }
  const many = (n, of) => `Load ${n < of ? `${n} of ${of}` : n === 2 ? "both" : "all " + n}`;
  const load = rs => { const g = groups(rs); return g.length ? `<div class="tp-all">${g.map(([l, n, of, bk]) => link(l, `${many(n, of)} ${bk} bets`, "fill wide")).join("")}<p class="note">Place them as singles, 1 unit each, not as a parlay. The slip shows the number of that moment: skip one that is past its “good to”.</p></div>` : "" };
  // the same for the row of buttons under Home's list: hoops only, NFL bets are loaded by kickoff on their own page
  const all = rs => { const h = rs.filter(r => r.sport === "ncaab"), mix = h.length < rs.length ? " hoops" : ""; return groups(h).map(([l, n, of, bk]) => link(l, `${many(n, of)}${mix} in ${bk}`, "fill pill")).join("") };
  // UFC's picks bring their own link inside their text (sports/ufc.js, goLink): on Home it goes into the button, where the other bets have theirs
  const GO = /(?: · )?<a class="go" href="([^"]+)"[^>]*>([^<]*)<\/a>/, own = r => { const m = !r.r && GO.exec(r.extra || ""), b = m && Object.values(BK).find(b => m[2].includes(b.name)); return b ? { href: m[1], say: m[2], name: b.name } : null };
  NCSUN.tap = { of, join, load, all, parse, text: r => own(r) ? r.extra.replace(GO, "") : r.extra || "",
    mini: (r, label) => { const l = of(r), g = l ? null : own(r); return g ? `<a class="tp" href="${g.href}" rel="noopener" aria-label="${g.say}: ${esc(r.pick)}">${g.name}</a>` : l ? link(l, label || BK[l.b].name, "", `${label || BK[l.b].name}: open ${r.pick} on the bet slip`) : "" },
    slip: (rs, cls) => { const l = join(rs); return l ? link(l, rs.length > 1 ? `Open this slip in ${BK[l.b].name}` : `Open it in ${BK[l.b].name}`, cls || "fill wide") : "" } };
  // in a bet's sheet, under its headline: gone by itself once the game starts
  NCSUN.tapInto = (el, r) => { if (!el) return; const g = own(r), h = NCSUN.tap.slip([r]) || (g ? `<a class="tp fill wide" href="${g.href}" rel="noopener">${g.say}</a>` : ""); if (el._h !== h) { el._h = h; el.innerHTML = h } };
  document.head.insertAdjacentHTML("beforeend", `<style id="tap-css">
.tp{position:relative;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;border-radius:9px;padding:9px 11px;color:var(--cobalt);box-shadow:inset 0 0 0 1.5px var(--cobalt);font:700 13px/1 var(--body);letter-spacing:0;text-align:center;text-decoration:none;white-space:nowrap}
.tp::after{content:"";position:absolute;inset:-7px}.tp:hover{background:color-mix(in srgb,var(--cobalt) 9%,transparent)}.tp:active{transform:translate(1px,1px)}
.tp.fill{background:var(--cobalt);color:var(--cobalt-ink);box-shadow:none}.tp.fill:hover{filter:brightness(1.07)}.tp.wide{display:flex;width:100%;padding:15px 14px;font-size:15.5px}
.tp.pill{border-radius:999px;padding:13px 18px;font-weight:800;font-size:13px}
.tp-all{display:grid;gap:8px;margin:0 0 16px;max-width:520px}.tp-all .note{margin:0}
.hm-px .tp{margin-top:5px;font-size:13px}.bs-tap:empty{display:none}.bs-tap{margin:2px 0 14px;max-width:420px}.hc-price .tp{padding:8px 11px}
@media (forced-colors:active){.tp{border:1px solid}}
</style>`);
})();
