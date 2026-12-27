/**
 * Master Conflict-Free Kathmandu Traffic Signal & KMC Pelican Crossing Controller.
 *
 * 4-Stage Deterministic Intersection Cycle (74 s total):
 *   0..22 s  : Axis 1 GREEN (22s), Axis 2 RED, All Pedestrians RED
 *  22..25 s  : Axis 1 AMBER (3s),  Axis 2 RED, All Pedestrians RED
 *  25..27 s  : ALL-RED Clearance (2s)
 *  27..49 s  : Axis 1 RED, Axis 2 GREEN (22s), All Pedestrians RED
 *  49..52 s  : Axis 1 RED, Axis 2 AMBER (3s),  All Pedestrians RED
 *  52..54 s  : ALL-RED Clearance (2s)
 *  54..68 s  : Dedicated All-Pedestrian WALK Phase (14s solid GREEN WALK, ALL Vehicles RED)
 *  68..72 s  : Pedestrian FLASHING_CLEAR (4s flashing DON'T WALK + Entry Lock, Vehicles RED)
 *  72..74 s  : Final ALL-RED Clearance Buffer (2s)
 *
 * Mid-Block KMC Push-Button Pelican Crossings:
 *   Default Vehicles GREEN / Ped RED -> Button Press (Player [E] or NPC arrival) ->
 *   WAIT (0.6s) -> AMBER (2.5s) -> ALL_RED (1.5s) -> Ped WALK (12s) ->
 *   Ped FLASHING_CLEAR (4s) -> ALL_RED (1.5s) -> Back to Vehicles GREEN.
 */
export class TrafficSignalController {
  constructor(surfaceSys) {
    this.surfaceSys = surfaceSys;
    this.totalTime = 0;
    this.intersections = [];
    this.pelicans = [];
    this.crosswalks = []; // Unified list of all signalized crosswalks (intersection + pelican)

    this._initIntersections();
    this._initPelicans();
    this.step(0.0);
  }

