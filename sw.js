const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const CACHE = "jarvis-v3";
const FILES = ["./", "index.html", "app.js", "manifest.json", "icon-192.png", "icon-512.png",
  CDN + "/vision_bundle.mjs",
  CDN + "/wasm/vision_wasm_internal.js", CDN + "/wasm/vision_wasm_internal.wasm",
  CDN + "/wasm/vision_wasm_nosimd_internal.js", CDN + "/wasm/vision_wasm_nosimd_internal.wasm",
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"];
self.addEventListener("install", e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim())));
self.addEventListener("fetch", e => e.respondWith(
  caches.open(CACHE).then(c => c.match(e.request)).then(r => r || fetch(e.request))));
