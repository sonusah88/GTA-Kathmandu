import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const phaseArg = process.argv.find((a) => a.startsWith("--phase=")) || "--phase=after";
const PHASE = phaseArg.split("=")[1] || "after";
const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Asset_Previews/Batch1";
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = 9272;
const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  `--remote-debugging-port=${PORT}`,
  "--window-size=1920,1080",
  `--user-data-dir=/tmp/ktm_batch1_qa_${PHASE}_${process.pid}`,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        return ws;
      }
    } catch {}
    await sleep(300);
  }
  throw new Error("CDP timeout");
}

let msgId = 1;
const pending = new Map();
function cdpCall(ws, method, params = {}) {
  const id = msgId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

try {
  const ws = await connectCdp();
  const consoleErrors = [];
  const networkErrors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) p.reject(new Error(m.error.message));
      else p.resolve(m.result);
    } else if (m.method === "Runtime.exceptionThrown") {
      consoleErrors.push(m.params?.exceptionDetails?.text || "RuntimeException");
    } else if (m.method === "Network.loadingFailed") {
      networkErrors.push(m.params?.errorText || "NetworkFailed");
    }
  };
  await cdpCall(ws, "Runtime.enable");
  await cdpCall(ws, "Network.enable");
  await cdpCall(ws, "Page.enable");

  const evalJs = async (expression, awaitPromise = false) => {
    const r = await cdpCall(ws, "Runtime.evaluate", { expression, awaitPromise, returnByValue: true });
    if (r?.exceptionDetails) {
      consoleErrors.push((r.exceptionDetails.text || "") + " " + (r.exceptionDetails.exception?.description || ""));
    }
    return r?.result?.value;
  };

  for (let i = 0; i < 90; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmControls.querySurface)")) break;
    await sleep(400);
  }
  // Allow async HDRI / audio preloads a short window when running in "after" phase
  await sleep(1600);
  await evalJs("window.__ktmControls.setPreset(1);");

  const shot = async (fname) => {
    await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))", true);
    await sleep(200);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error(`[BATCH1_QA] Saved ${fname}`);
  };

  const results = {};

  // 1. Representative New Baneshwor Street (Clear Winter Morning HDRI + Shutters + Crates + Concrete)
  await evalJs(`(() => {
    window.__ktmControls.setWeather(0);
    window.__ktmControls.teleportTo(-28, 12, Math.PI * 0.45);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0 });
    const s = window.__ktmControls.querySurface(15, 22);
    window.__ktmControls.setDebugCamPose(-35, s.y + 4.8, 18, 42, s.y + 7.2, -16);
  })()`);
  await shot(`01_baneshwor_street_${PHASE}.png`);
  results.baneshwor = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  // 2. Heritage Scene: Pashupatinath Temple & Bagmati Riverbank (river_small_rocks + boulder_01)
  await evalJs(`(() => {
    window.__ktmControls.setWeather(0);
    const p = window.__ktmControls.querySurface(1192, -2238);
    const tY = window.__ktmControls.querySurface(1230.5, -2239.7).y;
    window.__ktmControls.teleportTo(1182, -2236, Math.PI * 0.5);
    window.__ktmControls.setDebugCamPose(1184, tY + 9.5, -2210, 1230.5, tY + 9.0, -2240);
  })()`);
  await shot(`02_pashupatinath_bagmati_${PHASE}.png`);
  results.pashupatinath = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  // 3. Road-Level Vehicle Reflections (Toyota Fortuner on Madan Bhandari Path under Golden-Hour Sunset)
  await evalJs(`(() => {
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(6);
    window.__ktmControls.teleportTo(-380, -145, Math.PI * 0.48);
    window.__ktmControls.stepSynthetic(0.35, { throttle: 0.0 });
  })()`);
  await shot(`03_road_level_fortuner_${PHASE}.png`);
  results.vehicle = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  // 4. Monsoon Overcast Rain + Worn Concrete TIA Apron (only in AFTER phase or both for comparison)
  await evalJs(`(() => {
    window.__ktmControls.setWeather(4);
    window.__ktmControls.teleportTo(2120, -960, 0.38);
    window.__ktmControls.stepSynthetic(0.35, { throttle: 0.0 });
  })()`);
  await shot(`04_tia_concrete_monsoon_${PHASE}.png`);
  results.monsoonTia = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  const envCheck = JSON.parse(await evalJs(`JSON.stringify({
    hdriLoaded: window.__ktmControls.getHdriStatus ? window.__ktmControls.getHdriStatus() : null,
    rendererMemory: window.__ktmTelemetry().rendererMemory || null
  })`));

  console.log(JSON.stringify({ phase: PHASE, consoleErrors, networkErrors, results, envCheck }, null, 2));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
