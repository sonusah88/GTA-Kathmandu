import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/WebGPU_Overhaul_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

// Use host RTX 4050 Vulkan/EGL GPU cleanly when available in headless Chrome
const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-unsafe-webgpu",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=vulkan",
  "--enable-features=Vulkan",
  "--remote-debugging-port=9275",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_webgpu_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 45; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9275/json")).json();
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
  console.error("[WEBGPU_QA] Connecting CDP...");
  const ws = await connectCdp();
  const consoleErrors = [];
  const consoleLogs = [];
  const networkErrors = [];
  ws.onmessage = (ev) => {
    const d = JSON.parse(ev.data);
    if (d.id && pending.has(d.id)) {
      const { res, rej } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) rej(new Error(d.error.message));
      else res(d.result);
    } else if (d.method === "Runtime.consoleAPICalled") {
      const txt = (d.params?.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
      if (d.params?.type === "error") consoleErrors.push(txt);
      else consoleLogs.push(txt);
    } else if (d.method === "Runtime.exceptionThrown") {
      consoleErrors.push((d.params?.exceptionDetails?.text || "") + " " + (d.params?.exceptionDetails?.exception?.description || ""));
    } else if (d.method === "Network.responseReceived") {
      const r = d.params?.response;
      if (r && r.url?.startsWith("http://127.0.0.1:4173/") && !r.url.endsWith("favicon.ico") && r.status >= 400) {
        networkErrors.push({ url: r.url, status: r.status });
      }
    }
  };
  await cdpCall(ws, "Runtime.enable");
  await cdpCall(ws, "Page.enable");
  await cdpCall(ws, "Network.enable");

  const evalJs = async (expression, awaitPromise = false) => {
    const r = await cdpCall(ws, "Runtime.evaluate", { expression, returnByValue: true, awaitPromise });
    if (r?.exceptionDetails) {
      consoleErrors.push((r.exceptionDetails.text || "") + " " + (r.exceptionDetails.exception?.description || ""));
    }
    return r?.result?.value;
  };

  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmControls.getRenderAudit)")) {
      ready = true;
      break;
    }
    await sleep(400);
  }
  if (!ready) {
    console.error("[WEBGPU_QA] Errors before timeout:", JSON.stringify({ consoleErrors, networkErrors, consoleLogs: consoleLogs.slice(-15) }, null, 2));
    throw new Error("Timed out waiting for GTA Kathmandu scene ready");
  }

  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(1);");
  await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))", true);
  await sleep(600);

  const shot = async (fname) => {
    await evalJs("window.__ktmControls.renderOnce?.();");
    await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
    await sleep(220);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[WEBGPU_QA] Saved", fname);
  };

  // Run full render + asset + physics sanity audit
  const auditRaw = await evalJs("JSON.stringify({ render: window.__ktmControls.getRenderAudit(), tel: window.__ktmTelemetry() })");
  const audit = JSON.parse(auditRaw);

  // Screenshot 1: Koteshwor Chowk Daylight (Preset: High, Weather: Clear Afternoon, cleanly on LHT asphalt approach)
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.setWeather(1); window.__ktmControls.teleportTo(1325.0, 1285.0, 0.0);");
  await evalJs("window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });");
  await shot("01_koteshwor_daylight.png");

  // Screenshot 2: Bumper-level Close-up on Road + KMC Footpath at New Baneshwor (-7.2, 42.0)
  await evalJs(`
    window.__ktmControls.setWeather(1);
    window.__ktmControls.teleportTo(-7.2, 42.0, Math.atan2(13.3, -74.8));
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
    const s = window.__ktmControls.querySurface(-7.2, 42.0);
    window.__ktmControls.setDebugCamPose(-11.0, s.y + 1.25, 49.0, -4.5, s.y + 1.65, 25.0);
  `);
  await shot("02_bumper_road_kmc_closeup.png");

  // Screenshot 3: Golden-Hour Sunset (Weather 6, Bijulibazar Twin Network Arch Bridge approach)
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(6);
    window.__ktmControls.teleportTo(-558.0, -203.0, -Math.PI * 0.62);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
  `);
  await shot("03_golden_hour_sunset.png");

  // Screenshot 4: Wet-Road Post-Rain Monsoon Reflections (Weather 5)
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(5);
    window.__ktmControls.teleportTo(0.0, 0.0, Math.PI * 0.55);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
  `);
  await shot("04_monsoon_wet_reflections.png");

  // Screenshot 5: Tribhuvan International Airport (Clear Winter Morning + Himalayas + Runway 02/20)
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(0);
    const rwyY = window.__ktmControls.querySurface(1950.0, -560.0).y;
    window.__ktmControls.teleportTo(1950.0, -560.0, 0.35);
    window.__ktmControls.stepSynthetic(0.25, { throttle: 0.0, steer: 0.0 });
    window.__ktmControls.setDebugCamPose(1932.0, rwyY + 7.5, -520.0, 2070.0, rwyY + 5.0, -860.0);
  `);
  await shot("05_tia_airport.png");

  const report = {
    audit,
    consoleErrors,
    networkErrors,
    sampleLogs: consoleLogs.slice(0, 12),
    passed:
      audit.render.boxVehicles === 0 &&
      audit.render.stickFigureHumans === 0 &&
      audit.render.billboardTrees === 0 &&
      audit.render.loadedPbrCount === 19 &&
      audit.render.loadedHdris.length === 5 &&
      audit.render.loadedOptimizedModels.length === 15 &&
      networkErrors.length === 0 &&
      consoleErrors.length === 0,
  };
  fs.writeFileSync(path.join(OUT_DIR, "qa_report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exitCode = 1;
} finally {
  chrome.kill("SIGKILL");
}
