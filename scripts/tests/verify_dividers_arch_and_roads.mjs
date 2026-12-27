import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Divider_And_Arch_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9250",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_div_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9250/json")).json();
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
  console.error("[DIV_QA] connecting CDP...");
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
  console.error("[DIV_QA] scene ready");

  const shot = async (fname) => {
    await sleep(350);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[DIV_QA] saved", fname);
  };

  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.resetInputs();");
  const audit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.auditFlyoverAndUrban())"));
  const targets = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.getDividerTestTargets())"));
  console.error("[DIV_QA] divStats:", JSON.stringify(audit.divStats), "archStats:", JSON.stringify(audit.archStats), "tinkuneStats:", JSON.stringify(audit.tinkuneStats));

  // 1. Koteshwor Chowk un-blended carriageways & planted divider view (exact camera angle)
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  await shot("01_koteshwor_unblended_divider.png");

  // 2. New Baneshwor Streetfront + 1.20m Planted Divider + 3D Shops + Devanagari Signs
  await evalJs("window.__ktmControls.teleportTo(-38.0, -4.5, Math.PI * 0.5); window.__ktmControls.setDebugCamPose(-46, 3.6, -4.0, -8, 4.5, -5.5);");
  await shot("02_baneshwor_divider_and_3d_shops.png");

  // 3. Designated U-Turn / Crossing Gap with Yellow-Black Chevron Bullnose + Amber Solar Bollards
  if (targets.uturnOpening) {
    const u = targets.uturnOpening;
    const fx = u.x - Math.sin(u.yaw) * 18, fz = u.z - Math.cos(u.yaw) * 18;
    await evalJs(`window.__ktmControls.setDebugCamPose(${fx.toFixed(2)}, ${(u.y + 4.2).toFixed(2)}, ${fz.toFixed(2)}, ${u.x.toFixed(2)}, ${(u.y + 1.2).toFixed(2)}, ${u.z.toFixed(2)});`);
    await shot("03_uturn_bullnose_opening.png");
  }

  // 4. Uncrossable Divider Physics Barrier Test (35 deg & 70 deg angles into closed Baneshwor/Koteshwor divider)
  const testRun = targets.baneshworRun || targets.koteshworRun;
  let impactResult = {};
  if (testRun) {
    const rLen = Math.hypot(testRun.dx, testRun.dz) || 1;
    const dirX = testRun.dx / rLen, dirZ = testRun.dz / rLen;
    const rx = -dirZ, rz = dirX; // Perpendicular axis across divider
    const runAng = Math.atan2(dirX, dirZ);

    // Angle 1 (~35 deg into wall) & Angle 2 (~70 deg high-speed ~75-85 km/h into wall)
    const runImpactAngle = async (degOffset, accelSec) => {
      const startX = testRun.x - rx * 4.4 - dirX * 14.0;
      const startZ = testRun.z - rz * 4.4 - dirZ * 14.0;
      const aimYaw = Math.atan2(rx, rz) - (Math.PI / 2 - (degOffset * Math.PI) / 180);
      await evalJs(`window.__ktmControls.clearDebugCamPose(); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(${startX.toFixed(2)}, ${startZ.toFixed(2)}, ${aimYaw.toFixed(4)});`);
      const preT = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
      const sideBefore = Math.sign((preT.pos.x - testRun.x) * rx + (preT.pos.z - testRun.z) * rz);
      await evalJs(`window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(${accelSec}, null); window.__ktmControls.setKey('KeyW', false);`);
      const postT = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
      const sideAfter = Math.sign((postT.pos.x - testRun.x) * rx + (postT.pos.z - testRun.z) * rz);
      return {
        deg: degOffset,
        sideBefore,
        sideAfter,
        crossed: sideAfter !== sideBefore,
        deltaCollisions: postT.collisionCount - preT.collisionCount,
        lastKind: postT.lastCollisionKind,
        sparks: postT.vfxStats.totalSparksEmitted - preT.vfxStats.totalSparksEmitted,
        kmhAfter: postT.kmh,
      };
    };

    const hit35 = await runImpactAngle(35, 1.3);
    const hit70 = await runImpactAngle(70, 1.6);
    await shot("04_divider_impact_blocked.png");
    impactResult = { hit35, hit70 };
  }

  // 5. Controlled Crossing Through Designated U-Turn Gap (0 collisions, crosses cleanly to opposite side!)
  let uturnCross = {};
  if (targets.uturnOpening) {
    const u = targets.uturnOpening;
    const uDirX = Math.sin(u.yaw), uDirZ = Math.cos(u.yaw);
    const uRx = -uDirZ, uRz = uDirX;
    const crossYaw = Math.atan2(uRx, uRz);
    const sx = u.x - uRx * 5.2, sz = u.z - uRz * 5.2;
    await evalJs(`window.__ktmControls.clearDebugCamPose(); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(${sx.toFixed(2)}, ${sz.toFixed(2)}, ${crossYaw.toFixed(4)});`);
    const pre = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
    const sideBefore = Math.sign((pre.pos.x - u.x) * uRx + (pre.pos.z - u.z) * uRz);
    await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(1.4, null); window.__ktmControls.setKey('KeyW', false);");
    const post = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
    const sideAfter = Math.sign((post.pos.x - u.x) * uRx + (post.pos.z - u.z) * uRz);
    uturnCross = {
      sideBefore,
      sideAfter,
      crossedCleanly: sideBefore !== 0 && sideAfter === -sideBefore,
      deltaCollisions: post.collisionCount - pre.collisionCount,
      endKmh: post.kmh,
    };
  }

  // 6. Elevated Overview (Curved Mitered Flyover + Rooftop Tanks/Sheds + Planted Divider Network)
  await evalJs("window.__ktmControls.setDebugCamPose(1285, 32, 1215, 1348, 12, 1335);");
  await shot("05_rooftop_skyline_and_flyover.png");

  // 7. New Baneshwor Nighttime View (Illuminated Open Shops, Devanagari Signboards, Amber Solar Bollards & Streetlights)
  await evalJs("window.__ktmControls.setWeather(7); window.__ktmControls.setDebugCamPose(-46, 3.6, -4.0, -8, 4.5, -5.5);");
  await shot("06_baneshwor_nighttime_lit.png");

  // 8. Real Tinkune Park Ground + Aerial Reference Match (Daytime clear)
  await evalJs("window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1268.0, 725.0, Math.PI); window.__ktmControls.setDebugCamPose(1268, 5.5, 725, 1263, 2.0, 565);");
  await shot("07_tinkune_real_ground.png");
  await evalJs("window.__ktmControls.setDebugCamPose(1263, 185, 760, 1263, -8, 560);");
  await shot("08_tinkune_aerial.png");

  // 9. Tinkune Bagmati Bridge Smooth Crossing Check (drive west across Bagmati bridge)
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(1065.0, 675.0, -Math.PI * 0.5);");
  const brPre = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(1.6, null); window.__ktmControls.setKey('KeyW', false);");
  const brPost = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const bridgeCrossTest = {
    startX: brPre.pos.x,
    endX: brPost.pos.x,
    deltaCollisions: brPost.collisionCount - brPre.collisionCount,
    endKmh: brPost.kmh,
  };

  const finalTelem = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const result = {
    consoleErrors,
    audit: {
      badTerrainCount: audit.badTerrainCount,
      polesOnAsphalt: audit.polesOnAsphalt,
      piersInLane: audit.piersInLane,
      buriedShutters: audit.buriedShutters,
      minSoffitClearM: (audit.bridges || []).reduce((m, b) => Math.min(m, b.soffitClearM ?? 99), 99),
      archStats: audit.archStats,
      divStats: audit.divStats,
      tinkuneStats: audit.tinkuneStats,
    },
    impactResult,
    uturnCross,
    bridgeCrossTest,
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
