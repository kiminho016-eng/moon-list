// 인터넷이 끊겨도 앱 화면이 열리게 하는 서비스워커.
// 체크리스트 데이터(Supabase)는 건드리지 않는다: 앱이 localStorage에 들고 있다가 연결되면 저장한다.
"use strict";
const V = "moon-list-shell-v1";
const FONT = "moon-list-font-v1";
const SHELL = ["./", "index.html", "manifest.json", "icon-180.png", "icon-192.png", "icon-512.png"];
const FONT_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== V && k !== FONT).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 화면(index.html): 새 버전을 먼저 받아 보고, 4초 안에 안 오거나 끊겼으면 저장해 둔 화면
async function page(req) {
  const c = await caches.open(V);
  const net = fetch(req).then((r) => {
    if (r.ok) c.put("./", r.clone());
    return r;
  });
  net.catch(() => {});
  const late = new Promise((ok) => setTimeout(ok, 4000)).then(() => c.match("./"));
  try {
    const r = await Promise.race([net, late.then((m) => m || net)]);
    return r || (await c.match("./"));
  } catch {
    return (await c.match("./")) || (await c.match("index.html")) || Response.error();
  }
}

// 아이콘·manifest: 저장해 둔 것을 바로 쓰고 뒤에서 새로 받기
async function shell(req) {
  const c = await caches.open(V);
  const hit = await c.match(req, { ignoreSearch: true });
  const net = fetch(req).then((r) => {
    if (r.ok) c.put(req, r.clone());
    return r;
  }).catch(() => hit);
  return hit || net;
}

// 글꼴: 한 번 받으면 계속 쓰기
async function font(req) {
  const c = await caches.open(FONT);
  const hit = await c.match(req);
  if (hit) return hit;
  try {
    const r = await fetch(req);
    if (r.ok || r.type === "opaque") c.put(req, r.clone());
    return r;
  } catch {
    return Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return; // Supabase 저장·동기화(POST)는 그대로 통과
  const u = new URL(req.url);
  if (req.mode === "navigate" && u.origin === location.origin) return e.respondWith(page(req));
  if (u.origin === location.origin) return e.respondWith(shell(req));
  if (FONT_HOSTS.includes(u.hostname)) return e.respondWith(font(req));
});
