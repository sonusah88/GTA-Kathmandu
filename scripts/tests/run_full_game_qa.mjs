import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/qa_reports";
fs.mkdirSync(OUT_DIR, { recursive: true });
const PHASE = process.argv[2] || "before";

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
  "--remote-debugging-port=9278",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_full_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 45; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9278/json")).json();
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
  console.error(`[FULL_QA:${PHASE}] Connecting CDP...`);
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
    const ok = await evalJs("Boolean(window.__runFullGameQA && window.__ktmControls && document.getElementById('loading').style.display === 'none')");
    if (ok) break;
    await sleep(500);
  }
  await sleep(1200);

  // Measure live FPS over 1200ms in Graphics: High
  const liveFps = await evalJs(`(async () => {
    window.__ktmControls.setPreset(1);
    window.__ktmControls.setWeather(0);
    await new Promise(r => setTimeout(r, 300));
    let n = 0; const t0 = performance.now();
    await new Promise(res => {
      function tick() { n++; if (performance.now() - t0 >= 1000) res(); else requestAnimationFrame(tick); }
      requestAnimationFrame(tick);
    });
    return Math.round((n * 1000) / (performance.now() - t0));
  })()`, true);

  const audit = await evalJs("window.__runFullGameQA()", true);
  if (audit && audit.summary) {
    audit.summary.liveMeasuredFps = liveFps;
    audit.summary.consoleErrors = consoleErrors.length;
    audit.summary.networkErrors = networkErrors.length;
  }

  let report = {};
  const reportPath = path.join(OUT_DIR, "latest_qa_audit.json");
  if (fs.existsSync(reportPath)) {
    try { report = JSON.parse(fs.readFileSync(reportPath, "utf8")); } catch {}
  }
  report[PHASE] = audit;
  report.consoleErrors = consoleErrors;
  report.networkErrors = networkErrors;

  if (PHASE === "after") {
    // Capture 4 Mandatory 1920x1080 Visual Proof Screenshots in Graphics: High
    const saveShot = async (filename) => {
      const { data } = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(OUT_DIR, filename), Buffer.from(data, "base64"));
      console.error("[FULL_QA] Saved " + filename);
    };

    const firstBar = (audit?.details?.barricades || [])[0];
    if (firstBar) {
      await evalJs(`(() => {
        const b = window.__ktmControls.getBarricades()[0];
        if (!b) return;
        const fwdX = Math.sin(b.yaw), fwdZ = Math.cos(b.yaw);
        // Spawn Fortuner facing barricade cleanly 5.5 m away, drive gently to test physical impact
        window.__ktmControls.setProfanityEnabled(false);
        window.__ktmControls.setWeather(0);
        window.__ktmControls.teleportTo(b.x - fwdX * 5.2, b.z - fwdZ * 5.2, b.yaw);
        window.__ktmControls.stepSynthetic(1.4, { throttle: 0.48, steer: 0, handbrake: false });
        for (const el of document.querySelectorAll("[id*='bark'],[class*='bark']")) el.style.display = "none";
        window.__ktmControls.setDebugCamPose(
          b.x - fwdX * 14.5 + fwdZ * 4.5, b.y + 4.2, b.z - fwdZ * 14.5 - fwdX * 4.5,
          b.x, b.y + 1.4, b.z
        );
        window.__ktmControls.renderOnce();
      })()`);
      await sleep(500);
      await saveShot("01_road_closed_barricade_day.png");

      await evalJs(`(() => {
        window.__ktmControls.setWeather(7);
        window.__ktmControls.renderOnce();
      })()`);
      await sleep(300);
      await saveShot("02_road_closed_barricade_night.png");
    }

    // Shot 3: Busy Intersection & Road Markings Close-Up (Koteshwor / Baneshwor crosswalk & curbs)
    await evalJs(`(() => {
      window.__ktmControls.setWeather(0);
      window.__ktmControls.teleportTo(0, 0, 0);
      window.__ktmControls.setDebugCamPose(-24.0, 4.8, 12.0, -2.0, 0.3, 1.5);
      window.__ktmControls.renderOnce();
    })()`);
    await sleep(300);
    await saveShot("03_intersection_zero_zfighting_closeup.png");

    // Shot 4: Physics Debug Overlay (B) on Barricade / Road / Building Colliders
    await evalJs(`(() => {
      window.__ktmControls.clearDebugCamPose();
      window.__ktmControls.teleportTo(1324.5, 1020.0, Math.PI);
      window.__ktmControls.setPhysDebug(true);
      window.__ktmControls.stepSynthetic(0.1, { throttle: 0, steer: 0, handbrake: false });
      window.__ktmControls.renderOnce();
    })()`);
    await sleep(300);
    await saveShot("04_physics_debug_overlay_colliders.png");
    await evalJs("window.__ktmControls.setPhysDebug(false)");
  }

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ phase: PHASE, summary: audit?.summary, consoleErrors, networkErrors }, null, 2));
} finally {
  chrome.kill("SIGKILL");
}