  _initIntersections() {
    const coreHubs = [
      { id: "sig_koteshwor", name: "Koteshwor Chowk", x: 1325.0, z: 1318.0, axX: 0, axZ: -1 },
      { id: "sig_tinkune", name: "Tinkune Chowk", x: 1288.0, z: 773.0, axX: 0, axZ: -1 },
      { id: "sig_baneshwor", name: "New Baneshwor Chowk", x: 0.0, z: 0.0, axX: 0.94, axZ: -0.34 },
      { id: "sig_bijulibazar", name: "Bijulibazar Bridge", x: -617.5, z: -224.4, axX: 0.94, axZ: -0.34 },
      { id: "sig_babarmahal", name: "Babar Mahal", x: -1273.0, z: -471.6, axX: 0.94, axZ: -0.34 },
      { id: "sig_maitighar", name: "Maitighar Mandala", x: -1527.3, z: -481.7, axX: 0.94, axZ: -0.34 },
      { id: "sig_sinamangal", name: "Sinamangal Chowk", x: 1898.0, z: -518.6, axX: 0.15, axZ: -0.99 },
      { id: "sig_gaushala", name: "Gaushala Chowk", x: 770.0, z: -1951.1, axX: 0.20, axZ: -0.98 },
      { id: "sig_ratnapark", name: "Ratna Park", x: -2014.8, z: -1767.2, axX: 0, axZ: -1 },
    ];

    const addHub = (h, idx) => {
      const len = Math.hypot(h.axX, h.axZ) || 1;
      const axX = h.axX / len, axZ = h.axZ / len;
      const rx = -axZ, rz = axX; // Perpendicular Axis 2
      const surf = this.surfaceSys.sampleSurface(h.x, h.z);
      const inter = {
        idx,
        id: h.id,
        name: h.name,
        x: h.x,
        y: surf.y,
        z: h.z,
        axX, axZ,
        rx, rz,
        cycleLen: 74.0,
        phaseOffset: (idx * 11.3) % 74.0,
        timeOverride: null,
        axis1State: "GREEN",
        axis2State: "RED",
        pedState: "RED", // "RED" | "WALK" | "FLASHING_CLEAR"
        axis1Countdown: 22,
        axis2Countdown: 27,
        pedCountdown: 54,
        justSwitched: false,
        flashOn: true,
        approaches: [],
      };

      // Build 4 orthogonal signalized approaches & crosswalks for each intersection
      const armSpecs = [
        { armName: "A1_Fwd", dirX: axX, dirZ: axZ, axis: 1 },
        { armName: "A1_Rev", dirX: -axX, dirZ: -axZ, axis: 1 },
        { armName: "A2_Fwd", dirX: rx, dirZ: rz, axis: 2 },
        { armName: "A2_Rev", dirX: -rx, dirZ: -rz, axis: 2 },
      ];
      for (const arm of armSpecs) {
        // Inbound approach vector (cars travel TOWARD intersection along -arm.dir -> travelDir = (-arm.dirX, -arm.dirZ))
        const tx = -arm.dirX, tz = -arm.dirZ;
        const lx = tz, lz = -tx; // LHT Left normal relative to travelDir
        const distCross = 15.5;
        const distStop = 18.2; // 2.7 m before crosswalk centerline
        const cx = h.x + arm.dirX * distCross;
        const cz = h.z + arm.dirZ * distCross;
        const sx = h.x + arm.dirX * distStop;
        const sz = h.z + arm.dirZ * distStop;
        const cwIdx = this.crosswalks.length;

        // Crosswalk spans perpendicular across road at (cx, cz)
        const spanHalf = 7.4;
        this.crosswalks.push({
          id: `${h.id}_cw_${arm.armName}`,
          cwIdx,
          kind: "intersection",
          parentIdx: idx,
          ax: cx - lx * spanHalf,
          az: cz - lz * spanHalf,
          bx: cx + lx * spanHalf,
          bz: cz + lz * spanHalf,
          mx: cx,
          mz: cz,
          len: spanHalf * 2,
          dirX: lx,
          dirZ: lz,
        });

        inter.approaches.push({
          armName: arm.armName,
          axis: arm.axis,
          travelDirX: tx,
          travelDirZ: tz,
          leftX: lx,
          leftZ: lz,
          stopX: sx + lx * 3.4, // Stop bar centered on LHT carriageway
          stopZ: sz + lz * 3.4,
          cwX: cx,
          cwZ: cz,
          cwIdx,
          // Curb post sits on outer left raised footpath (+7.8 m left of center)
          postX: cx + lx * 8.4,
          postZ: cz + lz * 8.4,
        });
      }
      this.intersections.push(inter);
    };

    coreHubs.forEach((h, i) => addHub(h, i));

    // Also add selected major arterial junctions from road graph >= 165 m from existing hubs
    const nodes = this.surfaceSys.roadField?.graphNodes || [];
    for (const nd of nodes) {
      if (this.intersections.length >= 18) break;
      if ((nd.degree || 0) < 3) continue;
      if (Math.hypot(nd.x, nd.z) > 2200) continue;
      if (Math.hypot(nd.x - 1245, nd.z - 586) < 88) continue;
      if (this.intersections.some((e) => Math.hypot(e.x - nd.x, e.z - nd.z) < 165)) continue;
      addHub({
        id: `sig_auto_${this.intersections.length}`,
        name: `Arterial Junction #${this.intersections.length + 1}`,
        x: nd.x,
        z: nd.z,
        axX: 0,
        axZ: -1,
      }, this.intersections.length);
    }
  }

