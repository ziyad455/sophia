import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== 'sw.js')
  .map(entry => entry.parentPath.replace(/^dist/, '') + '/' + entry.name)
  .sort()
const hash = createHash('sha256')
for (const file of files) hash.update(await readFile('dist' + file))
const cache = 'sophia-app-' + hash.digest('hex').slice(0, 16)

await writeFile('dist/sw.js', `
const version = ${JSON.stringify(cache)};
const assets = new Set(${JSON.stringify(files)});
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll([...assets])));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('sophia-app-') && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data !== 'check-offline' || !event.ports[0]) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(version);
      const keys = new Set((await cache.keys()).map(request => new URL(request.url).pathname));
      event.ports[0].postMessage([...assets].every(path => keys.has(path)));
    } catch {
      event.ports[0].postMessage(false);
    }
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode !== 'navigate' && !assets.has(url.pathname)) return;
  const path = event.request.mode === 'navigate' && !assets.has(url.pathname) ? '/index.html' : url.pathname;
  event.respondWith(caches.open(version).then(async cache => {
    const response = await cache.match(path);
    return response ?? fetch(event.request);
  }));
});
`)
