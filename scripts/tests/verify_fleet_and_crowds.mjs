import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/qa_reports";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-unsafe-webgpu",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=vulkan",
  "--enable-features=Vulkan",
  "--remote-debugging-port=9279",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_fleet_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 45; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9279/json")).json();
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
  console.error("[FLEET_QA] Connecting CDP...");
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
    } else if (d.method === "Runtime.consoleAPICalled" && d.params?.type === "error") {
      consoleErrors.push((d.params?.args || []).map((a) => a.value ?? a.description ?? "").join(" "));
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

  for (let i = 0; i < 60; i++) {
    const ok = await evalJs("Boolean(window.__ktmControls && document.getElementById('loading').style.display === 'none')");
    if (ok) break;
    await sleep(500);
  }
  await sleep(1200);

  // Set Graphics: High, Morning weather, spawn at exact Koteshwor Chowk user angle (1325, 1318) and run 2.5s of traffic & crowd sim
  const audit = await evalJs(`(async () => {
    window.__ktmControls.setPreset(1);
    window.__ktmControls.setWeather(0);
    window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);
    window.__ktmControls.stepSynthetic(2.4, { throttle: 0.12, steer: 0, handbrake: false });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    let n = 0; const t0 = performance.now();
    await new Promise(res => {
      function tick() { n++; if (performance.now() - t0 >= 1000) res(); else requestAnimationFrame(tick); }
      requestAnimationFrame(tick);
    });
    const fps = Math.round((n * 1000) / (performance.now() - t0));
    const tel = window.__ktmTelemetry();
    const rAud = window.__ktmControls.getRenderAudit();
    const regAud = window.__ktmControls.getVehicleRegistryAudit();
    const traf = window.__ktmControls.getTrafficSnapshot();
    return { fps, tel, rAud, regAud, traf };
  })()`, true);

  const saveShot = async (filename) => {
    const { data } = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, filename), Buffer.from(data, "base64"));
    console.error("[FLEET_QA] Saved " + filename);
  };

  // Shot 1: Koteshwor Chowk same rear 3/4 angle as user screenshot (Fortuner + LHT buses/tempos/taxis/riders + bus-stop/footpath crowds)
  await evalJs(`(() => {
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.25, steer: 0, handbrake: false });
    window.__ktmControls.renderOnce();
  })()`);
  await sleep(400);
  await saveShot("05_koteshwor_fleet_and_crowds.png");

  // Shot 2: Close-up Fleet & Pedestrians Lineup along Baneshwor / Koteshwor corridor
  await evalJs(`(() => {
    const snap = window.__ktmControls.getTrafficSnapshot();
    const busTarget = snap.samples?.find((s) => s.kind.includes("bus") || s.kind.includes("hiace")) || snap.samples?.[0];
    const cx = busTarget ? busTarget.x : 1320;
    const cz = busTarget ? busTarget.z : 1245;
    const cy = busTarget ? busTarget.y : 2.5;
    window.__ktmControls.setDebugCamPose(cx + 12.5, cy + 3.2, cz + 13.5, cx, cy + 1.1, cz);
    window.__ktmControls.renderOnce();
  })()`);
  await sleep(400);
  await saveShot("06_fleet_closeup_lineup.png");

  const summary = {
    boxVehicles: audit?.rAud?.boxVehicles ?? -1,
    stickFigureHumans: audit?.rAud?.stickFigureHumans ?? -1,
    failedAssetUrls: audit?.regAud?.failedUrls || [],
    activeAIVehicles: audit?.tel?.aiTrafficCount ?? 0,
    activeNPCPedestrians: audit?.tel?.pedestrianCount ?? 0,
    policeCount: audit?.tel?.policeCount ?? 0,
    liveMeasuredFps: audit?.fps ?? 0,
    calls: audit?.rAud?.calls ?? 0,
    tris: audit?.rAud?.tris ?? 0,
    sceneBreakdown: audit?.regAud?.sceneBreakdown?.slice(0, 10) || [],
    sampleTraffic: audit?.traf?.samples || [],
    consoleErrors,
    networkErrors,
  };
  fs.writeFileSync(path.join(OUT_DIR, "fleet_crowds_audit.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
} finally {
  chrome.kill("SIGKILL");
}
