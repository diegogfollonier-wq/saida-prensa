/* Service worker do app do operador: deixa o app abrir mesmo sem internet (guarda a pagina e a biblioteca do Firebase). */
const NOME = "operador-v1";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(clients.claim()); });
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const u = new URL(r.url);
  const pagina = u.origin === location.origin && /\/(operador|carregamento)\.html$/.test(u.pathname);
  const lib = u.hostname === "www.gstatic.com" && u.pathname.indexOf("/firebasejs/") === 0;
  if (pagina) {
    // pagina: tenta a rede (para pegar atualizacoes); sem internet usa a copia guardada
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(NOME).then(k => k.put(u.origin + u.pathname, c)); return res; })
      .catch(() => caches.match(u.origin + u.pathname)));
  } else if (lib) {
    // biblioteca do Firebase: usa a copia guardada; se nao tiver, busca e guarda
    e.respondWith(caches.match(r).then(h => h || fetch(r).then(res => { const c = res.clone(); caches.open(NOME).then(k => k.put(r, c)); return res; })));
  }
});
