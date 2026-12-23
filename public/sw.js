/* Service worker Herman Fashion : rend le site installable et affiche une page hors ligne.
   Les pages restent toujours chargées depuis le réseau (pas de données périmées). */
const CACHE = "hf-app-v2";
const OFFLINE = "/hors-ligne.html";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/app/icon-192.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});

/* Notifications : le téléphone sonne et vibre, un toucher ouvre la bonne page. */
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Herman Fashion", body: e.data ? e.data.text() : "" }; }
  const admin = (d.url || "").startsWith("/admin");
  e.waitUntil(
    self.registration.showNotification(d.title || "Herman Fashion", {
      body: d.body || "",
      icon: admin ? "/app/admin-192.png" : "/app/icon-192.png",
      badge: "/app/icon-192.png",
      tag: d.tag || "herman-fashion",
      renotify: true,
      silent: false,
      vibrate: [200, 100, 200],
      data: { url: d.url || "/" },
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
      }
      return self.clients.openWindow(url);
    }),
  );
});
