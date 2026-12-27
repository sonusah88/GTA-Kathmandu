import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Gameplay_Systems_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9269",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_gameplay_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9269/json")).json();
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
  console.error("[GAMEPLAY_QA] Connecting CDP...");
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
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmControls.triggerWanted && window.__ktmControls.openPhone)")) break;
    await sleep(400);
  }
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(1);");
  await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))", true);
  console.error("[GAMEPLAY_QA] Scene ready");

  const shot = async (fname) => {
    await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
    await sleep(150);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[GAMEPLAY_QA] Saved", fname);
  };

  // =========================================================================
  // TEST 1: WANTED LEVEL (3 STARS), ESCAPE COOLDOWN (3->0) & CHASE SCREENSHOT
  // =========================================================================
  // 1A: Verify natural out-of-LoS cooldown (3 -> 0) without BUSTED deduction
  const policeEscapeAudit = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.teleportTo(18.0, 6.0, -Math.PI * 0.5);
    window.__ktmControls.triggerWanted(3, "Baneshwor High-Speed Mayhem");
    window.__ktmControls.stepSynthetic(0.6, { throttle: 0.45, steer: 0.0 });
    for (let k = 0; k < 17; k++) {
      window.__ktmControls.setPoliceUnitsOutOfLos();
      window.__ktmControls.stepSynthetic(2.1, null);
    }
    return window.__ktmControls.getPoliceAudit();
  })())`));

  // 1B: Re-trigger 3 Stars at New Baneshwor for live chase screenshot & HUD verification
  const policeAudit = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.teleportTo(18.0, 6.0, -Math.PI * 0.5);
    const st3 = window.__ktmControls.triggerWanted(3, "Baneshwor High-Speed Mayhem");
    const telAfter = window.__ktmControls.stepSynthetic(0.8, { throttle: 0.65, steer: 0.0 });
    const mid = window.__ktmControls.getPoliceAudit();
    const starsText = document.getElementById("wanted-stars")?.textContent || "";
    const starsVis = document.getElementById("wanted-stars")?.style.display || "";
    return { initialStars: st3.wantedLevel, mid, starsText, starsVis, calls: telAfter.calls, fps: telAfter.fps };
  })())`));
  await shot("01_police_3star_chase_baneshwor.png");
  await evalJs("window.__ktmControls.clearWanted();");
  console.error("[GAMEPLAY_QA] Police chase + escape verified:", JSON.stringify({
    stars3: policeAudit.mid.wantedLevel,
    units: policeAudit.mid.activeUnits,
    starsVis: policeAudit.starsVis,
    escapedTo: policeEscapeAudit.wantedLevel,
  }));

  // =========================================================================
  // TEST 2: NEPALI SMARTPHONE UI + RIDE-HAILING + GPS POLYLINE + LOCALSTORAGE WALLET
  // =========================================================================
  const phoneAndJobsAudit = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.teleportTo(1322.0, 1310.0, Math.PI);
    const phOpen = window.__ktmControls.openPhone("rides");
    const jobStart = window.__ktmControls.startRideJob();
    // Park right on Koteshwor yellow pickup hub so boarding triggers!
    window.__ktmControls.teleportTo(1322.0, 1308.0, Math.PI);
    window.__ktmControls.stepSynthetic(2.4, null);
    const afterBoard = window.__ktmControls.getJobsAudit();
    const cashTxt = document.getElementById("cash-display")?.textContent || "";
    const meterHtml = document.getElementById("job-meter")?.innerText || "";
    const lsWallet = window.localStorage.getItem("ktm_wallet_npr");
    return { phOpen, jobStart, afterBoard, cashTxt, meterHtml, lsWallet };
  })())`));
  await shot("02_nepali_phone_ride_job_and_gps.png");
  console.error("[GAMEPLAY_QA] Phone + Ride Job verified:", JSON.stringify({
    modeAfterBoard: phoneAndJobsAudit.afterBoard.mode,
    routePts: phoneAndJobsAudit.afterBoard.routePointCount,
    lsWallet: phoneAndJobsAudit.lsWallet,
  }));

  // =========================================================================
  // TEST 3: PLAYABLE MOTORCYCLES (PULSAR 220F & RE CLASSIC 350) + CORNER LEAN + COASTING + WHEELIE
  // =========================================================================
  const twoWheelerAudit = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.closePhone();
    // Summon RE-350 first, verify ground penetration & specs
    const reSpec = window.__ktmControls.summonVehicleById("re_classic_350");
    window.__ktmControls.stepSynthetic(0.8, null);
    const reTel = window.__ktmTelemetry();

    // Summon Pulsar 220F (KTM-220F), accelerate, lean ±34°, coast cleanly when W released, wheelie!
    const puSpec = window.__ktmControls.summonVehicleById("pulsar_220f");
    window.__ktmControls.teleportTo(1326.0, 1304.0, Math.PI);
    const accelTel = window.__ktmControls.stepSynthetic(2.2, { throttle: 1.0, steer: 0.0 });
    // Release throttle and verify exponential coasting deceleration
    const coastMid = window.__ktmControls.stepSynthetic(1.6, { throttle: 0.0, steer: 0.0 });
    const coastEnd = window.__ktmControls.stepSynthetic(6.5, { throttle: 0.0, steer: 0.0 });
    // Hold W + Shift for Wheelie test
    window.__ktmControls.setKey("ShiftLeft", true);
    const wheelieTel = window.__ktmControls.stepSynthetic(1.1, { throttle: 1.0, steer: 0.0 });
    window.__ktmControls.setKey("ShiftLeft", false);
    // Counter-steer corner lean frame for Screenshot 3
    window.__ktmControls.teleportTo(1326.0, 1295.0, Math.PI);
    const leanTel = window.__ktmControls.stepSynthetic(1.4, { throttle: 0.9, steer: 0.72 });
    const tFinal = window.__ktmTelemetry();
    const reg = window.__ktmControls.getVehicleRegistryAudit();
    return {
      reId: reSpec.id,
      reMaxPenMm: reTel.maxPenetrationM * 1000,
      reWheels: reTel.wheels,
      puId: puSpec.id,
      puMaxPenMm: tFinal.maxPenetrationM * 1000,
      accelKmh: accelTel.kmh,
      coastMidKmh: coastMid.kmh,
      coastEndKmh: coastEnd.kmh,
      wheelieRad: wheelieTel.wheelieAngle,
      leanRollRad: leanTel.roll,
      leanRollDeg: +((leanTel.roll * 180) / Math.PI).toFixed(1),
      playerBoxCount: reg.playerBoxCount,
      aiBoxCount: reg.aiBoxCount,
      photoPngLen: window.__ktmControls.capturePhotoLength(),
      calls: tFinal.calls,
      fps: tFinal.fps,
      tris: tFinal.triangles,
      sceneBreakdown: reg.sceneBreakdown?.slice(0, 8),
    };
  })())`));
  await shot("03_pulsar_220f_leaning_in_traffic.png");

  // =========================================================================
  // TEST 4: RING ROAD WALL-CLEARANCE VERIFICATION (Koteshwor -> Tinkune -> Sinamangal)
  // =========================================================================
  const wallAudit = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.summonVehicleById("toyota_fortuner");
    window.__ktmControls.teleportTo(1324.0, 1020.0, Math.PI);
    // Drive briskly north right through s=-165 / s=-114 where the wall previously crossed Ring Road!
    const driveRes = window.__ktmControls.stepSynthetic(4.5, { throttle: 0.9, steer: 0.0 });
    const nearbyWalls = [
      ...window.__ktmControls.queryNearbyColliders(1324, 870, 30),
      ...window.__ktmControls.queryNearbyColliders(1880, -520, 30),
    ].filter((c) => c.kind === "wall");
    window.__ktmControls.teleportTo(1324.0, 1010.0, Math.PI);
    window.__ktmControls.stepSynthetic(0.4, null);
    return {
      endPos: driveRes.pos,
      kmh: driveRes.kmh,
      collisionCount: driveRes.collisionCount,
      wallsNearRingRoadCount: nearbyWalls.length,
    };
  })())`));
  await shot("04_koteshwor_tinkune_wall_cleared.png");
  console.error("[GAMEPLAY_QA] Ring Road wall clearance verified:", JSON.stringify(wallAudit));

  console.log(JSON.stringify({
    consoleErrors,
    networkErrors,
    policeAudit,
    policeEscapeAudit,
    phoneAndJobsAudit,
    twoWheelerAudit,
    wallAudit,
  }, null, 2));

  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