  _initPelicans() {
    const targetAnchors = [
      { name: "Babar Mahal KMC Pelican", x: -1020, z: -375 },
      { name: "New Baneshwor West Pelican", x: -195, z: -65 },
      { name: "New Baneshwor East Pelican", x: 195, z: 45 },
      { name: "Koteshwor-Tinkune Pelican", x: 1325, z: 1020 },
      { name: "Old Baneshwor KMC Pelican", x: 523, z: -1374 },
      { name: "Ratna Park Bagbazar Pelican", x: -1965, z: -1620 },
    ];

    const roads = this.surfaceSys.roadField?.roads || [];
    for (let i = 0; i < targetAnchors.length; i++) {
      const a = targetAnchors[i];
      let bestPt = null, bestDir = { x: 1, z: 0 }, bestHw = 4.5, bestD = 1e9;
      for (const r of roads) {
        if (r.br || r.tier > 2 || r.pts.length < 3) continue;
        for (let k = 1; k < r.pts.length - 1; k++) {
          const p = r.pts[k];
          if (this.surfaceSys.nearJunction(p.x, p.z, 28.0)) continue;
          const d = Math.hypot(p.x - a.x, p.z - a.z);
          if (d < bestD) {
            bestD = d;
            const p0 = r.pts[k - 1], p1 = r.pts[k + 1];
            const dx = p1.x - p0.x, dz = p1.z - p0.z;
            const l = Math.hypot(dx, dz) || 1;
            bestPt = p;
            bestDir = { x: dx / l, z: dz / l };
            bestHw = Math.max(3.6, (r.width || 8) * 0.5);
          }
        }
      }
      if (!bestPt || bestD > 260) continue;

      const tx = bestDir.x, tz = bestDir.z;
      const lx = tz, lz = -tx; // Left normal
      const surf = this.surfaceSys.sampleSurface(bestPt.x, bestPt.z);
      const cwIdx = this.crosswalks.length;
      const spanHalf = bestHw + 1.4;

      this.crosswalks.push({
        id: `pelican_cw_${i}`,
        cwIdx,
        kind: "pelican",
        parentIdx: this.pelicans.length,
        ax: bestPt.x - lx * spanHalf,
        az: bestPt.z - lz * spanHalf,
        bx: bestPt.x + lx * spanHalf,
        bz: bestPt.z + lz * spanHalf,
        mx: bestPt.x,
        mz: bestPt.z,
        len: spanHalf * 2,
        dirX: lx,
        dirZ: lz,
      });

      this.pelicans.push({
        idx: this.pelicans.length,
        id: `pelican_${i}`,
        name: a.name,
        x: bestPt.x,
        y: surf.y,
        z: bestPt.z,
        tx, tz,
        lx, lz,
        spanHalf,
        cwIdx,
        // Two push-button posts on opposing footpaths
        posts: [
          { x: bestPt.x + lx * (spanHalf + 0.35), z: bestPt.z + lz * (spanHalf + 0.35), dirX: -lx, dirZ: -lz },
          { x: bestPt.x - lx * (spanHalf + 0.35), z: bestPt.z - lz * (spanHalf + 0.35), dirX: lx, dirZ: lz },
        ],
        // Two approach stop lines (LHT & opposite direction) 2.8 m before crosswalk
        stopBars: [
          { x: bestPt.x - tx * 2.8 + lx * (bestHw * 0.45), z: bestPt.z - tz * 2.8 + lz * (bestHw * 0.45), dirX: tx, dirZ: tz },
          { x: bestPt.x + tx * 2.8 - lx * (bestHw * 0.45), z: bestPt.z + tz * 2.8 - lz * (bestHw * 0.45), dirX: -tx, dirZ: -tz },
        ],
        state: "IDLE", // IDLE | WAIT_PENDING | VEH_AMBER | ALL_RED_1 | PED_WALK | PED_FLASH | ALL_RED_2
        vehState: "GREEN",
        pedState: "RED",
        waitLit: false,
        timer: 0,
        cooldown: 0,
        countdown: 12,
        justBeamedWalk: false,
      });
    }
  }

  /**
   * Activates a KMC Pelican Crossing push button (called by player [E] or first waiting NPC).
   */
  pressPelicanButton(pelicanIdx) {
    const pel = this.pelicans[pelicanIdx];
    if (!pel || pel.state !== "IDLE" || pel.cooldown > 0) return false;
    pel.state = "WAIT_PENDING";
    pel.waitLit = true;
    pel.timer = 0.6;
    return true;
  }

  /**
   * Allows QA/debug inspection of a specific signal phase immediately (e.g. t = 55s -> PED_WALK).
   */
  forceIntersectionPhaseTime(interIdx, phaseTimeSec) {
    const inter = this.intersections[interIdx];
    if (!inter) return null;
    inter.timeOverride = ((phaseTimeSec % inter.cycleLen) + inter.cycleLen) % inter.cycleLen;
    this.step(0);
    return inter;
  }

