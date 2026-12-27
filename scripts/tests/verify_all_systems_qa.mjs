import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Traffic_Crowd_Road_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9258",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_all_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9258/json")).json();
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
  console.error("[ALL_QA] Connecting CDP...");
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
      const txt = (d.params?.exceptionDetails?.text || "") + " " + (d.params?.exceptionDetails?.exception?.description || "");
      console.error("[BROWSER_ERR]", txt);
      consoleErrors.push(txt);
    }
  };
  await cdpCall(ws, "Runtime.enable");
  await cdpCall(ws, "Page.enable");
  const evalJs = async (expression) => {
    const r = await cdpCall(ws, "Runtime.evaluate", { expression, returnByValue: true });
    if (r?.exceptionDetails) {
      const txt = (r.exceptionDetails.text || "") + " " + (r.exceptionDetails.exception?.description || "");
      console.error("[EVAL_ERR]", txt);
      consoleErrors.push(txt);
    }
    return r?.result?.value;
  };

  for (let i = 0; i < 90; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)")) break;
    await sleep(400);
  }
  await sleep(900);
  console.error("[ALL_QA] Scene ready");

  const shot = async (fname) => {
    await sleep(300);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[ALL_QA] Saved", fname);
  };

  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.resetInputs(); window.__ktmControls.clearDebugCamPose();");

  // Warm-step 6 seconds so initial AI bubble clusters visibly along Koteshwor & Baneshwor
  await evalJs("window.__ktmControls.stepSynthetic(6.0, null);");

  // 1. Capture Koteshwor 4-Direction + Active LHT Traffic Views
  await evalJs("window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);");
  await shot("01_koteshwor_north_lht_traffic.png");

  await evalJs("window.__ktmControls.teleportTo(1342.5, 1318.0, 0.04);");
  await shot("02_koteshwor_east_araniko.png");

  await evalJs("window.__ktmControls.teleportTo(1312.0, 1310.0, -2.18);");
  await shot("03_koteshwor_west_balkumari.png");

  // 2. Tinkune-Baneshwor Gantry Drive Check (proving zero invisible stuck block where user was stuck!)
  const tinkuneClear = JSON.parse(await evalJs(`JSON.stringify((() => {
    const startX = 1265, startZ = 728, endX = 1158, endZ = 595;
    window.__ktmControls.resetInputs();
    window.__ktmControls.teleportTo(startX, startZ, Math.atan2(endX - startX, endZ - startZ));
    let totalD = 0, stuckSteps = 0, hits = [];
    let prev = window.__ktmTelemetry();
    for (let s = 0; s < 35; s++) {
      const t = window.__ktmControls.stepSynthetic(0.25, { throttle: 1, steer: 0, handbrake: false });
      const d = Math.hypot(t.pos.x - prev.pos.x, t.pos.z - prev.pos.z);
      totalD += d;
      if (d < 0.05 && s > 2) stuckSteps++;
      if (t.collisionCount > prev.collisionCount) hits.push({ s, kind: t.lastCollisionKind, x: t.pos.x, z: t.pos.z });
      prev = t;
    }
    window.__ktmControls.resetInputs();
    return { totalD: +totalD.toFixed(1), stuckSteps, hits, endPos: prev.pos };
  })())`));
  console.error("[ALL_QA] Tinkune Gantry Clear Test:", JSON.stringify(tinkuneClear));

  // 3. 4-Direction Koteshwor 150m Road-Following Drive + Zero-Burial + Max Slope Gate
  const drive4Way = JSON.parse(await evalJs(`JSON.stringify((() => {
    const arms = [
      {
        name: "North_RingRoad_Tinkune",
        waypoints: [[1327, 1305], [1327, 1282], [1326, 1112], [1325, 1016]],
      },
      {
        name: "South_Araniko_Jadibuti",
        waypoints: [[1343, 1334], [1343, 1424], [1346, 1458], [1355, 1497], [1365, 1525]],
      },
      {
        name: "West_RingRoad_Balkumari",
        waypoints: [[1302, 1304], [1284, 1316], [1257, 1337], [1219, 1364], [1161, 1404]],
      },
      {
        name: "East_Araniko_Jadibuti_Lane2",
        waypoints: [[1368.8, 1568.5], [1358.5, 1550.2], [1338.4, 1500.1], [1328.8, 1452.1], [1327.5, 1388.8], [1319.5, 1352.2], [1295.0, 1337.9]],
      },
    ];
    let buriedFramesCount = 0, totalFrames = 0, minClearanceM = 99, maxSlopePct = 0, maxWheelPenM = 0;
    const armResults = [];
    for (const arm of arms) {
      window.__ktmControls.clearDebugCamPose();
      window.__ktmControls.resetInputs();
      const p0 = arm.waypoints[0], p1 = arm.waypoints[1];
      const initYaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
      window.__ktmControls.teleportTo(p0[0], p0[1], initYaw);
      let dist = 0, armBuried = 0, armGrade = 0, wpIdx = 1;
      let prev = window.__ktmTelemetry();
      for (let step = 0; step < 55 && dist < 155; step++) {
        const tgt = arm.waypoints[Math.min(wpIdx, arm.waypoints.length - 1)];
        const dWp = Math.hypot(tgt[0] - prev.pos.x, tgt[1] - prev.pos.z);
        if (dWp < 12 && wpIdx < arm.waypoints.length - 1) wpIdx++;
        const nextTgt = arm.waypoints[Math.min(wpIdx, arm.waypoints.length - 1)];
        const desiredYaw = Math.atan2(nextTgt[0] - prev.pos.x, nextTgt[1] - prev.pos.z);
        let diff = ((desiredYaw - prev.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        const steerCmd = Math.max(-1, Math.min(1, diff * 1.8));

        const t = window.__ktmControls.stepSynthetic(0.2, { throttle: 1, steer: steerCmd, handbrake: false });
        totalFrames++;
        const hd = Math.hypot(t.pos.x - prev.pos.x, t.pos.z - prev.pos.z);
        dist += hd;
        if (hd > 0.35) {
          const gr = (Math.abs(t.surfaceY - prev.surfaceY) / hd) * 100.0;
          if (gr > armGrade) armGrade = gr;
          if (gr > maxSlopePct) maxSlopePct = gr;
        }
        if (t.surfaceY - t.pos.y > 0.02) { buriedFramesCount++; armBuried++; }
        if (t.groundClearanceM < minClearanceM) minClearanceM = t.groundClearanceM;
        if (t.maxPenetrationM > maxWheelPenM) maxWheelPenM = t.maxPenetrationM;
        prev = t;
      }
      armResults.push({ name: arm.name, distM: +dist.toFixed(1), buriedFrames: armBuried, maxGradePct: +armGrade.toFixed(2) });
    }
    window.__ktmControls.resetInputs();
    return { buriedFramesCount, totalFrames, minClearanceM: +minClearanceM.toFixed(4), maxWheelPenM: +maxWheelPenM.toFixed(4), maxSlopePct: +maxSlopePct.toFixed(2), armResults };
  })())`));
  console.error("[ALL_QA] 4-Way Drive:", JSON.stringify(drive4Way));

  // 4. Close-up of Uniformed Kathmandu Traffic Police + Pedestrians + Zebra Crossing at New Baneshwor & Koteshwor
  await evalJs("window.__ktmControls.teleportTo(-20.0, 3.5, Math.PI * 0.5); window.__ktmControls.stepSynthetic(8.0, null);");
  const snapB = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.getTrafficSnapshot())"));
  const copB = snapB.police.find((p) => p.name.includes("Baneshwor")) || snapB.police[0];
  if (copB) {
    // Camera looks straight from road center toward sidewalk Traffic Police officer (zero building obstruction!)
    await evalJs(`window.__ktmControls.setDebugCamPose(${copB.x.toFixed(1)}, ${(copB.y + 2.2).toFixed(1)}, ${(copB.z - 8.5).toFixed(1)}, ${copB.x.toFixed(1)}, ${(copB.y + 1.2).toFixed(1)}, ${copB.z.toFixed(1)});`);
    await shot("04_baneshwor_traffic_police_and_crowd.png");
  }

  // 5. Player Collision vs AI Traffic (Head-On Mass-Proportional Handover) & Active Pedestrian Dodge Check
  const interactionCheck = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);
    window.__ktmControls.stepSynthetic(2.0, null);
    const tgt = window.__ktmControls.getNearestAiTarget();
    let aiHit = null;
    if (tgt) {
      // Spawn 9m IN FRONT of AI vehicle facing head-on so both vehicles converge cleanly within 1.4 s!
      const aheadX = tgt.x + Math.sin(tgt.rotY) * 11.0;
      const aheadZ = tgt.z + Math.cos(tgt.rotY) * 11.0;
      const aimYaw = tgt.rotY + Math.PI;
      window.__ktmControls.teleportTo(aheadX, aheadZ, aimYaw);
      const t0 = window.__ktmTelemetry();
      const t1 = window.__ktmControls.stepSynthetic(1.4, { throttle: 1, steer: 0, handbrake: false });
      aiHit = { kind: tgt.kind, mass: tgt.mass, colDelta: t1.collisionCount - t0.collisionCount, lastCollisionKind: t1.lastCollisionKind };
    }
    window.__ktmControls.resetInputs();
    const pedSnap = window.__ktmControls.getTrafficSnapshot().nearestPed;
    let dodgeDelta = 0;
    if (pedSnap) {
      const sy = pedSnap.x - 6.0, sz = pedSnap.z;
      window.__ktmControls.teleportTo(sy, sz, Math.PI * 0.5);
      const d0 = window.__ktmTelemetry().dodgeEvents;
      const d1 = window.__ktmControls.stepSynthetic(1.8, { throttle: 1, steer: 0, handbrake: false }).dodgeEvents;
      dodgeDelta = d1 - d0;
    }
    window.__ktmControls.resetInputs();
    return { aiHit, dodgeDelta };
  })())`));
  console.error("[ALL_QA] AI Crash & Crowd Dodge:", JSON.stringify(interactionCheck));

  // 6. Real Tinkune Ground Shot (Daytime) + Nighttime LHT Headlights/Brake Lights View at New Baneshwor
  await evalJs("window.__ktmControls.teleportTo(1268.0, 725.0, Math.PI); window.__ktmControls.setDebugCamPose(1268, 5.5, 725, 1263, 2.0, 565);");
  await shot("05_tinkune_real_ground.png");

  await evalJs("window.__ktmControls.setWeather(7); window.__ktmControls.teleportTo(-42.0, -3.5, Math.PI * 0.5); window.__ktmControls.stepSynthetic(6.0, null); window.__ktmControls.clearDebugCamPose();");
  await shot("06_baneshwor_nighttime_traffic.png");

  // 6B. Showcase Close-ups of Photo-Detailed Sajha EV Bus, Nepal Yatayat Bus, Safa Tempo & Real Scorpio-N
  await evalJs("window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(-35.0, -3.0, Math.PI * 0.5);");
  for (const [vehIdx, fname, camDx, camDz, tgtY, camY] of [
    [2, "07b_player_scorpio_n.png", 4.6, -4.0, 1.0, 1.85],
    [3, "07_transit_sajha_ev.png", 6.8, -5.8, 1.35, 2.55],
    [4, "08_transit_nepal_yatayat.png", 6.4, -5.4, 1.30, 2.45],
    [5, "09_transit_safa_tempo.png", 3.6, -3.2, 0.92, 1.72],
  ]) {
    await evalJs(`(() => {
      window.__ktmControls.switchVehicle(${vehIdx});
      window.__ktmControls.stepSynthetic(0.3, null);
      const t = window.__ktmTelemetry();
      const x = t.pos.x, y = t.pos.y, z = t.pos.z;
      window.__ktmControls.setDebugCamPose(x + ${camDx}, y + ${camY}, z + ${camDz}, x + 0.4, y + ${tgtY}, z);
    })()`);
    await shot(fname);
  }
  // 6C. Live Traffic Fleet Audit Showcase (Bicycle, Ducati Bike, Scooter, Maruti 800 Taxi, Skoda Combi, Nagoya & Scania Buses)
  for (const [kindQ, fname, camOff] of [
    ["white_taxi", "10_ai_maruti_taxi_and_traffic.png", [4.2, 1.9, -4.0]],
    ["nagoya_bus", "11_ai_nagoya_and_scania_bus.png", [6.8, 2.7, -6.4]],
    ["motorcycle", "12_ai_motorbike_scooter_cycle.png", [2.9, 1.5, -2.6]],
  ]) {
    const found = JSON.parse(await evalJs(`JSON.stringify((() => {
      const tgt = window.__ktmControls.getNearestAiTarget("${kindQ}");
      if (!tgt) return null;
      window.__ktmControls.teleportTo(tgt.x - Math.sin(tgt.rotY)*10, tgt.z - Math.cos(tgt.rotY)*10, tgt.rotY);
      window.__ktmControls.stepSynthetic(0.15, null);
      const cur = window.__ktmControls.getNearestAiTarget("${kindQ}");
      if (!cur) return null;
      window.__ktmControls.setDebugCamPose(cur.x + ${camOff[0]}, cur.y + ${camOff[1]}, cur.z + ${camOff[2]}, cur.x, cur.y + 0.85, cur.z);
      return cur;
    })())`));
    if (found) await shot(fname);
  }
  await evalJs("window.__ktmControls.switchVehicle(0); window.__ktmControls.clearDebugCamPose();");

  // 7. 120-Second Continuous LHT & Zero-Sinking Simulation Soak Test at Koteshwor & Baneshwor
  await evalJs("window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  for (let c = 0; c < 6; c++) {
    await evalJs("window.__ktmControls.stepSynthetic(20.0, null);");
  }
  await sleep(600);
  const finalTelem = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const finalSnap = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.getTrafficSnapshot())"));
  const maxAiWheelErr = finalSnap.samples.reduce((m, s) => Math.max(m, Math.abs(s.y - s.surfY)), 0);

  const summary = {
    consoleErrors,
    tinkuneClear,
    drive4Way,
    interactionCheck,
    soak120s: {
      aiTrafficCount: finalTelem.aiTrafficCount,
      pedestrianCount: finalTelem.pedestrianCount,
      policeCount: finalTelem.policeCount,
      maxAiWheelErrM: Number(maxAiWheelErr.toFixed(4)),
      audit: finalSnap.audit,
    },
    renderStatsHigh: {
      FPS: finalTelem.fps,
      Calls: finalTelem.calls,
      Tris: finalTelem.triangles,
      preset: finalTelem.preset,
    },
  };
  console.log(JSON.stringify(summary, null, 2));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
