import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Physics_Repair/screenshots";
const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9237",
  "--window-size=1280,720",
  "--user-data-dir=/tmp/ktm_phys_spark_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9237/json")).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        return ws;
      }
    } catch {}
    await sleep(300);
  }
  throw new Error("Timed out connecting to Chrome CDP");
}

let msgId = 1;
const pending = new Map();
function cdpCall(ws, method, params = {}) {
  const id = msgId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}

try {
  const ws = await connectCdp();
  ws.onmessage = (ev) => {
    const d = JSON.parse(ev.data);
    if (d.id && pending.has(d.id)) {
      const { res, rej } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) rej(new Error(d.error.message));
      else res(d.result);
    }
  };
  await cdpCall(ws, "Runtime.enable");
  await cdpCall(ws, "Page.enable");
  const evalJs = async (expression) => (await cdpCall(ws, "Runtime.evaluate", { expression, returnByValue: true }))?.result?.value;

  for (let i = 0; i < 60; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)")) break;
    await sleep(500);
  }
  await sleep(1800);

  // Test knockable barrier from unobstructed west/east lane (+14m east of barrier_0 at (-18, 8.2))
  const resJson = await evalJs(`(() => {
    const kp = window.__ktmControls.getNearestKnockable();
    const sx = kp.x + 14.0, sz = kp.z;
    const h = Math.atan2(kp.x - sx, kp.z - sz);
    window.__ktmControls.setPhysDebug(true);
    window.__ktmControls.teleportTo(sx, sz, h);
    let hitSnapshot = null;
    for (let step = 0; step < 30; step++) {
      const t = window.__ktmControls.stepSynthetic(0.12, {throttle:1, steer:0, handbrake:false});
      if (t.knockedCount > 0) { hitSnapshot = t; break; }
    }
    return JSON.stringify({ kp, hitSnapshot, end: window.__ktmTelemetry() });
  })()`);
  await sleep(500);
  const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(OUT_DIR, "09_knockable_barrier_sparks.png"), Buffer.from(png.data, "base64"));
  console.log("KNOCKABLE_VERIFIED", resJson);
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
