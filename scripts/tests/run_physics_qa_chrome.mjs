import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Physics_Repair/screenshots";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9236",
  "--window-size=1280,720",
  "--user-data-dir=/tmp/ktm_phys_qa2_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9236/json")).json();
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

  const evalJs = async (expression) => {
    const r = await cdpCall(ws, "Runtime.evaluate", { expression, returnByValue: true });
    return r?.result?.value;
  };

  for (let i = 0; i < 60; i++) {
    const ready = await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)");
    if (ready) break;
    await sleep(500);
  }
  await sleep(2000);

  const shot = async (fname) => {
    await sleep(600);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
  };

  const results = {};

  // TEST A: Stationary Ground Contact at Koteshwor Spawn + Wheel-level Close-Up + Debug (B)
  results.testA_koteshwor = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("01_koteshwor_grounded_clean.png");
  await evalJs("window.__ktmControls.setPhysDebug(true);");
  await shot("02_koteshwor_phys_debug.png");

  // TEST B: 5-Minute Simulated Idle (300s @ 120Hz = 36,000 steps)
  results.testB_five_min_idle = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.stepSynthetic(300.0, {throttle:0, steer:0, handbrake:false}))"));

  // TEST C & D: Straight Drive -> Handbrake Drift (Skidmarks + Rear Tire Smoke + Left/Right Body Roll)
  results.testC_straight = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.stepSynthetic(4.5, {throttle:1, steer:0, handbrake:false}))"));
  await evalJs("window.__ktmControls.setPhysDebug(false);");
  results.testD_drift = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.stepSynthetic(1.3, {throttle:1, steer:0.8, handbrake:true}))"));
  await shot("03_handbrake_drift_skid_smoke.png");

  // TEST E: 4-Location Grounding Gate (Bijulibazar Bridge, Tinkune Chowk/Bridge, New Baneshwor Showcase)
  await evalJs("window.__ktmControls.setPhysDebug(true); window.__ktmControls.teleportTo(-617.45, -224.41, 1.9);");
  results.testE_bijulibazar = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("04_bijulibazar_debug.png");

  await evalJs("window.__ktmControls.teleportTo(1244.95, 586.29, 0.0);");
  results.testE_tinkune = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  await evalJs("document.getElementById('btn-showcase').click(); window.__ktmControls.setPhysDebug(false);");
  await shot("05_baneshwor_clean.png");
  await evalJs("window.__ktmControls.setPhysDebug(true);");
  results.testE_baneshwor = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("06_baneshwor_debug.png");

  // TEST F: Solid Building Collision + Mid-Impact Sparks/Dust VFX
  results.testF_building = JSON.parse(await evalJs(`(() => {
    const t0 = window.__ktmTelemetry();
    const cols = window.__ktmControls.queryNearbyColliders(t0.pos.x, t0.pos.z, 70).filter(c => c.kind === 'building');
    cols.sort((a,b) => Math.hypot(a.x - t0.pos.x, a.z - t0.pos.z) - Math.hypot(b.x - t0.pos.x, b.z - t0.pos.z));
    const target = cols[0];
    const h = Math.atan2(target.x - t0.pos.x, target.z - t0.pos.z);
    window.__ktmControls.teleportTo(t0.pos.x, t0.pos.z, h);
    const beforeCols = window.__ktmTelemetry().collisionCount;
    const after = window.__ktmControls.stepSynthetic(5.8, {throttle:1, steer:0, handbrake:false});
    return JSON.stringify({ target, beforeCols, after });
  })()`));
  await shot("07_building_impact_vfx.png");

  // TEST G1: Knockable Prop Collision (Launch crate / bin / pole at >= 20 km/h)
  results.testG1_knockable = JSON.parse(await evalJs(`(() => {
    const kp = window.__ktmControls.getNearestKnockable();
    if (!kp) return JSON.stringify({ error: 'no knockable prop' });
    const sx = kp.x, sz = kp.z - 16.0;
    const h = Math.atan2(kp.x - sx, kp.z - sz);
    window.__ktmControls.teleportTo(sx, sz, h);
    const beforeK = window.__ktmTelemetry().knockedCount;
    const after = window.__ktmControls.stepSynthetic(2.6, {throttle:1, steer:0, handbrake:false});
    return JSON.stringify({ kp, beforeK, after });
  })()`));

  // TEST G2: AI Traffic Vehicle Collision (Drive into active AI vehicle along same road)
  results.testG2_vehicle = JSON.parse(await evalJs(`(() => {
    const ai = window.__ktmControls.getNearestAiTarget();
    if (!ai) return JSON.stringify({ error: 'no AI vehicle' });
    const fx = Math.sin(ai.rotY), fz = Math.cos(ai.rotY);
    window.__ktmControls.teleportTo(ai.x - fx * 9.0, ai.z - fz * 9.0, ai.rotY);
    const beforeCols = window.__ktmTelemetry().collisionCount;
    const after = window.__ktmControls.stepSynthetic(2.2, {throttle:1, steer:0, handbrake:false});
    return JSON.stringify({ ai, beforeCols, after });
  })()`));
  await shot("08_vehicle_impact_vfx.png");

  // TEST H: Uneven Terrain Suspension Compression & Rebound
  results.testH_terrain = JSON.parse(await evalJs(`(() => {
    window.__ktmControls.teleportTo(1355.0, 1320.0, Math.PI * 0.5);
    return JSON.stringify(window.__ktmControls.stepSynthetic(3.5, {throttle:1, steer:0, handbrake:false}));
  })()`));

  results.consoleErrors = consoleErrors;
  fs.writeFileSync(path.join(OUT_DIR, "..", "qa_results.json"), JSON.stringify(results, null, 2));
  console.log("QA_COMPLETE", JSON.stringify({
    errors: consoleErrors.length,
    koteshwor_pen_mm: results.testA_koteshwor.maxPenetrationM * 1000,
    idle_drift_y: Math.abs(results.testB_five_min_idle.pos.y - results.testA_koteshwor.pos.y),
    drift_skidQuads: results.testD_drift.vfxStats.skidQuads,
    drift_puffs: results.testD_drift.vfxStats.puffs,
    bijulibazar_pen_mm: results.testE_bijulibazar.maxPenetrationM * 1000,
    tinkune_pen_mm: results.testE_tinkune.maxPenetrationM * 1000,
    baneshwor_pen_mm: results.testE_baneshwor.maxPenetrationM * 1000,
    building_col_delta: results.testF_building.after.collisionCount - results.testF_building.beforeCols,
    building_sparks: results.testF_building.after.vfxStats.sparks,
    knocked_delta: (results.testG1_knockable.after?.knockedCount || 0) - (results.testG1_knockable.beforeK || 0),
    vehicle_col_delta: (results.testG2_vehicle.after?.collisionCount || 0) - (results.testG2_vehicle.beforeCols || 0),
    vehicle_col_kind: results.testG2_vehicle.after?.lastCollisionKind,
    terrain_pen_mm: results.testH_terrain.maxPenetrationM * 1000,
  }));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
