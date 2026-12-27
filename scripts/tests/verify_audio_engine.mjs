import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Audio_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--autoplay-policy=no-user-gesture-required",
  "--enable-unsafe-webgpu",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=vulkan",
  "--enable-features=Vulkan",
  "--remote-debugging-port=9277",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_audio_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 45; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9277/json")).json();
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
  console.error("[AUDIO_QA] Connecting CDP...");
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

  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmControls.getAudioMetrics)")) {
      ready = true;
      break;
    }
    await sleep(350);
  }
  if (!ready) throw new Error("Timed out waiting for GTA Kathmandu scene ready");

  // Helper to sample peak/avg AnalyserNode RMS over durationMs
  const measureRmsWindow = async (durationMs = 450, intervalMs = 35) => {
    const raw = await evalJs(`(async () => {
      const samples = [];
      const steps = Math.max(3, Math.round(${durationMs} / ${intervalMs}));
      for (let i = 0; i < steps; i++) {
        const m = window.__ktmControls.getAudioMetrics();
        samples.push(m.rms);
        await new Promise(r => setTimeout(r, ${intervalMs}));
      }
      const peak = Math.max(...samples);
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      const mNow = window.__ktmControls.getAudioMetrics();
      return JSON.stringify({ peak: +peak.toFixed(5), avg: +avg.toFixed(5), state: mNow.state, muted: mNow.muted, dominantHz: mNow.dominantHz, lastBark: mNow.lastBark, barkCount: mNow.barkCount, track: mNow.localMusicTrack });
    })()`, true);
    return JSON.parse(raw);
  };

  const shot = async (fname) => {
    await evalJs("window.__ktmControls.renderOnce?.();");
    await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
    await sleep(180);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[AUDIO_QA] Saved", fname);
  };

  // Real user gesture click to unlock Web Audio + verify badge fades away
  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });
  await evalJs("window.__ktmControls.unlockAudio()", true);
  await sleep(350);

  const unlockBadgeVisible = await evalJs("document.getElementById('ktm-audio-unlock-badge')?.style.display !== 'none' && parseFloat(document.getElementById('ktm-audio-unlock-badge')?.style.opacity || '1') > 0.1");

  // 1. Scenario 1: Idle Environment & Nepali Crowd Ambience (turn music off temporarily to measure pure crowd+idle)
  await evalJs("window.__ktmControls.getRadioEngine().selectStation(12, false);"); // OFF
  await sleep(250);
  const s1_idleEnv = await measureRmsWindow(500, 40);

  // 2. Scenario 2: Vehicle Engine + Acceleration (W) + Nepali Theme Music (Index 0)
  await evalJs("window.__ktmControls.getRadioEngine().selectStation(0, false);"); // GTA KTM THEME
  await sleep(120);
  await evalJs("window.__ktmControls.setKey('KeyW', true); window.__ktmControls.stepSynthetic(0.8, { throttle: 0.9, steer: 0.0 });");
  const s2_engineMusic = await measureRmsWindow(650, 40);
  await evalJs("window.__ktmControls.setKey('KeyW', false); window.__ktmControls.resetInputs();");

  // 3. Scenario 3: Nepali Dual-Tone Horn (H held -> release stops horn)
  await evalJs("window.__ktmControls.setHornHeld(true);");
  await sleep(60);
  const s3_horn = await measureRmsWindow(280, 30);
  await evalJs("window.__ktmControls.setHornHeld(false);");
  await sleep(120);

  // 4. Scenario 4: Vehicle Crash + Spoken Angry Nepali Swear Bark + Subtitle Toast
  await evalJs("window.__ktmControls.getRadioEngine().selectStation(12, false);"); // Isolate crash + voice SFX clearly
  await sleep(100);
  await evalJs(`(async () => {
    window.__ktmControls.playImpact(16.5, "ai_vehicle", { x: 1326, y: 1.5, z: 1315 });
    await window.__ktmControls.triggerBark("crash", { x: 1326, y: 1.5, z: 1315 }, true);
  })()`, true);
  await sleep(180);
  const s4_crashBark = await measureRmsWindow(650, 35);
  const subtitleVisible = await evalJs("parseFloat(document.getElementById('ktm-voice-subtitle')?.style.opacity || '0') > 0.5 && (document.getElementById('ktm-voice-subtitle')?.textContent?.length || 0) > 5");
  await shot("01_crash_nepali_bark_subtitle.png");

  // Trigger pedestrian bump bark as well for verification
  await evalJs(`(async () => {
    window.__ktmControls.playImpact(11.0, "pedestrian", { x: 1322, y: 1.5, z: 1312 });
    await window.__ktmControls.triggerBark("ped", { x: 1322, y: 1.5, z: 1312 }, true);
  })()`, true);
  await sleep(160);
  const s4b_pedBark = await measureRmsWindow(500, 35);

  // 5. Scenario 5: Zone Ambience Check (Pashupatinath Bells & TIA Jet Apron) + Phone Mixer UI Screenshot
  await evalJs("window.__ktmControls.teleportTo(1230.55, -2239.71, 0); window.__ktmControls.getAudio().ambience.triggerTempleBell({ x: 1230.55, y: 6, z: -2239.71 });");
  await sleep(80);
  const s5_pashupatinath = await measureRmsWindow(450, 35);

  await evalJs("window.__ktmControls.teleportTo(1950.0, -560.0, 0.35); window.__ktmControls.stepSynthetic(0.25, { throttle: 0, steer: 0 });");
  await sleep(120);
  const s5_tia = await measureRmsWindow(450, 35);

  // Open Phone Settings to capture 3D Audio Mixer UI screenshot
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "ArrowUp", key: "ArrowUp", windowsVirtualKeyCode: 38 });
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "ArrowUp", key: "ArrowUp", windowsVirtualKeyCode: 38 });
  await sleep(120);
  await evalJs("document.querySelector('[data-app=\"settings\"]')?.click()");
  await sleep(160);
  await shot("02_phone_audio_mixer.png");

  // 6. Scenario 6: Mute (M) drops RMS strictly to 0.000 & Unmute restores audio cleanly
  await evalJs("window.__ktmControls.getRadioEngine().selectStation(0, false);");
  await sleep(120);
  await evalJs("document.getElementById('btn-mute').click();");
  await sleep(80);
  const s6_muted = await measureRmsWindow(260, 35);
  await evalJs("document.getElementById('btn-mute').click();");
  await sleep(180);
  const s6_unmuted = await measureRmsWindow(360, 35);

  const tel = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));
  const mp3Count = fs.readdirSync("/mnt/F22E7F652E7F21B1/gta2/web_twin/public/audio/voices/nepali_barks")
    .filter((n) => n.endsWith(".mp3") && fs.statSync(path.join("/mnt/F22E7F652E7F21B1/gta2/web_twin/public/audio/voices/nepali_barks", n)).size > 3000).length;

  const passed =
    mp3Count >= 24 &&
    s1_idleEnv.state === "running" &&
    s1_idleEnv.peak > 0.005 &&
    s2_engineMusic.peak > 0.02 &&
    s3_horn.peak > 0.05 &&
    s4_crashBark.peak > 0.08 &&
    Boolean(s4_crashBark.lastBark?.cat === "crash") &&
    Boolean(s4b_pedBark.lastBark?.cat === "ped") &&
    subtitleVisible &&
    s5_pashupatinath.peak > 0.005 &&
    s5_tia.peak > 0.005 &&
    s6_muted.peak <= 0.0005 &&
    s6_unmuted.peak > 0.01 &&
    consoleErrors.length === 0 &&
    networkErrors.length === 0;

  const report = {
    mp3Count,
    unlockBadgeVisibleAfterClick: unlockBadgeVisible,
    subtitleVisible,
    scenarios: {
      s1_idleEnv,
      s2_engineMusic,
      s3_horn,
      s4_crashBark,
      s4b_pedBark,
      s5_pashupatinath,
      s5_tia,
      s6_muted,
      s6_unmuted,
    },
    fps: tel.fps,
    calls: tel.calls,
    consoleErrors,
    networkErrors,
    passed,
  };
  fs.writeFileSync(path.join(OUT_DIR, "audio_qa_report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!passed) process.exitCode = 1;
} finally {
  chrome.kill("SIGKILL");
  try { fs.rmSync("/tmp/ktm_audio_qa_" + process.pid, { recursive: true, force: true }); } catch {}
}
