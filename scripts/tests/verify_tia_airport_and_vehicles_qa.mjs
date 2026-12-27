import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/TIA_Airport_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9268",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_tia_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9268/json")).json();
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
  console.error("[TIA_QA] Connecting CDP...");
  const ws = await connectCdp();
  const consoleErrors = [];
  const networkErrors = [];
  ws.onmessage = (ev) => {
    const d = JSON.parse(ev.data);
    if (d.id && pending.has(d.id)) {
      const { res, rej } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) rej(new Error(d.error.message));
      else res(d.result);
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

  for (let i = 0; i < 90; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry && window.__ktmControls.getTIAAudit)")) break;
    await sleep(400);
  }
  await sleep(700);
  console.error("[TIA_QA] Scene ready");

  const shot = async (fname) => {
    await sleep(220);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[TIA_QA] Saved", fname);
  };

  // Preset 1 = High, Weather 0 = Clear Afternoon
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0);");

  // 1. Speed, Zero-Box, CC0 AutoImporter & <5ms Switch Audit
  const registryAudit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.getVehicleRegistryAudit())"));
  const switchTimings = JSON.parse(await evalJs(`JSON.stringify((() => {
    const seq = [];
    for (let i = 1; i <= 4; i++) {
      const r = window.__ktmControls.switchVehicle(i);
      seq.push({ idx: i, vehicle: r.vehicle, switchMs: r.switchMs });
    }
    window.__ktmControls.switchVehicle(0);
    return seq;
  })())`));
  console.error("[TIA_QA] Registry + Switch ok");

  // 2. Drive Loop Wheel-to-Road Grounding & Boom Barrier Test + Runway Altitude Audit
  const driveLoopAudit = JSON.parse(await evalJs(`JSON.stringify((() => {
    const audit = window.__ktmControls.getTIAAudit();
    const r02 = { x: 1554.28, z: 827.62 };
    const r20 = { x: 2809.22, z: -2278.44 };
    const L = Math.hypot(r20.x - r02.x, r20.z - r02.z);
    const ux = (r20.x - r02.x) / L, uz = (r20.z - r02.z) / L, ex = -uz, ez = ux;
    const swXZ = (s, w) => ({ x: r02.x + s * ux + w * ex, z: r02.z + s * uz + w * ez });

    const driveChecks = [];
    for (const lp of audit.loopSamples) {
      window.__ktmControls.teleportTo(lp.x, lp.z, 0.38);
      window.__ktmControls.stepSynthetic(0.8, null);
      const t = window.__ktmTelemetry();
      driveChecks.push({
        name: lp.name,
        kind: t.wheels?.[0]?.kind || lp.kind,
        amslM: +(1308.0 + t.pos.y).toFixed(2),
        maxPenMm: Math.max(...(t.wheels || []).map((w) => Math.abs(w.penetrationMm || 0))),
      });
    }
    // Park right in front of Golden Gate boom barrier and verify auto-lift (angleDeg > 45)
    const gg = swXZ(1392, -196);
    window.__ktmControls.teleportTo(gg.x, gg.z, 0.38);
    window.__ktmControls.stepSynthetic(1.2, null);
    const afterGate = window.__ktmControls.getTIAAudit();

    return {
      rwy02AmslM: audit.rwy02AmslM,
      rwy20AmslM: audit.rwy20AmslM,
      taxiwayPKind: audit.taxiwayPKind,
      forestStats: audit.forestStats,
      boom0AngleDeg: afterGate.boomGates?.[0]?.angleDeg || 0,
      driveChecks,
    };
  })())`));
  console.error("[TIA_QA] Drive Loop Audit:", JSON.stringify({
    rwy02: driveLoopAudit.rwy02AmslM,
    rwy20: driveLoopAudit.rwy20AmslM,
    taxiwayP: driveLoopAudit.taxiwayPKind,
    boom0: driveLoopAudit.boom0AngleDeg,
  }));

  // 3. Screenshot 1: TIA Golden Gate Entrance from Sinamangal Ring Road (clear of gantry!)
  await evalJs(`(() => {
    const r02 = { x: 1554.28, z: 827.62 }, r20 = { x: 2809.22, z: -2278.44 };
    const L = Math.hypot(r20.x - r02.x, r20.z - r02.z);
    const ux = (r20.x - r02.x)/L, uz = (r20.z - r02.z)/L, ex = -uz, ez = ux;
    const sw = (s, w) => ({ x: r02.x + s * ux + w * ex, z: r02.z + s * uz + w * ez });
    const pCar = sw(1386, -193);
    window.__ktmControls.teleportTo(pCar.x, pCar.z, 0.25);
    window.__ktmControls.stepSynthetic(0.8, null);
    const cPos = sw(1345, -196);
    const cLook = sw(1412, -206);
    window.__ktmControls.setDebugCamPose(cPos.x, 19.5, cPos.z, cLook.x, 22.0, cLook.z);
  })()`);
  await shot("01_tia_golden_gate_entrance.png");

  // 4. Screenshot 2: Central Roundabout (Welcome to TIA) & International Brick Terminal + ATC Tower + Curved Canopy
  await evalJs(`(() => {
    const r02 = { x: 1554.28, z: 827.62 }, r20 = { x: 2809.22, z: -2278.44 };
    const L = Math.hypot(r20.x - r02.x, r20.z - r02.z);
    const ux = (r20.x - r02.x)/L, uz = (r20.z - r02.z)/L, ex = -uz, ez = ux;
    const sw = (s, w) => ({ x: r02.x + s * ux + w * ex, z: r02.z + s * uz + w * ez });
    const pCar = sw(1655, -258);
    window.__ktmControls.teleportTo(pCar.x, pCar.z, 0.35);
    const cPos = sw(1635, -264);
    const cLook = sw(1745, -185);
    window.__ktmControls.setDebugCamPose(cPos.x, 31.0, cPos.z, cLook.x, 30.0, cLook.z);
  })()`);
  await shot("02_tia_roundabout_and_intl_terminal.png");

  // 5. Screenshot 3: Domestic Terminal + Curved Teal Roof + materials/ Chain-Link Fence + Parked Turboprops
  await evalJs(`(() => {
    const r02 = { x: 1554.28, z: 827.62 }, r20 = { x: 2809.22, z: -2278.44 };
    const L = Math.hypot(r20.x - r02.x, r20.z - r02.z);
    const ux = (r20.x - r02.x)/L, uz = (r20.z - r02.z)/L, ex = -uz, ez = ux;
    const sw = (s, w) => ({ x: r02.x + s * ux + w * ex, z: r02.z + s * uz + w * ez });
    const cPos = sw(2115, -242);
    const cLook = sw(2205, -165);
    window.__ktmControls.setDebugCamPose(cPos.x, 32.5, cPos.z, cLook.x, 28.0, cLook.z);
  })()`);
  await shot("03_tia_domestic_terminal_and_chainlink.png");

  // 6. Screenshot 4: International Arrivals Exit (DELUXE HALL), Underground Parking & Swooping Exit Arch Gate
  await evalJs(`(() => {
    const r02 = { x: 1554.28, z: 827.62 }, r20 = { x: 2809.22, z: -2278.44 };
    const L = Math.hypot(r20.x - r02.x, r20.z - r02.z);
    const ux = (r20.x - r02.x)/L, uz = (r20.z - r02.z)/L, ex = -uz, ez = ux;
    const sw = (s, w) => ({ x: r02.x + s * ux + w * ex, z: r02.z + s * uz + w * ez });
    const cPos = sw(1475, -238);
    const cLook = sw(1560, -228);
    window.__ktmControls.setDebugCamPose(cPos.x, 24.5, cPos.z, cLook.x, 19.5, cLook.z);
  })()`);
  await shot("04_tia_arrivals_deluxe_and_exit_arch.png");

  // 7. Screenshot 5: High Aerial View from above Koteshwor/Tinkune (matching aerial photograph!)
  await evalJs(`(() => {
    const r02 = { x: 1554.28, z: 827.62 }, r20 = { x: 2809.22, z: -2278.44 };
    const L = Math.hypot(r20.x - r02.x, r20.z - r02.z);
    const ux = (r20.x - r02.x)/L, uz = (r20.z - r02.z)/L, ex = -uz, ez = ux;
    const sw = (s, w) => ({ x: r02.x + s * ux + w * ex, z: r02.z + s * uz + w * ez });
    const cPos = sw(-320, -260);
    const cLook = sw(1450, -40);
    window.__ktmControls.setDebugCamPose(cPos.x, 245.0, cPos.z, cLook.x, 18.0, cLook.z);
  })()`);
  await shot("05_tia_aerial_from_koteshwor_tinkune.png");

  // 8. Screenshot 6: Nighttime TIA Runway, Cat-I Lights, 3° PAPI, ATC Beacon & Illuminated Departure Canopy
  await evalJs(`(() => {
    window.__ktmControls.setWeather(7);
    const r02 = { x: 1554.28, z: 827.62 }, r20 = { x: 2809.22, z: -2278.44 };
    const L = Math.hypot(r20.x - r02.x, r20.z - r02.z);
    const ux = (r20.x - r02.x)/L, uz = (r20.z - r02.z)/L, ex = -uz, ez = ux;
    const sw = (s, w) => ({ x: r02.x + s * ux + w * ex, z: r02.z + s * uz + w * ez });
    const cPos = sw(1648, -242);
    const cLook = sw(1820, -110);
    window.__ktmControls.setDebugCamPose(cPos.x, 54.0, cPos.z, cLook.x, 24.0, cLook.z);
    window.__ktmControls.stepSynthetic(0.3, null);
  })()`);
  await shot("06_tia_nighttime_runway_and_canopy.png");

  // 9. Screenshot 7: Divider Flora + Koteshwor LHT CC0 Traffic + Signal & Pedestrian Invariants Audit
  await evalJs(`(() => {
    window.__ktmControls.setWeather(0);
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);
    window.__ktmControls.stepSynthetic(8.0, null);
  })()`);
  await shot("07_koteshwor_lht_cc0_and_dividers.png");
  const finalTel = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const crowdAudit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.getCrowdAudit())"));

  console.log(JSON.stringify({
    consoleErrors,
    networkErrors,
    registryAudit: {
      decoderReadyMs: registryAudit.decoderReadyMs,
      preloadDurationMs: registryAudit.preloadDurationMs,
      gpuWarmupMs: registryAudit.gpuWarmupMs,
      loadedCount: registryAudit.loadedCount,
      failedUrls: registryAudit.failedUrls,
      playerBoxCount: registryAudit.playerBoxCount,
      aiBoxCount: registryAudit.aiBoxCount,
      memGeometries: registryAudit.memGeometries,
      memTextures: registryAudit.memTextures,
      autoImporter: {
        manifestCount: registryAudit.autoImporter?.manifestCount,
        preloadMs: registryAudit.autoImporter?.preloadMs,
        warmupMs: registryAudit.autoImporter?.warmupMs,
        errors: registryAudit.autoImporter?.errors,
        normalizedSpecs: registryAudit.autoImporter?.normalizedSpecs,
      },
    },
    switchTimings,
    driveLoopAudit,
    trafficAndCrowdAudit: {
      trafficAudit: finalTel.trafficAudit,
      crowdAudit,
      signalCounts: finalTel.signalCounts,
    },
    renderStatsHigh: { FPS: finalTel.fps, Calls: finalTel.calls, Tris: finalTel.triangles, preset: finalTel.preset },
  }, null, 2));

  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
