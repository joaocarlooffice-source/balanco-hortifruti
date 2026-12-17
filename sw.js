// Balanço Hortifruti — funciona offline depois da primeira abertura.
// Cache do "app shell": a página, o manifesto e os ícones.
// Os dados do inventário ficam no localStorage do aparelho, nunca aqui.
const CACHE = "balanco-hortifruti-v2";
const ARQUIVOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ARQUIVOS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const url = new URL(evento.request.url);
  // Link com scan (?scan=1&...) sempre busca a página fresca do cache do shell,
  // ignorando os parâmetros — assim o scan abre mesmo sem internet.
  if (evento.request.mode === "navigate") {
    evento.respondWith(
      caches.match("./index.html", { ignoreSearch: true })
        .then((guardado) => guardado || fetch(evento.request))
    );
    return;
  }
  if (url.origin === self.location.origin) {
    evento.respondWith(
      caches.match(evento.request, { ignoreSearch: true }).then((guardado) => {
        const rede = fetch(evento.request).then((resposta) => {
          if (resposta && resposta.ok) {
            const copia = resposta.clone();
            caches.open(CACHE).then((cache) => cache.put(evento.request, copia));
          }
          return resposta;
        }).catch(() => guardado);
        return guardado || rede;
      })
    );
  }
});
