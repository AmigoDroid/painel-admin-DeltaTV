/* App instalável. Sempre busca na internet primeiro (atualizou o painel, o celular pega); o cache só cobre queda
   de rede. Respostas da API e de outros endereços nunca são guardadas. */
const CACHE = 'delta-admin-v1';
const filesOf = (html) => html.match(/\/assets\/[^"']+/g) || [];
// Guarda a página inicial e os arquivos que ela usa já na instalação.
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    const res = await fetch('/', { cache: 'no-cache' });
    const files = filesOf(await res.clone().text());
    await c.put('/', res);
    await c.addAll(files);
  }));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await Promise.all((await caches.keys()).filter((k) => k.startsWith('delta-admin-') && k !== CACHE).map((k) => caches.delete(k)));
  await self.clients.claim();
})()));
// Painel publicado de novo: os arquivos da versão anterior saem do aparelho.
async function keepPage(res) {
  const c = await caches.open(CACHE);
  const old = await c.match('/');
  const html = await res.clone().text();
  if (old && filesOf(await old.text()).join() !== filesOf(html).join()) {
    for (const k of await c.keys()) if (new URL(k.url).pathname.startsWith('/assets/')) await c.delete(k);
  }
  await c.put('/', res);
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const page = e.request.mode === 'navigate' && url.pathname === '/'; // redefinir senha e outros endereços vão direto à internet
  const asset = url.pathname.startsWith('/assets/') || /\.(png|svg|webmanifest)$/.test(url.pathname);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || (!page && !asset)) return;
  // A página nunca vem do cache do navegador: sem isso ele podia repetir a versão antiga por dias.
  e.respondWith((page ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request)).then((res) => {
    if (res.ok && !res.redirected) {
      const copy = res.clone();
      e.waitUntil((page ? keepPage(copy) : caches.open(CACHE).then((c) => c.put(e.request, copy))).catch(() => {}));
    }
    return res;
  }).catch(async () => (await caches.match(page ? '/' : e.request, { ignoreVary: true })) || Response.error()));
});
