/* What ties the tabs together: page changes, the section tabs, "next" links, the live bar, the sheet that opens for any bet, keyboard and swipe.
   [Dec 24, 2026] Loaded after app.js and before the sports. Every part has a switch in flags.js; app.js works without this file. */
(function () {
  "use strict";
  const F = window.NCSUN_FLAGS || {}, U = NCSUN.u, { $, esc, fmtU, am, sgn, dateTxt, timeTxt, etToday, addDays, plural } = U;
  const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches, phone = () => innerWidth < 641, root = document.documentElement;
  const RES = { W: "Won", L: "Lost", P: "Push" }, clean = s => String(s || "").replace(/ @ /g, " at ");
  const spOf = r => NCSUN.byId[r.sport] || {}, nameOf = s => String(s.name || "").replace(/^College B/, "College b");
  const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>', ARR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5"/></svg>';
  if (F.flow) root.classList.add("flow");

  // ---------------------------------------------------------------- page changes
  const order = () => ["home", ...NCSUN.sports.filter(s => !s.hidden).map(s => s.id), "get"], stopsOf = id => [...document.querySelectorAll(`#${id} nav.stops button`)].map(b => b.dataset.view);
  if (F.flow) NCSUN.transit = (run, to) => {
    if (calm() || document.hidden || !document.startViewTransition || $("dialog[open]")) return run();
    const [s0, v0] = NCSUN.at(), o = to.same ? stopsOf(to.sport) : order(), a = o.indexOf(to.same ? v0 : s0), b = o.indexOf(to.same ? to.view || o[0] : to.sport);
    root.dataset.vt = b < a ? "back" : "fwd";
    try {
      const t = document.startViewTransition(async () => { run(); const sp = NCSUN.byId[to.sport]; if (sp) await Promise.race([NCSUN.data(sp).then(() => new Promise(r => setTimeout(r))), new Promise(r => setTimeout(r, 160))]) });
      const end = () => { delete root.dataset.vt }; t.ready.catch(() => { }); t.finished.then(end, end) } catch (e) { delete root.dataset.vt; run() } };

  // ---------------------------------------------------------------- the end of a page leads to the next one
  if (F.flow) NCSUN.nextUp = (sp, stops, s, label) => {
    const on = NCSUN.sports.filter(x => !x.hidden || x === sp), i = stops.indexOf(s), j = on.indexOf(sp), nx = stops[i + 1], pv = stops[i - 1], ns = on[j + 1];
    const to = nx ? [`${sp.id}-${nx}`, "Next", label(nx)] : ns ? [ns.id, "Next model", nameOf(ns)] : ["home", "Back to", "Home"], from = pv ? [`${sp.id}-${pv}`, label(pv)] : null;
    return `<nav class="pgnx" aria-label="Next page">${from ? `<button type="button" class="pv" data-go="${from[0]}">${ARR}<span>${esc(from[1])}</span></button>` : "<span></span>"}<button type="button" class="nx" data-go="${to[0]}"><small>${to[1]}</small><b>${esc(to[2])}</b>${ARR}</button></nav>` };

  // ---------------------------------------------------------------- sheets: one look for everything that opens over a page
  let nSheet = 0, mute = 0; const openNow = [];
  function sheet(cls, html, opt = {}) {
    const d = document.createElement("dialog"); d.className = "sheet " + cls; d.id = "sheet" + ++nSheet; d.setAttribute("aria-label", opt.label || "Details");
    d.innerHTML = `<div class="sh-bar"><i aria-hidden="true"></i><span class="sh-nav"></span><button type="button" class="sh-x" aria-label="Close">${X}</button></div><div class="sh-in"></div>`;
    const body = $(".sh-in", d); body.innerHTML = html; document.body.appendChild(d);
    let gone = false; const back = document.activeElement;
    const close = fromPop => { if (gone) return; gone = true; openNow.splice(openNow.indexOf(o), 1); d.classList.add("bye"); const done = () => { try { d.close() } catch (e) { } d.remove(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }) }; calm() ? done() : setTimeout(done, 190);
      if (fromPop !== true && history.state && history.state.sheet === d.id) { mute++; history.back() } if (opt.onClose) opt.onClose() };
    const o = { d, body, close, nav: $(".sh-nav", d) }; openNow.push(o);
    $(".sh-x", d).onclick = close; d.addEventListener("cancel", e => { e.preventDefault(); close() }); d.addEventListener("click", e => { if (e.target === d) close() });
    history.pushState({ sheet: d.id }, "", location.href); d.showModal(); d.tabIndex = -1; if (!opt.focus) d.focus({ preventScroll: true });
    // phones: pull it down to close
    let y0 = null, dy = 0; const pull = e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); d.style.transform = `translateY(${dy}px)` };
    const start = e => { if (phone() && (e.target.closest(".sh-bar") || body.scrollTop <= 0 && !e.target.closest("svg,canvas,input,.tbl"))) { y0 = e.touches[0].clientY; dy = 0 } };
    d.addEventListener("touchstart", start, { passive: true }); d.addEventListener("touchmove", e => { if (y0 != null && !e.target.closest(".sh-bar") && body.scrollTop > 0) { y0 = null; d.style.transform = ""; return } pull(e) }, { passive: true });
    d.addEventListener("touchend", () => { if (y0 == null) return; y0 = null; if (dy > 90) close(); else { d.style.transition = "transform .2s"; d.style.transform = ""; setTimeout(() => d.style.transition = "", 220) } });
    return o }
  NCSUN.sheet = sheet;
  addEventListener("popstate", () => { if (mute) { mute--; return } const o = openNow[openNow.length - 1]; if (o) o.close(true) });
  document.addEventListener("click", e => { if (e.target.closest("dialog.sheet [data-go]")) openNow.slice().forEach(o => o.close(true)) }, true);      // a link inside a sheet leads away from it

  // ---------------------------------------------------------------- any bet: what it was, how it went, why, and the rest of that game
  const bn = r => String(r.pick || ""), when = r => r.d ? `${dateTxt(r.d)}${r.sim ? ", " + r.d.slice(0, 4) : ""}${r.t ? ", " + timeTxt(r.t) : ""}` : [(r.raw && r.raw.wk) || "", r.season].filter(Boolean).join(", ");
  const plainTxt = h => { const x = document.createElement("i"); x.innerHTML = h || ""; return x.textContent.replace(/\s+/g, " ").trim() };
  function stand(r) { return NCSUN.board ? NCSUN.board.stand(r) : { ph: r.r ? "graded" : "wait", res: r.r, pl: r.pl } }
  NCSUN.betLine = r => `${bn(r)}${/^(Over|Under) [\d.]+$/.test(bn(r)) || r.sport === "nfl" ? `, ${clean(r.ev)}` : ""}`;
  function betHTML(r) {
    const s = spOf(r), st = stand(r), l = st.l || {}, res = st.res, sub = r.sport === "ufc" ? plainTxt(r.detail) : r.sport === "nfl" ? clean(r.ev) : clean(r.ev) || plainTxt(r.detail);
    const right = res ? `<b class="${res === "W" ? "pos" : res === "L" ? "neg" : ""}">${RES[res] || esc(res)}</b><em class="${sgn(st.pl || 0)}">${fmtU(st.pl || 0)}</em>` : st.ph === "live" && l.win != null ? `<b class="${l.win >= .524 ? "pos" : "neg"}">${Math.round(100 * l.win)}%</b><em>to win now</em>` : `<b>${am(r.o)}</b><em>${esc(r.bk || "")}</em>`;
    const act = res && r.act ? (r.ref ? `${+r.act} points` : r.sport === "ncaab" && /^(\d+)-(\d+)$/.test(r.act) && /^(Over|Under)/.test(bn(r)) ? `${r.act.split("-").reduce((a, b) => +a + +b, 0)} points` : String(r.act)) : l.score || "";
    const facts = [act ? `<span>${st.ph === "live" ? `<b>${esc(l.txt || "Live")}</b> ` : res ? "Final " : ""}${esc(act)}</span>` : "", r.cl ? (r.cl.got === r.cl.closed ? `<span>Matched the close: ${esc(r.cl.got)}</span>` : `<span class="${sgn(r.clv)}">${r.clv > 0 ? "Beat the close" : r.clv < 0 ? "Missed the close" : "Matched the close"}: got ${esc(r.cl.got)}, closed ${esc(r.cl.closed)}</span>`) : ""].filter(Boolean).join("");
    return `<div class="bs-kick">${s.icon ? `<i>${s.icon}</i>` : ""}<span>${esc(nameOf(s))} · ${esc(when(r))}</span>${r.sim ? '<em>Backtest</em>' : r.ref ? "<em>Referee bet</em>" : ""}${!r.r && !r.sim && NCSUN.tvTag ? NCSUN.tvTag(r) : ""}</div>
      <div class="bs-head"><div><h2>${esc(bn(r))}</h2><p>${esc(sub)}</p></div><div class="bs-res">${right}</div></div><div class="bs-tap" data-tap></div>${facts ? `<div class="bs-facts">${facts}</div>` : ""}${res ? "" : '<div class="bs-do">'}${NCSUN.storyBtn ? NCSUN.storyBtn(r) : ""}<div data-mt-in></div>${res ? "" : "</div>"}<div data-line="wait"></div><div data-path></div><div data-ways></div><div data-line="on"></div><div class="bs-body" data-more></div>` }
  function moreHTML(r) {      // the same numbers and reasons as on the bet's own page; the closing sentence depends on whether anybody bet it
    let h = ""; try { h = NCSUN.betBody(r) } catch (e) { h = "" } const x = document.createElement("div"); x.innerHTML = h; const p = x.lastElementChild; if (p && p.matches("p.note")) p.remove();
    const stake = r.stake === .5 ? "½ unit" : r.stake === .25 ? "¼ unit" : "1 unit";
    return `${x.innerHTML}<p class="note">${r.sim ? "Simulated: what the rules would have bet, at a price that was really on the board. Nobody placed it." : r.paper ? "Tracked on paper, never bet." : `${stake} at ${am(r.o)}${r.bk && !spOf(r).hand ? " " + esc(r.bk) : ""}${r.posted ? `, posted ${esc(U.stampTxt(r.posted))} ET` : ""}. Graded at this price whatever the line did later.`}</p>` }
  async function mates(r) {      // other bets on the same game
    const s = spOf(r), rs = r.sim ? await NCSUN.record(s) : ((await NCSUN.data(s)) || {}), pool = r.sim ? rs : [...(rs.live || []), ...(rs.today || []).filter(x => !(rs.live || []).some(y => y.id === x.id))].filter(x => !x.paper);
    const g = x => x.raw && x.raw.gid != null ? String(x.raw.gid) : null; return pool.filter(x => x.id !== r.id && x.d && x.d === r.d && (x.ev === r.ev || g(x) && g(x) === g(r))).slice(0, 6) }
  const rowOf = r => { const st = stand(r), res = st.res; return `<li${NCSUN.tie(r)} class="${res || "q"}"><i>${res && RES[res] ? res : "·"}</i><span><b>${esc(NCSUN.betLine(r))}</b><small>${esc(when(r))}${r.act && res ? " · " + esc(plainTxt(r.ref ? +r.act + " points" : r.act)) : ""}</small></span><em class="${sgn(st.pl || 0)}">${res ? fmtU(st.pl || 0) : am(r.o)}</em></li>` };
  NCSUN.betList = rs => `<ul class="bl">${rs.map(rowOf).join("")}</ul>`;
  let cur = null;
  if (F.sheet) NCSUN.openBet = (r, list) => {
    if (!r) return; const fill = o => { const L = o.list, i = L.indexOf(o.r);
      o.sh.body.innerHTML = betHTML(o.r); o.sh.body.scrollTop = 0; $("[data-more]", o.sh.body).innerHTML = moreHTML(o.r);
      o.sh.nav.innerHTML = L.length > 1 && i >= 0 ? `<button type="button" class="pv" ${i ? "" : "disabled"} aria-label="Previous bet">${ARR}</button><small>${i + 1} of ${L.length}</small><button type="button" class="nx" ${i < L.length - 1 ? "" : "disabled"} aria-label="Next bet">${ARR}</button>` : "";
      const me = o.r; if (NCSUN.tapInto) NCSUN.tapInto($("[data-tap]", o.sh.body), me); if (NCSUN.pathInto) NCSUN.pathInto($("[data-path]", o.sh.body), me); if (NCSUN.ways) NCSUN.ways($("[data-ways]", o.sh.body), me); if (NCSUN.mineInto) NCSUN.mineInto($("[data-mt-in]", o.sh.body), me); if (NCSUN.lineInto) NCSUN.lineInto($(`[data-line="${stand(me).ph === "wait" ? "wait" : "on"}"]`, o.sh.body), me); if (NCSUN.whyInto) NCSUN.whyInto($("[data-more]", o.sh.body), me); clearInterval(o.iv); if (!me.r) o.iv = setInterval(() => { if (!o.sh.body.isConnected) return clearInterval(o.iv); if (document.hidden || o.r !== me) return; if (NCSUN.tapInto) NCSUN.tapInto($("[data-tap]", o.sh.body), me); if (NCSUN.ways) NCSUN.ways($("[data-ways]", o.sh.body), me); const mt = $("[data-mt-in]", o.sh.body); if (NCSUN.mineInto && mt && !mt.contains(document.activeElement)) NCSUN.mineInto(mt, me); const x = document.createElement("div"); x.innerHTML = betHTML(me); [".bs-head", ".bs-facts"].forEach(q => { const a = $(q, o.sh.body), b = $(q, x); if (a && b) { if (a.innerHTML !== b.innerHTML) a.replaceWith(b) } else if (b) $(".bs-head", o.sh.body).after(b) }) }, 15e3);
      mates(me).then(m => { if (o.r === me && m.length && o.sh.body.isConnected) o.sh.body.insertAdjacentHTML("beforeend", `<h3>${me.sport === "ufc" ? "Same card" : "Same game"}</h3>${NCSUN.betList(m)}`) }).catch(() => { }) };
    const L = (list && list.length ? list : [r]).filter(Boolean);
    if (cur && cur.sh.d.isConnected && !cur.sh.d.classList.contains("bye")) { cur.r = r; cur.list = L; fill(cur); return }
    const sh = sheet("bs", "", { label: "Bet: " + bn(r), onClose: () => cur = null }); cur = { sh, r, list: L }; const o = cur, step = k => { const j = o.list.indexOf(o.r) + k; if (o.list[j]) { o.r = o.list[j]; fill(o) } };
    sh.nav.addEventListener("click", e => { const b = e.target.closest("button"); if (b && !b.disabled) step(b.classList.contains("nx") ? 1 : -1) }); sh.body.addEventListener("click", e => { if (!e.target.closest("[data-story]") || !NCSUN.story) return; const x = o.r; sh.close(); setTimeout(() => NCSUN.story(x), 260) });
    sh.d.addEventListener("keydown", e => { if (e.target.closest("svg[tabindex],input,select")) return; if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1) }); fill(o) };
  if (F.sheet) {
    root.classList.add("sheets");
    document.addEventListener("click", e => { const x = e.target.closest("[data-bet]"); if (!x || e.target.closest("a,button:not([data-bet]),summary,input,select") || String(getSelection()).length > 2) return; const box = x.closest("[data-bets],ul,ol,table,.books,.brows,.hc-pips,.nf-pips,section") || x.parentElement, L = [...box.querySelectorAll("[data-bet]")].map(y => NCSUN.byRef(+y.dataset.bet)); NCSUN.openBet(NCSUN.byRef(+x.dataset.bet), [...new Set(L)]) });
    const dress = () => document.querySelectorAll("[data-bet]:not([tabindex])").forEach(x => { x.tabIndex = 0; if (!/^(BUTTON|TR|LI)$/.test(x.tagName)) x.setAttribute("role", "button"); if (NCSUN.mineMark) NCSUN.mineMark(x) }); let due = 0;      // rows that open something can be reached with the keyboard
    new MutationObserver(() => { if (!due) due = setTimeout(() => { due = 0; dress() }, 250) }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("[data-bet]")) { e.preventDefault(); e.target.click() } }) }

  // ---------------------------------------------------------------- the live bar: what is on right now, on every tab but Home (which shows it all) and the page of the only sport that is on
  if (F.dock) {
    let dock = null, k = 0, sheetOpen = null, busy = false; const was = new Map(), moved = new Map(), name0 = document.title; const B = () => NCSUN.board, today = () => etToday();
    const scan = () => { const all = B().bets(), P = new Map(all.map(r => [r, stand(r)])), t = today(), near = all.filter(r => r.start && P.get(r).ph === "wait" && r.start - Date.now() < 45 * 6e4 && r.start - Date.now() > -2 * 36e5).sort(B().byStart), live = all.filter(r => P.get(r).ph === "live").sort(B().byStart); return { all, P, live, near, today: t } };
    const mini = (r, st) => { const l = st.l || {}; return st.res ? `<b class="${st.res === "W" ? "pos" : "neg"}">${RES[st.res]}</b>` : l.win != null ? `${swing(r)}<b class="${l.win >= .524 ? "pos" : "neg"}">${Math.round(100 * l.win)}%</b>` : l.now ? `<b>${esc(l.now)}</b>` : l.txt ? `<b>${esc(l.txt)}</b>` : "" };
    // a chance that has just jumped shows by how much
    const swing = r => { const m = moved.get(r.id); return m && Date.now() - m.t < 1e5 && Math.abs(m.d) >= .06 ? `<em class="${m.d > 0 ? "pos" : "neg"}">${m.d > 0 ? "▲" : "▼"}${Math.round(100 * Math.abs(m.d))}</em>` : "" }, note = S => { S.live.forEach(r => { const w = (S.P.get(r).l || {}).win; if (w == null) return; const p = was.get(r.id); if (p != null && Math.abs(w - p) > .004) moved.set(r.id, { d: w - p, t: Date.now() }); was.set(r.id, w) }); document.title = S.live.length ? `${S.live.length} live · ${name0}` : name0 };
    const paint = () => { if (!B()) return; const S = scan(), [at] = NCSUN.at(), only = new Set(S.live.concat(S.near).map(r => r.sport)), show = (S.live.length || S.near.length) && at !== "home" && !(only.size === 1 && only.has(at) && NCSUN.at()[1] === "card");
      if (!show) { if (dock) { dock.remove(); dock = null; root.classList.remove("docked") } return }
      if (!dock) { dock = document.createElement("button"); dock.type = "button"; dock.id = "dock"; dock.onclick = tonight; document.body.appendChild(dock); root.classList.add("docked") }
      const n = S.live.length, up = S.live.filter(r => { const l = S.P.get(r).l || {}; return l.res === "W" || l.win >= .524 }).length, known = S.live.filter(r => { const l = S.P.get(r).l || {}; return l.res || l.win != null }).length, cur = (n ? S.live : S.near)[k % (n || S.near.length)], st = S.P.get(cur), mins = Math.round((cur.start - Date.now()) / 6e4);
      const html = `<span class="dk-n">${n ? `<i></i>${n} live` : "Next"}</span><span class="dk-b"><span>${esc(B().shortPick(cur))}</span>${n ? mini(cur, st) : `<b>${mins > 0 ? `in ${mins} min` : "now"}</b>`}</span>${n > 1 && known === n ? `<span class="dk-u">${up} of ${n} ahead</span>` : ""}`;
      if (dock.dataset.h !== html) { dock.dataset.h = html; dock.innerHTML = html; dock.setAttribute("aria-label", `${n ? n + " bets live" : "Next bet"}. Open tonight's bets`) } };
    const fill = () => { if (!sheetOpen || !B()) return; const S = scan(), open = S.all.filter(r => ["wait", "live"].includes(S.P.get(r).ph) && (r.d || "") <= addDays(S.today, 1)).sort(B().byStart), fin = S.all.filter(r => r.d === S.today && ["graded", "done", "over"].includes(S.P.get(r).ph)).sort(NCSUN.byTime).reverse();
      const keep = sheetOpen.body.scrollTop, on = new Set([...sheetOpen.body.querySelectorAll("details[open][data-k]")].map(x => x.dataset.k)); const nl = S.live.length, nw = open.length - nl; sheetOpen.nav.innerHTML = `<h2 class="tn-h">${nl ? `${nl} live <em>now</em>` : open.length ? "Coming <em>up</em>" : "All <em>done</em>"}</h2>${nl && nw ? `<small>${nw} to come</small>` : ""}${nl && NCSUN.liveBoard ? '<button type="button" class="ghost" data-board>Board</button>' : ""}`; sheetOpen.body.innerHTML = `${B().boardHTML(open, S.today)}${fin.length ? B().dayHTML(S.today, fin, "Finished today", 30) : ""}`; sheetOpen.body.querySelectorAll("details[data-k]").forEach(x => { if (on.has(x.dataset.k)) x.open = true }); sheetOpen.body.scrollTop = keep };
    const tonight = () => { B().css(); sheetOpen = sheet("tn", "", { label: "Tonight's bets", onClose: () => sheetOpen = null }); fill() };
    const loop = async () => { if (document.hidden || !B() || busy) return; busy = true; try { if (NCSUN.at()[0] !== "home" || sheetOpen) { const S = scan(); if (S.live.length || S.near.length) await B().pull() } } catch (e) { console.error("dock", e) } busy = false; note(scan()); paint(); fill() };
    NCSUN.dock = { paint, tonight, loop }; 
    addEventListener("load", () => { Promise.all(NCSUN.sports.filter(s => !s.hidden).map(s => NCSUN.data(s))).then(() => { loop(); setInterval(() => { k++; paint() }, 4200); setInterval(loop, 45e3) }) });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) loop() }); document.addEventListener("click", () => setTimeout(paint, 60)); addEventListener("popstate", () => setTimeout(paint, 60)) }

  // ---------------------------------------------------------------- things that are not a page: the same names on a button (data-act), in Ask and as a link (#board, #mybets, #replay=2026-12-19, #game=HOU@PHI, #ride)
  const ACT = { alerts: () => NCSUN.bellGo && NCSUN.bellGo(), boost: () => NCSUN.boostGo && NCSUN.boostGo(), women: () => NCSUN.womenGo && NCSUN.womenGo(), halftime: () => NCSUN.halfGo && NCSUN.halfGo(), bowls: () => { NCSUN.go("cfb", "card"); let n = 0; const t = setInterval(() => { const e = document.querySelector("#cfb-card .bwl .bwl-w"); if (e || ++n > 40) clearInterval(t); if (e) scrollTo({ top: e.parentElement.getBoundingClientRect().top + scrollY - 130, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }) }, 200) }, season: v => NCSUN.recap && NCSUN.recap(String(v || "").toLowerCase()), story: v => { if (!NCSUN.story) return; if (/^(nfl|ufc|cbase)$/.test(v)) return NCSUN.story(null, v); const [d, n] = String(v || "").split("|"), rs = d && NCSUN.board ? NCSUN.board.bets().filter(r => r.sport === "ncaab" && r.d === d) : []; NCSUN.story(n ? rs.find(r => (r.pick + " " + r.ev).toLowerCase().includes(n.toLowerCase())) : rs[0]) }, board: () => NCSUN.liveBoard && NCSUN.liveBoard(), mybets: () => NCSUN.mine && NCSUN.mine.list(), replay: d => { const x = d || NCSUN.replayDay && NCSUN.replayDay(); if (x && NCSUN.replay) NCSUN.replay(x) }, game: g => NCSUN.nflGame && NCSUN.nflGame(String(g || "").toUpperCase().replace(/\s*@\s*/, " @ ")), lastbet: () => { const b = NCSUN.board, rs = b ? b.bets().filter(r => b.stand(r).res && r.d).sort(NCSUN.byTime).slice(-20).reverse() : [], r = rs.find(x => x.sport === "ncaab" && x.p > 0) || rs[0]; if (r) NCSUN.openBet(r, rs.filter(x => x.d === r.d)) }, road: () => { NCSUN.go("ncaab", "live"); let n = 0; const t = setInterval(() => { const x = $("#ncaab .rd"); if (x || ++n > 30) { clearInterval(t); if (x) scrollTo({ top: x.getBoundingClientRect().top + scrollY - 130, behavior: calm() ? "instant" : "smooth" }) } }, 200) }, ride: () => { if (NCSUN.at()[0] !== "home") NCSUN.go("home"); let n = 0; const t = setInterval(() => { const b = $(".gx-go:not([hidden])"); if (b || ++n > 30) { clearInterval(t); if (b) b.click() } }, 200) } };
  NCSUN.act = s => { const [k, v] = String(s).split("="); if (ACT[k]) ACT[k](v) };
  document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (!b) return; e.preventDefault(); const on = openNow.length; openNow.slice().forEach(o => o.close()); setTimeout(() => NCSUN.act(b.dataset.act), on ? 280 : 0) });
  const linked = () => { let h = ""; try { h = decodeURIComponent(location.hash.slice(1)) } catch (e) { } const k = h.split("=")[0]; if (!ACT[k] || k === "ask") return; history.replaceState(null, "", location.pathname + location.search); Promise.all(NCSUN.sports.filter(s => !s.hidden).map(s => NCSUN.data(s))).then(() => setTimeout(() => NCSUN.act(h), 350)) };
  if (F.sheet) { addEventListener("load", linked); addEventListener("hashchange", linked) }

  // ---------------------------------------------------------------- keyboard and swipe
  const typing = () => { const a = document.activeElement; return a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable) };
  const hop = k => { const o = order().filter(x => x !== "get"), i = o.indexOf(NCSUN.at()[0]); NCSUN.go(o[(i + k + o.length) % o.length]) };
  const turn = k => { const [s, v] = NCSUN.at(), o = stopsOf(s), j = o.indexOf(v) + k; if (o[j]) { NCSUN.go(s, o[j]); return true } return false };
  if (F.flow) {
    addEventListener("keydown", e => {
      if (e.defaultPrevented || e.altKey) return; const key = e.key;
      if ((e.ctrlKey || e.metaKey) && key.toLowerCase() === "k") { if (NCSUN.ask) { e.preventDefault(); NCSUN.ask() } return }
      if (e.ctrlKey || e.metaKey || typing() || $("dialog[open]")) return;
      if (key === "/" && NCSUN.ask) { e.preventDefault(); NCSUN.ask() } else if (/^[1-9]$/.test(key)) { const [s] = NCSUN.at(), v = stopsOf(s)[+key - 1]; if (v) NCSUN.go(s, v) } else if (key === "[") hop(-1); else if (key === "]") hop(1); else if (key === "h") NCSUN.go("home");
      else if (key === "?") sheet("ks", `<h2>Keyboard</h2><dl>${[["/", "Ask the record"], ["1 to 6", "Pages of this tab"], ["[ and ]", "Previous and next tab"], ["h", "Home"], ["b", "Live board"], ...(F.mine ? [["m", "My bets"]] : []), ["← and →", "On a chart: one bet back or on. In a bet: the previous or next one"], ["Esc", "Close"]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`, { label: "Keyboard shortcuts" }) });
    // phones: a sideways swipe turns the page inside a tab. Not from the screen's edge (that is the browser's), not on anything that scrolls or drags sideways itself.
    let p = null; const wide = x => { for (let y = x; y && y !== document.body; y = y.parentElement) if (y.scrollWidth > y.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(y).overflowX)) return true; return false };
    addEventListener("touchstart", e => { const t = e.touches[0]; p = e.touches.length === 1 && phone() && !$("dialog[open]") && t.clientX > 28 && t.clientX < innerWidth - 28 && !e.target.closest("svg,canvas,input,select,.tabbar,nav.stops,[data-noswipe]") && !wide(e.target) ? { x: t.clientX, y: t.clientY, t: Date.now() } : null }, { passive: true });
    addEventListener("touchend", e => { if (!p) return; const t = e.changedTouches[0], dx = t.clientX - p.x, dy = t.clientY - p.y, ok = Math.abs(dx) > 70 && Math.abs(dx) > 2.4 * Math.abs(dy) && Date.now() - p.t < 900; p = null; if (ok && NCSUN.at()[0] !== "home") turn(dx < 0 ? 1 : -1) }, { passive: true }) }

  // ---------------------------------------------------------------- the search button in the header
  const MAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.2"/><path d="m15.2 15.2 5 5"/></svg>';
  if (F.ask) { const w = $("header.top .wrap"); if (w) { w.insertAdjacentHTML("beforeend", `<button type="button" class="askb" aria-keyshortcuts="/ Control+K" title="Ask the record">${MAG}<span>Ask</span><kbd>/</kbd></button>`); $(".askb", w).onclick = () => NCSUN.ask && NCSUN.ask() } }

  document.head.insertAdjacentHTML("beforeend", `<style id="flow-css">
/* page changes */
html[data-vt] main{view-transition-name:page}html[data-vt] header.top{view-transition-name:hdr}html[data-vt] .tabbar{view-transition-name:bar}html[data-vt] #dock{view-transition-name:dock}
html[data-vt] nav.stops{view-transition-name:stops}html[data-vt] nav.stops button[aria-selected="true"]{view-transition-name:stop-on}html[data-vt] .seg button[aria-selected="true"]{view-transition-name:seg-on}html[data-vt] .tabbar button[aria-selected="true"]{view-transition-name:tab-on}
::view-transition-group(*){animation-duration:.3s;animation-timing-function:cubic-bezier(.3,.75,.2,1)}
::view-transition-old(root),::view-transition-new(root){animation:none}
::view-transition-old(page){animation:pg-out .16s ease-out both}::view-transition-new(page){animation:pg-in .32s .05s cubic-bezier(.2,.75,.2,1) both}
html[data-vt="fwd"]{--pg:26px}html[data-vt="back"]{--pg:-26px}
@keyframes pg-out{to{opacity:0;transform:translateX(calc(var(--pg,0px) * -.6))}}@keyframes pg-in{from{opacity:0;transform:translateX(var(--pg,0px))}}
html[data-vt] section.view.in>*{animation:none}
/* header and section tabs */
body{margin:0}
html.flow .brand svg{width:86px;height:60px}html.flow .wordmark{font-size:16.5px}html.flow .top .wrap{padding-block:5px;gap:8px 16px}html.flow .wordmark small{margin-top:4px;font-size:9px}
.askb{display:inline-flex;align-items:center;gap:7px;border:2px solid var(--ink);background:var(--panel);color:var(--ink);font:800 12px/1 var(--body);letter-spacing:.06em;text-transform:uppercase;padding:0 12px;height:40px;border-radius:999px;cursor:pointer}
.askb svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round}.askb kbd{font:500 11px/1 var(--mono);color:var(--ink2);border:1.5px solid var(--line);border-radius:5px;padding:3px 6px}
@media (hover:hover){.askb:hover{background:var(--ink);color:var(--sky)}.askb:hover kbd{border-color:currentColor;color:inherit}}
@media (min-width:641px){html.flow nav.stops{position:sticky;top:var(--toph,70px);z-index:9;margin-inline:-16px;padding:12px 16px 9px;--sb:color-mix(in srgb,var(--sky) 90%,transparent);background:var(--sb);box-shadow:0 0 0 100vmax var(--sb);clip-path:inset(0 -100vmax);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}}
@media (max-width:640px){html.flow header.top{position:relative}html.flow{--toph:0px!important}html.flow nav.stops{top:0;-webkit-mask-image:none;background:color-mix(in srgb,var(--sky) 90%,transparent);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
 html.flow .brand svg{width:64px;height:44px}html.flow .wordmark{font-size:14px}.askb{height:38px;padding:0 13px 0 11px;margin-left:auto}.askb kbd{display:none}.brand{margin-right:0}}
@media (min-width:641px) and (max-width:1120px){.askb kbd{display:none}html.flow .top .wrap{gap:8px 10px}html.flow .seg button{padding-inline:12px;letter-spacing:.06em}}@media (min-width:641px) and (max-width:915px){html.flow .top .wrap{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 10px}html.flow .top .seg{grid-column:1/-1;grid-row:2;justify-content:space-between}html.flow .top .askb{grid-column:2;grid-row:1;width:auto;padding:0 16px}html.flow .top .askb span{display:inline}}@media (min-width:641px) and (max-width:1010px){.askb span{display:none}.askb{width:40px;padding:0;justify-content:center}}
.kpis b{white-space:nowrap}@media (min-width:980px) and (max-width:1180px){#hm-k b{font-size:20px}}
.pgnx{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;margin-top:10px;padding-top:18px;border-top:2px dashed var(--line)}
.pgnx button{display:inline-flex;align-items:center;gap:10px;border:0;background:none;color:var(--ink2);font:800 13px/1.1 var(--body);cursor:pointer;padding:10px 4px;min-height:44px;text-align:left;border-radius:10px}
.pgnx svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;transition:transform .18s}.pgnx .pv{justify-self:start}.pgnx .pv svg{transform:scaleX(-1)}
.pgnx .nx{border:2px solid var(--ink);background:var(--panel);color:var(--ink);border-radius:14px;padding:11px 16px 11px 18px;box-shadow:3px 3px 0 var(--ink)}.pgnx .nx small{font:800 10.5px/1 var(--body);letter-spacing:.12em;text-transform:uppercase;color:var(--ink2)}.pgnx .nx b{font:400 17px/1 var(--display);text-transform:uppercase}
@media (hover:hover){.pgnx .nx:hover svg{transform:translateX(4px)}.pgnx .pv:hover{color:var(--ink)}.pgnx .pv:hover svg{transform:scaleX(-1) translateX(4px)}}
/* sheets */
dialog.sheet{outline:none;border:2px solid var(--ink);background:var(--panel);color:var(--ink);padding:0;border-radius:20px;width:min(600px,calc(100vw - 32px));max-width:none;max-height:min(86dvh,860px);overflow:hidden;box-shadow:0 24px 70px rgba(6,10,34,.38);opacity:1;font:400 15px/1.5 var(--body)}
dialog.sheet[open]{display:flex;flex-direction:column;animation:sh-in .26s cubic-bezier(.2,.8,.2,1)}dialog.sheet.bye{animation:sh-out .2s ease-in forwards}
dialog.sheet::backdrop{background:rgba(8,12,38,.5);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);animation:sh-bg .2s}dialog.sheet.bye::backdrop{opacity:0;transition:opacity .18s}
@keyframes sh-in{from{opacity:0;transform:translateY(18px) scale(.985)}}@keyframes sh-out{to{opacity:0;transform:translateY(14px)}}@keyframes sh-bg{from{opacity:0}}
html:has(dialog.sheet[open]){overflow:hidden;scrollbar-gutter:stable}
.sh-bar{display:flex;align-items:center;gap:10px;padding:10px 12px 4px 20px;flex:none;position:relative}.sh-bar>i{display:none}.sh-nav{margin-right:auto;display:flex;align-items:center;gap:4px;color:var(--ink2)}.sh-nav small{font:600 12.5px/1 var(--body);min-width:64px;text-align:center;font-variant-numeric:tabular-nums}
.sh-x,.sh-nav button{display:grid;place-items:center;width:40px;height:40px;border:0;border-radius:50%;background:transparent;color:var(--ink);cursor:pointer}.sh-x svg,.sh-nav svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.sh-nav .pv svg{transform:scaleX(-1)}.sh-nav button:disabled{opacity:.25;cursor:default}
@media (hover:hover){.sh-x:hover,.sh-nav button:not(:disabled):hover{background:var(--panel2)}}
.sh-in{overflow:auto;overscroll-behavior:contain;padding:2px 22px 24px;display:grid;grid-auto-rows:max-content;gap:14px;align-content:start;min-width:0}.sh-in>*{min-width:0}
.sh-in h3{margin:6px 0 -6px;font:800 12px/1.2 var(--body);letter-spacing:.12em;text-transform:uppercase;color:var(--ink2)}
@media (max-width:640px){dialog.sheet{width:100vw;margin:auto 0 0;border-radius:22px 22px 0 0;border-width:2px 0 0;max-height:90dvh}dialog.sheet[open]{animation-name:sh-up}dialog.sheet.bye{animation-name:sh-down}@keyframes sh-up{from{transform:translateY(100%)}}@keyframes sh-down{to{transform:translateY(100%)}}
 .sh-bar>i{display:block;position:absolute;left:50%;top:8px;width:42px;height:5px;margin-left:-21px;border-radius:3px;background:var(--line)}.sh-bar{padding:14px 10px 2px 16px}.sh-in{padding:0 16px calc(22px + env(safe-area-inset-bottom,0px))}}
.bs-kick{display:flex;align-items:center;gap:8px;font:700 13px/1.2 var(--body);color:var(--ink2)}.bs-kick i{display:grid}.bs-kick svg{width:18px;height:18px;fill:none;stroke:var(--cobalt);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.bs-kick em{font:800 10.5px/1 var(--body);font-style:normal;letter-spacing:.08em;text-transform:uppercase;background:var(--sun);color:var(--sun-ink);border-radius:5px;padding:4px 7px}
.bs-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.bs-head h2{font-size:26px;line-height:1.04;overflow-wrap:anywhere}.bs-head p{margin:5px 0 0;color:var(--ink2)}.bs-res{text-align:right;flex:none}.bs-res b{display:block;font:400 24px/1.05 var(--display);text-transform:uppercase}.bs-res em{font:800 14px/1.3 var(--body);font-style:normal;color:var(--ink2)}.bs-res em.pos{color:var(--win)}.bs-res em.neg{color:var(--loss)}
.bs-do{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}.bs-do>[data-mt-in],.bs-do .mt:not(.on){display:contents}.bs-do .mt.on,.bs-do .mt:not(.on)>span{flex:1 0 100%}.bs-do .fb-go,.bs-do .mt:not(.on) .ghost{height:44px;padding-block:0}
.bs-facts{display:flex;flex-wrap:wrap;gap:6px 8px;font-size:13.5px}.bs-facts span{background:var(--panel2);border-radius:8px;padding:6px 10px}.bs-body{display:grid;gap:14px;min-width:0}.bs-body:empty{display:none}.bs-body .note{margin:0}[data-path]:empty{display:none}
@media (max-width:640px){.bs-head h2{font-size:22px}.bs-res b{font-size:20px}}
ul.bl{list-style:none;margin:0;padding:0;display:grid;border:1.5px solid var(--line);border-radius:12px;overflow:hidden}.bl li{display:grid;grid-template-columns:auto 1fr auto;gap:4px 12px;align-items:center;padding:9px 12px;border-top:1px solid var(--line);font-size:14px}.bl li:first-child{border-top:0}
.bl i{display:grid;place-items:center;width:22px;height:22px;border-radius:6px;font:800 11px/1 var(--body);font-style:normal;color:#fff;background:var(--ink2)}.bl .W i{background:var(--win)}.bl .L i{background:var(--loss)}:is(html[data-theme="dark"]) .bl .W i,:is(html[data-theme="dark"]) .bl .L i{color:#0A0F2C}.bl span{display:grid;min-width:0}.bl small{color:var(--ink2);font-size:12.5px}.bl em{font:800 13.5px/1 var(--body);font-style:normal;font-variant-numeric:tabular-nums}.bl em.pos{color:var(--win)}.bl em.neg{color:var(--loss)}
@media (prefers-color-scheme:dark){html:not([data-theme="light"]) .bl .W i,html:not([data-theme="light"]) .bl .L i{color:#0A0F2C}}
html.sheets [data-bet]{cursor:pointer}@media (hover:hover){html.sheets li[data-bet]:hover,html.sheets tr[data-bet]:hover td,html.sheets .brow[data-bet]:hover{background:var(--panel2)}}
[data-bet]:focus-visible,svg[tabindex]:focus-visible{outline:3px solid var(--cobalt);outline-offset:-2px}
.ks dl{margin:0;display:grid;gap:8px}.ks dl div{display:grid;grid-template-columns:104px 1fr;gap:14px;align-items:baseline}.ks dt{font:500 13px/1.4 var(--mono)}.ks dd{margin:0;color:var(--ink2)}
/* live bar */
#dock{position:fixed;right:18px;bottom:18px;z-index:19;display:flex;align-items:center;gap:12px;max-width:min(460px,calc(100vw - 20px));background:#0F1736;color:#EEF2FF;border:2px solid var(--ink);border-radius:999px;padding:0 18px 0 8px;height:48px;font:700 14px/1 var(--body);cursor:pointer;box-shadow:0 10px 30px rgba(6,10,34,.32);animation:sh-in .3s}
#dock .dk-n{display:inline-flex;align-items:center;gap:7px;background:#D23A1E;border-radius:999px;padding:9px 12px;font:800 12px/1 var(--body);letter-spacing:.06em;text-transform:uppercase;white-space:nowrap}#dock .dk-n i{width:7px;height:7px;border-radius:50%;background:#fff;animation:pulse 1.8s ease-in-out infinite}#dock .dk-n:not(:has(i)){background:#2A3572}
#dock .dk-b{display:flex;gap:9px;min-width:0;align-items:baseline}#dock .dk-b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dock b{white-space:nowrap}#dock em{font-style:normal;font-weight:800;font-size:12px;margin-right:7px}#dock em.pos{color:#4FDB96}#dock em.neg{color:#FF8A70}#dock b.pos{color:#4FDB96}#dock b.neg{color:#FF8A70}#dock .dk-u{color:#B9C3E8;font-weight:600;font-size:13px;white-space:nowrap}
@media (max-width:640px){#dock{left:10px;right:10px;bottom:calc(76px + env(safe-area-inset-bottom,0px));max-width:none;height:46px}#dock .dk-b{flex:1;justify-content:space-between}#dock .dk-u{display:none}html.docked body{padding-bottom:calc(126px + env(safe-area-inset-bottom,0px))}}
.tn .tn-h{font-size:23px;color:var(--ink)}.tn .sh-nav small{min-width:0;margin-left:8px;font-size:14px}.tn .sh-bar{padding-bottom:8px}.tn .sh-nav{flex:1}.sh-nav button.ghost{width:auto;height:34px;padding:0 13px;border-radius:999px;margin-left:auto}.tn h2 em{font-style:normal;color:var(--coral)}
/* every page on the same rhythm: the gap under the intro was missing on college football */
#cfb section.view>div:first-child{display:grid;gap:20px;min-width:0}#cfb section.view>div:first-child>*{min-width:0}#cfb .head-row{margin-top:14px}
#cbase-how>.panel.prose:first-child{order:1}#cbase-how>div:not(.panel):nth-child(2){order:0}#cbase-how>:nth-child(n+3){order:2}
/* model pages read down one column, then the next, like the fights: no holes between short and long cards */
#ncaab .hood,#nfl .hood,#cbase .hood{display:block;columns:2 440px;column-gap:22px}#ncaab .hood>.panel,#nfl .hood>.panel,#cbase .hood>.panel{break-inside:avoid;margin:0 5px 20px 0}
.season b{white-space:nowrap}.season b.long{font-size:17px;line-height:27px}
@media (max-width:640px){.kpis:not(.clvp .kpis)>div:last-child:nth-child(odd){grid-column:1/-1}.cards-tbl th:nth-child(2),.cards-tbl td:nth-child(2){display:none}.cards-tbl th,.cards-tbl td{padding-inline:6px}}
</style>`);
})();
