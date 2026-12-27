import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Materials_Integration_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9239",
  "--window-size=1280,720",
  "--user-data-dir=/tmp/ktm_mat_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9239/json")).json();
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
    await sleep(750);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
  };

  // 1. Default Toyota Fortuner at Koteshwor Ring Road
  await evalJs("window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1321.5, 1300.0, Math.PI);");
  const fort = JSON.parse(await evalJs("JSON.stringify({veh: document.getElementById('veh-label').textContent, t: window.__ktmTelemetry()})"));
  await shot("01_fortuner_koteshwor_default.png");

  // 2. Exit Fortuner -> Balen Shah 3D character standing beside Fortuner
  const exitRes = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.toggleEnterExit())"));
  await shot("02_balen_next_to_fortuner.png");

  // 3. Re-enter, move to Baneshwor, exit & walk Balen forward along street
  await evalJs("window.__ktmControls.toggleEnterExit(); document.getElementById('btn-showcase').click(); window.__ktmControls.toggleEnterExit(); window.__ktmControls.stepSynthetic(1.1, {throttle:1, steer:0, handbrake:false});");
  const balenWalk = JSON.parse(await evalJs("JSON.stringify({gear: document.getElementById('gear-rpm').textContent, t: window.__ktmTelemetry()})"));
  await shot("03_balen_walking_baneshwor.png");

  // 4. Re-enter & switch to Real Mahindra Scorpio GLB (index 1)
  await evalJs("window.__ktmControls.toggleEnterExit(); window.__ktmControls.switchVehicle(1);");
  const scorp = JSON.parse(await evalJs("JSON.stringify({veh: document.getElementById('veh-label').textContent, t: window.__ktmTelemetry()})"));
  await shot("04_scorpio_real_baneshwor.png");

  // 5. Dharahara Sundhara Tower (parked at (-2325, -1085) facing North toward tower at (-2325.1, -1162.7))
  await evalJs("window.__ktmControls.switchVehicle(0); window.__ktmControls.teleportTo(-2325.0, -1088.0, Math.PI);");
  await shot("05_dharahara_sundhara.png");

  // 6. BICC 2026 Post-Fire Era Toggle with apocalyptic ruins (parked on plaza avenue facing BICC)
  await evalJs("window.__ktmControls.teleportTo(151.05, -2.0, 0.0); window.__ktmControls.toggleEra();");
  await shot("06_bicc_postfire_era.png");

  const summary = {
    errors: consoleErrors.length,
    consoleErrors,
    fortuner_label: fort.veh,
    fortuner_pen_mm: fort.t.maxPenetrationM * 1000,
    fortuner_fps: fort.t.fps,
    fortuner_tris: fort.t.triangles,
    balen_exit: exitRes,
    balen_walk_label: balenWalk.gear,
    scorpio_label: scorp.veh,
    scorpio_pen_mm: scorp.t.maxPenetrationM * 1000,
  };
  fs.writeFileSync(path.join(OUT_DIR, "qa_report.json"), JSON.stringify(summary, null, 2));
  console.log("MATERIALS_QA_COMPLETE", JSON.stringify(summary));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