  clearIntersectionPhaseOverrides() {
    for (const inter of this.intersections) inter.timeOverride = null;
  }

  getNearestInteractivePelican(x, z, maxDist = 4.2) {
    let best = null, bd = maxDist;
    for (const pel of this.pelicans) {
      for (const post of pel.posts) {
        const d = Math.hypot(post.x - x, post.z - z);
        if (d < bd) {
          bd = d;
          best = { pel, post, dist: d };
        }
      }
    }
    return best;
  }

  getCrosswalkSignal(cwIdx) {
    const cw = this.crosswalks[cwIdx];
    if (!cw) return { pedState: "RED", pedCountdown: 0, canEnter: false, mustClear: false };
    if (cw.kind === "pelican") {
      const pel = this.pelicans[cw.parentIdx];
      return {
        pedState: pel.pedState,
        pedCountdown: pel.countdown,
        canEnter: pel.pedState === "WALK" && pel.countdown > 4,
        mustClear: pel.pedState === "FLASHING_CLEAR" || (pel.pedState === "WALK" && pel.countdown <= 4),
        isPelican: true,
        pelicanIdx: pel.idx,
      };
    }
    const inter = this.intersections[cw.parentIdx];
    return {
      pedState: inter.pedState,
      pedCountdown: inter.pedCountdown,
      canEnter: inter.pedState === "WALK" && inter.pedCountdown > 4,
      mustClear: inter.pedState === "FLASHING_CLEAR" || (inter.pedState === "WALK" && inter.pedCountdown <= 4),
      isPelican: false,
      interIdx: inter.idx,
    };
  }

  /**
   * Returns signal state & exact white stop-bar distance ahead of an approaching vehicle.
   */
  queryVehicleSignalAhead(x, z, dirX, dirZ, maxRange = 45.0) {
    // 1. Check Intersection signal approaches
    for (const inter of this.intersections) {
      const dx = inter.x - x, dz = inter.z - z;
      if (dx * dx + dz * dz > (maxRange + 24) * (maxRange + 24)) continue;
      for (const app of inter.approaches) {
        if (app.travelDirX * dirX + app.travelDirZ * dirZ < 0.65) continue;
        const toBarX = app.stopX - x, toBarZ = app.stopZ - z;
        const fwdDist = toBarX * dirX + toBarZ * dirZ;
        if (fwdDist < -1.0 || fwdDist > maxRange) continue;
        const latDist = Math.abs(toBarX * dirZ - toBarZ * dirX);
        if (latDist > 7.5) continue;
        const sigState = app.axis === 1 ? inter.axis1State : inter.axis2State;
        return {
          kind: "intersection",
          sigState,
          stopDist: fwdDist,
          cwIdx: app.cwIdx,
          interIdx: inter.idx,
          pedState: inter.pedState,
        };
      }
    }

    // 2. Check Mid-Block KMC Pelican Crossings
    for (const pel of this.pelicans) {
      const dx = pel.x - x, dz = pel.z - z;
      if (dx * dx + dz * dz > (maxRange + 12) * (maxRange + 12)) continue;
      for (const bar of pel.stopBars) {
        if (bar.dirX * dirX + bar.dirZ * dirZ < 0.68) continue;
        const toBarX = bar.x - x, toBarZ = bar.z - z;
        const fwdDist = toBarX * dirX + toBarZ * dirZ;
        if (fwdDist < -1.0 || fwdDist > maxRange) continue;
        const latDist = Math.abs(toBarX * dirZ - toBarZ * dirX);
        if (latDist > 7.0) continue;
        return {
          kind: "pelican",
          sigState: pel.vehState,
          stopDist: fwdDist,
          cwIdx: pel.cwIdx,
          pelicanIdx: pel.idx,
          pedState: pel.pedState,
        };
      }
    }
    return null;
  }

  getCompatibilityChowk(idx) {
    const inter = this.intersections[idx];
    if (!inter) return null;
    return {
      x: inter.x,
      z: inter.z,
      nsState: inter.axis1State,
      ewState: inter.axis2State,
      pedState: inter.pedState,
      justSwitched: inter.justSwitched,
    };
  }

