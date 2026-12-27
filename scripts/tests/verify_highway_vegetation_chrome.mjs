import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Highway_Vegetation_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9238",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_hw_veg_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9238/json")).json();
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

  for (let i = 0; i < 60; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)")) break;
    await sleep(500);
  }
  await sleep(2400);

  const shot = async (fname) => {
    await sleep(900);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
  };

  // 1. Koteshwor -> Tinkune Ring Road Highway (looking N toward planted median, gantry, LED poles, avenue trees)
  await evalJs("window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1321.5, 1300.0, Math.PI);");
  const koteshwor = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("01_koteshwor_tinkune_highway.png");

  // 2. Maitighar Mandala & Bijulibazar Civic Spine (Jacaranda + flower ring + W-beam approaches)
  await evalJs("window.__ktmControls.teleportTo(-1505.0, -470.0, 2.5);");
  const maitighar = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("02_maitighar_civic_spine.png");

  // 3. Ratna Park / Tundikhel / Rani Pokhari (Jacaranda avenues + park turf canopy)
  await evalJs("window.__ktmControls.teleportTo(-1955.0, -1815.0, Math.PI);");
  const ratnaPark = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("03_ratna_park_jacaranda.png");

  // 4. Golden Hour Sunset backlit canopies & Nighttime illuminated highway gantries/studs/LED poles
  await evalJs("window.__ktmControls.teleportTo(1321.5, 1295.0, Math.PI); window.__ktmControls.setWeather(6);");
  const sunset = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("04_highway_golden_hour.png");

  await evalJs("window.__ktmControls.setWeather(7);");
  const night = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  await shot("05_highway_night.png");

  // 5. Trunk Collision Test & Drive-Through Shrub Test (flat park grass + exact median shrub coord)
  await evalJs("window.__ktmControls.setWeather(0);");
  const trunkTest = JSON.parse(await evalJs(`(() => {
    // Use Ratna Park flat ground trunk where approach is completely flat and obstacle-free
    const trunks = window.__ktmControls.queryNearbyColliders(-1955.0, -1815.0, 90).filter(c => c.kind === 'tree_trunk');
    if (!trunks.length) return JSON.stringify({ error: 'no trunk nearby' });
    const tr = trunks[0];
    const sx = tr.x, sz = tr.z + 9.0;
    const h = Math.atan2(tr.x - sx, tr.z - sz);
    window.__ktmControls.teleportTo(sx, sz, h);
    const bCols = window.__ktmTelemetry().collisionCount;
    const bLeaves = window.__ktmTelemetry().vfxStats.totalLeavesEmitted;
    let hit = null;
    for (let i = 0; i < 35; i++) {
      const st = window.__ktmControls.stepSynthetic(0.10, {throttle:1, steer:0, handbrake:false});
      if (st.collisionCount > bCols && st.lastCollisionKind === 'tree_trunk') { hit = st; break; }
    }
    return JSON.stringify({ tr, bCols, bLeaves, hit, end: window.__ktmTelemetry() });
  })()`));

  // Drive-through median shrub test targeting exact InteractiveShrubGrid coordinates
  const shrubTest = JSON.parse(await evalJs(`(() => {
    const sh = window.__ktmControls.getSampleShrub();
    if (!sh) return JSON.stringify({ error: 'no shrub found' });
    const sx = sh.x - 8.0, sz = sh.z;
    const h = Math.atan2(sh.x - sx, sh.z - sz);
    window.__ktmControls.teleportTo(sx, sz, h);
    const bHits = window.__ktmTelemetry().shrubHitCount;
    const bLeaves = window.__ktmTelemetry().vfxStats.totalLeavesEmitted;
    const after = window.__ktmControls.stepSynthetic(2.2, {throttle:1, steer:0, handbrake:false});
    return JSON.stringify({ sh, bHits, bLeaves, after });
  })()`));

  const report = { consoleErrors, koteshwor, maitighar, ratnaPark, sunset, night, trunkTest, shrubTest };
  fs.writeFileSync(path.join(OUT_DIR, "qa_report.json"), JSON.stringify(report, null, 2));
  console.log("HW_VEG_COMPLETE", JSON.stringify({
    errors: consoleErrors.length,
    calls: koteshwor.calls,
    fps_koteshwor: koteshwor.fps,
    vegStats: koteshwor.vegetationStats,
    trunk_hit_kind: trunkTest.hit?.lastCollisionKind || trunkTest.end?.lastCollisionKind,
    trunk_leaves_delta: (trunkTest.end?.vfxStats?.totalLeavesEmitted || 0) - (trunkTest.bLeaves || 0),
    shrub_hits_delta: (shrubTest.after?.shrubHitCount || 0) - (shrubTest.bHits || 0),
    shrub_leaves_delta: (shrubTest.after?.vfxStats?.totalLeavesEmitted || 0) - (shrubTest.bLeaves || 0),
    shrub_end_kmh: shrubTest.after?.kmh,
  }));
  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
