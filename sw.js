const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const FILES = ["./", "index.html", "app.js", "manifest.json", "icon-192.png", "icon-512.png",
  CDN + "/vision_bundle.mjs",
  CDN + "/wasm/vision_wasm_internal.js", CDN + "/wasm/vision_wasm_internal.wasm",
  CDN + "/wasm/vision_wasm_nosimd_internal.js", CDN + "/wasm/vision_wasm_nosimd_internal.wasm",
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"];
self.addEventListener("install", e =>
  e.waitUntil(caches.open("jarvis-v1").then(c => c.addAll(FILES))));
self.addEventListener("fetch", e =>
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))));
