/* "Got a profit boost?" on Home, under the open bets. [Dec 26, 2026: Mark bets at Caesars for its boosts]
   A closed row until it is opened. Pick the size of the boost and how many bets go on the slip: it shows the open bets the boost is worth most on, in start-time order, what the slip pays and
   what a unit on it is worth on average. One bet a game, so the legs have nothing to do with each other. Chances are the model's, cut back to what we plan on live
   (KEEP: the share of a model's edge that is left when its average bet is held to the return in ways.js, PLAN). Worth of a slip that pays D for 1 and wins with
   chance P, with a boost b on the profit: P x (1 + (D - 1) x (1 + b)) - 1. Real prices 2022-23 to Dec 21, 2026: a 25% boost added 0.14u a unit on the day's
   likeliest hoops bet, 0.26u on the two likeliest as a parlay, 0.35u on three. The button fills the slip (tap.js).
   Link: #boost. Switch: boost in flags.js. */
(function () {
  "use strict";
  const F = window.NCSUN_FLAGS || {}; if (!F.boost) return;
  const U = NCSUN.u, { $, esc, am, timeTxt, dateTxt, etToday, addDays } = U, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dec = o => o == null ? 21 / 11 : o > 0 ? 1 + o / 100 : 1 + 100 / -o;
  const KEEP = { ncaab: .8, nfl: .8, ufc: .5, cbase: .5 }, SIZES = [25, 33, 50, 100], MAX = 4, KEY = "ncsun_boost";
  const S = { b: 33, n: 0, sp: "", open: false }; try { const j = JSON.parse(localStorage.getItem(KEY) || "{}"); if (SIZES.includes(j.b)) S.b = j.b; if (j.n >= 1 && j.n <= MAX) S.n = j.n; S.open = j.open === true } catch (e) { }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ b: S.b, n: S.n, open: S.open })) } catch (e) { } };
  const chance = r => { const f = clamp(1 / dec(r.o) - .0238, .02, .97); return r.p > 0 && r.p < 1 ? clamp(f + (KEEP[r.sport] ?? .5) * (r.p - f), .02, .97) : null };
  const uTxt = v => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}u`, oneIn = p => p > .45 ? "about every other time" : `about 1 time in ${Math.round(1 / p)}`, amOf = D => am(D >= 2 ? Math.round(100 * (D - 1)) : -Math.round(100 / (D - 1))), clean = s => String(s || "").replace(/ @ /g, " at ");

  // the open bets a slip can be made of: not started, with a win chance, one a game
  function pool() {
    const b = NCSUN.board, last = addDays(etToday(), 1), G = new Map(); if (!b) return [];
    b.bets().filter(r => r.d && r.d <= last && !r.paper && b.stand(r).ph === "wait" && !(NCSUN.byId[r.sport] || {}).hand).forEach(r => { const p = chance(r); if (p == null) return; const s = NCSUN.byId[r.sport], k = r.sport + "|" + (s && s.gameKey && s.gameKey(r) || [r.d, r.t, r.ev].join("|")), x = { r, p, d: dec(r.o) }, y = G.get(k); if (!y || x.p * x.d > y.p * y.d) G.set(k, x) });
    return [...G.values()] }
  const worth = (L, b) => { let P = 1, D = 1; L.forEach(x => { P *= x.p; D *= x.d }); return { P, D, v: P * (1 + (D - 1) * (1 + b)) - 1, v0: P * D - 1 } };
  // the n bets that make the boost worth most: every combination of the dozen best ones
  function best(X, n, b) {
    if (X.length < n) return null; const T = X.slice().sort((a, c) => worth([c], b).v - worth([a], b).v).slice(0, 12); let top = null; const go = (i, L) => { if (L.length === n) { const w = worth(L, b); if (!top || w.v > top.v + 1e-12) top = { ...w, L: L.slice() }; return } for (let k = i; k <= T.length - (n - L.length); k++) { L.push(T[k]); go(k + 1, L); L.pop() } }; go(0, []); return top }

  const btn = (on, a, t, x = "") => `<button type="button" class="chip" aria-pressed="${on}" ${a}${x}>${t}</button>`;
  function leg({ r }) {
    const today = etToday(), day = r.d === today ? "" : r.d === addDays(today, 1) ? "Tomorrow, " : dateTxt(r.d).split(",")[0] + ", ", ev = clean(r.ev).replace(/ · .*$/, ""), tot = /^(Over|Under) [\d.]+$/.test(r.pick), full = !tot && ev.includes(r.pick.replace(/ [+-−]?[\d.]+$/, "")), book = r.bk && r.bk !== "Caesars";
    return `<li><time>${day}${r.t ? esc(timeTxt(r.t)) : "time not set"}</time><span><b>${esc(NCSUN.board.shortPick(r))}</b><small>${esc(tot || r.sport === "nfl" || full ? ev : r.sport === "ufc" ? String(r.detail || "").split(" · ")[0] : ev)}${r.limit ? ` · ${esc(r.limit.replace(/^Take (.+) or better$/, "Good to $1").replace(/^Good/, "good"))}` : ""}</small></span><em>${am(r.o)}${book ? `<small>${esc(r.bk)}</small>` : ""}</em></li>` }
  function html(X) {
    const b = S.b / 100, sports = [...new Set(X.map(x => x.r.sport))], Y = S.sp && sports.includes(S.sp) ? X.filter(x => x.r.sport === S.sp) : X, R = [1, 2, 3, 4].map(n => best(Y, n, b)), have = R.filter(Boolean).length, n = Math.min(S.n || 3, have), W = R[n - 1], top = Math.max(...R.filter(Boolean).map(x => x.v), .01), short = id => (NCSUN.byId[id] || {}).short || id;
    const L = W.L.slice().sort((a, c) => NCSUN.board.byStart(a.r, c.r)), other = L.some(x => x.r.bk && x.r.bk !== "Caesars"), more = have < 3 && sports.includes("ncaab") ? " More hoops bets go up about 9:05 PM and 5:15 AM." : "";
    const go = NCSUN.tap ? NCSUN.tap.slip(L.map(x => x.r)) : "", bets = k => `${k} ${k > 1 ? "bets" : "bet"}`;
    return `<details class="more bst"${S.open ? " open" : ""}><summary>Got a profit boost?<span>${n > 1 ? `On a slip of ${n}` : "On one bet"} a ${S.b}% boost is worth about ${uTxt(W.v)} a unit</span></summary><div class="inner"><p class="note">Pick its size. These are the open bets it is worth most on, and what a unit on them is worth on average.</p>
      <div class="bst-r" role="group" aria-label="Size of the boost">${SIZES.map(z => btn(z === S.b, `data-bz="${z}"`, z + "%")).join("")}</div>${sports.length > 1 ? `<div class="bst-r" role="group" aria-label="Which bets">${btn(!S.sp || !sports.includes(S.sp), 'data-bs=""', "Any sport")}${sports.map(s => btn(s === S.sp, `data-bs="${esc(s)}"`, esc(short(s)))).join("")}</div>` : ""}
      <div class="bst-n" role="group" aria-label="How many bets on the slip">${R.map((x, i) => `<button type="button" aria-pressed="${i + 1 === n}" data-bn="${i + 1}"${x ? "" : " disabled"} aria-label="${bets(i + 1)}${x ? `, worth ${uTxt(x.v)} a unit` : ", not enough open bets"}"><b>${x ? uTxt(x.v) : "–"}</b><i><u style="--h:${x ? Math.max(4, 100 * x.v / top).toFixed(1) : 0}%"></u></i><span>${bets(i + 1)}</span></button>`).join("")}</div>
      <ol class="bst-l">${L.map(leg).join("")}</ol>
      <p class="bst-s">${n > 1 ? "Together they pay" : "It pays"} about <b>${amOf(W.D)}</b>, <b>${amOf(1 + (W.D - 1) * (1 + b))}</b> with the boost. ${n > 1 ? `All ${["", "", "two", "three", "four"][n]} come in` : "It comes in"} ${oneIn(W.P)}. On average a unit on it is worth <b class="${W.v >= 0 ? "pos" : "neg"}">${uTxt(W.v)}</b>${n > 1 ? `, against ${uTxt(R[0].v)} with the boost on one bet` : ""}.</p>${go}
      <p class="note">${go ? (n > 1 ? "On the slip choose Parlay and turn the boost on. " : "Turn the boost on there. ") : ""}${n > 1 ? "One bet a game, so one result doesn't change the next. " : ""}${other ? "A price from another book: check that yours has the same number. " : ""}At the win rates we plan on, below the models' own. Some boosts need a certain sport or number of bets. Not part of the record.${more}</p></div></details>` }
  let el = null;
  function paint(force) {
    if (!el) return; const X = pool(); el.hidden = !X.length; if (!X.length) { el.innerHTML = ""; el._k = null; return }
    const k = [S.b, S.n, S.sp, X.map(x => x.r.id + x.r.o + x.p.toFixed(3)).join("|")].join("~"); if (!force && el._k === k) return; el._k = k; const f = document.activeElement, was = f && el.contains(f) ? ["bz", "bn", "bs"].map(a => f.dataset[a] != null ? `[data-${a}="${f.dataset[a]}"]` : "").join("") : ""; el.innerHTML = html(X); if (was) { const q = $(was, el); if (q) q.focus({ preventScroll: true }) } }
  NCSUN.boost = x => { if (!x) return; if (x !== el) { el = x; el.addEventListener("click", e => { const t = e.target.closest("[data-bz],[data-bn],[data-bs]"); if (!t) return; if (t.dataset.bz) S.b = +t.dataset.bz; if (t.dataset.bn) S.n = +t.dataset.bn; if (t.dataset.bs != null) S.sp = t.dataset.bs; keep(); paint(true) }); el.addEventListener("toggle", e => { if (e.target.matches && e.target.matches(".bst") && e.target.open !== S.open) { S.open = e.target.open; keep() } }, true) } paint() };
  NCSUN.boostGo = () => { if (NCSUN.at()[0] !== "home") NCSUN.go("home"); let n = 0; const t = setInterval(() => { const x = document.getElementById("hm-boost"), up = x && !x.hidden; if (!up && ++n < 30) return; clearInterval(t); if (up) { S.open = true; const d = x.querySelector(".bst"); if (d) d.open = true } if (up) scrollTo({ top: x.getBoundingClientRect().top + scrollY - 90, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); else if (NCSUN.sheet) NCSUN.sheet("bst-no", `<h2>No open bets <em>right now</em></h2><p>The slip is made from bets that haven't started. Hoops bets go up about 9:05 PM for the next day and at 5:15 AM; NFL bets about an hour before kickoff.</p>`, { label: "Boost" }) }, 200) };
  NCSUN.boostKit = { best, worth, chance, pool };      // for the tests

  document.head.insertAdjacentHTML("beforeend", `<style id="boost-css">
#hm-boost{order:1}#hm-boost[hidden]{display:none}.bst{min-width:0}.bst>.inner{gap:14px}.bst .tp.wide{max-width:none}
.bst-r{display:flex;flex-wrap:wrap;gap:6px}.bst-r .chip{min-width:52px;justify-content:center;text-align:center;font-weight:700}
.bst-n{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.bst-n button{display:grid;gap:5px;justify-items:center;background:none;border:0;border-radius:10px;padding:7px 2px 8px;color:var(--ink);cursor:pointer;font:inherit;min-width:0}.bst-n button[aria-pressed="true"]{background:var(--panel2);box-shadow:inset 0 0 0 2px var(--cobalt)}.bst-n button:disabled{opacity:.45;cursor:default}
.bst-n b{font:800 14px/1 var(--body);font-variant-numeric:tabular-nums;white-space:nowrap}.bst-n i{display:flex;align-items:flex-end;width:70%;height:58px;border-bottom:2px solid var(--ink)}.bst-n u{display:block;width:100%;height:var(--h);border-radius:5px 5px 0 0;background:var(--ink2);opacity:.45;text-decoration:none;transition:height .35s cubic-bezier(.3,.8,.2,1)}.bst-n [aria-pressed="true"] u{background:var(--win);opacity:1}.bst-n span{font-weight:700;font-size:13px;color:var(--ink2);line-height:1.1}.bst-n [aria-pressed="true"] span{color:var(--ink)}
.bst-l{list-style:none;margin:0;padding:0;border:2px dashed var(--line);border-radius:12px}.bst-l li{display:grid;grid-template-columns:84px minmax(0,1fr) auto;gap:4px 12px;align-items:baseline;padding:10px 14px}.bst-l li+li{border-top:2px dashed var(--line)}.bst-l time{font-size:13px;font-weight:700;color:var(--ink2);line-height:1.25}.bst-l b{font-weight:800;font-size:15.5px;line-height:1.25}.bst-l small{display:block;font-size:13px;color:var(--ink2);line-height:1.35}.bst-l em{font:800 15px/1.2 var(--body);font-style:normal;text-align:right;font-variant-numeric:tabular-nums}.bst-l em small{font-weight:600;font-size:12px}
.bst-s{margin:0;font-size:15px}.bst-s b{font-weight:800;font-variant-numeric:tabular-nums}.bst-s b.pos{color:var(--win)}.bst-s b.neg{color:var(--loss)}.bst .note{margin:0}
.bst-no .sh-in{display:grid;gap:10px}
@media (max-width:400px){.bst-l li{grid-template-columns:74px minmax(0,1fr) auto;gap:4px 9px;padding:10px 11px}.bst-n{gap:5px}.bst-n b{font-size:13px}}
</style>`);
})();
