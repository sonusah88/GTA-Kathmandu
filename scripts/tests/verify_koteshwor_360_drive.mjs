import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Koteshwor_360_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9252",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_360_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9252/json")).json();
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
  console.error("[KTM_360] Connecting CDP...");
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
  console.error("[KTM_360] Scene ready");

  const shot = async (fname) => {
    await sleep(300);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[KTM_360] Saved", fname);
  };

  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.resetInputs(); window.__ktmControls.clearDebugCamPose();");
  const audit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.auditFlyoverAndUrban())"));
  console.error("[KTM_360] Audit:", JSON.stringify({
    graphStats: audit.graphStats,
    renderedGroundTris: audit.renderedGroundTris,
    divStats: audit.divStats,
    tinkuneStats: audit.tinkuneStats,
    piersInLane: audit.piersInLane,
    buriedShutters: audit.buriedShutters,
  }));

  // Capture 4-direction intersection views from Koteshwor Chowk BEFORE drive checks
  await evalJs("window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);");
  await shot("01_koteshwor_facing_north_tinkune.png");

  await evalJs("window.__ktmControls.teleportTo(1342.5, 1318.0, 0.04);");
  await shot("02_koteshwor_facing_east_south_araniko.png");

  await evalJs("window.__ktmControls.teleportTo(1312.0, 1310.0, -2.18);");
  await shot("03_koteshwor_facing_west_balkumari.png");

  await evalJs("window.__ktmControls.teleportTo(1327.0, 1345.0, -3.10);");
  await shot("04_koteshwor_facing_south_connector.png");

  // Automated 4-Direction 150 m Drive Test (sampling every 0.2 s)
  const arms = [
    { name: "North_RingRoad_Tinkune", startX: 1327.0, startZ: 1305.0, heading: Math.PI },
    { name: "South_Araniko_Jadibuti", startX: 1342.6, startZ: 1334.0, heading: 0.01 },
    { name: "West_RingRoad_Balkumari", startX: 1298.0, startZ: 1306.0, heading: -2.19 },
    { name: "SW_Connector_Balkumari2", startX: 1303.0, startZ: 1316.0, heading: -2.17 },
  ];

  let buriedFramesCount = 0;
  let totalFramesSampled = 0;
  let minClearanceM = Infinity;
  let maxWheelPenM = 0;
  let maxSlopeObservedPct = 0;
  const armSummaries = [];

  for (const arm of arms) {
    await evalJs(`window.__ktmControls.clearDebugCamPose(); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(${arm.startX}, ${arm.startZ}, ${arm.heading});`);
    let distDriven = 0;
    let prevT = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
    let armBuried = 0;
    let armMaxGrade = 0;
    let midShotTaken = false;

    for (let step = 0; step < 52 && distDriven < 155; step++) {
      const t = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.stepSynthetic(0.2, { throttle: 1, accel: 1, brakeOrReverse: 0, steer: 0, handbrake: false }))"));
      totalFramesSampled++;

      const horizD = Math.hypot(t.pos.x - prevT.pos.x, t.pos.z - prevT.pos.z);
      distDriven += horizD;
      if (horizD > 0.35) {
        const gradePct = (Math.abs(t.surfaceY - prevT.surfaceY) / horizD) * 100.0;
        if (gradePct > armMaxGrade) armMaxGrade = gradePct;
        if (gradePct > maxSlopeObservedPct) maxSlopeObservedPct = gradePct;
      }

      // Hard Zero-Burial check: vehicle tire base `pos.y` must stay >= surfaceY - 0.02 m
      // AND chassis bottom (pos.y + groundClearanceM) must stay cleanly above road
      const depthBelow = t.surfaceY - t.pos.y;
      if (depthBelow > 0.02) {
        buriedFramesCount++;
        armBuried++;
      }
      if (t.groundClearanceM < minClearanceM) minClearanceM = t.groundClearanceM;
      if (t.maxPenetrationM > maxWheelPenM) maxWheelPenM = t.maxPenetrationM;

      if (!midShotTaken && distDriven >= 75 && arm.name === "West_RingRoad_Balkumari") {
        midShotTaken = true;
        await evalJs("window.__ktmControls.setKey('KeyW', false);");
        await shot("05_drive_west_ringroad.png");
        await evalJs("window.__ktmControls.setKey('KeyW', true);");
      }
      prevT = t;
    }
    await evalJs("window.__ktmControls.setKey('KeyW', false); window.__ktmControls.resetInputs();");
    armSummaries.push({
      arm: arm.name,
      distM: Number(distDriven.toFixed(1)),
      buriedFrames: armBuried,
      maxGradePct: Number(armMaxGrade.toFixed(2)),
      endPos: prevT.pos,
      endKind: prevT.surfaceKind,
    });
  }

  // Tinkune Park real ground shot
  await evalJs("window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1268.0, 725.0, Math.PI); window.__ktmControls.setDebugCamPose(1268, 5.5, 725, 1263, 2.0, 565);");
  await shot("06_tinkune_real_ground.png");

  // Clean telemetry reading at Koteshwor Spawn (HUD render stats)
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  await sleep(600);
  const finalTelem = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const postAudit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.auditFlyoverAndUrban())"));

  const summary = {
    consoleErrors,
    totalFramesSampled,
    buriedFramesCount,
    buriedCorrections: postAudit.buriedCorrections,
    minClearance_m: Number(minClearanceM.toFixed(4)),
    maxWheelPen_m: Number(maxWheelPenM.toFixed(4)),
    maxRoadGradePct: Number(maxSlopeObservedPct.toFixed(2)),
    graphMaxKoteshworGradePct: audit.graphStats?.maxKoteshworGradePct,
    rejectedMisalignedDividers: audit.divStats?.rejectedMisaligned,
    FPS: finalTelem.fps,
    Calls: finalTelem.calls,
    Tris: finalTelem.triangles,
    renderedGroundTris: audit.renderedGroundTris,
    armSummaries,
    tinkuneStats: audit.tinkuneStats,
  };
  console.log(JSON.stringify(summary, null, 2));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
