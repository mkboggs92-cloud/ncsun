/* Alerts on the phone. [Dec 28, 2026]
   The PC sends every new bet as a web push (ncsun/phone_push.py). iPhones from iOS 18.4 on show it by themselves; this file then only writes down what came, because a tap on an alert
   brings an app that is still open in the background just to the front, on whatever page it was, and says nothing about the tap: bell.js and alert.html look here what is new.
   Older iPhones and other browsers hand the message over, and it is shown from here.
   Registered only when somebody turns alerts on. No fetch handler: the site itself never goes through this file. */
"use strict";
const HOME = self.registration.scope, KEY = HOME + "_alerts", OK = /^https:\/\/(mkboggs92-cloud\.github\.io\/ncsun\/|sportsbook\.(caesars|draftkings)\.com\/|(va\.)?sportsbook\.fanduel\.com\/)/;
let line = Promise.resolve();      // one after the other: two alerts of the same second must not overwrite each other
const keep = x => line = line.then(async () => { const c = await caches.open("ncsun-alerts"), r = await c.match(KEY), L = r ? await r.json() : []; L.push({ ...x, at: Date.now() }); await c.put(KEY, new Response(JSON.stringify(L.slice(-12)))) }).catch(() => { });
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  if (e.notification) return e.waitUntil(keep({ u: e.notification.navigate || "", t: e.notification.title, b: e.notification.body }));      // the phone shows it by itself
  let m = {}; try { m = e.data ? e.data.json() : {} } catch (x) { }
  const n = m.notification || {}, t = n.title || "New bet", b = n.body || "";
  e.waitUntil(Promise.all([keep({ u: n.navigate || "", t, b }), self.registration.showNotification(t, { body: b, tag: n.tag || undefined, renotify: !!n.tag, icon: "icon-192.png", data: { url: n.navigate || HOME } }), self.navigator.setAppBadge ? self.navigator.setAppBadge(+m.app_badge || 1).catch(() => { }) : 0])) });
self.addEventListener("notificationclick", e => {
  e.notification.close(); const d = e.notification.data || {}, u = OK.test(d.url || "") ? d.url : HOME;
  e.waitUntil((async () => {
    for (const w of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) if (u.startsWith(HOME) && w.navigate) try { await w.focus(); await w.navigate(u); return } catch (x) { }
    return self.clients.openWindow(u) })()) });