  step(dt) {
    this.totalTime += dt;

    // 1. Update 4-Stage Intersections
    for (const inter of this.intersections) {
      const prevA1 = inter.axis1State;
      const prevPed = inter.pedState;
      const t = inter.timeOverride !== null
        ? inter.timeOverride
        : ((this.totalTime + inter.phaseOffset) % inter.cycleLen);

      if (t < 22.0) {
        inter.axis1State = "GREEN"; inter.axis2State = "RED"; inter.pedState = "RED";
        inter.axis1Countdown = Math.max(1, Math.ceil(22.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(27.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(54.0 - t));
      } else if (t < 25.0) {
        inter.axis1State = "AMBER"; inter.axis2State = "RED"; inter.pedState = "RED";
        inter.axis1Countdown = Math.max(1, Math.ceil(25.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(27.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(54.0 - t));
      } else if (t < 27.0) {
        inter.axis1State = "RED"; inter.axis2State = "RED"; inter.pedState = "RED";
        inter.axis1Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(27.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(54.0 - t));
      } else if (t < 49.0) {
        inter.axis1State = "RED"; inter.axis2State = "GREEN"; inter.pedState = "RED";
        inter.axis1Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(49.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(54.0 - t));
      } else if (t < 52.0) {
        inter.axis1State = "RED"; inter.axis2State = "AMBER"; inter.pedState = "RED";
        inter.axis1Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(52.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(54.0 - t));
      } else if (t < 54.0) {
        inter.axis1State = "RED"; inter.axis2State = "RED"; inter.pedState = "RED";
        inter.axis1Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(54.0 - t));
      } else if (t < 68.0) {
        inter.axis1State = "RED"; inter.axis2State = "RED"; inter.pedState = "WALK";
        inter.axis1Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(68.0 - t));
      } else if (t < 72.0) {
        inter.axis1State = "RED"; inter.axis2State = "RED"; inter.pedState = "FLASHING_CLEAR";
        inter.axis1Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(72.0 - t));
      } else {
        inter.axis1State = "RED"; inter.axis2State = "RED"; inter.pedState = "RED";
        inter.axis1Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.axis2Countdown = Math.max(1, Math.ceil(74.0 - t));
        inter.pedCountdown = Math.max(1, Math.ceil(74.0 - t));
      }

      inter.flashOn = Math.sin(this.totalTime * 10.0) > 0;
      inter.justSwitched = prevA1 !== inter.axis1State || prevPed !== inter.pedState;
    }

    // 2. Update KMC Push-Button Pelican Crossings
    for (const pel of this.pelicans) {
      pel.justBeamedWalk = false;
      if (pel.cooldown > 0) pel.cooldown = Math.max(0, pel.cooldown - dt);
      if (pel.state === "IDLE") {
        pel.vehState = "GREEN"; pel.pedState = "RED"; pel.waitLit = false; pel.countdown = 12;
        continue;
      }
      pel.timer -= dt;
      if (pel.timer <= 0) {
        if (pel.state === "WAIT_PENDING") {
          pel.state = "VEH_AMBER"; pel.vehState = "AMBER"; pel.pedState = "RED"; pel.timer = 2.5;
        } else if (pel.state === "VEH_AMBER") {
          pel.state = "ALL_RED_1"; pel.vehState = "RED"; pel.pedState = "RED"; pel.timer = 1.5;
        } else if (pel.state === "ALL_RED_1") {
          pel.state = "PED_WALK"; pel.vehState = "RED"; pel.pedState = "WALK"; pel.waitLit = false;
          pel.timer = 12.0; pel.justBeamedWalk = true;
        } else if (pel.state === "PED_WALK") {
          pel.state = "PED_FLASH"; pel.vehState = "RED"; pel.pedState = "FLASHING_CLEAR"; pel.timer = 4.0;
        } else if (pel.state === "PED_FLASH") {
          pel.state = "ALL_RED_2"; pel.vehState = "RED"; pel.pedState = "RED"; pel.timer = 1.5;
        } else if (pel.state === "ALL_RED_2") {
          pel.state = "IDLE"; pel.vehState = "GREEN"; pel.pedState = "RED"; pel.cooldown = 8.0;
        }
      }
      pel.countdown = Math.max(1, Math.ceil(pel.timer));
    }
  }
}
