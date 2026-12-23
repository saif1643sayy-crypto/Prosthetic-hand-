const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const SERVICE = "6a1e0001-8f4b-4c2a-9d3e-2b7c5a10f001";
const ANGLE = "6a1e0002-8f4b-4c2a-9d3e-2b7c5a10f001";
const $ = id => document.getElementById(id);
const say = t => $("status").textContent = t;
let channel = null, detector = null, busy = false, lastSent = 0, smooth = [0,0,0,0,0];

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

$("connect").onclick = async () => {
  if (!navigator.bluetooth) return say("This browser has no Web Bluetooth");
  try {
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
    device.addEventListener("gattserverdisconnected", () => { channel = null; say("Disconnected"); });
    const server = await device.gatt.connect();
    channel = await (await server.getPrimaryService(SERVICE)).getCharacteristic(ANGLE);
    say("Connected. Press the button on the hand for camera mode.");
  } catch (e) { say("Connect failed: " + e.message); }
};

$("start").onclick = async () => {
  $("start").disabled = true;
  try {
    say("Loading hand tracking...");
    const { FilesetResolver, HandLandmarker } = await import(CDN + "/vision_bundle.mjs");
    const files = await FilesetResolver.forVisionTasks(CDN + "/wasm");
    detector = await HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL }, runningMode: "VIDEO", numHands: 1 });
    $("video").srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
    await $("video").play();
    say(channel ? "Camera on, hand connected" : "Camera on, hand not connected");
    requestAnimationFrame(track);
  } catch (e) { say("Camera failed: " + e.message); $("start").disabled = false; }
};

function bend(p, a, b, c, d) {
  const u = ["x","y","z"].map(k => p[b][k] - p[a][k]);
  const v = ["x","y","z"].map(k => p[d][k] - p[c][k]);
  const cos = (u[0]*v[0] + u[1]*v[1] + u[2]*v[2]) / (Math.hypot(...u) * Math.hypot(...v) + 1e-9);
  return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
}

// joints, bend when open, bend when closed (tune these): thumb to little
const FINGERS = [[[2,3,3,4],10,60], [[5,6,6,8],10,140], [[9,10,10,12],10,140],
                 [[13,14,14,16],10,140], [[17,18,18,20],10,130]];

let held = [0,0,0,0,0];

async function track() {
  const now = performance.now();
  const p = detector.detectForVideo($("video"), now).worldLandmarks[0];
  if (p) {
    smooth = FINGERS.map(([j, open, shut], i) => {
      const a = Math.max(0, Math.min(1, (bend(p, ...j) - open) / (shut - open))) * 180;
      return 0.6 * smooth[i] + 0.4 * a;
    });
    const out = held = smooth.map((v, i) =>
      v < 12 ? 0 : v > 168 ? 180 : Math.abs(v - held[i]) > 8 ? Math.round(v) : held[i]);
    $("values").replaceChildren(...out.map(n => Object.assign(document.createElement("span"), { textContent: n })));
    if (channel && !busy && now - lastSent > 80) {
      busy = true; lastSent = now;
      channel.writeValueWithoutResponse(new Uint8Array(out))
        .catch(() => {}).finally(() => busy = false);
    }
  }
  requestAnimationFrame(track);
}
