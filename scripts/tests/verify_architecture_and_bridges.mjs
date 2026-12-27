import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Arch_And_Bridge_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9249",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_arch_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9249/json")).json();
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
  console.error("[QA] connecting CDP...");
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
  console.error("[QA] scene ready");

  const shot = async (fname) => {
    await sleep(400);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[QA] saved", fname);
  };

  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.resetInputs();");
  const audit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.auditFlyoverAndUrban())"));
  const minSoffitClearM = (audit.bridges || []).reduce((m, b) => Math.min(m, b.soffitClearM ?? 99), 99);
  console.error("[QA] audit done:", JSON.stringify({ archStats: audit.archStats, minSoffitClearM, piersInLane: audit.piersInLane }));

  // 1. New Baneshwor Close-Up Streetfront (Daytime, Graphics High -> clean avenue angle showing balconies, open lit shops, shutters, Devanagari signs)
  await evalJs("window.__ktmControls.teleportTo(-40.0, -3.5, Math.PI * 0.5); window.__ktmControls.setDebugCamPose(-32, 3.6, -4.5, -6, 5.2, -26);");
  await shot("01_baneshwor_day_close.png");

  // 2. Koteshwor Streetfront + Mitered Flyover + Road Edges (from behind Fortuner in 3P chase camera)
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  await shot("02_koteshwor_day_close.png");

  // 3. Elevated Flyover / Rooftop Skyline Audit (Hilltake Black/Blue Water Tanks, Jasta Sheds, Solar, Staircase Towers, Curved Mitered Viaduct)
  await evalJs("window.__ktmControls.setDebugCamPose(1285, 32, 1215, 1348, 12, 1335);");
  await shot("03_rooftop_skyline_flyover.png");

  // 4. Babar Mahal Revisited District Contrast (Rana Cream/White Neoclassical + Green Louvered Trim)
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(-1273.0, -471.6, Math.PI * 0.5); window.__ktmControls.setDebugCamPose(-1265, 3.8, -468, -1298, 5.5, -490);");
  await shot("04_babarmahal_rana_district.png");

  // 5. New Baneshwor Nighttime Illumination (Glowing Open Shops, Backlit Devanagari Signboards, Lit Parallax Rooms)
  await evalJs("window.__ktmControls.setWeather(7); window.__ktmControls.setDebugCamPose(-32, 3.6, -4.5, -6, 5.2, -26);");
  await shot("05_baneshwor_nighttime.png");

  // 6. Tinkune Bagmati Bridge Crossing (verify 0 mid-bridge walls/collisions & 0 white concrete bands!)
  await evalJs("window.__ktmControls.setWeather(0); window.__ktmControls.clearDebugCamPose(); window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(730.0, 434.0, 1.30);");
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(0.8, null); window.__ktmControls.setKey('KeyW', false);");
  const bridgeTelem = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("06_bagmati_bridge_clean.png");

  // 7. Storefront Outer-Wall Collision + Key-Held-Only / Zero Creep Check
  await evalJs("window.__ktmControls.resetInputs(); window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  const idle0 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.stepSynthetic(0.5, null);");
  const idle1 = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const idleCreepM = Math.hypot(idle1.pos.x - idle0.pos.x, idle1.pos.z - idle0.pos.z);

  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(1.0, null);");
  const peakT = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await evalJs("window.__ktmControls.setKey('KeyW', false); window.__ktmControls.stepSynthetic(0.8, null);");
  const coastT = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  // Drive toward nearest storefront wall near New Baneshwor to verify solid outer-wall collision (no interior clipping)
  await evalJs("window.__ktmControls.teleportTo(-22.0, -10.0, Math.PI);");
  const preBumpCol = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())")).collisionCount;
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(0.9, null); window.__ktmControls.setKey('KeyW', false);");
  const postBumpT = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  const result = {
    consoleErrors,
    audit: {
      checkedRoads: audit.checkedRoads,
      badTerrainCount: audit.badTerrainCount,
      minClearanceM: audit.minClearanceM,
      polesOnAsphalt: audit.polesOnAsphalt,
      piersInLane: audit.piersInLane,
      buriedShutters: audit.buriedShutters,
      minSoffitClearM: Number(minSoffitClearM.toFixed(2)),
      archStats: audit.archStats,
    },
    bridgeCross: {
      pos: bridgeTelem.pos,
      kmh: bridgeTelem.kmh,
      surfaceKind: bridgeTelem.surfaceKind,
      collisionCount: bridgeTelem.collisionCount,
    },
    handlingAndCollision: {
      idleCreepM: Number(idleCreepM.toFixed(4)),
      peakKmh: peakT.kmh,
      coast1sKmh: coastT.kmh,
      storefrontBumpDeltaCols: postBumpT.collisionCount - preBumpCol,
    },
    renderStatsHigh: {
      fps: peakT.fps,
      calls: peakT.calls,
      triangles: peakT.triangles,
      preset: peakT.preset,
    },
  };
  console.log(JSON.stringify(result, null, 2));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
