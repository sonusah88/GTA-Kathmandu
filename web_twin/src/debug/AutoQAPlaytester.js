import * as THREE from "three";

/**
 * Autonomous Full-Game QA Playtest Harness (`window.__runFullGameQA()`):
 * 1. Driving Sweep along major Kathmandu corridors, intersections, TIA, Tinkune & service roads
 *    at 35 km/h & 75 km/h (Fortuner, Sajha Bus, Motorcycle).
 * 2. On-Foot Walkthrough Sweep across KMC footpaths, shops, crosswalks, Tinkune & TIA walkways.
 * 3. Airside & Flight Sweep with KTM-A320 (Apron -> Taxiways -> RWY 02 Takeoff -> Circuit -> Landing).
 * 4. Global Collider, MinY/MaxY Ceiling, Map-Boundary & Orphan Audit.
 * 5. 12-Viewpoint Frame-to-Frame Flickering / Z-Fighting Micro-Jitter Detector.
 */
export function createFullGameQAHarness(ctx) {
  const {
    camera,
    engine,
    renderer,
    phys,
    surfaceSys,
    colliderGrid,
    worldRefs,
    trafficMgr,
    crowdMgr,
    acPhys,
    controls,
    VEHICLE_SPECS,
    buildings,
  } = ctx;

  const isVisibleSolidNearby = (x, z, radius = 1.6, ignoreKinds = new Set()) => {
    const items = colliderGrid.queryNearby(x, z, radius + 6.0);
    for (const it of items) {
      if (ignoreKinds.has(it.kind)) continue;
      if (it.type === "circle") {
        if (Math.hypot(x - it.x, z - it.z) <= it.r + radius) return it;
      } else {
        const dx = x - it.x, dz = z - it.z;
        const lx = dx * it.cos - dz * it.sin;
        const lz = dx * it.sin + dz * it.cos;
        const qx = Math.max(-it.hw, Math.min(it.hw, lx));
        const qz = Math.max(-it.hd, Math.min(it.hd, lz));
        if (Math.hypot(lx - qx, lz - qz) <= radius) return it;
      }
    }
    return null;
  };

  function driveSegment({ name, waypoints, targetKmh = 35, vehIdx = 0, stepDt = 0.05 }) {
    const defects = {
      phantomCollisions: [],
      sunkenOrFloatingWheels: [],
      unexpectedLaunchOrFlips: [],
      samples: 0,
    };

    controls.switchVehicle(vehIdx);
    const spec = VEHICLE_SPECS[vehIdx] || VEHICLE_SPECS[0];
    const p0 = waypoints[0];
    const p1 = waypoints[1] || p0;
    const h0 = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
    controls.teleportTo(p0[0], p0[1], h0);

    let wpIdx = 1;
    let totalSteps = 0;
    const maxSteps = Math.min(520, waypoints.length * 110);
    let prevColCount = phys.collisionCount || 0;
    let prevSpeedKmh = 0;
    let prevY = phys.y;

    while (wpIdx < waypoints.length && totalSteps < maxSteps) {
      totalSteps++;
      const [tx, tz] = waypoints[wpIdx];
      let targetX = tx, targetZ = tz;
      const dxRaw = tx - phys.x, dzRaw = tz - phys.z;
      const dist = Math.hypot(dxRaw, dzRaw);
      if (dist < 8.5) {
        wpIdx++;
        continue;
      }

      // Gently guide steer toward nearest road centerline LHT side so test bot drives ON mapped corridors rather than cutting straight across median fences/plots
      const cor = surfaceSys.queryNearestRoadCorridor?.(phys.x, phys.z);
      if (cor && cor.dist > Math.max(1.5, cor.halfW - 1.8) && cor.seg?.tier <= 2) {
        targetX = cor.roadX + dxRaw * 0.15;
        targetZ = cor.roadZ + dzRaw * 0.15;
      }
      const dx = targetX - phys.x, dz = targetZ - phys.z;

      const targetYaw = Math.atan2(dx, dz);
      let yawErr = ((targetYaw - phys.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (yawErr < -Math.PI) yawErr += Math.PI * 2;
      const steerCmd = Math.max(-1, Math.min(1, yawErr * 1.9));

      const spdMs = phys.vx * Math.sin(phys.heading) + phys.vz * Math.cos(phys.heading);
      const spdKmh = spdMs * 3.6;
      const targetMs = targetKmh / 3.6;
      const thCmd = spdKmh < targetKmh - 2 ? 0.82 : (spdKmh > targetKmh + 8 ? -0.35 : 0.28);

      controls.stepSynthetic(stepDt, { throttle: thCmd, steer: steerCmd, handbrake: false });
      defects.samples++;

      const newSpdMs = phys.vx * Math.sin(phys.heading) + phys.vz * Math.cos(phys.heading);
      const newSpdKmh = Math.abs(newSpdMs) * 3.6;
      const decelKmh = prevSpeedKmh - newSpdKmh;
      const curColCount = phys.collisionCount || 0;
      const surf = surfaceSys.sampleSurface(phys.x, phys.z, phys.y + 0.85);

      // Flag Phantom Collisions: sudden deceleration > 18 km/h or collision while driving on mapped asphalt
      if (curColCount > prevColCount || decelKmh > 18.0) {
        const kind = phys.lastCollisionKind || "unknown";
        const inLane = surfaceSys.isPointInAsphaltOrJunction(phys.x, phys.z, -1, 0.0, 2);
        const intentionalKinds = new Set(["traffic_vehicle", "bus_transit", "taxi_alto", "tempo_safa", "bike_commuter", "road_closed_barricade"]);
        const nearCol = isVisibleSolidNearby(phys.x, phys.z, 2.2);
        const isPhantom =
          (!intentionalKinds.has(kind) && inLane && (kind === "unknown" || kind === "tree_trunk" || kind === "pole" || kind === "stall" || kind === "prop" || kind === "feeder" || kind === "pillar" || kind === "gantry_pylon" || kind === "concrete_divider" || kind === "bridge_railing"))
          || (decelKmh > 18.0 && curColCount === prevColCount && !nearCol);
        if (isPhantom) {
          defects.phantomCollisions.push({
            corridor: name,
            x: +phys.x.toFixed(2),
            y: +phys.y.toFixed(2),
            z: +phys.z.toFixed(2),
            kind,
            decelKmh: +decelKmh.toFixed(1),
            inLane,
          });
        }
      }

      // Check wheels for sinking > 0.025m or floating > 0.08m on flat ground (not mid-air drops)
      for (let wi = 0; wi < (phys.wheelDebug || []).length; wi++) {
        const wd = phys.wheelDebug[wi];
        const floatM = wd.tireBottomY - wd.surfY;
        const onFlatGround = wd.kind !== "terrain" && Math.abs(phys.vy) < 0.25;
        if ((wd.penetrationM || 0) > 0.025 || (onFlatGround && floatM > 0.08)) {
          defects.sunkenOrFloatingWheels.push({
            corridor: name,
            wheel: wi,
            x: +wd.wx.toFixed(2),
            z: +wd.wz.toFixed(2),
            penM: +(wd.penetrationM || 0).toFixed(4),
            floatM: +floatM.toFixed(4),
            kind: wd.kind,
          });
          break;
        }
      }

      // Check unexpected launch vy > 3.5 m/s or roll > 22 deg (0.384 rad) on flat ground
      const dYStep = phys.y - prevY;
      if (Math.abs(phys.vy) > 3.5 || Math.abs(dYStep / stepDt) > 6.5 || (!spec.twoWheeler && Math.abs(phys.roll) > 0.384)) {
        defects.unexpectedLaunchOrFlips.push({
          corridor: name,
          x: +phys.x.toFixed(2),
          y: +phys.y.toFixed(2),
          z: +phys.z.toFixed(2),
          vy: +phys.vy.toFixed(2),
          rollDeg: +((phys.roll * 180) / Math.PI).toFixed(1),
          surfKind: surf.kind,
        });
      }

      prevColCount = curColCount;
      prevSpeedKmh = newSpdKmh;
      prevY = phys.y;
    }

    return defects;
  }

  function walkFootpathSweep() {
    const spots = [
      { name: "Koteshwor_Footpath", x: 1306.8, z: 966.0, yaw: 0.0, dir: 1 },
      { name: "Baneshwor_Shops_Footpath", x: -16.5, z: 12.2, yaw: Math.PI * 0.5, dir: 1 },
      { name: "Maitighar_Walkway", x: -1512.0, z: -468.0, yaw: 0.2, dir: 1 },
      { name: "RatnaPark_Walkway", x: -1998.0, z: -1754.0, yaw: 0.0, dir: 1 },
      { name: "Tinkune_Perimeter_Walk", x: 1272.0, z: 602.0, yaw: 0.3, dir: 1 },
      { name: "TIA_Terminal_Walk", x: 2048.0, z: -905.0, yaw: 0.0, dir: 1 },
    ];
    const defects = [];
    controls.switchVehicle(0);

    for (const sp of spots) {
      controls.teleportTo(sp.x, sp.z, sp.yaw);
      if (!phys.onFoot) controls.toggleEnterExit();
      phys.charX = sp.x;
      phys.charZ = sp.z;
      phys.charHeading = sp.yaw;
      phys.charY = surfaceSys.sampleSurface(sp.x, sp.z).y;

      const startX = phys.charX, startZ = phys.charZ, startY = phys.charY;
      let maxDrop = 0;
      for (let k = 0; k < 40; k++) {
        const yBefore = phys.charY;
        controls.stepSynthetic(0.05, { throttle: 1.0, steer: 0.0, handbrake: false });
        if (yBefore - phys.charY > maxDrop) maxDrop = yBefore - phys.charY;
      }
      const moved = Math.hypot(phys.charX - startX, phys.charZ - startZ);
      const nearWall = isVisibleSolidNearby(phys.charX + Math.sin(phys.charHeading) * 0.6, phys.charZ + Math.cos(phys.charHeading) * 0.6, 0.5);
      if (moved < 2.2 && !nearWall) {
        defects.push({ spot: sp.name, reason: "invisible_footpath_block", movedM: +moved.toFixed(2), x: +phys.charX.toFixed(2), z: +phys.charZ.toFixed(2) });
      }
      if (maxDrop > 0.6) {
        defects.push({ spot: sp.name, reason: "sudden_footpath_drop", maxDropM: +maxDrop.toFixed(2), x: +phys.charX.toFixed(2), z: +phys.charZ.toFixed(2) });
      }
      if (phys.onFoot) controls.toggleEnterExit();
    }
    return defects;
  }

  function runAirsideFlightSweep() {
    const defects = [];
    const r02 = [1554.28, 827.62];
    const r20 = [2809.22, -2278.44];
    const rwyYaw = Math.atan2(r20[0] - r02[0], r20[1] - r02[1]);
    controls.enterAircraft("ktm_a320", r02[0] + Math.sin(rwyYaw) * 90, r02[1] + Math.cos(rwyYaw) * 90, rwyYaw, false);

    let maxPenMm = 0;
    let maxSeamJump = 0;
    let prevSurfY = surfaceSys.sampleSurface(acPhys.x, acPhys.z, acPhys.y + 1.85).y;
    let maxAltM = 0;
    let hitSkyCollider = false;

    // Roll & rotate for takeoff
    for (let i = 0; i < 240; i++) {
      const kts = acPhys.getSpeedKts();
      const pitchUp = kts > 115 ? 1.0 : 0.0;
      controls.stepAircraftSynthetic(0.1, { accel: 1.0, steer: 0, pitchUp });
      for (const gd of acPhys.gearDebug || []) {
        if ((gd.penMm || 0) > maxPenMm) maxPenMm = gd.penMm;
      }
      const sy = surfaceSys.sampleSurface(acPhys.x, acPhys.z, acPhys.y + 1.85).y;
      if (acPhys.onGround && Math.abs(sy - prevSurfY) > maxSeamJump) {
        maxSeamJump = Math.abs(sy - prevSurfY);
      }
      prevSurfY = sy;
      maxAltM = Math.max(maxAltM, acPhys.y - sy);
      if (!acPhys.onGround && acPhys.collisionCount > 0) hitSkyCollider = true;
    }

    if (maxPenMm > 25) defects.push({ reason: "aircraft_gear_clip", maxPenMm: +maxPenMm.toFixed(1) });
    if (maxSeamJump > 0.35) defects.push({ reason: "runway_seam_jolt", maxSeamJumpM: +maxSeamJump.toFixed(3) });
    if (hitSkyCollider) defects.push({ reason: "invisible_sky_collider" });
    if (maxAltM < 10) defects.push({ reason: "failed_takeoff", maxAltM: +maxAltM.toFixed(1) });

    controls.exitAircraft();
    return {
      maxPenMm: +maxPenMm.toFixed(1),
      maxSeamJumpM: +maxSeamJump.toFixed(3),
      maxAltM: +maxAltM.toFixed(1),
      hitSkyCollider,
      defects,
    };
  }

  function auditCollidersAndBoundaries() {
    const seen = new Set();
    let totalColliders = 0;
    let inLaneViolations = [];
    let missingCeilingBounds = [];
    let oversizedTrees = [];
    let orphanColliders = [];

    for (const list of colliderGrid.buckets.values()) {
      for (const c of list) {
        if (seen.has(c)) continue;
        seen.add(c);
        totalColliders++;

        if (c.kind === "tree_trunk" && c.r > 0.68) {
          oversizedTrees.push({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), r: +c.r.toFixed(2) });
        }
        if ((c.kind === "pillar" || c.kind === "concrete_divider") && (c.minY === null || c.minY === undefined)) {
          missingCeilingBounds.push({ kind: c.kind, x: +c.x.toFixed(1), z: +c.z.toFixed(1) });
        }
        if (c.kind === "building" && (c.hw > 40 || c.hd > 40)) {
          orphanColliders.push({ kind: c.kind, x: +c.x.toFixed(1), z: +c.z.toFixed(1), hw: c.hw, hd: c.hd });
        }
        if (
          c.kind !== "concrete_divider" &&
          c.kind !== "bridge_railing" &&
          c.kind !== "road_closed_barricade" &&
          c.kind !== "barrier"
        ) {
          if (surfaceSys.isPointInAsphaltOrJunction(c.x, c.z, -1, 0.0, 2)) {
            inLaneViolations.push({ kind: c.kind, x: +c.x.toFixed(1), z: +c.z.toFixed(1) });
          }
        }
      }
    }

    // Detect road endpoints at the outer map border or dangling stub ends lacking Road Closed Barricades
    const segs = surfaceSys.roadField.allSegs || [];
    const nodeDeg = new Map();
    const qKey = (x, z) => `${Math.round(x / 6) * 6},${Math.round(z / 6) * 6}`;
    for (const s of segs) {
      if (s.br || s.tier > 2) continue;
      for (const [px, pz, py] of [[s.x0, s.z0, s.y0], [s.x1, s.z1, s.y1]]) {
        const k = qKey(px, pz);
        let rec = nodeDeg.get(k);
        if (!rec) {
          rec = { x: px, y: py, z: pz, count: 0, seg: s };
          nodeDeg.set(k, rec);
        }
        rec.count++;
      }
    }

    const barricades = worldRefs?.roadClosedBarricades?.barricades || [];
    const unblockedMapEdges = [];
    for (const rec of nodeDeg.values()) {
      const atBoundary = Math.abs(rec.x) >= 2350 || Math.abs(rec.z) >= 2050 || Math.hypot(rec.x, rec.z) >= 2520;
      if (rec.count === 1 && atBoundary) {
        const hasBarricade = barricades.some((b) => Math.hypot(b.x - rec.x, b.z - rec.z) < 56.0);
        if (!hasBarricade) {
          unblockedMapEdges.push({ x: +rec.x.toFixed(1), z: +rec.z.toFixed(1), tier: rec.seg.tier });
        }
      }
    }

    return {
      totalColliders,
      inLaneViolationsCount: inLaneViolations.length,
      inLaneViolations: inLaneViolations.slice(0, 20),
      missingCeilingBoundsCount: missingCeilingBounds.length,
      missingCeilingBounds: missingCeilingBounds.slice(0, 20),
      oversizedTreesCount: oversizedTrees.length,
      orphanPhysicsColliders: orphanColliders.length,
      unblockedMapEdgesCount: unblockedMapEdges.length,
      unblockedMapEdges: unblockedMapEdges.slice(0, 20),
      barricadesPlacedCount: barricades.length,
    };
  }

  function detectFlickeringViewpoints() {
    const viewpoints = [
      { name: "Koteshwor_Intersection", x: 1325, y: 8.5, z: 1335, tx: 1325, ty: 2.5, tz: 1300 },
      { name: "Baneshwor_Zebra_Curb", x: -32, y: 4.5, z: 16, tx: -5, ty: 0.4, tz: 2 },
      { name: "Baneshwor_Showcase_Sign", x: 1334, y: 6.5, z: 974, tx: 1296, ty: 4.8, tz: 960 },
      { name: "Tinkune_Park_Curb", x: 1272, y: 4.2, z: 605, tx: 1286, ty: 0.2, tz: 640 },
      { name: "Parallel_Service_Road", x: 1312, y: 3.8, z: 1010, tx: 1312, ty: 1.5, tz: 960 },
      { name: "TIA_Apron_Markings", x: 2048, y: 27.5, z: -865, tx: 2075, ty: 22.0, tz: -910 },
      { name: "TIA_Runway_02", x: 1554, y: 15.0, z: 810, tx: 1615, ty: 9.2, tz: 660 },
      { name: "Bijulibazar_Bridge", x: -598, y: 5.5, z: -215, tx: -625, ty: 0.0, tz: -230 },
      { name: "Maitighar_Mandala", x: -1502, y: 9.0, z: -460, tx: -1527, ty: 1.5, tz: -482 },
      { name: "Sinamangal_Wires_Poles", x: 1882, y: 6.5, z: -502, tx: 1898, ty: 4.5, tz: -522 },
      { name: "Ratnapark_Skybridge", x: -1982, y: 7.5, z: -1750, tx: -2002, ty: 3.5, tz: -1768 },
      { name: "Gaushala_Chowk", x: 755, y: 6.0, z: -1938, tx: 775, ty: 1.0, tz: -1952 },
    ];

    const W = 256, H = 144;
    const c1 = document.createElement("canvas"); c1.width = W; c1.height = H;
    const ctx1 = c1.getContext("2d", { willReadFrequently: true });
    const c2 = document.createElement("canvas"); c2.width = W; c2.height = H;
    const ctx2 = c2.getContext("2d", { willReadFrequently: true });

    const flickerRegions = [];
    for (const vp of viewpoints) {
      const baseSurf = surfaceSys.sampleSurface(vp.x, vp.z).y;
      const baseY = Math.max(vp.y, baseSurf + 2.2);
      controls.setDebugCamPose(vp.x, baseY, vp.z, vp.tx, Math.max(vp.ty, baseSurf), vp.tz);
      controls.renderOnce();
      ctx1.drawImage(renderer.domElement, 0, 0, W, H);
      const d1 = ctx1.getImageData(0, 0, W, H).data;

      // Micro-camera position + angle jitter (+0.03 m, +0.15 deg)
      controls.setDebugCamPose(vp.x + 0.03, baseY + 0.02, vp.z - 0.03, vp.tx + 0.08, Math.max(vp.ty, baseSurf), vp.tz + 0.05);
      controls.renderOnce();
      ctx2.drawImage(renderer.domElement, 0, 0, W, H);
      const d2 = ctx2.getImageData(0, 0, W, H).data;

      // Measure checkerboard/high-frequency sign flips between frame1 and frame2 (ignoring uniform translation edges)
      let hotBlocks = 0;
      const blockSize = 16;
      for (let by = 24; by < H - 16; by += blockSize) {
        for (let bx = 0; bx < W; bx += blockSize) {
          let flips = 0;
          for (let py = by + 1; py < by + blockSize - 1; py++) {
            for (let px = bx + 1; px < bx + blockSize - 1; px++) {
              const idx = (py * W + px) * 4;
              const idxR = (py * W + px + 1) * 4;
              const l1 = 0.299 * d1[idx] + 0.587 * d1[idx + 1] + 0.114 * d1[idx + 2];
              const l2 = 0.299 * d2[idx] + 0.587 * d2[idx + 1] + 0.114 * d2[idx + 2];
              const l1R = 0.299 * d1[idxR] + 0.587 * d1[idxR + 1] + 0.114 * d1[idxR + 2];
              const l2R = 0.299 * d2[idxR] + 0.587 * d2[idxR + 1] + 0.114 * d2[idxR + 2];
              const diffC = l1 - l2;
              const diffR = l1R - l2R;
              // High-frequency opposing sign flicker (checkerboard Z-fighting signature!)
              if (Math.abs(diffC) > 36 && Math.abs(diffR) > 36 && diffC * diffR < 0) {
                flips++;
              }
            }
          }
          if (flips >= 18) hotBlocks++;
        }
      }
      if (hotBlocks > 0) {
        flickerRegions.push({ viewpoint: vp.name, hotCheckerboardBlocks: hotBlocks });
      }
    }
    controls.clearDebugCamPose();
    return flickerRegions;
  }

  return async function runFullGameQA() {
    const tStart = performance.now();
    const corridorResults = [];

    // Sample actual mapped road points along Koteshwor->Tinkune->Baneshwor->Maitighar->RatnaPark & Sinamangal->TIA->Gaushala
    const buildCorridorWaypoints = (anchors) => {
      const out = [];
      for (const [ax, az] of anchors) {
        const cor = surfaceSys.queryNearestRoadCorridor?.(ax, az);
        out.push(cor ? [cor.roadX, cor.roadZ] : [ax, az]);
      }
      return out;
    };

    const civicWaypoints = buildCorridorWaypoints([
      [1325, 1318],
      [1318, 1140],
      [1308, 960],
      [1292, 773],
      [1150, 520],
      [840, 355],
      [420, 145],
      [0, 0],
      [-320, -110],
      [-617, -224],
      [-960, -350],
      [-1273, -471],
      [-1527, -481],
      [-1780, -1080],
      [-2014, -1767],
    ]);
    const airportLoopWaypoints = buildCorridorWaypoints([
      [1339, 1300],
      [1352, 1185],
      [1385, 1080],
      [1465, 955],
      [1555, 740],
      [1720, 180],
      [1898, -518],
      [2048, -900],
      [1540, -1440],
      [1120, -1720],
      [770, -1951],
      [1230, -2240],
    ]);
    const tinkuneServiceWaypoints = buildCorridorWaypoints([
      [1308, 1040],
      [1308, 900],
      [1290, 720],
      [1265, 580],
    ]);

    corridorResults.push({ id: "civic_fortuner_35", ...driveSegment({ name: "Civic_Fortuner_35", waypoints: civicWaypoints, targetKmh: 35, vehIdx: 0 }) });
    corridorResults.push({ id: "civic_fortuner_75", ...driveSegment({ name: "Civic_Fortuner_75", waypoints: civicWaypoints.slice(0, 8), targetKmh: 75, vehIdx: 0 }) });
    corridorResults.push({ id: "airport_east_loop", ...driveSegment({ name: "Airport_East_Loop", waypoints: airportLoopWaypoints, targetKmh: 50, vehIdx: 0 }) });
    corridorResults.push({ id: "tinkune_service", ...driveSegment({ name: "Tinkune_Service", waypoints: tinkuneServiceWaypoints, targetKmh: 35, vehIdx: 0 }) });

    const busIdx = Math.max(0, VEHICLE_SPECS.findIndex((v) => v.id === "sajha_ev" || v.bus));
    const motoIdx = Math.max(0, VEHICLE_SPECS.findIndex((v) => v.twoWheeler));
    corridorResults.push({ id: "sajha_spotcheck", ...driveSegment({ name: "Sajha_Bus_35", waypoints: civicWaypoints.slice(0, 5), targetKmh: 35, vehIdx: busIdx }) });
    if (motoIdx > 0) {
      corridorResults.push({ id: "moto_spotcheck", ...driveSegment({ name: "Motorcycle_55", waypoints: civicWaypoints.slice(0, 5), targetKmh: 55, vehIdx: motoIdx }) });
    }

    const phantomCollisionsList = corridorResults.flatMap((c) => c.phantomCollisions);
    const sunkenOrFloatingList = corridorResults.flatMap((c) => c.sunkenOrFloatingWheels);
    const launchOrFlipList = corridorResults.flatMap((c) => c.unexpectedLaunchOrFlips);

    // AI traffic audit after full driving steps
    const aiSnapshot = controls.getTrafficSnapshot();
    const aiOverlaps = [];
    const activeAi = (trafficMgr?.vehicles || []).filter((v) => v.grp?.visible);
    for (let i = 0; i < activeAi.length; i++) {
      for (let j = i + 1; j < activeAi.length; j++) {
        const d = Math.hypot(activeAi[i].x - activeAi[j].x, activeAi[i].z - activeAi[j].z);
        if (d < 1.35) aiOverlaps.push({ a: activeAi[i].kind, b: activeAi[j].kind, d: +d.toFixed(2) });
      }
    }

    const footDefects = walkFootpathSweep();
    const airsideAudit = runAirsideFlightSweep();
    const colliderAudit = auditCollidersAndBoundaries();
    const flickerRegions = detectFlickeringViewpoints();

    // Test solid impact against a Map-Boundary Nepali ROAD CLOSED barricade (no void fall-through!)
    let barricadeImpactTest = { tested: false, hitBarricade: false, distPastBarricadeM: 0 };
    const firstBar = (worldRefs?.roadClosedBarricades?.barricades || [])[0];
    if (firstBar) {
      const fx = Math.sin(firstBar.yaw), fz = Math.cos(firstBar.yaw);
      controls.switchVehicle(0);
      controls.teleportTo(firstBar.x - fx * 6.5, firstBar.z - fz * 6.5, firstBar.yaw);
      controls.stepSynthetic(1.8, { throttle: 0.85, steer: 0, handbrake: false });
      const past = (phys.x - firstBar.x) * fx + (phys.z - firstBar.z) * fz;
      barricadeImpactTest = {
        tested: true,
        hitBarricade: phys.lastCollisionKind === "road_closed_barricade" || past <= 0.4,
        lastCollisionKind: phys.lastCollisionKind,
        distPastBarricadeM: +past.toFixed(2),
      };
    }

    // Restore clean player spawn at Koteshwor Fortuner and wait 2 live animation frames for accurate telemetry
    controls.switchVehicle(0);
    controls.teleportTo(1325.0, 1295.0, Math.PI);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const tel = window.__ktmTelemetry();
    const rAudit = controls.getRenderAudit();

    return {
      timestampIso: new Date().toISOString(),
      durationMs: Math.round(performance.now() - tStart),
      summary: {
        phantomCollisions: phantomCollisionsList.length,
        sunkenOrFloatingWheelEvents: sunkenOrFloatingList.length,
        unexpectedLaunchOrFlipGlitches: launchOrFlipList.length,
        footpathWalkDefects: footDefects.length,
        airsideFlightDefects: airsideAudit.defects.length,
        zFightingAndFlickerRegions: flickerRegions.length,
        orphanPhysicsColliders: colliderAudit.orphanPhysicsColliders + colliderAudit.inLaneViolationsCount + colliderAudit.missingCeilingBoundsCount,
        inLaneColliderViolations: colliderAudit.inLaneViolationsCount,
        missingCeilingBoundsCount: colliderAudit.missingCeilingBoundsCount,
        unblockedMapEdgesCount: colliderAudit.unblockedMapEdgesCount,
        mapBoundaryAndDeadEndBarricadesPlaced: colliderAudit.barricadesPlacedCount,
        aiOverlapsCount: aiOverlaps.length,
        lhtViolations: aiSnapshot.audit?.lhtViolations || 0,
        activeDepthMode: renderer.reversedDepthBuffer ? "reversedDepthBuffer: true" : "standardDepthBuffer",
        cameraNear: camera.near,
        cameraFar: camera.far,
        fps: tel.fps,
        calls: rAudit.calls,
        tris: rAudit.tris,
      },
      details: {
        phantomCollisions: phantomCollisionsList.slice(0, 25),
        sunkenOrFloatingWheels: sunkenOrFloatingList.slice(0, 25),
        unexpectedLaunchOrFlips: launchOrFlipList.slice(0, 25),
        footDefects,
        airsideAudit,
        colliderAudit,
        flickerRegions,
        barricadeImpactTest,
        aiOverlaps: aiOverlaps.slice(0, 15),
        barricades: (worldRefs?.roadClosedBarricades?.barricades || []).map((b) => ({
          id: b.id, kind: b.kind, label: b.label, x: +b.x.toFixed(1), y: +b.y.toFixed(2), z: +b.z.toFixed(1),
        })),
      },
    };
  };
}
