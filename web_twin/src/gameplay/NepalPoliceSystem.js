import * as THREE from "three";
import { buildSculptedFallbackVehicle } from "../vehicles/SculptedVehicleFactory.js";

/**
 * Nepal Police & Armed Police Force (APF) 1–5 Star Wanted & Pursuit System.
 * - Crime detection: high-speed RED signal running, prolonged wrong-way LHT violations,
 *   aggressive AI traffic collisions, ramming patrol units, and chowk mayhem.
 * - Escalation:
 *   1 Star : Traffic Police whistles + nearby beat alert (18s cooldown)
 *   2 Stars: Nepal Police Traffic Motorcycles (white/navy + blue/red strobes)
 *   3 Stars: Nepal Police Mahindra Scorpio Pickups (`NEPAL POLICE • नेपाल प्रहरी`) + sirens
 *   4-5 Stars: Armed Police Force (APF) Tactical Vans + Chowk Roadblock Barricades
 * - Stealth & Busted: flashing red/blue stars while in line-of-sight, pulsing white cooldown
 *   once broken; minimap red/blue vision cones; `BUSTED • पक्राउ` arrest & Gaushala/Koteshwor respawn.
 */
export class NepalPoliceSystem {
  constructor(scene, worldData, surfaceSys, colliderGrid, trafficMgr, crowdMgr, audio, assetLib, csm = null) {
    this.scene = scene;
    this.worldData = worldData;
    this.surfaceSys = surfaceSys;
    this.colliderGrid = colliderGrid;
    this.trafficMgr = trafficMgr;
    this.crowdMgr = crowdMgr;
    this.audio = audio;
    this.assetLib = assetLib;
    this.csm = csm;

    this.wantedLevel = 0; // 0..5
    this.heatScore = 0;
    this.escapeTimer = 0;
    this.escapeMax = 18;
    this.inLineOfSight = false;
    this.totalTime = 0;
    this.bustedTimer = 0;
    this.bustedSlowMoTimer = 0;
    this.wrongWayAccum = 0;
    this.lastRedSignalId = "";
    this.lastCrimeReason = "";
    this.whistleCooldown = 0;
    this.sirenPhase = 0;
    this.nextSirenTime = 0;

    this.units = []; // Active pursuing patrol vehicles / bikes / APF vans
    this.roadblocks = []; // 4-5 star chowk barricades

    this.grp = new THREE.Group();
    this.grp.name = "Nepal_Police_Pursuit";
    this.grp.visible = false;
    this.scene.add(this.grp);

    // Callbacks wired by main.js
    this.onFineOrBusted = null; // (fineNpr, respawnX, respawnZ, respawnHeading, label) => void
    this.onWantedChanged = null; // (stars, reason) => void

    this._initMaterials();
    this._initUnitPool();
    this._initRoadblockPool();
  }

