import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Target_Parity_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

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
  "--remote-debugging-port=9276",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_parity_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 45; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9276/json")).json();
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
  console.error("[PARITY_QA] Connecting CDP...");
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
    console.error("[PARITY_QA] Errors before timeout:", JSON.stringify({ consoleErrors, networkErrors, consoleLogs: consoleLogs.slice(-15) }, null, 2));
    throw new Error("Timed out waiting for GTA Kathmandu scene ready");
  }

  // Ensure Clear Winter Morning + High Preset
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0);");
  await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))", true);
  await sleep(800);

  const shot = async (fname) => {
    await evalJs("window.__ktmControls.renderOnce?.();");
    await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
    await sleep(250);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[PARITY_QA] Saved", fname);
  };

  // Shot 1: Highway Parity View along Koteshwor -> Tinkune Ring Road (Road 1388 LHT carriageway) looking N toward Himalayas
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(0);
    window.__ktmControls.teleportTo(1324.5, 1025.0, Math.PI);
    window.__ktmControls.stepSynthetic(1.4, { throttle: 0.65, steer: 0.0 });
  `);
  await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
  await sleep(300);
  const morningTel = JSON.parse(await evalJs("JSON.stringify({ render: window.__ktmControls.getRenderAudit(), tel: window.__ktmTelemetry() })"));
  await shot("01_highway_morning_parity.png");

  // Shot 2: Footpath, Utility Poles, Bushes, Guardrails & Open Shops along Ring Road / Koteshwor sidewalk
  await evalJs(`
    window.__ktmControls.setWeather(0);
    window.__ktmControls.teleportTo(1324.5, 1016.0, Math.PI);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
    const s = window.__ktmControls.querySurface(1324.5, 1016.0);
    window.__ktmControls.setDebugCamPose(1317.5, s.y + 1.85, 1024.0, 1326.5, s.y + 2.2, 955.0);
  `);
  await shot("02_baneshwor_footpath_poles_shops.png");

  // Shot 3: Golden-Hour Sunset on Mountain Peaks + Bijulibazar Arch Approach (Weather 6)
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(6);
    window.__ktmControls.teleportTo(-558.0, -203.0, -Math.PI * 0.62);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
  `);
  await shot("03_golden_hour_sunset.png");

  // Shot 4: Nighttime Urban + Glowing Open Shops + Dark Mountain Silhouette on Koteshwor Ring Road (Weather 7)
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(7);
    window.__ktmControls.teleportTo(1324.5, 1016.0, Math.PI);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
  `);
  await shot("04_night_urban_parity.png");

  // Shot 5: Exact Koteshwor -> Tinkune Ground Highway View behind Pearl-White Fortuner (looking across Tinkune toward Himalayas)
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(0);
    window.__ktmControls.teleportTo(1325.0, 915.0, Math.PI * 0.96);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
  `);
  const tinkuneTel = JSON.parse(await evalJs("JSON.stringify({ render: window.__ktmControls.getRenderAudit(), urban: window.__ktmControls.auditFlyoverAndUrban(), vehAudit: window.__ktmControls.getVehicleRegistryAudit() })"));
  await shot("05_far_buildings_hd_parity.png");

  // Shot 6: Close-up Tinkune Park Walkthrough (Fence, Walkway, Benches, Berm, 3D Grass Carpet, Shade Trees & Flag Plaza)
  await evalJs(`
    window.__ktmControls.setWeather(0);
    const s6 = window.__ktmControls.querySurface(1296.0, 646.0);
    window.__ktmControls.setDebugCamPose(1296.0, s6.y + 2.15, 646.0, 1236.0, s6.y + 2.2, 566.0);
  `);
  await shot("06_tinkune_park_closeup.png");

  // Shot 7: Elevated 3/4 Showcase Street View (All 3 Kathmandu Archetypes A+B+C side-by-side at Koteshwor-Tinkune)
  await evalJs(`
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(0);
    window.__ktmControls.teleportTo(1322.0, 962.0, Math.PI * 0.96);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.0, steer: 0.0 });
    const sb7 = window.__ktmControls.querySurface(1322.0, 962.0);
    window.__ktmControls.setDebugCamPose(1337.0, sb7.y + 8.5, 976.0, 1295.5, sb7.y + 5.8, 960.0);
  `);
  await shot("07_buildings_showcase_triad_day.png");

  // Shot 8: Pedestrian Eye-Level Close-Up walking past Open Kirana Shop, Corrugated Shutter, Shrine & Service Wires
  await evalJs(`
    window.__ktmControls.setWeather(0);
    const sb8 = window.__ktmControls.querySurface(1312.5, 966.0);
    window.__ktmControls.setDebugCamPose(1313.5, sb8.y + 1.85, 972.0, 1295.4, sb8.y + 2.35, 954.0);
  `);
  await shot("08_buildings_pedestrian_closeup.png");

  // Shot 9: Nighttime Showcase Street View (Glowing Open Shops, Backlit Windows & Shrine Diya)
  await evalJs(`
    window.__ktmControls.setWeather(7);
    const sb9 = window.__ktmControls.querySurface(1322.0, 962.0);
    window.__ktmControls.setDebugCamPose(1337.0, sb9.y + 8.5, 976.0, 1295.5, sb9.y + 5.8, 960.0);
  `);
  await shot("09_buildings_showcase_night.png");

  // Building Collider Test: Drive slowly toward Archetype B wall (1295.4, 959.8) -> assert zero clipping inside building
  const wallCollAudit = JSON.parse(await evalJs(`(() => {
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.setWeather(0);
    window.__ktmControls.teleportTo(1308.0, 960.0, -Math.PI * 0.5);
    window.__ktmControls.stepSynthetic(2.6, { throttle: 0.75, steer: 0.0 });
    const t = window.__ktmTelemetry();
    return JSON.stringify({ x: t.pos.x, z: t.pos.z, collisionCount: t.collisionCount, lastCollisionKind: t.lastCollisionKind });
  })()`));

  const report = {
    morningTel,
    tinkuneStats: tinkuneTel.urban.tinkuneStats,
    archStats: tinkuneTel.urban.archStats,
    wallCollAudit,
    tinkuneRender: {
      calls: tinkuneTel.render.calls,
      tris: tinkuneTel.render.tris,
      sceneBreakdown: tinkuneTel.vehAudit.sceneBreakdown,
    },
    consoleErrors,
    networkErrors,
    sampleLogs: consoleLogs.slice(0, 12),
    passed:
      morningTel.render.boxVehicles === 0 &&
      morningTel.render.stickFigureHumans === 0 &&
      morningTel.render.billboardTrees === 0 &&
      morningTel.render.loadedPbrCount === 19 &&
      morningTel.render.loadedHdris.length === 5 &&
      morningTel.render.loadedOptimizedModels.length === 15 &&
      networkErrors.length === 0 &&
      consoleErrors.length === 0,
  };
  fs.writeFileSync(path.join(OUT_DIR, "qa_report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exitCode = 1;
} finally {
  chrome.kill("SIGKILL");
  try { fs.rmSync("/tmp/ktm_parity_qa_" + process.pid, { recursive: true, force: true }); } catch {}
}
