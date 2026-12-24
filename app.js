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
    device.addEventListener("gattserverdisconnected", () => { channel = null; disarm(); say("Disconnected"); });
    const server = await device.gatt.connect();
    const ch = await (await server.getPrimaryService(SERVICE)).getCharacteristic(ANGLE);
    const pin = prompt("Enter the 4 digit hand PIN") || "";
    await ch.writeValueWithResponse(new TextEncoder().encode(pin));
    await new Promise(r => setTimeout(r, 300));
    if (pin.length !== 4 || (await ch.readValue()).getUint8(0) !== 1) {
      device.gatt.disconnect();
      return say("Wrong PIN. Tap Connect to try again.");
    }
    channel = ch; disarm();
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
      baseOptions: { modelAssetPath: MODEL }, runningMode: "VIDEO", numHands: 2 });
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

let held = [0,0,0,0,0], turn = 90, turnHeld = 90;
let armed = false, openSince = 0;
const disarm = () => { armed = false; openSince = 0; };
document.addEventListener("visibilitychange", disarm);
let armLocked = true;              // arm rotation is locked when the app opens
$("lock").onclick = () => {
  armLocked = !armLocked;
  $("lock").textContent = armLocked ? "🔒 Arm locked (tap to unlock)" : "🔓 Arm unlocked (tap to lock)";
};
const FLIP_TURN = false; // set true if the arm turns the wrong way

async function track() {
  const now = performance.now();
  const hands = detector.detectForVideo($("video"), now).worldLandmarks;
  const p = hands.length === 1 ? hands[0] : null;
  if (!p) { if (armed) say("Paused. Show one open hand to resume."); disarm(); }
  if (p) {
    smooth = FINGERS.map(([j, open, shut], i) => {
      const a = Math.max(0, Math.min(1, (bend(p, ...j) - open) / (shut - open))) * 180;
      return 0.6 * smooth[i] + 0.4 * a;
    });
    const out = held = smooth.map((v, i) =>
      v < 12 ? 0 : v > 168 ? 180 : Math.abs(v - held[i]) > 8 ? Math.round(v) : held[i]);
    // wrist turn: direction of the knuckle line, seen from above (fingers pointing up)
    const dx = p[17].x - p[5].x, dz = p[17].z - p[5].z;
    let roll = Math.acos(Math.max(-1, Math.min(1, dx / (Math.hypot(dx, dz) + 1e-9)))) * 180 / Math.PI;
    if (FLIP_TURN) roll = 180 - roll;
    turn = 0.7 * turn + 0.3 * roll;
    if (Math.abs(turn - turnHeld) > 8) turnHeld = Math.round(turn);
    const packet = [...out, armLocked ? 255 : turnHeld];
    $("values").replaceChildren(...packet.map(n => Object.assign(document.createElement("span"), { textContent: n > 180 ? "🔒" : n })));
    if (!armed) {                      // hold an open hand for 2 seconds to start
      if (out.every(v => v < 40)) openSince = openSince || now; else openSince = 0;
      if (openSince && now - openSince > 2000) { armed = true; say("Camera control active"); }
    }
    if (armed && channel && !busy && now - lastSent > 80) {
      busy = true; lastSent = now;
      channel.writeValueWithoutResponse(new Uint8Array(packet))
        .catch(() => {}).finally(() => busy = false);
    }
  }
  requestAnimationFrame(track);
}
