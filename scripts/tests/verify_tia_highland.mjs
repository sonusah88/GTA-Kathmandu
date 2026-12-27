import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/TIA_Highland_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9242",
  "--window-size=1280,720",
  "--user-data-dir=/tmp/ktm_tia_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9242/json")).json();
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
  const consoleErrors = [];
  ws.onmessage = (ev) => {
    const d = JSON.parse(ev.data);
    if (d.id && pending.has(d.id)) {
      const { res, rej } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) rej(new Error(d.error.message));
      else res(d.result);
    } else if (d.method === "Runtime.exceptionThrown") {
      consoleErrors.push(d.params?.exceptionDetails?.text || "RuntimeException");
    }
  };
  await cdpCall(ws, "Runtime.enable");
  await cdpCall(ws, "Page.enable");
  const evalJs = async (expression) => (await cdpCall(ws, "Runtime.evaluate", { expression, returnByValue: true }))?.result?.value;

  for (let i = 0; i < 80; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)")) break;
    await sleep(500);
  }
  await sleep(2500);

  const shot = async (fname) => {
    await sleep(800);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
  };

  // 1. Exact Koteshwor Chowk comparison angle looking N/NE toward TIA & Cat-I approach lights (Graphics High)
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1321.5, 1300.0, Math.PI * 0.88);");
  const koteshwor = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("01_koteshwor_tia_highland_view.png");

  // 2. Drive dead-center up Sinamangal Golden Gate Ramp onto International Terminal Forecourt
  // Exact Ramp: (1897.91, -518.63) -> (1966.55, -785.39)
  const rampYaw = Math.atan2(1966.55 - 1897.91, -785.39 - (-518.63));
  await evalJs(`window.__ktmControls.teleportTo(1902.5, -536.6, ${rampYaw}); window.__ktmControls.stepSynthetic(3.5, {throttle: 0.72, steer: 0, handbrake: false});`);
  const rampMid = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("02_sinamangal_ramp_climb.png");

  // 3. International Terminal Apron showing real 3D A319 & Widebody airliners + ATC Tower
  await evalJs("window.__ktmControls.teleportTo(2122.0, -900.0, 0.37);");
  const apron = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("03_tia_terminal_apron_atc.png");

  // 4. Runway 02 Threshold (+8.90m plateau) & Runway 20 Threshold (+31.50m uphill slope check)
  await evalJs("window.__ktmControls.teleportTo(1554.28, 827.62, 2.77);");
  const rwy02 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("04_tia_runway02_slope.png");

  await evalJs("window.__ktmControls.teleportTo(2809.22, -2278.44, 2.77);");
  const rwy20 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  // 5. Elevated Aerial Overview looking NE over Koteshwor/Tinkune/TIA Highland Terraces
  await evalJs("window.__ktmControls.setDebugCamPose(1180, 140, 420, 2060, 18, -620);");
  await shot("05_tia_aerial_terraces.png");
  await evalJs("window.__ktmControls.clearDebugCamPose();");

  // 6. Verify Dharahara (from open Sundhara west plaza looking East toward tower)
  await evalJs("window.__ktmControls.teleportTo(-2378.0, -1162.7, Math.PI * 0.5);");
  await shot("06_dharahara_clear_view.png");

  const summary = {
    errors: consoleErrors.length,
    consoleErrors,
    koteshwor: { y: koteshwor.pos.y, surfY: koteshwor.surfaceY, penMm: koteshwor.maxPenetrationM * 1000, puffs: koteshwor.vfxStats.puffs, fps: koteshwor.fps, calls: koteshwor.calls },
    rampMid: { kind: rampMid.surfaceKind, y: rampMid.pos.y, surfY: rampMid.surfaceY, penMm: rampMid.maxPenetrationM * 1000 },
    apron: { kind: apron.surfaceKind, y: apron.pos.y, surfY: apron.surfaceY, penMm: apron.maxPenetrationM * 1000 },
    rwy02: { kind: rwy02.surfaceKind, surfY: rwy02.surfaceY, penMm: rwy02.maxPenetrationM * 1000 },
    rwy20: { kind: rwy20.surfaceKind, surfY: rwy20.surfaceY, penMm: rwy20.maxPenetrationM * 1000 },
  };
  fs.writeFileSync(path.join(OUT_DIR, "qa_report.json"), JSON.stringify(summary, null, 2));
  console.log("TIA_HIGHLAND_QA_COMPLETE", JSON.stringify(summary));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
