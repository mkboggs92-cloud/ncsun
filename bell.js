/* Alerts on the phone: every model's new bets on the lock screen the moment they are posted, one tap to the bet, one more to the book's app. [Dec 28, 2026, Mark: "Alerts"]
   The PC sends them itself (ncsun/phone_push.py) through the phone maker's own free service; there is no server and no account. An iPhone only takes them for a site that was added to the
   Home Screen and opened from its icon. "Turn on" asks the phone for its delivery address; the address is sealed here with the PC's public key, so the code that is copied to Claude
   can be read by the PC only. phone.json on the site lists the fingerprints of the phones the PC can reach: that is how this page knows whether its own phone is still one of them.
   Where it shows: Ask ("alerts"), the New row, #alerts, and one line on Home inside the installed app until it is set up (or when the phone has dropped it).
   A tap on an alert opens alert.html. If the app was still open in the background, iOS only brings it to the front: landed() then looks up what came in (sw.js) and opens it.
   Switch: bell in flags.js; on the PC ncsun_phone.py off stops the sending. */
(function () {
  "use strict";
  const F = window.NCSUN_FLAGS || {}; if (!F.bell || !NCSUN.sheet) return;
  const { $, esc, copyText } = NCSUN.u, SIGN = "BL5FRG7ZuJ4OFzQ8VaKmrH0s_iDHO1_gjV2Fx3SKVWt2-NXs1rYE_mqqWcJcKG_d49KCbd_Lr8v2oXwtkhMu4ag", BOX = "BB4J8uzR8zcZFjJ3kHNfqxR5vZZ8Y3WonDl2GSU22KzCrqjPWniTzkH5m-4VpZz6StDhI43oMICVOirohXD2obY", KEY = "ncsun_bell";
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), APP = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches, CAN = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!(window.crypto && crypto.subtle);
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), raw = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)), te = new TextEncoder();
  const rd = k => { try { return JSON.parse(localStorage.getItem(k) || "null") } catch (e) { return null } }, wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } }, note = o => wr(KEY, { ...(rd(KEY) || {}), ...o });
  const print = async u => [...new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(u)))].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 10);

  // the address, sealed for the PC: a key pair made for this one message, the PC's public key, AES-GCM
  async function seal(sub) {
    const P = { name: "ECDH", namedCurve: "P-256" }, me = await crypto.subtle.generateKey(P, false, ["deriveBits"]), pc = await crypto.subtle.importKey("raw", raw(BOX), P, false, []), pub = new Uint8Array(await crypto.subtle.exportKey("raw", me.publicKey));
    const hk = await crypto.subtle.importKey("raw", await crypto.subtle.deriveBits({ name: "ECDH", public: pc }, me.privateKey, 256), "HKDF", false, ["deriveKey"]), key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: pub, info: te.encode("ncsun phone code 1") }, hk, { name: "AES-GCM", length: 256 }, false, ["encrypt"]), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, te.encode(JSON.stringify({ e: sub.endpoint, p: b64(sub.getKey("p256dh")), a: b64(sub.getKey("auth")), n: IOS ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android phone" : "computer", d: "pushManager" in window ? 1 : 0 })))), o = new Uint8Array(77 + ct.length); o.set(pub); o.set(iv, 65); o.set(ct, 77); return "NC1." + b64(o) }

  // where this phone stands: steps (not in the app yet) | no (cannot) | denied | ask | code (the PC does not have it yet) | on
  async function look() {
    if (IOS && !APP) return { s: "steps" }; if (!CAN) return { s: "no" }; if (Notification.permission === "denied") return { s: "denied" };
    const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(), K = rd(KEY) || {}; if (!sub) return { s: "ask", was: !!K.on && !K.off };
    const id = await print(sub.endpoint); let k = null; try { const r = await fetch("phone.json?_=" + Date.now(), { cache: "no-store" }); k = r.ok ? (await r.json()).k : null } catch (e) { }
    if (k ? k.includes(id) : K.on === id) { if (K.on !== id) note({ on: id, off: 0 }); return { s: "on", sub, id } } if ((rd("ncsun_bell_at") || 0) > (K.at || Infinity)) return { s: "on", sub, id };      // an alert has already been opened since: the list on the site is only not there yet
    return { s: "code", sub, id, was: K.on === id } }
  async function turnOn() {
    if (await Notification.requestPermission() !== "granted") return; const reg = await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription(); if (sub && sub.options && sub.options.applicationServerKey && b64(sub.options.applicationServerKey) !== SIGN) { await sub.unsubscribe(); sub = null }
    if (!sub) { await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw(SIGN) }); note({ at: Date.now(), off: 0 }) } else if (!(rd(KEY) || {}).at) note({ at: Date.now() }) }

  // ---------------------------------------------------------------- the sheet
  const I = { share: '<path d="M12 15V3.5M7.8 7.2 12 3l4.2 4.2M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>', add: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>', sw: '<rect x="2.5" y="7" width="19" height="10" rx="5"/><circle cx="16.5" cy="12" r="2.6"/>', bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4"/>' }, ico = k => `<i><svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg></i>`;
  const WHAT = '<p><b>Every new bet, the moment it is posted.</b> Usually that is:</p><ul class="bll-w"><li><b>Hoops</b><span>about 9:05 PM for the next day, about 5:15 AM, and referee bets about an hour before a game</span></li><li><b>NFL</b><span>about 80 minutes before kickoff</span></li><li><b>UFC</b><span>any day, often weeks before the card</span></li><li><b>Baseball</b><span>in the afternoon, from February on</span></li></ul><p class="note">Between midnight and 7 AM they come without a sound. A bet that is called off gets an alert too.</p>';
  let sh = null, code = "", busy = false;
  const page = {
    steps: () => `<p>A new bet on your lock screen the moment it is posted. One tap shows it, one more puts it on the slip. An iPhone allows that for a site that sits on the Home Screen:</p><ol class="bll-s"><li>${ico("share")}<span><b>Tap Share</b> in Safari. On newer iPhones it is inside the menu button next to the address.</span></li><li>${ico("add")}<span><b>Add to Home Screen.</b> Not in the list? Tap View More.</span></li><li>${ico("sw")}<span>Leave <b>Open as Web App</b> on and tap <b>Add</b>.</span></li><li>${ico("bell")}<span><b>Open NCSUN from its new icon.</b> The button to turn alerts on is there.</span></li></ol>`,
    no: () => "<p>This browser can't take alerts. They are made for the iPhone: open this page there in Safari and look here again.</p>",
    denied: () => IOS ? "<p><b>Notifications are turned off for NCSUN.</b> On the iPhone: Settings, Notifications, NCSUN, Allow Notifications. Then come back here.</p>" : "<p><b>This browser blocks notifications from this site.</b> Allow them in the site's settings, next to the address, and look here again. The alerts are made for the iPhone.</p>",
    ask: z => `<p>${z.was ? "This phone has dropped its alerts. That happens now and then; turning them on again takes a minute." : "A new bet on your lock screen the moment it is posted. One tap shows it, one more puts it on the slip."}</p>${WHAT}<button type="button" class="bll-go" data-bell="on">Turn on alerts</button><p class="note">The phone asks once whether NCSUN may send notifications: tap Allow. After that there is a code to copy, because each phone is added by hand.</p>`,
    code: () => `<p><b>One step left.</b> Copy this phone's code and paste it into the chat with Claude. The first alert comes a minute or two later.</p><button type="button" class="bll-go" data-bell="copy">Copy the code</button><textarea class="bll-c" readonly rows="3" aria-label="The code of this phone">${esc(code)}</textarea><p class="note">It says where Apple delivers alerts for this one app, and it is sealed: only the laptop that sends the bets can read it.</p>`,
    on: () => `<p class="bll-ok">${ico("bell")}<span><b>Alerts are on for this phone.</b> New bets come by themselves.</span></p>${WHAT}<p class="note">Nothing coming? Look at Settings, Notifications, NCSUN, and at Focus: Do Not Disturb and Sleep hold alerts back. The emails keep coming either way.</p><button type="button" class="ghost" data-bell="off">Turn them off</button>` };
  async function fill() {
    if (!sh) return; let z; try { z = await look(); if (z.s === "code") code = await seal(z.sub) } catch (e) { console.error("alerts", e); z = { s: "no" } } if (!sh) return;
    sh.body.innerHTML = `<h2>Alerts on your <em>phone</em></h2>${page[z.s](z)}<p class="bll-e" role="status"></p>` }
  const tell = t => { const p = sh && $(".bll-e", sh.body); if (p) p.textContent = t };
  NCSUN.bellGo = () => { if (sh) return; sh = NCSUN.sheet("bll", '<p class="note">Looking…</p>', { label: "Alerts on your phone", onClose: () => { sh = null; row() } }); fill() };
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-bell]"), k = b && b.dataset.bell; if (!k) return;
    if (k === "open") return NCSUN.bellGo(); if (k === "hide") { note({ hide: Date.now() }); return row() }
    if (k === "copy") { copyText(code, b, "Copy the code"); return tell("Copied. Now paste it into the chat with Claude.") }
    if (busy) return; busy = true; b.disabled = true;
    try { if (k === "on") await turnOn(); else { const reg = await navigator.serviceWorker.getRegistration(), s = reg && await reg.pushManager.getSubscription(); if (s) await s.unsubscribe(); note({ off: 1, on: "" }) } await fill() }
    catch (x) { console.error("alerts", x); b.disabled = false; tell(`That didn't work (${x && x.name || "error"}). Close the app, open it from its icon and try once more.`) } busy = false });

  // ---------------------------------------------------------------- one line on Home, inside the app, until this phone is set up
  async function row() {
    if (!APP) return; let z = null; const K = rd(KEY) || {}; try { z = await look() } catch (e) { return } const old = document.getElementById("bll"), t = z.s === "ask" && z.was ? ["Alerts have stopped on this phone", "Turn on again"] : z.s === "denied" && K.on ? ["Alerts are turned off in the iPhone's settings", "How to fix it"] : z.s === "code" ? ["One step left for the alerts", "Show the code"] : z.s === "ask" && !K.off && !K.hide ? ["New bets on your lock screen?", "Set it up"] : null;
    if (!t) { if (old) old.remove(); return } const el = old || document.createElement("div"); el.id = "bll"; el.innerHTML = `${ico("bell")}<b>${t[0]}</b><button type="button" data-bell="open">${t[1]}</button>${z.s === "ask" && !z.was ? '<button type="button" class="x" data-bell="hide" aria-label="Not now"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' : ""}`;
    if (!old) { const hb = document.getElementById("ak-bar") || document.getElementById("home-body"); if (hb) hb.before(el) } }

  // ---------------------------------------------------------------- the tap that iOS doesn't tell us about
  const PAGE = new URL("alert.html#", location.href).href, bets = async u => { try { const s = u.slice(PAGE.length), z = s.startsWith("z."), a = raw(z ? s.slice(2) : s), j = JSON.parse(z ? await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : new TextDecoder().decode(a)); return (j.b || []).map(x => ({ ...j.d, ...x })) } catch (e) { return [] } }, on = x => x.t * 1000 > Date.now();      // a long alert comes packed ("z.")
  async function landed() {
    if (document.hidden || !APP || !CAN) return; try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => { }) } catch (e) { }
    try {
      const reg = await navigator.serviceWorker.getRegistration(), c = reg && await caches.open("ncsun-alerts"), r = c && await c.match(new URL("_alerts", location.href).href), seen = rd("ncsun_bell_seen") || []; if (!r) return; const L = await r.json(), N = await reg.getNotifications().catch(() => []);
      for (const n of N) { const u = n.navigate || n.data && n.data.url || "", B = u.startsWith(PAGE) ? await bets(u) : []; if (B.length && !B.some(on)) n.close() }      // games that have started: off the lock screen
      const id = u => { const s = u.slice(PAGE.length); return s.slice(0, s.startsWith("z.") ? 200 : 60) }, gone = L.filter(x => x.u && x.u.startsWith(PAGE) && !seen.includes(id(x.u)) && !N.some(n => n.title === x.t && n.body === x.b)); let hit = null; for (const x of gone) if ((await bets(x.u)).some(on)) hit = x;
      if (gone.length) wr("ncsun_bell_seen", seen.concat(gone.map(x => id(x.u))).slice(-40)); if (hit) location.href = hit.u } catch (e) { console.error("alerts", e) } }
  document.addEventListener("visibilitychange", landed); addEventListener("pageshow", landed); addEventListener("load", () => { landed(); setTimeout(row, 1200) });
  NCSUN.bellKit = { look, seal, landed, row };      // for the tests

  document.head.insertAdjacentHTML("beforeend", `<style id="bell-css">
.bll h2 em{font-style:normal;color:var(--coral)}.bll p{margin:0}.bll-go{border:0;border-radius:12px;background:var(--cobalt);color:var(--cobalt-ink);font:800 17px/1.2 var(--body);padding:17px 16px;cursor:pointer;width:100%}.bll-go:active{transform:translate(1px,1px)}.bll-go:disabled{opacity:.55}
.bll .sh-in i,#bll i{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:11px;background:var(--sun);color:var(--sun-ink)}.bll .sh-in i svg,#bll i svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.bll-s{list-style:none;margin:0;padding:0;display:grid;gap:12px}.bll-s li,.bll-ok{display:flex;gap:13px;align-items:center;font-size:15.5px;line-height:1.35}
.bll-w{list-style:none;margin:0;padding:0;border:2px dashed var(--line);border-radius:12px}.bll-w li{display:grid;gap:1px;padding:10px 14px}.bll-w li+li{border-top:2px dashed var(--line)}.bll-w b{font-weight:800}.bll-w span{color:var(--ink2);font-size:14px;line-height:1.35}
.bll-c{width:100%;font:500 12px/1.4 var(--mono);color:var(--ink2);background:var(--panel2);border:1.5px solid var(--line);border-radius:10px;padding:9px 11px;resize:none;word-break:break-all}.bll .ghost{justify-self:start}.bll-e{font-weight:700;color:var(--win)}.bll-e:empty{display:none}
#bll{grid-column:1/-1;display:flex;align-items:center;gap:12px;min-width:0;border:2px solid var(--ink);border-radius:14px;background:var(--panel);padding:9px 10px}#bll>b{flex:1;min-width:0;font:800 15px/1.25 var(--body)}#bll>button{flex:none;border:0;border-radius:999px;background:var(--cobalt);color:var(--cobalt-ink);font:800 14px/1 var(--body);padding:13px 15px;cursor:pointer}#bll>.x{background:none;color:var(--ink2);width:34px;height:40px;padding:0;display:grid;place-items:center}#bll .x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:round}
</style>`);
})();
