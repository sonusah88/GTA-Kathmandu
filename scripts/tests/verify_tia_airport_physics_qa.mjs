import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = "/mnt/F22E7F652E7F21B1/gta2/Documentation/TIA_Airport_Physics_QA";
fs.mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn("/opt/google/chrome/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu-sandbox",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--use-gl=angle",
  "--use-angle=swiftshader-webgl",
  "--remote-debugging-port=9271",
  "--window-size=1920,1080",
  "--user-data-dir=/tmp/ktm_tia_physics_qa_" + process.pid,
  "http://127.0.0.1:4173/",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:9271/json")).json();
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
  console.error("[TIA_PHYS_QA] Connecting CDP...");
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
    if (await evalJs("Boolean(window.__ktmControls && window.__ktmControls.enterAircraft && window.__ktmControls.getTIAPhysicsAudit)")) break;
    await sleep(400);
  }
  await evalJs("window.__ktmControls.setPreset(1); window.__ktmControls.setWeather(1);");
  await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))", true);
  console.error("[TIA_PHYS_QA] Scene ready");

  const shot = async (fname) => {
    await evalJs("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))", true);
    await sleep(160);
    const png = await cdpCall(ws, "Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT_DIR, fname), Buffer.from(png.data, "base64"));
    console.error("[TIA_PHYS_QA] Saved", fname);
  };

  // Helper SW -> XZ constants injected directly for tests
  const SW_HELPERS = `
    const R02X = 1554.28, R02Z = 827.62;
    const DX = 2809.22 - R02X, DZ = -2278.44 - R02Z;
    const RL = Math.hypot(DX, DZ);
    const UX = DX / RL, UZ = DZ / RL, EX = -UZ, EZ = UX;
    const rwyYaw = Math.atan2(UX, UZ);
    const sw2xz = (s, w) => ({ x: R02X + s * UX + w * EX, z: R02Z + s * UZ + w * EZ });
  `;

  // =========================================================================
  // TEST 1: Multi-Level Landside Loop + Canopy/Parking Roof Clearance + Boom Gates
  // =========================================================================
  const test1Raw = await evalJs(`JSON.stringify((() => {
    ${SW_HELPERS}
    window.__ktmControls.resetTIAInteractive();
    const auditBefore = window.__ktmControls.getTIAPhysicsAudit();
    const activeDynAtIdle = auditBefore.activeDynamicBodies;

    let maxPenMm = 0;
    const samples = [];
    const checkStation = (label, s, w, hdgOff, targetY = null) => {
      const p = sw2xz(s, w);
      window.__ktmControls.teleportTo(p.x, p.z, rwyYaw + hdgOff, targetY);
      const t = window.__ktmControls.stepSynthetic(0.85, { throttle: 0.48, steer: 0.0 });
      maxPenMm = Math.max(maxPenMm, t.maxPenetrationM * 1000);
      samples.push({ label, y: t.pos.y, kind: t.surfaceKind, surfType: t.tiaSurfaceType, penMm: Number((t.maxPenetrationM * 1000).toFixed(2)) });
      return t;
    };

    const sGate = checkStation("GoldenGateUnder", 1388, -193, 0.0);
    const sBlvd = checkStation("UphillBlvd", 1520, -218, 0.0);
    const sCanopy = checkStation("IntlDepartureCanopyUnder", 1755, -210, 0.0);
    const sRamp = checkStation("DescentRamp", 1608, -228, Math.PI);
    // Crucial Roof-Snapping Test: spawn under Lower Parking Concrete Ceiling (+21.04 m ceiling vs +17.04 m floor!)
    const sParkingUnder = checkStation("LowerParkingCoveredUnder", 1560, -244, Math.PI, 17.04);
    const sExitArch = checkStation("SwoopingExitArchUnder", 1502, -228, Math.PI);

    // Boom Gate 1 (Golden Gate Entry): Slow approach opens smoothly (angle > 45 deg), fast charge snaps boom!
    const bg0 = auditBefore.boomGates[0];
    const pSlow = sw2xz(1388, -196);
    window.__ktmControls.teleportTo(pSlow.x, pSlow.z, rwyYaw);
    window.__ktmControls.stepSynthetic(1.4, { throttle: 0.24 }); // ~15-20 km/h slow approach
    const boomSlowDeg = window.__ktmControls.getTIAPhysicsAudit().boomGates[0]?.angleDeg || 0;

    // Boom Gate 2 (Domestic Parking at s=2105, w=-238..-243): Fast charge > 25 km/h snaps boom arm off hinge!
    const pFast = sw2xz(2072, -240.5);
    window.__ktmControls.teleportTo(pFast.x, pFast.z, rwyYaw);
    const tFast = window.__ktmControls.stepSynthetic(4.4, { throttle: 1.0 });
    const afterBoom = window.__ktmControls.getTIAPhysicsAudit();

    return {
      activeDynAtIdle,
      maxPenMm: Number(maxPenMm.toFixed(2)),
      roofSnaps: {
        goldenGateOk: sGate.pos.y < 20.5,
        intlCanopyOk: sCanopy.pos.y < 25.5 && sCanopy.pos.y > 22.0,
        parkingUnderOk: sParkingUnder.pos.y < 19.0 && sParkingUnder.pos.y > 16.0,
        exitArchOk: sExitArch.pos.y < 22.0,
      },
      boomSlowDeg,
      snappedBoomCount: afterBoom.snappedBoomCount,
      fastSpeedEndKmh: tFast.kmh,
      samples,
    };
  })())`);
  const test1 = JSON.parse(test1Raw);
  console.error("[TIA_PHYS_QA] TEST 1 Landside & Roof Clearance:", JSON.stringify(test1));

  // Screenshot 1: SUV under International Departure Canopy with Physics Debug ON
  await evalJs(`(() => {
    ${SW_HELPERS}
    const p = sw2xz(1755, -210);
    window.__ktmControls.setPhysDebug(true);
    window.__ktmControls.teleportTo(p.x, p.z, rwyYaw, 23.54);
    window.__ktmControls.stepSynthetic(0.3, { throttle: 0.35 });
  })()`);
  await shot("01_tia_canopy_and_landside_loop_debug.png");
  await evalJs("window.__ktmControls.setPhysDebug(false);");

  // =========================================================================
  // TEST 2: Sloped Runway 02/20 & Taxiway Seam Test (KTM-A320 & KTM-ATR72)
  // =========================================================================
  const test2Raw = await evalJs(`JSON.stringify((() => {
    ${SW_HELPERS}
    // A) Parking brake holds KTM-ATR72 at 0.0 kts on downhill RWY 20 -> 02 slope; releasing rolls downhill!
    const atrPt = sw2xz(1800, 0);
    window.__ktmControls.enterAircraft("ktm_atr72", atrPt.x, atrPt.z, rwyYaw + Math.PI, true);
    const tHold = window.__ktmControls.stepAircraftSynthetic(1.2, { accel: 0, brakeOrReverse: 0 });
    const holdKts = tHold.aircraft.speedKts;
    const tRoll = window.__ktmControls.stepAircraftSynthetic(4.5, { accel: 0, brakeOrReverse: 0, parkingBrakeToggle: true });
    const downhillRollKts = tRoll.aircraft.speedKts;

    // B) KTM-A320 Taxi Apron -> RWY 02 Turnpad -> Full-Throttle Uphill Takeoff -> Circuit -> Touchdown!
    const r02Pt = sw2xz(120, 0);
    window.__ktmControls.enterAircraft("ktm_a320", r02Pt.x, r02Pt.z, rwyYaw, false);
    let maxGearPenMm = 0;
    const trackPen = (t) => {
      if (!t?.aircraft?.gearDebug) return;
      for (const g of t.aircraft.gearDebug) maxGearPenMm = Math.max(maxGearPenMm, g.penMm || 0);
    };
    const tRun1 = window.__ktmControls.stepAircraftSynthetic(10.0, { accel: 1.0, steer: 0 });
    trackPen(tRun1);
    const tRotate = window.__ktmControls.stepAircraftSynthetic(5.4, { accel: 1.0, pitchUp: true, steer: 0 });
    trackPen(tRotate);
    const airborneAltM = tRotate.aircraft.y;
    const wasAirborne = !tRotate.aircraft.onGround;
    const tLand = window.__ktmControls.stepAircraftSynthetic(11.0, { accel: 0.0, brakeOrReverse: 1.0, pitchDown: true, handbrake: false });
    trackPen(tLand);

    return {
      holdKts,
      downhillRollKts,
      takeoffSpeedKts: tRotate.aircraft.speedKts,
      wasAirborne,
      airborneAltM,
      landedY: tLand.aircraft.y,
      landedOnGround: tLand.aircraft.onGround,
      maxGearPenMm: Number(maxGearPenMm.toFixed(2)),
      gearDebug: tLand.aircraft.gearDebug,
    };
  })())`);
  const test2 = JSON.parse(test2Raw);
  console.error("[TIA_PHYS_QA] TEST 2 Sloped Runway & Flight:", JSON.stringify(test2));

  // Screenshot 2: KTM-A320 planted cleanly on sloped Runway 02 with 3-point Physics Debug contact dots!
  await evalJs(`(() => {
    ${SW_HELPERS}
    const r02 = sw2xz(95, 0);
    window.__ktmControls.setPhysDebug(true);
    window.__ktmControls.enterAircraft("ktm_a320", r02.x, r02.z, rwyYaw, true);
    window.__ktmControls.stepAircraftSynthetic(0.35, { accel: 0.65 });
  })()`);
  await shot("02_tia_a320_sloped_runway_oleo_debug.png");
  await evalJs("window.__ktmControls.setPhysDebug(false); window.__ktmControls.exitAircraft();");

  // =========================================================================
  // TEST 3: Distinct Surface Friction (Runway vs Turf Overrun) & Monsoon Wet Braking
  // =========================================================================
  const test3Raw = await evalJs(`JSON.stringify((() => {
    ${SW_HELPERS}
    // 1. Dry Runway vs Turf Strip rolling drag & speed loss
    window.__ktmControls.setWeather(1);
    const rwyStart = sw2xz(450, 0);
    window.__ktmControls.teleportTo(rwyStart.x, rwyStart.z, rwyYaw);
    window.__ktmControls.stepSynthetic(2.2, { throttle: 1.0 });
    const tRwyCoast = window.__ktmControls.stepSynthetic(1.4, { throttle: 0.0 });
    const rwyKind = tRwyCoast.tiaSurfaceType;
    const rwyDrag = tRwyCoast.tiaRollingDrag;

    const turfStart = sw2xz(450, 52); // 60 m safety strip turf
    window.__ktmControls.teleportTo(turfStart.x, turfStart.z, rwyYaw);
    window.__ktmControls.stepSynthetic(2.2, { throttle: 1.0 });
    const turfPeak = window.__ktmTelemetry().kmh;
    const tTurfCoast = window.__ktmControls.stepSynthetic(1.4, { throttle: 0.0 });
    const turfEnd = tTurfCoast.kmh;

    // 2. Dry vs Monsoon Rain Braking Distance from identical ~68 km/h initial speed
    const measureBrakeDist = (weatherIdx) => {
      window.__ktmControls.setWeather(1); // Launch dry so initial braking speed matches cleanly!
      const p0 = sw2xz(900, 0);
      window.__ktmControls.teleportTo(p0.x, p0.z, rwyYaw);
      for (let a = 0; a < 30 && window.__ktmTelemetry().kmh < 68.0; a++) {
        window.__ktmControls.stepSynthetic(0.25, { throttle: 1.0 });
      }
      window.__ktmControls.setWeather(weatherIdx);
      const b0 = window.__ktmTelemetry().pos;
      let t = window.__ktmTelemetry();
      for (let i = 0; i < 30 && t.kmh > 1.5; i++) {
        t = window.__ktmControls.stepSynthetic(0.20, { throttle: -1.0 });
      }
      return Math.hypot(t.pos.x - b0.x, t.pos.z - b0.z);
    };
    const dryBrakeM = measureBrakeDist(1);
    const wetBrakeM = measureBrakeDist(4); // Monsoon Rainstorm
    window.__ktmControls.setWeather(1);

    return {
      rwyKind,
      rwyDrag,
      turfKind: tTurfCoast.tiaSurfaceType,
      turfDrag: tTurfCoast.tiaRollingDrag,
      turfPeakKmh: turfPeak,
      turfAfterCoastKmh: turfEnd,
      turfKickupCount: tTurfCoast.turfKickupCount,
      dryBrakeM: Number(dryBrakeM.toFixed(2)),
      wetBrakeM: Number(wetBrakeM.toFixed(2)),
      wetLongerPct: Number((((wetBrakeM - dryBrakeM) / Math.max(0.1, dryBrakeM)) * 100).toFixed(1)),
    };
  })())`);
  const test3 = JSON.parse(test3Raw);
  console.error("[TIA_PHYS_QA] TEST 3 Surface Friction & Monsoon Wet:", JSON.stringify(test3));

  // =========================================================================
  // TEST 4 & 5: Hollow Hangar, Chain-Link Breach, Jet Blast & Sleeping Props
  // =========================================================================
  const test45Raw = await evalJs(`JSON.stringify((() => {
    ${SW_HELPERS}
    window.__ktmControls.resetTIAInteractive();
    window.__ktmControls.clearWanted();

    // A) Drive SUV East (+W = rwyYaw - PI/2) straight inside open West doorway of Hangar #1 (s=1580, w=+146 -> +194)!
    const hIn = sw2xz(1580, 146);
    window.__ktmControls.teleportTo(hIn.x, hIn.z, rwyYaw - Math.PI * 0.5);
    const tHangar = window.__ktmControls.stepSynthetic(5.0, { throttle: 0.85 });
    const hPosW = ((tHangar.pos.x - R02X) * EX + (tHangar.pos.z - R02Z) * EZ);

    // B) Ram Inner Chain-Link Fence (w=-181, s=1930 clear apron approach) heading West (rwyYaw + PI/2) at >= 55 km/h -> Breach + 3-Star Wanted!
    const fStart = sw2xz(1930, -148);
    window.__ktmControls.teleportTo(fStart.x, fStart.z, rwyYaw + Math.PI * 0.5);
    const tBreach = window.__ktmControls.stepSynthetic(4.8, { throttle: 1.0 });
    const breachWanted = tBreach.police?.wantedLevel || 0;
    const breachedFences = tBreach.breachedFenceCount;

    // C) Impenetrable Outer Concrete Perimeter Wall (s=1150, w=-184) from w=-212 heading East
    window.__ktmControls.clearWanted();
    const wStart = sw2xz(1150, -212);
    window.__ktmControls.teleportTo(wStart.x, wStart.z, rwyYaw - Math.PI * 0.5);
    const tWall = window.__ktmControls.stepSynthetic(3.6, { throttle: 0.90 });

    // D) Jet Blast Cone Test: park SUV 20 m behind spoolingJet (s=1692, w=-122)!
    const jbStart = sw2xz(1692, -122);
    window.__ktmControls.teleportTo(jbStart.x, jbStart.z, rwyYaw);
    const tBlast = window.__ktmControls.stepSynthetic(1.4, { throttle: 0.0 });

    // E) Sleeping Knockable Props Test: hit red water chicane (s=1412, w=-198) + luggage trolley (s=1728, w=-206)
    const chStart = sw2xz(1402, -198);
    window.__ktmControls.teleportTo(chStart.x, chStart.z, rwyYaw);
    window.__ktmControls.stepSynthetic(2.4, { throttle: 0.90 });
    const trStart = sw2xz(1718, -206);
    window.__ktmControls.teleportTo(trStart.x, trStart.z, rwyYaw, 23.54);
    const tProps = window.__ktmControls.stepSynthetic(2.4, { throttle: 0.85 });

    return {
      hangarEnteredW: Number(hPosW.toFixed(1)),
      hangarHitKind: tHangar.lastCollisionKind,
      breachedFences,
      breachWanted,
      outerWallKind: tWall.lastCollisionKind,
      outerWallHits: tWall.collisionCount,
      jetBlastPushMs2: tBlast.jetBlastPushMs2,
      jetBlastN1: tBlast.jetBlastN1,
      jetBlastSpeedKmh: tBlast.kmh,
      knockedPropCount: tProps.knockedPropCount,
      waterSplashCount: tProps.waterSplashCount,
      activeDynamicBodies: tProps.activeDynamicBodies,
      calls: tProps.calls,
      fps: tProps.fps,
    };
  })())`);
  const test45 = JSON.parse(test45Raw);
  console.error("[TIA_PHYS_QA] TEST 4 & 5 Hangar/Breach/Blast/Props:", JSON.stringify(test45));

  // Screenshot 3: SUV inside Hollow East Airline Hangar looking West toward Hangar Apron & TIA Runway!
  await evalJs(`(() => {
    ${SW_HELPERS}
    window.__ktmControls.clearWanted();
    const hPose = sw2xz(1580, 174);
    window.__ktmControls.teleportTo(hPose.x, hPose.z, rwyYaw + Math.PI * 0.5);
    window.__ktmControls.stepSynthetic(0.3, null);
  })()`);
  await shot("03_tia_hollow_hangar_and_airfield.png");

  console.log(JSON.stringify({
    consoleErrors,
    networkErrors,
    test1,
    test2,
    test3,
    test45,
  }, null, 2));

  ws.close();
} finally {
  chrome.kill("SIGKILL");
}
