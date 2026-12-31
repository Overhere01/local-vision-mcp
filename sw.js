// Makes the app work offline. Every project on this github.io address shares one cache store, hence the prefix.
const PREFIX = "local-vision-";
const PAGE = PREFIX + "page";
const DETECTOR = PREFIX + "detector-1"; // raise the number when a file in BIG changes
const SMALL = [
  "./", "app.mjs", "detect.mjs", "manifest.webmanifest", "vendor/ort.wasm.min.mjs", "vendor/ort-wasm-simd-threaded.mjs",
  "images/sample.jpg", "images/panel.jpg", "images/icon-192.png",
];
const BIG = ["vendor/ort-wasm-simd-threaded.wasm", "model/yolo26n.onnx"]; // 25 MB, so saved only once someone uses it
const bigUrls = BIG.map((path) => new URL(path, registration.scope).href);

addEventListener("install", (e) => {
  skipWaiting();
  e.waitUntil(caches.open(PAGE).then((c) => c.addAll(SMALL)));
});

addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys())
    if (name.startsWith(PREFIX) && name !== PAGE && name !== DETECTOR) await caches.delete(name);
  await clients.claim();
})()));

// The page sends this once the detector has loaded.
addEventListener("message", (e) => {
  if (e.data !== "save-detector") return;
  e.waitUntil((async () => {
    const cache = await caches.open(DETECTOR);
    for (const url of bigUrls) if (!(await cache.match(url))) await cache.add(url);
    e.source.postMessage("detector-saved");
  })());
});

addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(registration.scope)) return;
  e.respondWith(bigUrls.includes(request.url) ? savedFirst(request) : newestFirst(request));
});

const savedFirst = async (request) => (await caches.match(request)) ?? fetch(request);

// Online, everyone gets the latest page. Offline, they get the last one they saw.
async function newestFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      caches.open(PAGE).then((c) => c.put(request, copy)).catch(() => {}); // a full disk must not break the page
    }
    return response;
  } catch (error) {
    const saved = await caches.match(request, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}
