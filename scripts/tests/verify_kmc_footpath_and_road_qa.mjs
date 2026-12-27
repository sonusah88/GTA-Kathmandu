import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/KMC_Footpath_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9270",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_kmc_footpath_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9270/json")).json();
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
  console.error("[KMC_QA] Connecting CDP...");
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
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmControls.querySurface)")) break;
    await sleep(400);
  }
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(1);");
  await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))", true);
  console.error("[KMC_QA] Scene ready");

  const shot = async (fname) => {
    await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
    await sleep(160);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[KMC_QA] Saved", fname);
  };

  // =========================================================================
  // 1. ZERO-HOLE 400-SAMPLE CROSS-SECTION AUDIT + CURB-TO-SERVICE-LANE DRIVE TEST
  // =========================================================================
  const crossRaw = await evalJs(`JSON.stringify((() => {
    // Sample 400 points across 16 z-stations x 25 lateral offsets from divider across main lane, blue-yellow curb, KMC footpath & service verge
    let sampled = 0, openTrenchCount = 0, maxDropM = 0;
    for (let zi = 0; zi < 16; zi++) {
      const z = 1010 + zi * 18.0;
      const center = window.__ktmControls.querySurface(1324.0, z);
      const refY = center.y;
      for (let xi = 0; xi < 25; xi++) {
        const x = 1324.0 - xi * 0.72; // outward west toward commercial shopfronts
        const s = window.__ktmControls.querySurface(x, z);
        sampled++;
        if (s.kind !== "arterial" && s.kind !== "street" && s.kind !== "junction" && s.kind !== "alley") {
          const drop = refY - s.y;
          if (drop > maxDropM) maxDropM = drop;
          if (drop > 0.16) openTrenchCount++; // deeper than standard road-to-deck plane
        }
      }
    }

    // Drive Toyota Fortuner up over the blue-and-yellow curb onto KMC footpath & across!
    window.__ktmControls.teleportTo(1324.0, 1140.0, Math.PI * 0.65);
    let maxRollDeg = 0, maxPenMm = 0;
    for (let k = 0; k < 8; k++) {
      const tel = window.__ktmControls.stepSynthetic(0.45, { throttle: 0.55, steer: 0.0 });
      const rd = Math.abs((tel.roll * 180) / Math.PI);
      if (rd > maxRollDeg) maxRollDeg = rd;
      if (tel.maxPenetrationM * 1000 > maxPenMm) maxPenMm = tel.maxPenetrationM * 1000;
    }
    const endDrive = window.__ktmTelemetry();
    const auditReg = window.__ktmControls.getVehicleRegistryAudit?.() || {};
    return {
      sampled,
      openTrenchCount,
      maxDropM: Number(maxDropM.toFixed(3)),
      maxRollDeg: Number(maxRollDeg.toFixed(2)),
      maxPenMm: Number(maxPenMm.toFixed(2)),
      endKind: endDrive.surfaceKind,
      calls: endDrive.calls,
      fps: endDrive.fps,
      tris: endDrive.triangles,
      topSceneGroups: (auditReg.sceneBreakdown || []).slice(0, 10),
    };
  })())`);
  if (!crossRaw) {
    throw new Error("crossRaw undefined; consoleErrors=" + JSON.stringify(consoleErrors));
  }
  const crossAudit = JSON.parse(crossRaw);
  console.error("[KMC_QA] Cross-Section & Curb-Climb Audit:", JSON.stringify(crossAudit));

  // =========================================================================
  // 2. SCREENSHOT 1: Exact 3P Koteshwor Driving Angle (Same Spot as User Screenshot!)
  // =========================================================================
  await evalJs(`(() => {
    window.__ktmControls.teleportTo(1323.0, 1100.0, Math.PI);
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.stepSynthetic(0.6, null);
  })()`);
  await shot("01_koteshwor_trench_eliminated_3p.png");

  // =========================================================================
  // 3. SCREENSHOT 2: Close-Up Pedestrian Eye-Level Shot Looking Down KMC Footpath
  // =========================================================================
  await evalJs(`(() => {
    const s = window.__ktmControls.querySurface(1312.5, 1160.0);
    window.__ktmControls.setDebugCamPose(1313.2, s.y + 1.55, 1168.0, 1313.2, s.y + 0.15, 1142.0);
  })()`);
  await shot("02_kmc_footpath_closeup_lainchaur_style.png");

  // =========================================================================
  // 4. SCREENSHOT 3: Police 3-Star Pursuit at New Baneshwor (Verify NaN Fix!)
  // =========================================================================
  const policeRaw = await evalJs(`JSON.stringify((() => {
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.teleportTo(18.0, 6.0, -Math.PI * 0.5);
    window.__ktmControls.triggerWanted(3, "Baneshwor High-Speed Chase");
    const t = window.__ktmControls.stepSynthetic(1.4, { throttle: 0.72, steer: 0.0 });
    return {
      wanted: t.police?.wantedLevel,
      activeUnits: t.police?.activeUnits,
      pos: t.pos,
      calls: t.calls,
      fps: t.fps,
    };
  })())`);
  if (!policeRaw) {
    throw new Error("policeRaw undefined; consoleErrors=" + JSON.stringify(consoleErrors));
  }
  const policeFixedAudit = JSON.parse(policeRaw);
  await shot("03_police_3star_chase_fixed.png");

  console.log(JSON.stringify({
    consoleErrors,
    networkErrors,
    crossAudit,
    policeFixedAudit,
  }, null, 2));

  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
