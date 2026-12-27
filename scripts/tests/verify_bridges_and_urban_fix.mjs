import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Urban_Bridge_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9248",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_urban_bridge_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9248/json")).json();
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
  console.error("[STEP] connecting CDP...");
  const ws = await connectCdp();
  console.error("[STEP] CDP connected");
  const consoleErrors = [];
  ws.onmessage = (ev) => {
    const d = JSON.parse(ev.data);
    if (d.id && pending.has(d.id)) {
      const { res, rej } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) rej(new Error(d.error.message));
      else res(d.result);
    } else if (d.method === "Runtime.exceptionThrown") {
      const txt = d.params?.exceptionDetails?.text + " " + (d.params?.exceptionDetails?.exception?.description || "");
      console.error("[BROWSER_ERR]", txt);
      consoleErrors.push(txt);
    }
  };
  await cdpCall(ws, "Runtime.enable");
  await cdpCall(ws, "Page.enable");
  const evalJs = async (expression) => {
    const r = await cdpCall(ws, "Runtime.evaluate", { expression, returnByValue: true });
    if (r?.exceptionDetails) {
      const msg = r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || "");
      console.error("[EVAL_ERR]", msg);
      consoleErrors.push(msg);
    }
    return r?.result?.value;
  };

  for (let i = 0; i < 80; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)")) break;
    await sleep(400);
  }
  console.error("[STEP] scene ready");
  await sleep(800);

  const shot = async (fname) => {
    await sleep(350);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
  };

  // 1. Automated Flyover Clearance, Lane Pier, Urban Pad & Road Corridor Audit + Spawn Road-Edge Shot
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  await shot("00_spawn_koteshwor_road_edges.png");
  console.error("[STEP] running auditFlyoverAndUrban");
  const audit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.auditFlyoverAndUrban())"));
  const minSoffitClearM = (audit.bridges || []).reduce((m, b) => Math.min(m, b.soffitClearM ?? 99), 99);
  console.error("[STEP] audit done:", JSON.stringify({ buriedShutters: audit.buriedShutters, piersInLane: audit.piersInLane, minSoffitClearM }));

  // 2. Key-Held-Only, Zero Idle Creep & Exponential Speed Decay (fast substeps in Medium so SwiftShader stays snappy, then verify High)
  console.error("[STEP] 2a teleport");
  await evalJs("window.__ktmControls.setPreset(2); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  const beforeIdle = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  console.error("[STEP] 2b idle 1.0s");
  await evalJs("window.__ktmControls.stepSynthetic(1.0, null);");
  const afterIdle = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const idleCreepM = Math.hypot(afterIdle.pos.x - beforeIdle.pos.x, afterIdle.pos.z - beforeIdle.pos.z);
  console.error("[STEP] 2c accel 1.5s");
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(1.5, null);");
  const peakHeld = JSON.parse(await evalJs("JSON.stringify({t: window.__ktmTelemetry(), inp: window.__ktmControls.getInputState()})"));
  console.error("[STEP] 2d coast");
  await evalJs("window.__ktmControls.setKey('KeyW', false); window.__ktmControls.stepSynthetic(0.1, null);");
  const rel0 = JSON.parse(await evalJs("JSON.stringify({t: window.__ktmTelemetry(), inp: window.__ktmControls.getInputState()})"));
  await evalJs("window.__ktmControls.stepSynthetic(1.0, null);");
  const coast15 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.stepSynthetic(1.2, null);");
  const coast40 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  // 3. Drive-UNDER Koteshwor Flyover along Ring Road corridor (must NOT snap to elevated roof!)
  console.error("[STEP] 3. drive under flyover");
  const yawUnder = Number(Math.atan2(1334.5 - 1332.0, 1330.0 - 1270.0).toFixed(5));
  await evalJs(`window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(1332.2, 1270.0, ${yawUnder});`);
  const underStart = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(2.0, null);");
  const underMid = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.setKey('KeyW', false); window.__ktmControls.setPreset(1);");
  await shot("01_flyover_drive_under.png");
  console.error("[STEP] 3b shot 01 captured");

  // 4. Drive-OVER Koteshwor MSE Approach Ramp -> Elevated Concrete Viaduct
  console.error("[STEP] 4. drive over MSE ramp");
  const startGroundSurf = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.querySurface(1323.5, 1105.0))"));
  const yawRamp = Number(Math.atan2(1330.0 - 1323.5, 1215.0 - 1105.0).toFixed(5));
  await evalJs(`window.__ktmControls.setPreset(2); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(1323.1, 1096.0, ${yawRamp});`);
  const rampStart = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const climbStats = await evalJs(`(() => {
    let maxY = -999, midShot = null;
    for (let s = 0; s < 16; s++) {
      const cur = window.__ktmTelemetry();
      const tx = cur.pos.z < 1215 ? (1323.5 + ((cur.pos.z - 1105) / 110) * 6.5) : (1330 + ((cur.pos.z - 1215) / 100) * 4.5);
      const targetYaw = cur.pos.z < 1215 ? Math.atan2(6.5, 110) : Math.atan2(4.5, 100);
      let err = (tx - cur.pos.x) * 0.14 + (targetYaw - cur.heading) * 1.4;
      err = Math.max(-0.45, Math.min(0.45, err));
      const t = window.__ktmControls.stepSynthetic(0.6, { throttle: 1.0, steer: err });
      if (t.pos.y > maxY) maxY = t.pos.y;
      if (s === 7) midShot = t;
    }
    window.__ktmControls.setPreset(1);
    return JSON.stringify({ maxY, midShot, end: window.__ktmTelemetry() });
  })()`);
  const climbParsed = JSON.parse(climbStats);
  await shot("02_flyover_viaduct_top.png");
  console.error("[STEP] 4b shot 02 captured");

  // Capture mid-MSE ramp climbing angle for visual inspection
  await evalJs(`window.__ktmControls.setPreset(2); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(1323.1, 1096.0, ${yawRamp});
    for (let s = 0; s < 8; s++) {
      const cur = window.__ktmTelemetry();
      const tx = 1323.5 + ((cur.pos.z - 1105) / 110) * 6.5;
      const err = Math.max(-0.45, Math.min(0.45, (tx - cur.pos.x) * 0.14 + (${yawRamp} - cur.heading) * 1.4));
      window.__ktmControls.stepSynthetic(0.6, { throttle: 1.0, steer: err });
    }
    window.__ktmControls.setPreset(1);`);
  await shot("03_mse_ramp_climb.png");

  // 5. Koteshwor Storefronts + Steel Skybridge (verify 0 buried shutters + concrete urban ground + 6m+ skybridge)
  console.error("[STEP] 5. storefronts + skybridges + bridge + overview");
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(1319.0, 1046.0, 0.08);");
  await shot("04_koteshwor_storefronts_skybridge.png");

  // 6. New Baneshwor Skybridge & Commercial Spine
  await evalJs("window.__ktmControls.teleportTo(-28.0, -3.5, -Math.PI / 2);");
  await shot("05_baneshwor_skybridge.png");

  // 7. Tinkune Bagmati Bridge Crossing (722, 428 -> 827, 457: verify 0 mid-bridge barrier collisions & 0 white deck stripes!)
  await evalJs("window.__ktmControls.setPreset(2); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(725.0, 434.0, 1.30);");
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(2.2, null); window.__ktmControls.setKey('KeyW', false); window.__ktmControls.setPreset(1);");
  const bridgeCrossTelem = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("07_bagmati_bridge_clean.png");

  // 8. Elevated Aerial Overview of Koteshwor Chowk, MSE Ramp & Flyover Viaduct
  await evalJs("window.__ktmControls.setDebugCamPose(1272, 38, 1185, 1340, 16, 1285);");
  await shot("06_koteshwor_flyover_overview.png");

  const finalTelem = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const result = {
    consoleErrors,
    audit: {
      checkedRoads: audit.checkedRoads,
      badTerrainCount: audit.badTerrainCount,
      minClearanceM: audit.minClearanceM,
      polesOnAsphalt: audit.polesOnAsphalt,
      piersInLane: audit.piersInLane,
      buriedShutters: audit.buriedShutters,
      checkedStorefronts: audit.checkedStorefronts,
      minSoffitClearM: Number(minSoffitClearM.toFixed(2)),
      elevatedDecksCount: audit.elevatedDecksCount,
      upperBarriersCount: audit.upperBarriersCount,
    },
    idleAndCoast: {
      idleCreepM: Number(idleCreepM.toFixed(4)),
      afterIdleKmh: afterIdle.kmh,
      peakHeldKmh: peakHeld.t.kmh,
      rel0AccelHeld: rel0.inp.accelHeld,
      rel0Throttle: rel0.inp.throttle,
      coast15Kmh: coast15.kmh,
      coast40Kmh: coast40.kmh,
    },
    flyoverDriveUnder: {
      startY: underStart.pos.y,
      underY: underMid.pos.y,
      deltaUnderY: Number((underMid.pos.y - underStart.pos.y).toFixed(3)),
      underSurfaceKind: underMid.surfaceKind,
      underKmh: underMid.kmh,
    },
    flyoverDriveOver: {
      startGroundY: Number(startGroundSurf.y.toFixed(3)),
      rampStartY: rampStart.pos.y,
      maxY: Number(climbParsed.maxY.toFixed(3)),
      endY: climbParsed.end.pos.y,
      elevationGainM: Number((climbParsed.maxY - startGroundSurf.y).toFixed(3)),
      endSurfaceKind: climbParsed.end.surfaceKind,
      endKmh: climbParsed.end.kmh,
    },
    bridgeCrossingTest: {
      pos: bridgeCrossTelem.pos,
      kmh: bridgeCrossTelem.kmh,
      surfaceKind: bridgeCrossTelem.surfaceKind,
      collisionCount: bridgeCrossTelem.collisionCount,
    },
    renderStatsHigh: {
      fps: finalTelem.fps,
      calls: finalTelem.calls,
      triangles: finalTelem.triangles,
      preset: finalTelem.preset,
    },
  };
  console.log(JSON.stringify(result, null, 2));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
