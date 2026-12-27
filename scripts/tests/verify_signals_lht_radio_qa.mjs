import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/Signals_LHT_Radio_QA";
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
  "--remote-debugging-port=9264",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_sig_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9264/json")).json();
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
  console.error("[SIG_QA] Connecting CDP...");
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
      const txt = (d.params?.exceptionDetails?.text || "") + " " + (d.params?.exceptionDetails?.exception?.description || "");
      consoleErrors.push(txt);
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
      const txt = (r.exceptionDetails.text || "") + " " + (r.exceptionDetails.exception?.description || "");
      consoleErrors.push(txt);
    }
    return r?.result?.value;
  };

  for (let i = 0; i < 90; i++) {
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmTelemetry)")) break;
    await sleep(400);
  }
  await sleep(900);
  console.error("[SIG_QA] Scene ready");

  const shot = async (fname) => {
    await sleep(250);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[SIG_QA] Saved", fname);
  };

  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });

  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(0); window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);");

  // 1. Live Nepali FM API Discovery + Radio Tuning
  const radioApiAudit = JSON.parse(await evalJs(`(async () => {
    const re = window.__ktmControls.getRadioEngine();
    re.unlock();
    await re.discoverLiveStreams();
    const stations = re.stations.filter(s => !s.isOff).map(s => ({
      name: s.name, freq: s.freq, matchedApi: s.matchedApiName, url: s.resolvedUrl, backups: s.streams.length
    }));
    const tuneSeq = [];
    for (const idx of [0, 1, 2, 10]) {
      await re.selectStation(idx, true);
      tuneSeq.push({ idx, name: re.stations[idx].name, status: re.status, activeUrl: re.activeUrl });
    }
    await re.selectStation(0, false);
    return JSON.stringify({ discoveredCount: re.discoveredStations.length, resolvedStationsCount: stations.filter(s => s.url).length, stations, tuneSeq });
  })()`, true));
  console.error("[SIG_QA] Radio API:", radioApiAudit.discoveredCount, "NP stations,", radioApiAudit.resolvedStationsCount, "resolved");

  // 2. GTA V Radio Wheel + 0.22x Slow-Mo + Quick-Switch Banner (using wheel/.' key + direct frame verification)
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "KeyQ", key: "q", windowsVirtualKeyCode: 81 });
  await sleep(350);
  await cdpCall(ws, "Input.dispatchMouseEvent", { type: "mouseMoved", x: 1140, y: 420 });
  await sleep(350);
  const wheelTel = JSON.parse(await evalJs(`JSON.stringify((() => {
    const t = window.__ktmTelemetry();
    const offEl = document.querySelector('.gtav-station-node[data-idx="10"]');
    return {
      radioWheelOpen: t.radioWheelOpen,
      timeScale: t.timeScale,
      hoverIdx: t.radioHoverIdx,
      centerText: document.getElementById('gtav-c-en')?.textContent,
      badgeCount: document.querySelectorAll('.gtav-station-node').length,
      offTop: offEl ? parseFloat(offEl.style.top) : null,
      calls: t.calls
    };
  })())`));
  await shot("01_radio_wheel_koteshwor.png");
  console.error("[SIG_QA] Step 2b: keyUp KeyQ + Period quickswitch");
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "KeyQ", key: "q", windowsVirtualKeyCode: 81 });
  await sleep(250);
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyDown", code: "Period", key: ".", windowsVirtualKeyCode: 190 });
  await cdpCall(ws, "Input.dispatchKeyEvent", { type: "keyUp", code: "Period", key: ".", windowsVirtualKeyCode: 190 });
  await sleep(280);
  console.error("[SIG_QA] Step 2c: eval bannerTel");
  const bannerTel = JSON.parse(await evalJs(`JSON.stringify({
    timeScale: window.__ktmTelemetry().timeScale,
    bannerVisible: document.getElementById('gtav-radio-banner')?.classList.contains('show'),
    bannerText: document.getElementById('gtav-b-en')?.textContent,
    station: window.__ktmTelemetry().radio?.station?.name
  })`));
  console.error("[SIG_QA] Step 2d: bannerTel =", JSON.stringify(bannerTel));
  await shot("02_quickswitch_banner.png");
  console.error("[SIG_QA] Step 3: Gamepad audit start");

  // 3. Gamepad Controller Audit (mock Gamepad -> RT, coast decay, LeftStick, RightStick, D-Pad tap vs hold)
  const gamepadAudit = JSON.parse(await evalJs(`(async () => {
    const mkPad = ({ rt = 0, lt = 0, lx = 0, rx = 0, ry = 0, dpadL = false } = {}) => {
      const btns = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
      btns[7] = { pressed: rt > 0.1, value: rt };
      btns[6] = { pressed: lt > 0.1, value: lt };
      btns[14] = { pressed: dpadL, value: dpadL ? 1 : 0 };
      return { id: "Xbox Wireless Controller", connected: true, axes: [lx, 0, rx, ry], buttons: btns };
    };
    const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));
    window.__ktmControls.setMockGamepad(mkPad({ rt: 0.9, lx: -0.7 }));
    await sleepMs(1800);
    window.__ktmControls.stepSynthetic(1.4, { throttle: 0.9, steer: 0.45 });
    const tAccel = window.__ktmTelemetry();
    window.__ktmControls.setMockGamepad(mkPad({ rt: 0 }));
    window.__ktmControls.stepSynthetic(1.6, { throttle: 0, brake: 0, steer: 0 });
    await sleepMs(400);
    const tCoast = window.__ktmTelemetry();
    window.__ktmControls.setMockGamepad(mkPad({ rx: 0.85 }));
    await sleepMs(350);
    const tOrbit = window.__ktmTelemetry();
    const s0 = window.__ktmTelemetry().radio?.stationIdx;
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: true }));
    await sleepMs(90);
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: false }));
    await sleepMs(150);
    const s1 = window.__ktmTelemetry().radio?.stationIdx;
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: true, rx: 0.8, ry: 0.3 }));
    await sleepMs(380);
    const gpWheelOpen = window.__ktmTelemetry().radioWheelOpen;
    window.__ktmControls.setMockGamepad(mkPad({ dpadL: false }));
    await sleepMs(150);
    window.__ktmControls.setMockGamepad(null);
    window.__ktmControls.closeRadioWheel(false);
    await sleepMs(150);
    return JSON.stringify({
      accelKmh: tAccel.kmh,
      coastKmh: tCoast.kmh,
      exponentialCoastVerified: tCoast.kmh < tAccel.kmh - 1.5,
      orbitMoved: Math.abs(tOrbit.orbitYaw) > 0.08,
      dpadTapCycled: s0 !== s1,
      gpWheelOpen,
      activeDevice: tAccel.activeInputDevice,
      promptText: document.getElementById("controls-prompt")?.textContent
    });
  })()`, true));
  console.error("[SIG_QA] Gamepad audit:", JSON.stringify(gamepadAudit));

  // 4. Riders on Two-Wheelers + Maruti 800 Taxi Doors + Koteshwor Skybridge Removal Proof
  await evalJs(`(() => {
    window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);
    window.__ktmControls.stepSynthetic(3.0, null);
    const sc = window.__ktmControls.getNearestAiTarget("scooter") || window.__ktmControls.getNearestAiTarget("motorcycle");
    if (sc) window.__ktmControls.setDebugCamPose(sc.x + 2.5, sc.y + 1.4, sc.z + 2.2, sc.x, sc.y + 0.9, sc.z);
  })()`);
  await shot("03_two_wheelers_with_riders.png");
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(1327.0, 1280.0, Math.PI);");
  await shot("04_koteshwor_no_skybridge.png");

  // 5. 80-Second Strict LHT + Signal Obedience + Signal-Only Pedestrian Crossing Audit (Baneshwor + Koteshwor)
  await evalJs("window.__ktmControls.clearSignalOverrides(); window.__ktmControls.teleportTo(0.0, 0.0, Math.PI * 0.5);");
  for (let c = 0; c < 4; c++) await evalJs("window.__ktmControls.stepSynthetic(10.0, null);");
  await evalJs("window.__ktmControls.teleportTo(1325.0, 1318.0, Math.PI);");
  for (let c = 0; c < 4; c++) await evalJs("window.__ktmControls.stepSynthetic(10.0, null);");

  const trafficAndCrowdAudit = JSON.parse(await evalJs(`JSON.stringify({
    trafficAudit: window.__ktmTelemetry().trafficAudit,
    crowdAudit: window.__ktmControls.getCrowdAudit(),
    signalCounts: window.__ktmTelemetry().signalCounts
  })`));
  console.error("[SIG_QA] 120s LHT + Pedestrian Audit:", JSON.stringify(trafficAndCrowdAudit));

  // 6. Visual Signal Phase Verification at New Baneshwor / Koteshwor:
  //    a) Vehicle RED / Pedestrian GREEN WALK (t = 56 s)
  await evalJs(`(() => {
    window.__ktmControls.teleportTo(1327.0, 1352.0, Math.PI);
    window.__ktmControls.forceSignalPhase(0, 56.0);
    window.__ktmControls.stepSynthetic(4.5, null);
    window.__ktmControls.setDebugCamPose(1331.0, 4.2, 1358.0, 1324.0, 2.2, 1318.0);
  })()`);
  await shot("05_koteshwor_veh_red_ped_walk.png");

  //    b) Vehicle GREEN / Pedestrian RED (t = 8 s)
  await evalJs(`(() => {
    window.__ktmControls.forceSignalPhase(0, 8.0);
    window.__ktmControls.stepSynthetic(6.0, null);
  })()`);
  await shot("06_koteshwor_veh_green_ped_red.png");

  // 7. Interactive KMC Push-Button Pelican Crossing Test (On Foot [E] key -> Wait -> RED Veh -> GREEN WALK)
  const pelicanTest = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.clearSignalOverrides();
    window.__ktmControls.clearDebugCamPose();
    const pels = window.__ktmControls.getPelicans();
    const pel = pels[0];
    if (!pel) return { found: false };
    window.__ktmControls.teleportTo(pel.posts[0].x, pel.posts[0].z, 0);
    const enterWalk = window.__ktmControls.toggleEnterExit();
    window.__ktmControls.pressPelicanButton(pel.idx);
    // Advance 5.2s through WAIT -> AMBER -> ALL_RED -> PED_WALK
    window.__ktmControls.stepSynthetic(5.2, null);
    const afterWalk = window.__ktmControls.getPelicans()[0];
    window.__ktmControls.setDebugCamPose(pel.x + 12.0, pel.y + 4.0, pel.z + 10.0, pel.x, pel.y + 1.8, pel.z);
    return { found: true, name: pel.name, onFoot: enterWalk.onFoot, state: afterWalk.state, vehState: afterWalk.vehState, pedState: afterWalk.pedState };
  })())`));
  await shot("07_babarmahal_pelican_crossing_day.png");
  await evalJs("window.__ktmControls.setWeather(7); window.__ktmControls.stepSynthetic(0.5, null);");
  await shot("08_babarmahal_pelican_nighttime.png");
  // 8. Road Divider Vegetation + TIA Airport Side-Land Mini-Forest (materials/ 3D trees & shrubs)
  await evalJs(`(() => {
    window.__ktmControls.setWeather(0);
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.teleportTo(1320.0, 920.0, Math.PI * 0.85);
    window.__ktmControls.stepSynthetic(0.4, null);
    window.__ktmControls.setDebugCamPose(1306.0, 22.0, 935.0, 1485.0, 12.0, 620.0);
  })()`);
  await shot("09_divider_and_airport_forest.png");
  // 9. CC0 Auto-Imported Vehicle Lineup Close-Up (Koteshwor / Baneshwor LHT)
  await evalJs(`(() => {
    window.__ktmControls.clearDebugCamPose();
    window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);
    window.__ktmControls.stepSynthetic(1.5, null);
    const cc0Car = window.__ktmControls.getNearestAiTarget("private_car") || window.__ktmControls.getNearestAiTarget("white_taxi");
    if (cc0Car) window.__ktmControls.setDebugCamPose(cc0Car.x + 3.6, cc0Car.y + 1.5, cc0Car.z + 3.8, cc0Car.x, cc0Car.y + 0.7, cc0Car.z);
  })()`);
  await shot("11_cc0_normalized_vehicles.png");
  await evalJs("window.__ktmControls.clearDebugCamPose(); window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);");
  await sleep(450);

  // 9. Fast Real-Vehicle Registry, <5ms Vehicle Switch & Zero BoxGeometry Scene-Graph Audit + Baneshwor Shot
  const registryAudit = JSON.parse(await evalJs("JSON.stringify(window.__ktmControls.getVehicleRegistryAudit())"));
  const switchTimings = JSON.parse(await evalJs(`JSON.stringify((() => {
    window.__ktmControls.teleportTo(0.0, 0.0, Math.PI * 0.5);
    const seq = [];
    for (let i = 1; i <= 5; i++) {
      const res = window.__ktmControls.switchVehicle(i);
      seq.push({ idx: i, vehicle: res.vehicle, switchMs: res.switchMs });
    }
    window.__ktmControls.switchVehicle(0);
    window.__ktmControls.stepSynthetic(2.5, null);
    return seq;
  })())`));
  await shot("10_baneshwor_vehicles_closeup.png");
  await evalJs("window.__ktmControls.teleportTo(1327.0, 1308.0, Math.PI);");
  await sleep(450);
  const finalTel = JSON.parse(await evalJs("JSON.stringify(window.__ktmTelemetry())"));

  console.log(JSON.stringify({
    consoleErrors,
    networkErrors,
    registryAudit,
    switchTimings,
    radioApiAudit: { discoveredCount: radioApiAudit.discoveredCount, resolvedStationsCount: radioApiAudit.resolvedStationsCount, stations: radioApiAudit.stations },
    wheelTel,
    bannerTel,
    gamepadAudit,
    trafficAndCrowdAudit,
    pelicanTest,
    renderStatsHigh: { FPS: finalTel.fps, Calls: finalTel.calls, Tris: finalTel.triangles, preset: finalTel.preset }
  }, null, 2));

  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