  _createPoliceDecalTexture(titleEn = "NEPAL POLICE", titleNe = "नेपाल प्रहरी", bgHex = "#0c1f44", stripeHex = "#e2e8f0") {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = stripeHex;
    ctx.fillRect(0, 0, 512, 22);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(0, 22, 512, 10);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 32px Inter, system-ui, sans-serif";
    ctx.fillText(titleEn, 256, 62);
    ctx.fillStyle = "#fde047";
    ctx.font = '700 28px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(titleNe, 256, 102);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _initMaterials() {
    this.navyMat = new THREE.MeshPhysicalMaterial({ color: 0x0e2246, roughness: 0.28, metalness: 0.16, clearcoat: 0.72, envMapIntensity: 0.65 });
    this.whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xe6eaf0, roughness: 0.26, metalness: 0.10, clearcoat: 0.75, envMapIntensity: 0.65 });
    this.apfMat = new THREE.MeshPhysicalMaterial({ color: 0x1e2c36, roughness: 0.36, metalness: 0.22, clearcoat: 0.45, envMapIntensity: 0.55 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.8 });
    this.glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f1c28, roughness: 0.08, clearcoat: 0.85, envMapIntensity: 0.8 });
    this.chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.85 });

    this.redStrobeOn = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 3.4 });
    this.blueStrobeOn = new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x3b82f6, emissiveIntensity: 3.4 });
    this.strobeDim = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x000000, emissiveIntensity: 0.0 });

    this.policeDecalMat = new THREE.MeshStandardMaterial({
      map: this._createPoliceDecalTexture("NEPAL POLICE", "नेपाल प्रहरी", "#0e2246", "#f8fafc"),
      roughness: 0.35,
    });
    this.apfDecalMat = new THREE.MeshStandardMaterial({
      map: this._createPoliceDecalTexture("APF NEPAL • सशस्त्र प्रहरी", "ARMED POLICE FORCE", "#1e2c36", "#f97316"),
      roughness: 0.4,
    });
    this.sawhorseMat = new THREE.MeshStandardMaterial({
      map: this._createPoliceDecalTexture("STOP • POLICE CHECK", "प्रहरी चेकिङ", "#b91c1c", "#facc15"),
      roughness: 0.55,
    });
  }

  _buildPatrolUnitMesh(role) {
    // role: "bike" | "scorpio" | "apf_van"
    const unitGrp = new THREE.Group();
    let redBeacon, blueBeacon, riderLeg = null;
    const isBike = role === "bike";
    const isApf = role === "apf_van";

    if (isBike) {
      const bikeMesh = this.assetLib?.models?.commuter_bike
        ? this.assetLib.models.commuter_bike.clone()
        : buildSculptedFallbackVehicle("commuter_bike", { w: 0.72, h: 1.05, l: 2.0, twoWheeler: true, wheels: 2 }, this.whiteMat, this.glassMat, this.trimMat, this.chromeMat);
      bikeMesh.traverse((o) => {
        if (o.isMesh && o.material && (o.material.name || "").toLowerCase().includes("paint")) {
          o.material = this.whiteMat;
        }
      });
      // Sculpted Nepali Traffic Police officer sitting cleanly on bike (Zero Sphere/Cylinder stick figures)
      const officer = this.assetLib?.models?.ktm_traffic_police?.clone() || new THREE.Group();
      officer.scale.setScalar(0.88);
      officer.position.set(0, 0.30, -0.10);
      officer.traverse((o) => {
        if (o.isMesh && o.geometry?.attributes?.color) {
          o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.03 });
        }
      });
      riderLeg = officer.getObjectByName("Leg_L") || officer;

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 6), this.chromeMat);
      mast.position.set(0, 1.15, -0.78);
      redBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.redStrobeOn);
      redBeacon.position.set(-0.08, 1.44, -0.78);
      blueBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.blueStrobeOn);
      blueBeacon.position.set(0.08, 1.44, -0.78);
      unitGrp.add(bikeMesh, officer, mast, redBeacon, blueBeacon);
    } else if (isApf) {
      const body = buildSculptedFallbackVehicle(
        "nepal_yatayat_bus",
        { w: 2.15, h: 2.45, l: 6.4, wheels: 4 },
        this.apfMat,
        this.glassMat,
        this.trimMat,
        this.chromeMat
      );
      body.scale.set(0.92, 0.88, 0.78);
      unitGrp.add(body);
      for (const sgn of [-1, 1]) {
        const dec = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.68), this.apfDecalMat);
        dec.position.set(sgn * 1.04, 1.38, 0.1);
        dec.rotation.y = sgn * Math.PI * 0.5;
        unitGrp.add(dec);
      }
      const barBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.35, 8), this.trimMat);
      barBase.rotation.z = Math.PI * 0.5;
      barBase.position.set(0, 2.38, 0.85);
      redBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), this.redStrobeOn);
      redBeacon.position.set(-0.44, 2.44, 0.85);
      blueBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), this.blueStrobeOn);
      blueBeacon.position.set(0.44, 2.44, 0.85);
      unitGrp.add(barBase, redBeacon, blueBeacon);
    } else {
      // Nepal Police Mahindra Scorpio Pickup / Patrol SUV
      const rawScorpio = this.assetLib?.autoImporter?.cloneVehicle("cc0_utility_pickup", { lod1: false, paintHex: 0x0e2246 })
        || this.assetLib?.models?.scorpio_classic?.clone()
        || buildSculptedFallbackVehicle("scorpio_classic", { w: 1.82, h: 1.92, l: 4.5, wheels: 4 }, this.navyMat, this.glassMat, this.trimMat, this.chromeMat);
      rawScorpio.position.y = 0.0;
      unitGrp.add(rawScorpio);

      // Iconic White & Navy Side Decal (`NEPAL POLICE • नेपाल प्रहरी`)
      for (const sgn of [-1, 1]) {
        const dec = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.44), this.policeDecalMat);
        dec.position.set(sgn * 0.98, 0.98, 0.15);
        dec.rotation.y = sgn * Math.PI * 0.5;
        unitGrp.add(dec);
      }
      // Roof Dual Red/Blue LED Lightbar
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.12, 8), this.chromeMat);
      bar.rotation.z = Math.PI * 0.5;
      bar.position.set(0, 1.84, 0.15);
      redBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), this.redStrobeOn);
      redBeacon.position.set(-0.36, 1.86, 0.15);
      blueBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), this.blueStrobeOn);
      blueBeacon.position.set(0.36, 1.86, 0.15);
      unitGrp.add(bar, redBeacon, blueBeacon);
    }

    unitGrp.traverse((ch) => {
      if (ch.isMesh) ch.castShadow = false;
    });
    unitGrp.visible = false;
    this.grp.add(unitGrp);
    return { unitGrp, redBeacon, blueBeacon, riderLeg, role };
  }

  _initUnitPool() {
    const roles = ["bike", "bike", "scorpio", "scorpio", "scorpio", "apf_van", "apf_van"];
    for (let i = 0; i < roles.length; i++) {
      const m = this._buildPatrolUnitMesh(roles[i]);
      this.units.push({
        id: i,
        ...m,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        heading: 0,
        speed: 0,
        maxSpeed: roles[i] === "bike" ? 29.0 : (roles[i] === "apf_van" ? 22.0 : 27.5),
        radius: roles[i] === "bike" ? 0.55 : (roles[i] === "apf_van" ? 1.25 : 1.05),
        inLos: false,
        coneLen: roles[i] === "apf_van" ? 78 : 65,
        coneHalfAngle: 0.62,
      });
    }
  }

  _initRoadblockPool() {
    const chowks = [
      { name: "Koteshwor Roadblock", x: 1322, z: 1278, heading: 0.02 },
      { name: "Tinkune Roadblock", x: 1284, z: 735, heading: -0.05 },
      { name: "New Baneshwor Roadblock", x: -42, z: 12, heading: 1.24 },
      { name: "Maitighar Roadblock", x: -1480, z: -468, heading: 1.25 },
    ];
    for (const ch of chowks) {
      const rbGrp = new THREE.Group();
      const surf = this.surfaceSys.sampleSurface(ch.x, ch.z);
      rbGrp.position.set(ch.x, surf.y, ch.z);
      rbGrp.rotation.y = ch.heading;

      // Sawhorse police barricades + flanked patrol Scorpio
      for (const bx of [-3.4, 3.4]) {
        const board = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 3.2, 6), this.sawhorseMat);
        board.rotation.z = Math.PI * 0.5;
        board.position.set(bx, 0.85, 0);
        const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.0, 6), this.trimMat);
        legL.position.set(bx - 1.2, 0.5, 0);
        const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.0, 6), this.trimMat);
        legR.position.set(bx + 1.2, 0.5, 0);
        rbGrp.add(board, legL, legR);
      }
      const blocker = this._buildPatrolUnitMesh("scorpio");
      blocker.unitGrp.visible = true;
      blocker.unitGrp.position.set(0, 0, -1.6);
      blocker.unitGrp.rotation.y = Math.PI * 0.44;
      rbGrp.add(blocker.unitGrp);

      rbGrp.visible = false;
      this.grp.add(rbGrp);
      this.roadblocks.push({ ...ch, y: surf.y, rbGrp, blocker, active: false });
    }
  }

  _playWhistle() {
    if (!this.audio?.ctx || this.audio.muted || this.whistleCooldown > 0) return;
    this.whistleCooldown = 2.8;
    this.audio?.ambience?.playPoliceWhistle?.();
    if (this.wantedLevel >= 1) {
      this.audio?.triggerNepaliBark?.("police", null);
    }
  }

  _stepSirenAudio(dt, closestDist) {
    if (this.wantedLevel < 2 || closestDist > 165 || !this.audio?.ctx || this.audio.muted) return;
    this.audio?.uiSfx?.stepPoliceSiren?.(this.wantedLevel, closestDist);
    if (Math.random() < dt * 0.14) {
      this.audio?.triggerNepaliBark?.("police", null);
    }
  }

  setWantedLevel(stars, reason = "Police Pursuit") {
    const clamped = Math.max(0, Math.min(5, Math.round(stars)));
    const prev = this.wantedLevel;
    this.wantedLevel = clamped;
    this.lastCrimeReason = reason;
    if (clamped === 0) {
      this.heatScore = 0;
      this.escapeTimer = 0;
      this.bustedTimer = 0;
      this.inLineOfSight = false;
      for (const u of this.units) {
        u.active = false;
        u.unitGrp.visible = false;
      }
      for (const rb of this.roadblocks) {
        rb.active = false;
        rb.rbGrp.visible = false;
      }
    } else {
      this.heatScore = Math.max(this.heatScore, clamped * 100);
      this.escapeMax = 18.0 + (clamped - 1) * 7.0;
      this.escapeTimer = this.escapeMax;
      this.inLineOfSight = true;
      if (clamped >= 1 && prev === 0) this._playWhistle();
    }
    this.onWantedChanged?.(this.wantedLevel, reason);
  }

  clearWanted() {
    this.setWantedLevel(0, "Clear");
  }

  addCrimeHeat(delta, reason) {
    this.heatScore = Math.min(560, this.heatScore + delta);
    this.lastCrimeReason = reason;
    const targetStars = this.heatScore >= 460 ? 5
      : this.heatScore >= 360 ? 4
      : this.heatScore >= 240 ? 3
      : this.heatScore >= 140 ? 2
      : this.heatScore >= 65 ? 1 : 0;
    if (targetStars > this.wantedLevel) {
      this.setWantedLevel(targetStars, reason);
    } else if (this.wantedLevel > 0) {
      this.escapeTimer = this.escapeMax;
      this.inLineOfSight = true;
    }
  }

  onPlayerHitAi(ai, impactSpeedMs) {
    if (impactSpeedMs < 5.0) return;
    const isHeavy = impactSpeedMs >= 11.5;
    this.addCrimeHeat(isHeavy ? 95 : 52, "Reckless Traffic Collision");
  }

  _spawnActiveUnits(px, pz, playerHeading) {
    const desiredBikes = this.wantedLevel >= 2 ? 2 : 0;
    const desiredScorpios = this.wantedLevel >= 3 ? Math.min(3, this.wantedLevel - 1) : 0;
    const desiredApf = this.wantedLevel >= 4 ? (this.wantedLevel >= 5 ? 2 : 1) : 0;

    let bUsed = 0, sUsed = 0, aUsed = 0;
    for (const u of this.units) {
      let shouldBeActive = false;
      if (u.role === "bike" && bUsed < desiredBikes) { shouldBeActive = true; bUsed++; }
      else if (u.role === "scorpio" && sUsed < desiredScorpios) { shouldBeActive = true; sUsed++; }
      else if (u.role === "apf_van" && aUsed < desiredApf) { shouldBeActive = true; aUsed++; }

      if (!shouldBeActive) {
        u.active = false;
        u.unitGrp.visible = false;
        continue;
      }

      const dFromPlayer = Math.hypot(u.x - px, u.z - pz);
      if (!u.active || (this.inLineOfSight && dFromPlayer > 195)) {
        if (u.active && !this.inLineOfSight) continue;
        // Spawn cleanly along an LHT carriageway behind or flanking player (45..85 m away)
        let sx = px - Math.sin(playerHeading) * (46 + u.id * 9) + Math.cos(playerHeading) * ((u.id % 2 === 0 ? 1 : -1) * 3.5);
        let sz = pz - Math.cos(playerHeading) * (46 + u.id * 9) - Math.sin(playerHeading) * ((u.id % 2 === 0 ? 1 : -1) * 3.5);
        const corr = this.surfaceSys.queryNearestRoadCorridor?.(sx, sz);
        if (corr && corr.seg) {
          const seg = corr.seg;
          const proj = THREE.MathUtils.clamp(((sx - seg.x0) * seg.dx + (sz - seg.z0) * seg.dz) / seg.len2, 0.1, 0.9);
          const lx = seg.dirZ, lz = -seg.dirX; // LHT left offset
          const cx = seg.x0 + seg.dx * proj + lx * 2.8;
          const cz = seg.z0 + seg.dz * proj + lz * 2.8;
          if (Math.hypot(cx - px, cz - pz) > 26) {
            sx = cx;
            sz = cz;
          }
        }
        const resolved = this.colliderGrid.resolveCircle(sx, sz, u.radius + 0.4);
        u.x = resolved.x;
        u.z = resolved.z;
        u.y = this.surfaceSys.sampleSurface(u.x, u.z).y;
        u.heading = Math.atan2(px - u.x, pz - u.z);
        u.speed = 11.5;
        u.active = true;
        u.unitGrp.visible = true;
      }
    }

    // Toggle Chowk Roadblocks at 4–5 Stars
    const showRoadblocks = this.wantedLevel >= 4;
    for (const rb of this.roadblocks) {
      rb.active = showRoadblocks && Math.hypot(rb.x - px, rb.z - pz) < 420;
      rb.rbGrp.visible = rb.active;
    }
  }

  _checkRedLightViolation(dt, phys, signalCtrl) {
    if (!signalCtrl || phys.onFoot) return;
    const speedMs = Math.hypot(phys.vx, phys.vz);
    if (speedMs < 9.7) return; // > 35 km/h
    const pDirX = Math.sin(phys.heading), pDirZ = Math.cos(phys.heading);
    for (const inter of signalCtrl.intersections) {
      if (Math.hypot(phys.x - inter.x, phys.z - inter.z) > 45) continue;
      for (const app of inter.approaches) {
        const dot = pDirX * app.travelDirX + pDirZ * app.travelDirZ;
        if (dot < 0.72) continue;
        const st = app.axis === 1 ? inter.axis1State : inter.axis2State;
        if (st !== "RED") continue;
        const dStop = Math.hypot(phys.x - app.stopX, phys.z - app.stopZ);
        if (dStop < 6.5 && this.lastRedSignalId !== `${inter.id}_${app.armName}`) {
          this.lastRedSignalId = `${inter.id}_${app.armName}`;
          this.addCrimeHeat(72, `Red Light Violation (${inter.name})`);
        }
      }
    }
  }

  update(dt, phys, spec, signalCtrl) {
    this.totalTime += dt;
    if (this.whistleCooldown > 0) this.whistleCooldown -= dt;
    if (this.bustedSlowMoTimer > 0) this.bustedSlowMoTimer = Math.max(0, this.bustedSlowMoTimer - dt);

    const px = phys.onFoot ? phys.charX : phys.x;
    const pz = phys.onFoot ? phys.charZ : phys.z;
    const py = phys.onFoot ? phys.charY : phys.y;
    const playerSpeed = Math.hypot(phys.vx, phys.vz);

    // 1. Crime & Traffic Violation Checks
    this._checkRedLightViolation(dt, phys, signalCtrl);
    if (!phys.onFoot && this.trafficMgr?.playerWrongWay && playerSpeed > 7.0) {
      this.wrongWayAccum += dt;
      if (this.wrongWayAccum >= 3.5) {
        this.wrongWayAccum = 0;
        this.addCrimeHeat(68, "Wrong-Way LHT Violation");
      }
    } else {
      this.wrongWayAccum = Math.max(0, this.wrongWayAccum - dt * 1.5);
    }

    if (this.wantedLevel <= 0) {
      this.grp.visible = false;
      this.heatScore = Math.max(0, this.heatScore - dt * 6.5);
      return;
    }
    this.grp.visible = true;

    // 2. Escalate & Update Pursuing Police Units (only spawn near player while in sight!)
    if (this.inLineOfSight || this.units.every((u) => !u.active)) {
      this._spawnActiveUnits(px, pz, phys.heading);
    }

    const flash = Math.floor(this.totalTime * 7.5) % 2 === 0;
    let anyLos = false;
    let closestDist = 1e9;

    for (const u of this.units) {
      if (!u.active) continue;
      const dx = px - u.x, dz = pz - u.z;
      const dist = Math.hypot(dx, dz) || 0.01;
      if (dist < closestDist) closestDist = dist;

      // Pursuit Steering: follow LHT corridor bias when > 24 m, aggressive intercept/boxing inside 24 m
      let targetYaw = Math.atan2(dx, dz);
      const corr = this.surfaceSys.queryNearestRoadCorridor?.(u.x, u.z);
      if (corr && Number.isFinite(corr.roadX) && Number.isFinite(corr.roadZ) && corr.dist > 6.0 && dist > 24.0) {
        // Pull toward road corridor LHT lane
        const pullYaw = Math.atan2(corr.roadX - u.x, corr.roadZ - u.z);
        let diffPull = ((pullYaw - targetYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diffPull < -Math.PI) diffPull += Math.PI * 2;
        targetYaw += diffPull * 0.45;
      }
      if (!Number.isFinite(targetYaw)) targetYaw = u.heading || 0;
      let dyaw = ((targetYaw - u.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const maxTurn = (u.role === "bike" ? 3.2 : 2.3) * dt;
      u.heading += THREE.MathUtils.clamp(dyaw, -maxTurn, maxTurn);
      if (!Number.isFinite(u.heading)) u.heading = 0;

      const desireSpeed = dist < 11.0 ? Math.max(4.5, playerSpeed * 1.05) : u.maxSpeed;
      u.speed = THREE.MathUtils.lerp(u.speed, desireSpeed, 2.2 * dt);

      u.x += Math.sin(u.heading) * u.speed * dt;
      u.z += Math.cos(u.heading) * u.speed * dt;
      const res = this.colliderGrid.resolveCircle(u.x, u.z, u.radius);
      if (Number.isFinite(res.x) && Number.isFinite(res.z)) {
        u.x = res.x;
        u.z = res.z;
      }
      u.y = this.surfaceSys.sampleSurface(u.x, u.z, u.y + 1.2).y;

      // Physical bump with Player Vehicle
      const minP = u.radius + ((spec.track || 1.7) * 0.55);
      const pdx = px - u.x, pdz = pz - u.z;
      const pd = Math.hypot(pdx, pdz);
      if (Number.isFinite(pd) && pd > 0.001 && pd < minP && !phys.onFoot) {
        const pen = minP - pd;
        const nx = pdx / pd, nz = pdz / pd;
        u.x -= nx * pen * 0.5;
        u.z -= nz * pen * 0.5;
        phys.x += nx * pen * 0.5;
        phys.z += nz * pen * 0.5;
        if (playerSpeed > 8.5) {
          this.addCrimeHeat(45, "Ramming Nepal Police Patrol");
        }
      }

      // Sightline & Vision Cone check (blocked by buildings or outside range)
      const fwdDot = (Math.sin(u.heading) * dx + Math.cos(u.heading) * dz) / dist;
      const colBetween = dist < 120 ? this.colliderGrid.resolveCircle((u.x + px) * 0.5, (u.z + pz) * 0.5, 0.25) : { hit: false };
      u.inLos = dist < 95 && !colBetween.hit && (dist < 22 || fwdDot > 0.2);
      if (u.inLos) anyLos = true;

      u.unitGrp.position.set(u.x, u.y, u.z);
      const bank = u.role === "bike" ? THREE.MathUtils.clamp(-dyaw * 0.55, -0.45, 0.45) : 0;
      u.unitGrp.rotation.set(0, u.heading, bank);
      u.redBeacon.material = flash ? this.redStrobeOn : this.strobeDim;
      u.blueBeacon.material = flash ? this.strobeDim : this.blueStrobeOn;
    }

    // 1-Star Traffic Police Sight Check (even before motorized chase spawns!)
    if (this.wantedLevel === 1) {
      for (const po of (this.crowdMgr?.policeOfficers || [])) {
        if (Math.hypot(px - po.x, pz - po.z) < 55) {
          anyLos = true;
          closestDist = Math.min(closestDist, Math.hypot(px - po.x, pz - po.z));
        }
      }
    }

    // Roadblock collision vs Player Vehicle + Strobes
    for (const rb of this.roadblocks) {
      if (!rb.active) continue;
      rb.blocker.redBeacon.material = flash ? this.redStrobeOn : this.strobeDim;
      rb.blocker.blueBeacon.material = flash ? this.strobeDim : this.blueStrobeOn;
      if (!phys.onFoot && Math.hypot(px - rb.x, pz - rb.z) < 5.5) {
        this.addCrimeHeat(55, "Smashed Police Roadblock");
      }
    }

    this._stepSirenAudio(dt, closestDist);

    // 3. GTA V Stealth / Cooldown Escape Timer
    this.inLineOfSight = anyLos;
    if (anyLos) {
      this.escapeTimer = this.escapeMax;
    } else {
      this.escapeTimer -= dt;
      if (this.escapeTimer <= 0) {
        this.clearWanted();
        return;
      }
    }

    // 4. BUSTED • पक्राउ Arrest Mechanic (< 3 km/h & police within 6.2 m for 3.5 s)
    if (closestDist < 6.4 && playerSpeed < 0.85) {
      this.bustedTimer += dt;
      if (this.bustedTimer >= 3.5) {
        const fine = Math.min(2000, 500 + (this.wantedLevel - 1) * 350);
        // Pick nearest police station respawn (Gaushala Circle vs Koteshwor Chowk)
        const dGaushala = Math.hypot(px - 770, pz + 1951);
        const dKoteshwor = Math.hypot(px - 1325, pz - 1318);
        const rx = dGaushala < dKoteshwor ? 770 : 1325;
        const rz = dGaushala < dKoteshwor ? -1940 : 1318;
        this.bustedSlowMoTimer = 2.4;
        this.clearWanted();
        this.onFineOrBusted?.(fine, rx, rz, Math.PI, "BUSTED • पक्राउ");
      }
    } else {
      this.bustedTimer = Math.max(0, this.bustedTimer - dt * 1.4);
    }
  }

  getMinimapOverlayData() {
    if (this.wantedLevel <= 0) return [];
    return this.units
      .filter((u) => u.active)
      .map((u) => ({
        x: u.x,
        z: u.z,
        heading: u.heading,
        inLos: u.inLos,
        coneLen: u.coneLen,
        coneHalfAngle: u.coneHalfAngle,
        role: u.role,
      }));
  }

  getStateSnapshot() {
    return {
      wantedLevel: this.wantedLevel,
      inLineOfSight: this.inLineOfSight,
      escapeTimer: Number(this.escapeTimer.toFixed(1)),
      bustedProgress: Number((this.bustedTimer / 3.5).toFixed(2)),
      activeUnits: this.units.filter((u) => u.active).length,
      activeRoadblocks: this.roadblocks.filter((r) => r.active).length,
      lastCrimeReason: this.lastCrimeReason,
      timeScale: this.bustedSlowMoTimer > 0 ? 0.28 : 1.0,
    };
  }
}
