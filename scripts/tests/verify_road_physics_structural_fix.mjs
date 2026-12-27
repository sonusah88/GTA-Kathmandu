import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Structural_Fix_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9246",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_struct2_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9246/json")).json();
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
    await sleep(400);
  }
  await sleep(1200);

  const shot = async (fname) => {
    await sleep(350);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
  };

  // 1. Automated 500-point Road-Terrain & Streetlight Corridor Audit
  const roadAudit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.auditRoadCorridors(500))"));

  // 2. Strict Key-Held-Only, Zero Idle Creep & Exponential Speed Decay Test
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  const beforeIdle = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.stepSynthetic(2.5, null);"); // No keys pressed for 2.5s
  const afterIdle = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const idleCreepM = Math.hypot(afterIdle.pos.x - beforeIdle.pos.x, afterIdle.pos.z - beforeIdle.pos.z);

  // Hold KeyW for 3.0s, then release KeyW and sample exponential coast decay
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(3.0, null);");
  const peakHeld = JSON.parse(await evalJs("JSON.stringify({t: window.__ktmTelemetry(), inp: window.__ktmControls.getInputState()})"));
  await evalJs("window.__ktmControls.setKey('KeyW', false); window.__ktmControls.stepSynthetic(0.1, null);");
  const rel0 = JSON.parse(await evalJs("JSON.stringify({t: window.__ktmTelemetry(), inp: window.__ktmControls.getInputState()})"));
  await evalJs("window.__ktmControls.stepSynthetic(1.5, null);");
  const coast15 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.stepSynthetic(2.5, null);");
  const coast40 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.stepSynthetic(8.0, null);");
  const coastSettled = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  // 3. Koteshwor Chowk NW view (verifying zero green hills on road & zero hood smoke)
  await evalJs("window.__ktmControls.teleportTo(1321.5, 1300.0, -Math.PI * 0.65);");
  const koteshworNw = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("01_koteshwor_nw_no_green_hills.png");

  // 4. Koteshwor straight drive (12 km/h) -> zero poles on dashed lanes, zero white hood smoke
  await evalJs("window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI); window.__ktmControls.stepSynthetic(1.2, {throttle: 0.45, steer: 0, handbrake: false});");
  const drive12 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("02_koteshwor_clean_lanes_no_smoke.png");

  // 5. Footpath Climb Test (find exact tiled sidewalk near Koteshwor Ring Road z=1185, climb beveled curb, park ON TOP, then descend)
  const swInfo = JSON.parse(await evalJs(`JSON.stringify((() => {
    let best = null;
    for (let x = 1300; x <= 1360; x += 0.25) {
      const s = window.__ktmControls.querySurface(x, 1185);
      if (s.kind === "sidewalk" && (!best || x < best.x)) best = { x, z: 1185, surf: s };
    }
    return best;
  })())`));
  let onWalk = null, backOnRoad = null;
  if (swInfo) {
    // Spawn 5.5m east of sidewalk center (on asphalt), facing NW across curb toward swInfo
    const startX = swInfo.x + 5.5;
    const startZ = swInfo.z + 5.0;
    const climbYaw = Math.atan2(swInfo.x - startX, swInfo.z - startZ);
    await evalJs(`window.__ktmControls.teleportTo(${startX}, ${startZ}, ${climbYaw}); window.__ktmControls.stepSynthetic(1.6, {throttle: 0.55, steer: 0, handbrake: false});`);
    onWalk = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
    await shot("03_fortuner_on_beveled_curb_footpath.png");
    await evalJs("window.__ktmControls.stepSynthetic(1.2, {throttle: -0.5, steer: 0, handbrake: false});");
    backOnRoad = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  }

  // 6. New Baneshwor Showcase batched performance view
  await evalJs("window.__ktmControls.teleportTo(-40.0, 0.0, Math.PI * 0.5);");
  const baneshwor = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("04_baneshwor_showcase_batched.png");

  // 7. Sinamangal Ramp view
  await evalJs("window.__ktmControls.teleportTo(1897.9, -518.6, 0.1);");
  const sinamangal = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("05_sinamangal_graded_corridor.png");

  const summary = {
    errors: consoleErrors.length,
    consoleErrors,
    roadAudit,
    handling: {
      idleCreepM: Number(idleCreepM.toFixed(4)),
      idleKmh: afterIdle.kmh,
      peakHeldKmh: peakHeld.t.kmh,
      peakHeldThrottle: Number(peakHeld.inp.throttle.toFixed(3)),
      releaseThrottle: Number(rel0.inp.throttle.toFixed(3)),
      coast0Kmh: rel0.t.kmh,
      coast15Kmh: coast15.kmh,
      coast40Kmh: coast40.kmh,
      coastSettledKmh: coastSettled.kmh,
    },
    koteshworNw: { calls: koteshworNw.calls, tris: koteshworNw.triangles, penMm: koteshworNw.maxPenetrationM * 1000, puffs: koteshworNw.vfxStats.puffs },
    drive12: { kmh: drive12.kmh, puffs: drive12.vfxStats.puffs, penMm: drive12.maxPenetrationM * 1000 },
    sidewalkTest: swInfo ? {
      targetKind: swInfo.surf.kind,
      onWalkKind: onWalk.surfaceKind,
      onWalkY: onWalk.pos.y,
      onWalkSurfY: onWalk.surfaceY,
      penMm: onWalk.maxPenetrationM * 1000,
      roll: onWalk.roll,
      pitch: onWalk.pitch,
      backKind: backOnRoad.surfaceKind,
      backPenMm: backOnRoad.maxPenetrationM * 1000,
    } : null,
    baneshwor: { calls: baneshwor.calls, tris: baneshwor.triangles, penMm: baneshwor.maxPenetrationM * 1000 },
    sinamangal: { kind: sinamangal.surfaceKind, y: sinamangal.pos.y, surfY: sinamangal.surfaceY, penMm: sinamangal.maxPenetrationM * 1000 },
  };
  fs.writeFileSync(path.join(OUT_DIR, "qa_report.json"), JSON.stringify(summary, null, 2));
  console.log("STRUCTURAL_AND_HANDLING_QA_COMPLETE", JSON.stringify(summary));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
