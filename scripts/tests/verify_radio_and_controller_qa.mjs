import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Radio_Gamepad_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--autoplay-policy=no-user-gesture-required",
  "--remote-debugging-port=9261",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_radio_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9261/json")).json();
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
  console.error("[R_QA] Connecting CDP...");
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
      consoleErrors.push(txt);
    }
  };
  await cdpCall(ws, "Runtime.enable");
  await cdpCall(ws, "Page.enable");

  const evalJs = async (expression, awaitPromise = false) => {
    const r = await cdpCall(ws, "Runtime.evaluate", { expression, returnByValue: true, awaitPromise });
    if (r?.exceptionDetails) {
      const txt = (r.exceptionDetails.text || "") + " " + (r.exceptionDetails.exception?.description || "");
      consoleErrors.push(txt);
    }
    return r?.result?.value;
  };

  for (let i = 0; i < 90; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)")) break;
    await sleep(400);
  }
  await sleep(1000);
  console.error("[R_QA] Scene ready, testing Radio API...");

  const shot = async (fname) => {
    await sleep(250);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
  };

  // Unlock audio + click center canvas so user gesture succeeds cleanly
  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });

  // 1. Live Nepali FM API Discovery & Station Tuning Verification
  const radioApiAudit = JSON.parse(await evalJs(`(async () => {
    const re = window.__ktmControls.getRadioEngine();
    re.unlock();
    await re.discoverLiveStreams();
    const stations = re.stations.filter(s => !s.isOff).map(s => ({
      name: s.name,
      freq: s.freq,
      matchedApi: s.matchedApiName,
      url: s.resolvedUrl,
      backups: s.streams.length
    }));
    const tuneSeq = [];
    for (const idx of [0, 1, 2, 10]) {
      await re.selectStation(idx, true);
      tuneSeq.push({ idx, name: re.stations[idx].name, status: re.status, activeUrl: re.activeUrl });
    }
    await re.selectStation(0, false);
    return JSON.stringify({
      discoveredCount: re.discoveredStations.length,
      resolvedStationsCount: stations.filter(s => s.url).length,
      stations,
      tuneSeq
    });
  })()`, true));

  console.error("[R_QA] Radio API done:", JSON.stringify({ discovered: radioApiAudit.discoveredCount, resolved: radioApiAudit.resolvedStationsCount }));
  // 2. GTA V Radio Wheel + 0.22x Slow-Motion + 6 o'clock RADIO OFF + Keyboard/Mouse Test
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI); window.__ktmControls.stepSynthetic(3.0, null);");
  // Dispatch real KeyW + KeyQ hold via CDP
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
  await sleep(500);
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "KeyQ", key: "q", windowsVirtualKeyCode: 81 });
  await sleep(450);
  // Point mouse toward Image FM / Hits FM (upper-right sector: x=1140, y=420)
  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mouseMoved", x: 1140, y: 420 });
  await sleep(450);

  const wheelOpenTelemetry = JSON.parse(await evalJs(`JSON.stringify((() => {
    const t = window.__ktmTelemetry();
    const offEl = document.querySelector('.gtav-station-node[data-idx="10"]');
    const centerText = document.getElementById('gtav-c-en')?.textContent;
    const centerDeva = document.getElementById('gtav-c-ne')?.textContent;
    const badgeCount = document.querySelectorAll('.gtav-station-node').length;
    return {
      radioWheelOpen: t.radioWheelOpen,
      timeScale: t.timeScale,
      hoverIdx: t.radioHoverIdx,
      centerText,
      centerDeva,
      badgeCount,
      offPosLeft: offEl ? parseFloat(offEl.style.left) : null,
      offPosTop: offEl ? parseFloat(offEl.style.top) : null,
      calls: t.calls
    };
  })())`));
  await shot("01_gtav_radio_wheel_slowmo_koteshwor.png");
  console.error("[R_QA] Saved 01 wheel shot, calls=", wheelOpenTelemetry.calls);

  // Release KeyQ & KeyW -> verify timeScale restores to 1.0 and quick-banner pops
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "KeyQ", key: "q", windowsVirtualKeyCode: 81 });
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
  await sleep(500);
  // Quick-cycle using '.' key
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "Period", key: ".", windowsVirtualKeyCode: 190 });
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "Period", key: ".", windowsVirtualKeyCode: 190 });
  await sleep(250);
  const wheelCloseTelemetry = JSON.parse(await evalJs(`JSON.stringify((() => {
    const t = window.__ktmTelemetry();
    const ban = document.getElementById('gtav-radio-banner');
    return {
      radioWheelOpen: t.radioWheelOpen,
      timeScale: t.timeScale,
      station: t.radio?.station?.name,
      bannerVisible: ban?.classList.contains('show'),
      bannerText: document.getElementById('gtav-b-en')?.textContent
    };
  })())`));
  await shot("02_gtav_quickswitch_banner.png");
  console.error("[R_QA] Saved 02 banner shot");

  // Test Exit vehicle ('KeyF') exterior fade + Re-enter remembered station
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  await sleep(200);
  const exitedState = JSON.parse(await evalJs("JSON.stringify({ isInVehicle: window.__ktmTelemetry().radio?.isInVehicle, stationIdx: window.__ktmTelemetry().radio?.stationIdx })"));
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  await sleep(200);
  const reenteredState = JSON.parse(await evalJs("JSON.stringify({ isInVehicle: window.__ktmTelemetry().radio?.isInVehicle, stationIdx: window.__ktmTelemetry().radio?.stationIdx })"));

  // 3. Full GTA V Gamepad Controller Verification (Mock Gamepad API injection)
  const gamepadAudit = JSON.parse(await evalJs(`(async () => {
    const mkPad = ({ rt = 0, lt = 0, lx = 0, rx = 0, ry = 0, dpadL = false, rb = false, yBtn = false } = {}) => {
      const btns = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
      btns[7] = { pressed: rt > 0.1, value: rt };
      btns[6] = { pressed: lt > 0.1, value: lt };
      btns[14] = { pressed: dpadL, value: dpadL ? 1 : 0 };
      btns[5] = { pressed: rb, value: rb ? 1 : 0 };
      btns[3] = { pressed: yBtn, value: yBtn ? 1 : 0 };
      return { id: "Xbox Series X Controller (Standard Gamepad)", connected: true, axes: [lx, 0, rx, ry], buttons: btns };
    };
    const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));
    window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);

    // Step 1: Hold RT = 0.85 -> verify analog acceleration + prompt switches to gamepad
    window.__ktmControls.setMockGamepad(mkPad({ rt: 0.85, lx: -0.7 }));
    await sleepMs(1400);
    const accelTel = window.__ktmTelemetry();

    // Step 2: Release RT = 0 -> verify exponential coasting speed loss
    window.__ktmControls.setMockGamepad(mkPad({ rt: 0 }));
    await sleepMs(1100);
    const coastTel = window.__ktmTelemetry();

    // Step 3: Orbit chase camera via Right Stick
    window.__ktmControls.setMockGamepad(mkPad({ rx: 0.85 }));
    await sleepMs(450);
    const orbitTel = window.__ktmTelemetry();
    window.__ktmControls.setMockGamepad(mkPad({}));

    // Step 4: D-Pad Left Quick Tap (100ms) -> quick-cycles FM station
    const beforeStation = window.__ktmTelemetry().radio?.stationIdx;
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: true }));
    await sleepMs(90);
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: false }));
    await sleepMs(180);
    const afterTapStation = window.__ktmTelemetry().radio?.stationIdx;

    // Step 5: D-Pad Left Hold (380ms) -> opens Radio Wheel + Right Stick points to Ujyaalo/Audio -> release tunes
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: true, rx: 0.9, ry: 0.2 }));
    await sleepMs(450);
    const gpWheelOpen = window.__ktmTelemetry().radioWheelOpen;
    const gpHover = window.__ktmTelemetry().radioHoverIdx;
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: false }));
    await sleepMs(200);
    const gpWheelClosed = !window.__ktmTelemetry().radioWheelOpen;
    const gpFinalStation = window.__ktmTelemetry().radio?.stationIdx;
    const promptHtml = document.getElementById("controls-prompt")?.textContent;

    window.__ktmControls.setMockGamepad(null);
    return JSON.stringify({
      accelKmh: accelTel.kmh,
      coastKmh: coastTel.kmh,
      exponentialDecayVerified: coastTel.kmh < accelTel.kmh - 2.0,
      activeInputDevice: accelTel.activeInputDevice,
      orbitYawMoved: Math.abs(orbitTel.orbitYaw) > 0.1,
      dpadTapCycled: beforeStation !== afterTapStation,
      gpWheelOpen,
      gpHover,
      gpWheelClosed,
      gpFinalStation,
      promptHtml,
      callsAtKoteshwor: coastTel.calls,
    });
  })()`, true));

  // Verify fixed white_taxi Maruti 800 doors + clean UI state screenshot
  await evalJs(`(() => {
    const tgt = window.__ktmControls.getNearestAiTarget("white_taxi");
    if (tgt) {
      window.__ktmControls.setDebugCamPose(tgt.x + 3.8, tgt.y + 1.8, tgt.z - 3.6, tgt.x, tgt.y + 0.85, tgt.z);
    }
  })()`);
  await shot("03_maruti_taxi_fixed_doors_and_hud.png");

  // Verify seated human riders on scooters, motorcycles & bicycles!
  await evalJs(`(() => {
    const tgt = window.__ktmControls.getNearestAiTarget("scooter")
      || window.__ktmControls.getNearestAiTarget("motorcycle")
      || window.__ktmControls.getNearestAiTarget("cycle");
    if (tgt) {
      window.__ktmControls.setDebugCamPose(tgt.x + 2.6, tgt.y + 1.45, tgt.z + 2.4, tgt.x, tgt.y + 0.9, tgt.z);
    }
  })()`);
  await shot("04_two_wheelers_with_riders.png");
  console.error("[R_QA] Saved 04 rider shot, capturing clean Koteshwor skybridge-removed check");

  // 5. Verify Koteshwor north corridor has ZERO floating skybridge
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(1327.0, 1285.0, Math.PI);");
  await shot("05_koteshwor_skybridge_removed.png");

  console.log(JSON.stringify({
    consoleErrors,
    radioApiAudit,
    wheelOpenTelemetry,
    wheelCloseTelemetry,
    vehicleMemoryExitTest: { exitedState, reenteredState },
    gamepadAudit,
  }, null, 2));

  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
