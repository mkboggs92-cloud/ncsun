/* The NFL page while games are on: every open bet shows the score and clock, its count so far and where that is heading, and its chance to win now, like on Home;
   a finished one shows won or lost before the official grade. Before kickoff it names the channel. [Dec 24, 2026]
   Draws from outside on the rows sports/nfl.js makes (.nf-bet), with what Home knows (NCSUN.board), so that file stays as it is. Switch: pulse in flags.js. */
(function () {
  "use strict";
  const F = window.NCSUN_FLAGS || {}; if (!F.pulse) return; const U = NCSUN.u, { $, esc, am, fmtU, sgn } = U, BE = 11 / 21, RES = { W: "Won", L: "Lost", P: "Push" }, plain = s => String(s || "").replace(/\u00a0/g, " ").trim(); let asked = 0;
  // the bet behind a row: player and game, and the line when he has two
  const find = el => { const t = q => plain(($(q, el) || {}).textContent), n = t(".who>b"), gm = t(".who>small"), b = t(".who>span").toLowerCase(), L = NCSUN.board.bets().filter(r => r.sport === "nfl" && !r.r && plain(r.raw.pk) === n && gm.startsWith(r.raw.gm)); return L.length < 2 ? L[0] : L.find(r => b.includes(`${r.raw.sd} ${r.raw.ln}`)) };
  const set = (x, h) => { if (x && x._h !== h) { x._h = h; x.innerHTML = h } };
  function draw() {
    const B = NCSUN.board; if (!B || document.hidden || NCSUN.at()[0] !== "nfl") return; const rows = document.querySelectorAll("#nfl-card .nf-bet:not(.w):not(.l):not(.p)"); if (!rows.length) return; let on = false;
    rows.forEach(el => { const r = el._bet && !el._bet.r && NCSUN.board.bets().includes(el._bet) ? el._bet : el._bet = find(el); if (!r) return; const st = B.stand(r), l = st.l || {}, px = $(".px", el), sub = $(".who>small", el), live = st.ph === "live" && st.l; if (st.ph === "live") on = true;
      if (!live && st.ph !== "done") { const tv = st.ph === "wait" && NCSUN.tvTag ? NCSUN.tvTag(r) : ""; if (tv && !$(".tvt", sub)) sub.insertAdjacentHTML("beforeend", tv); return }
      el.classList.add("pulse"); set(sub, `${esc(l.score || r.raw.gm)} · <i class="on">${esc(l.txt || "Final")}</i>${live && NCSUN.tvTag ? NCSUN.tvTag(r) : ""}`);
      set(px, st.res ? `<b class="${st.res === "W" ? "pos" : st.res === "L" ? "neg" : ""}">${RES[st.res]}</b><span>${esc(l.now || "")}</span><small>${st.ph === "done" ? fmtU(st.pl || 0) : `${am(r.o)} ${esc(r.bk)}`}</small>` : l.win != null ? `<b class="${l.win >= BE ? "pos" : "neg"}">${l.win > .995 ? "99+" : l.win < .005 ? "&lt;1" : Math.round(100 * l.win)}%</b><span>to win now</span><small>worth $${Math.round(l.worth || 0)} per $100</small>` : `<b>${esc(l.now || am(r.o))}</b><span>${l.now ? "so far" : esc(r.bk)}</span>`);
      let bar = ""; try { bar = live && !st.res && NCSUN.gfx ? NCSUN.gfx.strip(r, l) || "" : "" } catch (e) { } let x = $(".nf-now", el); if (!bar) { if (x) x.remove(); return } if (!x) { x = document.createElement("div"); x.className = "nf-now"; $("summary", el).appendChild(x) } set(x, bar) });
    if (on && !F.dock && Date.now() - asked > 45e3) { asked = Date.now(); B.pull().then(draw).catch(() => { }) } }      // the live bar asks for the scores; without it this page does
  setInterval(draw, 2500); document.addEventListener("click", () => setTimeout(draw, 150)); addEventListener("popstate", () => setTimeout(draw, 150)); document.addEventListener("visibilitychange", draw);
  document.head.insertAdjacentHTML("beforeend", `<style id="pulse-css">
#nfl-card .nf-bet .nf-now{grid-column:1/-1;margin-top:6px}#nfl-card .nf-bet .who small .tvt{margin-left:9px;font:700 12.5px/1 var(--body);color:var(--ink2)}#nfl-card .nf-bet.pulse .px b{font:400 23px/1.15 var(--display)}#nfl-card .nf-bet.pulse .px .pos{color:var(--win)}#nfl-card .nf-bet.pulse .px .neg{color:var(--loss)}
</style>`);
})();
