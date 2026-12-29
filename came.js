/* Which alert was tapped? [Dec 28, 2026]
   An iPhone opens the address of an alert only when our app was not running. When it was still open in the background, a tap just brings it to the front, on whatever page it was,
   and nothing tells the page about it (WebKit bug 268797, still there in iOS 27). So each time the app comes to the front this looks up what has come in, leaves out what is still
   on the lock screen and what was opened before, and goes to the newest one with a bet that can still be made. An alert the phone never showed is found that way too.
   What has come in: alerts.json, which the PC writes with every alert (ncsun/phone_push.py). GitHub's own copy is there within seconds, the site's a minute later. For browsers that
   hand the message to sw.js also what that wrote down.
   While the app is in front it looks every few seconds at what the phone shows: a banner that goes away was tapped; a new one gets a line at the top of the page.
   Only inside the installed app and only with alerts turned on. index.html and alert.html both use it; nothing is sent anywhere. */
(function () {
  "use strict";
  if (!(navigator.standalone === true || matchMedia("(display-mode: standalone)").matches) || !navigator.serviceWorker || !("Notification" in window)) return;
  const PAGE = new URL("alert.html#", location.href).href, KEY = "ncsun_bell_seen", API = "https://api.github.com/repos/mkboggs92-cloud/ncsun/contents/alerts.json", wait = ms => new Promise(r => setTimeout(r, ms));
  const id = u => { const s = u.slice(PAGE.length); return s.slice(0, s.startsWith("z.") ? 200 : 60) }, addr = n => n.navigate || n.data && n.data.url || "";      // how an alert is remembered: the same in alert.html
  const known = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]") } catch (e) { return [] } }, seen = K => { const L = known(); K = K.filter(k => !L.includes(k)); if (K.length) try { localStorage.setItem(KEY, JSON.stringify(L.concat(K).slice(-40))) } catch (e) { } };
  const raw = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  async function open(u) {      // is there a bet in it that can still be made?
    try { const s = u.slice(PAGE.length), z = s.startsWith("z."), a = raw(z ? s.slice(2) : s), j = JSON.parse(z ? await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : new TextDecoder().decode(a)); return j.b.some(x => ({ ...j.d, ...x }).t * 1000 > Date.now()) } catch (e) { return false } }
  const shown = async reg => (await reg.getNotifications().catch(() => [])).map(n => ({ n, u: addr(n), t: n.title, b: n.body })).filter(x => x.u.startsWith(PAGE)), has = (N, x) => N.some(y => y.u === x.u || y.t === x.t && y.b === x.b);
  async function list() {
    let L = []; try { const r = await (await caches.open("ncsun-alerts")).match(new URL("_alerts", location.href).href); if (r) L = await r.json() } catch (e) { }
    for (const [u, o] of [[API, { headers: { Accept: "application/vnd.github.raw+json" }, cache: "no-cache" }], ["alerts.json?_=" + Date.now(), { cache: "no-store" }]])
      try { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(6000) }); if (r.ok) { L = L.concat(await r.json()); break } } catch (e) { }
    return L.filter(x => x && typeof x.u === "string" && x.u.startsWith(PAGE)) }

  let had = [], turn = 0, front = 0, touch = 0, bar = null; addEventListener("pointerdown", () => { touch = Date.now() }, { capture: true, passive: true });
  const go = u => { if (bar) bar.remove(); bar = null; location.href = u };
  function line(x) {      // too late to change the page under his finger: a line to tap
    if (!bar) { bar = document.createElement("div"); bar.id = "came"; bar.setAttribute("role", "status"); document.body.append(bar) } bar.u = x.u;
    bar.innerHTML = '<p><b>New alert</b><span></span></p><button type="button">Open</button><button type="button" class="x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
    bar.querySelector("span").textContent = x.t; const [o, c] = bar.querySelectorAll("button"); o.onclick = () => go(x.u); c.onclick = () => { seen([id(x.u)]); bar.remove(); bar = null } }
  async function find(reg, before, late) {
    const L = (await list()).concat(before), N = await shown(reg), S = known(), G = L.filter(x => !S.includes(id(x.u)) && !has(N, x)); let hit = null;
    for (const x of G) if ((!hit || (x.at || 0) >= (hit.at || 0)) && await open(x.u)) hit = x;
    seen(G.filter(x => x !== hit).map(x => id(x.u))); if (!hit) return false; if (late || touch > front) line(hit); else { seen([id(hit.u)]); go(hit.u) } return true }
  async function came() {      // the app has come to the front
    if (document.hidden || Notification.permission !== "granted") return; const n = ++turn; front = Date.now(); try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => { }) } catch (e) { }
    try {
      const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return; const before = had; had = await shown(reg); for (const x of had) if (!await open(x.u) || x.u === location.href) x.n.close();      // off the lock screen: games that have started, and what is open right here
      for (const s of [0, 3500, 9000]) { if (s) await wait(s); if (n !== turn || document.hidden) return; if (await find(reg, before, s > 5000)) return } } catch (e) { console.error("alerts", e) } }
  async function glance() {      // every few seconds while the app is in front
    if (document.hidden || Notification.permission !== "granted") return; const n = turn, reg = await navigator.serviceWorker.getRegistration(); if (!reg) return; const N = await shown(reg), S = known(); if (n !== turn || document.hidden) return;
    const was = had; had = N; for (const x of was) if (!has(N, x) && !S.includes(id(x.u)) && await open(x.u)) { seen([id(x.u)]); return go(x.u) }
    const x = N.filter(x => !has(was, x) && !S.includes(id(x.u))).pop(); if (x && await open(x.u)) line(x); else if (bar && !await open(bar.u)) { bar.remove(); bar = null } }
  let busy = 0; const each = async () => { if (busy) return; busy = 1; try { await glance() } catch (e) { } busy = 0 };
  document.addEventListener("visibilitychange", came); addEventListener("pageshow", came); setInterval(each, 4000);
  window.NCSUN_CAME = { came, glance, find, list };      // for the tests
  document.head.insertAdjacentHTML("beforeend", `<style id="came-css">
#came{position:fixed;z-index:90;left:10px;right:10px;top:calc(8px + env(safe-area-inset-top));max-width:560px;margin:0 auto;display:flex;align-items:center;gap:10px;padding:9px 9px 9px 14px;border-radius:14px;background:var(--sun,#FFC93A);color:var(--sun-ink,#3A2A00);border:2px solid var(--sun-ink,#3A2A00);font:600 15px/1.25 var(--body,sans-serif)}
#came p{flex:1;min-width:0;margin:0}#came b{display:block;font-size:13px;font-weight:800}#came span{display:block;font-weight:800;overflow-wrap:anywhere}
#came button{flex:none;min-height:44px;border:0;border-radius:10px;padding:0 16px;background:var(--sun-ink,#3A2A00);color:var(--sun,#FFC93A);font:800 15px/1 var(--body,sans-serif);cursor:pointer}#came .x{width:44px;padding:0;background:none;color:inherit;display:grid;place-items:center}#came .x svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round}
</style>`);
})();
