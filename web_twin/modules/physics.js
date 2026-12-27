import * as THREE from "three";
import { classifyTIASurfaceMaterial, evaluateTIASurfaceMicroBump } from "../src/physics/AirportSurfaceMaterials.js";
import { toRunwaySW, isInsideTIAExclusion } from "./tia_highland.js";

const FIXED_DT = 1 / 120;
const GRAVITY = 9.81;

export class BuildingColliderGrid {
  constructor(buildings, cellSize = 32, extraObstacles = []) {
    this.cellSize = cellSize;
    this.buckets = new Map();
    this.totalStaticBodies = 0;

    for (let i = 0; i < buildings.length; i++) {
      const [x, , z, w, h, d, rot] = buildings[i];
      if (h < 1.5) continue;
      // Exclude OSM footprints suppressed inside TIA Airport Campus, Airfield, BICC & Tinkune so zero invisible ghost boxes block driveways/aprons!
      if (isInsideTIAExclusion(x, z)) continue;
      if (Math.abs(x - 151.05) < 55 && z > 10 && z < 120) continue;
      this.addBox(x, z, w, d, rot, "building");
    }
    for (let i = 0; i < extraObstacles.length; i++) {
      const ob = extraObstacles[i];
      if (ob.r) this.addCircle(ob.x, ob.z, ob.r, ob.kind || "obstacle", ob.knockableId || null, ob.minY ?? null, ob.maxY ?? null);
      else this.addBox(ob.x, ob.z, ob.w || 1.0, ob.d || 1.0, ob.rot || 0, ob.kind || "obstacle", ob.knockableId || null, ob.minY ?? null, ob.maxY ?? null);
    }
  }

  rebuildWithWorld(buildings, extraObstacles = [], surfaceSys = null, archHandledIndices = null) {
    this.buckets.clear();
    this.totalStaticBodies = 0;

    // 1. Pruned & Road-Cleared OSM Footprints (never duplicate 3D hero buildings, never oversize >40m, never block lanes!)
    for (let i = 0; i < buildings.length; i++) {
      if (archHandledIndices?.has(i)) continue;
      let [x, , z, w, h, d, rot] = buildings[i];
      if (h < 1.5 || w > 40 || d > 40) continue;
      if (isInsideTIAExclusion(x, z)) continue;
      if (Math.abs(x - 151.05) < 55 && z > 10 && z < 120) continue;
      if (Math.hypot(x - (-2325.1), z - (-1162.7)) < 36 && (h > 40 || Math.hypot(x - (-2354.3), z - (-1168.3)) < 12)) continue;

      if (surfaceSys) {
        if (surfaceSys.isPointInAsphaltOrJunction(x, z, -1, 0.0, 2)) continue;
        // Trim any rotated OBB corner poking into Tier-1/Tier-2 road carriageways cleanly inward!
        const cos = Math.cos(rot), sin = Math.sin(rot);
        for (let iter = 0; iter < 5; iter++) {
          const hw = w * 0.5, hd = d * 0.5;
          let intruding = false;
          for (const [sx, sz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, hd], [0, -hd], [hw, 0], [-hw, 0]]) {
            const cx = x + cos * sx + sin * sz;
            const cz = z - sin * sx + cos * sz;
            if (surfaceSys.isPointInAsphaltOrJunction(cx, cz, -1, 0.0, 2)) {
              intruding = true;
              break;
            }
          }
          if (!intruding) break;
          w *= 0.80;
          d *= 0.80;
        }
        if (w < 2.2 || d < 2.2) continue;
      }
      this.addBox(x, z, w, d, rot, "building");
    }

    // 2. Active World Obstacle Colliders (preserving exact minY/maxY bounds & shrinking any hero building edge intrusion)
    const exemptKinds = new Set(["concrete_divider", "bridge_railing", "road_closed_barricade", "barrier"]);
    for (let i = 0; i < extraObstacles.length; i++) {
      const ob = extraObstacles[i];
      if (ob.r) {
        const tightR = ob.kind === "tree_trunk" ? Math.min(0.45, ob.r) : (ob.kind === "pole" ? Math.min(0.22, ob.r) : ob.r);
        if (surfaceSys && !exemptKinds.has(ob.kind) && surfaceSys.isPointInAsphaltOrJunction(ob.x, ob.z, -1, 0.0, 2)) continue;
        this.addCircle(ob.x, ob.z, tightR, ob.kind || "obstacle", ob.knockableId || null, ob.minY ?? null, ob.maxY ?? null);
      } else {
        let w = ob.w || 1.0, d = ob.d || 1.0;
        const rot = ob.rot || 0;
        if (surfaceSys && ob.kind === "building") {
          if (surfaceSys.isPointInAsphaltOrJunction(ob.x, ob.z, -1, 0.0, 2)) continue;
          const cos = Math.cos(rot), sin = Math.sin(rot);
          for (let iter = 0; iter < 5; iter++) {
            const hw = w * 0.5, hd = d * 0.5;
            let intruding = false;
            for (const [sx, sz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, hd], [0, -hd]]) {
              if (surfaceSys.isPointInAsphaltOrJunction(ob.x + cos * sx + sin * sz, ob.z - sin * sx + cos * sz, -1, 0.0, 2)) {
                intruding = true; break;
              }
            }
            if (!intruding) break;
            w *= 0.80; d *= 0.80;
          }
          if (w < 2.0 || d < 2.0) continue;
        }
        this.addBox(ob.x, ob.z, w, d, rot, ob.kind || "obstacle", ob.knockableId || null, ob.minY ?? null, ob.maxY ?? null);
      }
    }
  }

  _insertItem(item, minX, maxX, minZ, maxZ) {
    const minC = Math.floor(minX / this.cellSize);
    const maxC = Math.floor(maxX / this.cellSize);
    const minR = Math.floor(minZ / this.cellSize);
    const maxR = Math.floor(maxZ / this.cellSize);
    for (let c = minC; c <= maxC; c++) {
      for (let row = minR; row <= maxR; row++) {
        const key = `${c},${row}`;
        let list = this.buckets.get(key);
        if (!list) {
          list = [];
          this.buckets.set(key, list);
        }
        list.push(item);
      }
    }
    this.totalStaticBodies++;
  }

  addBox(x, z, w, d, rot = 0, kind = "obstacle", knockableId = null, minY = null, maxY = null) {
    const r = 0.5 * Math.hypot(w, d);
    const item = {
      type: "obb",
      x,
      z,
      hw: w * 0.5,
      hd: d * 0.5,
      cos: Math.cos(-rot),
      sin: Math.sin(-rot),
      r,
      kind,
      knockableId,
      minY,
      maxY,
    };
    this._insertItem(item, x - r, x + r, z - r, z + r);
  }

  addCircle(x, z, r, kind = "obstacle", knockableId = null, minY = null, maxY = null) {
    const item = { type: "circle", x, z, r, kind, knockableId, minY, maxY };
    this._insertItem(item, x - r, x + r, z - r, z + r);
  }

  queryNearby(x, z, radius = 65) {
    const minC = Math.floor((x - radius) / this.cellSize);
    const maxC = Math.floor((x + radius) / this.cellSize);
    const minR = Math.floor((z - radius) / this.cellSize);
    const maxR = Math.floor((z + radius) / this.cellSize);
    const seen = new Set();
    const out = [];
    const r2 = radius * radius;
    for (let c = minC; c <= maxC; c++) {
      for (let r = minR; r <= maxR; r++) {
        const list = this.buckets.get(`${c},${r}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (seen.has(item)) continue;
          seen.add(item);
          if ((item.x - x) ** 2 + (item.z - z) ** 2 <= r2) out.push(item);
        }
      }
    }
    return out;
  }

  resolveCircle(x, z, radius, disabledKnockables = null, allowKnockSpeed = false, knockedOut = null, vehY = null) {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    let nx = x, nz = z, hit = false, hitStrength = 0;
    let outNx = 0, outNz = 0, hitKind = "", hitX = x, hitZ = z;
    const seen = new Set();

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.buckets.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (seen.has(b)) continue;
          seen.add(b);
          if (b.knockableId && disabledKnockables?.has(b.knockableId)) continue;
          if (vehY !== null && b.minY !== null && b.minY !== undefined && (vehY < b.minY || vehY > b.maxY)) continue;
          const rx = nx - b.x;
          const rz = nz - b.z;
          const maxR = b.r + radius;
          if (rx * rx + rz * rz > maxR * maxR) continue;

          if (b.type === "circle") {
            const d2 = rx * rx + rz * rz;
            if (d2 < maxR * maxR) {
              const d = Math.sqrt(d2) || 0.001;
              const nX = rx / d, nZ = rz / d;
              if (b.knockableId && allowKnockSpeed) {
                if (knockedOut) knockedOut.push({ id: b.knockableId, x: b.x, z: b.z, nx: nX, nz: nZ, kind: b.kind });
                continue;
              }
              const pen = maxR - d;
              nx += nX * pen;
              nz += nZ * pen;
              hit = true;
              if (pen > hitStrength) {
                hitStrength = pen;
                outNx = nX;
                outNz = nZ;
                hitKind = b.kind;
                hitX = b.x + nX * b.r;
                hitZ = b.z + nZ * b.r;
              }
            }
            continue;
          }

          // OBB circle separation
          const lx = rx * b.cos - rz * b.sin;
          const lz = rx * b.sin + rz * b.cos;
          const clampX = THREE.MathUtils.clamp(lx, -b.hw, b.hw);
          const clampZ = THREE.MathUtils.clamp(lz, -b.hd, b.hd);
          const diffX = lx - clampX;
          const diffZ = lz - clampZ;
          const d2 = diffX * diffX + diffZ * diffZ;
          if (d2 < radius * radius) {
            let plx, plz, pen;
            if (d2 > 1e-6) {
              const d = Math.sqrt(d2);
              pen = radius - d;
              plx = diffX / d;
              plz = diffZ / d;
            } else {
              const penX = b.hw - Math.abs(lx) + radius;
              const penZ = b.hd - Math.abs(lz) + radius;
              if (penX < penZ) {
                pen = penX;
                plx = lx >= 0 ? 1 : -1;
                plz = 0;
              } else {
                pen = penZ;
                plx = 0;
                plz = lz >= 0 ? 1 : -1;
              }
            }
            const wnX = plx * b.cos + plz * b.sin;
            const wnZ = -plx * b.sin + plz * b.cos;
            if (b.knockableId && allowKnockSpeed) {
              if (knockedOut) knockedOut.push({ id: b.knockableId, x: b.x, z: b.z, nx: wnX, nz: wnZ, kind: b.kind });
              continue;
            }
            nx += wnX * pen;
            nz += wnZ * pen;
            hit = true;
            if (pen > hitStrength) {
              hitStrength = pen;
              outNx = wnX;
              outNz = wnZ;
              hitKind = b.kind;
              hitX = nx - wnX * radius;
              hitZ = nz - wnZ * radius;
            }
          }
        }
      }
    }
    return { x: nx, z: nz, hit, hitStrength, nx: outNx, nz: outNz, hitKind, hitX, hitZ };
  }

  /**
   * 2-Circle Oriented Vehicle Hull Collision covering true front-to-rear bumper span
   * (Scorpio 4.46m x 1.82m) so bumpers stop flush against building walls.
   */
  resolveVehicleHull(x, z, heading, spec, disabledKnockables = null, allowKnockSpeed = false, vehY = null) {
    const halfW = (spec.track || 1.66) * 0.55;
    const totalHalfLen = ((spec.wheelbase || 2.68) + 1.78) * 0.5;
    const axleOffset = Math.max(0.75, totalHalfLen - halfW);
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);

    let cx = x, cz = z;
    let hit = false, maxPen = 0, outNx = 0, outNz = 0, hitKind = "", hitX = x, hitZ = z;
    const knockedOut = [];
    for (const endSign of [1, 0, -1]) {
      const px = cx + fwdX * axleOffset * endSign;
      const pz = cz + fwdZ * axleOffset * endSign;
      const res = this.resolveCircle(px, pz, halfW, disabledKnockables, allowKnockSpeed, knockedOut, vehY);
      if (res.hit) {
        cx += res.x - px;
        cz += res.z - pz;
        hit = true;
        if (res.hitStrength > maxPen) {
          maxPen = res.hitStrength;
          outNx = res.nx;
          outNz = res.nz;
          hitKind = res.hitKind;
          hitX = res.hitX;
          hitZ = res.hitZ;
        }
      }
    }
    return { x: cx, z: cz, hit, hitStrength: maxPen, nx: outNx, nz: outNz, hitKind, hitX, hitZ, knockedOut };
  }
}

export class VehiclePhysicsController {
  constructor(surfaceSampler, colliderGrid) {
    // Support both raw function sampler and { sampleSurface } object
    this.surfaceSampler = typeof surfaceSampler === "function"
      ? (x, z) => ({ y: surfaceSampler(x, z), terrainY: surfaceSampler(x, z), kind: "terrain", friction: 0.9 })
      : (x, z, refY = null) => surfaceSampler.sampleSurface(x, z, refY);
    this.colliderGrid = colliderGrid;
    this.renderedGround = null;
    this.onAiCollision = null;
    this.buriedCorrections = 0;
    this.upperBarriers = [];
    this.accum = 0;
    this.aiVehicles = [];
    this.pedestrians = [];
    this.knockables = [];
    this.shrubGrid = null;
    this.knockableById = new Map();
    this.disabledKnockables = new Set();
    this.impactEvents = [];
    this.shrubEvents = [];
    this.shrubHitCount = 0;
    this.simTime = 0;
    this.lastImpact = 0;
    this.lastImpactSpeedMs = 0;
    this.lastCollisionKind = "";
    this.collisionCount = 0;
    this.knockedCount = 0;
    this.tireSlip = 0;
    this.isDrifting = false;
    this.frontDamage = 0;
    this.rearDamage = 0;
    this.physicsMs = 0;
    this.lastTiaSurfaceType = null;
    this.lastTiaRollingDrag = 0.015;
    this.turfKickupCount = 0;
    this.wetSprayCount = 0;

    this.x = 1325.0; // Koteshwor Ring Road LHT lane (northbound toward Tinkune)
    this.z = 1318.0;
    const initSurf = this.surfaceSampler(this.x, this.z);
    this.y = initSurf.y;
    this.heading = Math.PI;
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.chassisHeave = 0;
    this.chassisVelY = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.pitch = 0;
    this.roll = 0;
    this.wheelieAngle = 0;
    this.wheelieVel = 0;
    this.wheelieScrape = false;
    this.onTwoWheelerCrash = null;
    this.rpm = 820;
    this.gear = 1;
    this.onFoot = false;
    this.charX = this.x - 1.9;
    this.charY = initSurf.y;
    this.charZ = this.z;
    this.charHeading = this.heading;
    this.charWalkPhase = 0;
    this.doorOpen = 0;
    this.lastImpact = 0;
    this.lastCollisionKind = "";
    this.collisionCount = 0;
    this.physicsMs = 0;
    this.wheelOffsets = [0, 0, 0, 0];
    this.wheelDebug = [
      { wx: 0, wz: 0, surfY: this.y, tireBottomY: this.y, kind: initSurf.kind, comp: 0 },
      { wx: 0, wz: 0, surfY: this.y, tireBottomY: this.y, kind: initSurf.kind, comp: 0 },
      { wx: 0, wz: 0, surfY: this.y, tireBottomY: this.y, kind: initSurf.kind, comp: 0 },
      { wx: 0, wz: 0, surfY: this.y, tireBottomY: this.y, kind: initSurf.kind, comp: 0 },
    ];
    this._prevGround = [this.y, this.y, this.y, this.y];
    this._snapshotPrev();
    this._snapshotCurr();
    this.interpAlpha = 1.0;
  }

  setUpperBarriers(barriers = []) {
    this.upperBarriers = barriers || [];
  }

  setRenderedGroundCollider(rgc) {
    this.renderedGround = rgc || null;
  }

  setOnAiCollision(cb) {
    this.onAiCollision = cb || null;
  }

  setDynamicBodies(aiTraffic = [], pedestrians = [], knockableProps = [], shrubGrid = null) {
    this.aiVehicles = aiTraffic;
    this.pedestrians = pedestrians;
    this.knockables = knockableProps;
    this.shrubGrid = shrubGrid;
    this.knockableById.clear();
    for (const kp of knockableProps) this.knockableById.set(kp.id, kp);
  }

  _resetKnockables() {
    this.disabledKnockables.clear();
    this.knockedCount = 0;
    for (const kp of this.knockables) {
      kp.knocked = false;
      kp.timer = 0;
      kp.x = kp.origX;
      kp.y = kp.origY;
      kp.z = kp.origZ;
      kp.vx = 0; kp.vy = 0; kp.vz = 0;
      kp.avx = 0; kp.avz = 0;
      if (kp.mesh) {
        kp.mesh.visible = true;
        kp.mesh.position.set(kp.origX, kp.origY, kp.origZ);
        kp.mesh.rotation.set(0, kp.origYaw || 0, 0);
      }
    }
  }

  _snapshotPrev() {
    this._prev = {
      x: this.x, y: this.y, z: this.z,
      heading: this.heading, pitch: this.pitch, roll: this.roll,
      chassisHeave: this.chassisHeave, wheelSpin: this.wheelSpin, steerAngle: this.steerAngle,
      wheelieAngle: this.wheelieAngle,
      wheelOffsets: [...this.wheelOffsets],
      charX: this.charX, charY: this.charY, charZ: this.charZ, charHeading: this.charHeading,
    };
  }

  _snapshotCurr() {
    this._curr = {
      x: this.x, y: this.y, z: this.z,
      heading: this.heading, pitch: this.pitch, roll: this.roll,
      chassisHeave: this.chassisHeave, wheelSpin: this.wheelSpin, steerAngle: this.steerAngle,
      wheelieAngle: this.wheelieAngle,
      wheelOffsets: [...this.wheelOffsets],
      charX: this.charX, charY: this.charY, charZ: this.charZ, charHeading: this.charHeading,
    };
  }

  getRenderPose() {
    const a = this.interpAlpha;
    const p = this._prev, c = this._curr;
    const lerp = THREE.MathUtils.lerp;
    // Shortest-angle heading interpolation
    let dh = ((c.heading - p.heading + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dh < -Math.PI) dh += Math.PI * 2;
    let dch = ((c.charHeading - p.charHeading + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dch < -Math.PI) dch += Math.PI * 2;
    return {
      x: lerp(p.x, c.x, a),
      y: lerp(p.y, c.y, a),
      z: lerp(p.z, c.z, a),
      heading: p.heading + dh * a,
      pitch: lerp(p.pitch, c.pitch, a),
      roll: lerp(p.roll, c.roll, a),
      chassisHeave: lerp(p.chassisHeave, c.chassisHeave, a),
      wheelSpin: lerp(p.wheelSpin, c.wheelSpin, a),
      steerAngle: lerp(p.steerAngle, c.steerAngle, a),
      wheelieAngle: lerp(p.wheelieAngle || 0, c.wheelieAngle || 0, a),
      wheelOffsets: c.wheelOffsets.map((v, idx) => lerp(p.wheelOffsets[idx], v, a)),
      charX: lerp(p.charX, c.charX, a),
      charY: lerp(p.charY, c.charY, a),
      charZ: lerp(p.charZ, c.charZ, a),
      charHeading: p.charHeading + dch * a,
    };
  }

  recoverVehicle() {
    const surf = this.surfaceSampler(this.x, this.z);
    this.y = surf.y;
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.chassisHeave = 0;
    this.chassisVelY = 0;
    this.pitch = 0;
    this.roll = 0;
    this.wheelieAngle = 0;
    this.wheelieVel = 0;
    this.frontDamage = 0;
    this.rearDamage = 0;
    this.tireSlip = 0;
    this.isDrifting = false;
    this.wheelOffsets = [0, 0, 0, 0];
    this._resetKnockables();
    this._prevGround = [surf.y, surf.y, surf.y, surf.y];
    this._snapshotPrev();
    this._snapshotCurr();
  }

  teleportTo(x, z, heading = null, clearRadius = 2.0, targetY = null) {
    const col = this.colliderGrid.resolveCircle(x, z, clearRadius, this.disabledKnockables, false, null, targetY);
    this.x = col.x;
    this.z = col.z;
    if (heading !== null) this.heading = heading;
    const surf = targetY !== null ? this.surfaceSampler(this.x, this.z, targetY + 0.85) : this.surfaceSampler(this.x, this.z);
    this.y = surf.y;
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.chassisHeave = 0;
    this.chassisVelY = 0;
    this.pitch = 0;
    this.roll = 0;
    this.wheelieAngle = 0;
    this.wheelieVel = 0;
    this.frontDamage = 0;
    this.rearDamage = 0;
    this.onFoot = false;
    this.wheelOffsets = [0, 0, 0, 0];
    this._prevGround = [surf.y, surf.y, surf.y, surf.y];
    this._snapshotPrev();
    this._snapshotCurr();
  }

  toggleEnterExit() {
    if (!this.onFoot) {
      const rightX = -Math.cos(this.heading);
      const rightZ = Math.sin(this.heading);
      let ex = this.x + rightX * 1.85;
      let ez = this.z + rightZ * 1.85;
      const col = this.colliderGrid.resolveCircle(ex, ez, 0.45);
      ex = col.x;
      ez = col.z;
      this.charX = ex;
      this.charZ = ez;
      this.charY = this.surfaceSampler(ex, ez).y;
      this.charHeading = this.heading;
      this.onFoot = true;
      this.doorOpen = 1.0;
    } else {
      const dist = Math.hypot(this.charX - this.x, this.charZ - this.z);
      if (dist <= 4.5) {
        this.onFoot = false;
        this.doorOpen = 0.0;
      }
    }
    this._snapshotPrev();
    this._snapshotCurr();
    return this.onFoot;
  }

  step(frameDt, input, spec, wetRoad = false) {
    const t0 = performance.now();
    this.lastImpact = 0;
    this.impactEvents.length = 0;
    this.shrubEvents.length = 0;
    const clampedDt = Number.isFinite(frameDt) ? Math.max(0.0, Math.min(0.05, frameDt)) : FIXED_DT;
    this.accum = Math.min(0.1, this.accum + clampedDt);

    while (this.accum >= FIXED_DT) {
      this._snapshotPrev();
      this.accum -= FIXED_DT;
      this.simTime += FIXED_DT;
      if (this.onFoot) {
        this._stepCharacter(FIXED_DT, input);
      } else {
        this._stepVehicle(FIXED_DT, input, spec, wetRoad);
      }
      this._updateKnockables(FIXED_DT);
      this._snapshotCurr();
    }
    this.interpAlpha = this.accum / FIXED_DT;
    this.physicsMs = performance.now() - t0;
  }

  _updateKnockables(dt) {
    for (let i = 0; i < this.knockables.length; i++) {
      const kp = this.knockables[i];
      if (!kp.knocked) continue;
      kp.timer += dt;
      if (kp.timer > 25.0) {
        if (kp.mesh) kp.mesh.visible = false;
        kp.knocked = false;
        continue;
      }
      kp.vy -= GRAVITY * 1.35 * dt;
      kp.x += kp.vx * dt;
      kp.y += kp.vy * dt;
      kp.z += kp.vz * dt;
      const baseOff = kp.baseOffsetY || 0;
      const floorY = this.surfaceSampler(kp.x, kp.z).y + Math.min(0.45, baseOff * 0.12);
      if (kp.y <= floorY) {
        kp.y = floorY;
        kp.vy = Math.abs(kp.vy) > 1.2 ? -kp.vy * 0.35 : 0;
        kp.vx *= Math.max(0, 1 - 4.2 * dt);
        kp.vz *= Math.max(0, 1 - 4.2 * dt);
        kp.avx *= Math.max(0, 1 - 4.5 * dt);
        kp.avz *= Math.max(0, 1 - 4.5 * dt);
      }
      if (kp.mesh) {
        kp.mesh.position.set(kp.x, kp.y, kp.z);
        kp.mesh.rotation.x += kp.avx * dt;
        kp.mesh.rotation.z += kp.avz * dt;
      }
    }
  }

  _stepCharacter(dt, input) {
    const fwd = (input.throttle > 0 ? 1 : 0) - (input.throttle < 0 ? 1 : 0);
    const turn = input.steer;
    this.charHeading += turn * 2.6 * dt;
    const walkSpeed = input.handbrake ? 5.2 : 3.2;
    if (fwd !== 0) {
      this.charX += Math.sin(this.charHeading) * fwd * walkSpeed * dt;
      this.charZ += Math.cos(this.charHeading) * fwd * walkSpeed * dt;
      const col = this.colliderGrid.resolveCircle(this.charX, this.charZ, 0.42);
      this.charX = col.x;
      this.charZ = col.z;
      this.charWalkPhase += dt * walkSpeed * 3.0;
    }
    this.charY = this.surfaceSampler(this.charX, this.charZ, this.charY + 0.70).y;
    this.doorOpen = THREE.MathUtils.lerp(this.doorOpen, 0.0, 4.0 * dt);
  }

  _applyWallResponse(nx, nz, restitution = 0.15, tangDamp = 0.94, kind = "building", hitX = this.x, hitZ = this.z) {
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) {
      const imp = -(1 + restitution) * vn;
      this.vx += imp * nx;
      this.vz += imp * nz;
      const tx = -nz, tz = nx;
      const vt = this.vx * tx + this.vz * tz;
      this.vx = (this.vx - vt * tx) + vt * tangDamp * tx;
      this.vz = (this.vz - vt * tz) + vt * tangDamp * tz;
      const impactSpeedMs = Math.abs(vn);
      const impactMag = Math.min(1.0, impactSpeedMs / 11.0);
      if (impactSpeedMs > 0.05) {
        this.lastCollisionKind = kind;
      }
      if (impactMag > 0.04) {
        this.lastImpact = Math.max(this.lastImpact, impactMag);
        this.lastImpactSpeedMs = Number(impactSpeedMs.toFixed(2));
        this.collisionCount++;
        const fwdDot = Math.sin(this.heading) * nx + Math.cos(this.heading) * nz;
        if (impactSpeedMs > 9.7) {
          if (fwdDot < -0.35) this.frontDamage = Math.min(1.0, this.frontDamage + impactMag * 0.45);
          else if (fwdDot > 0.35) this.rearDamage = Math.min(1.0, this.rearDamage + impactMag * 0.45);
        }
        this.impactEvents.push({
          x: hitX, y: this.y + 0.65, z: hitZ, nx, nz,
          speedMs: impactSpeedMs, strength: impactMag, kind,
        });
        if (this._activeSpec?.twoWheeler && impactSpeedMs > 13.3 && !this.onFoot) {
          // Severe 2W frontal crash (>48 km/h): eject rider onto curb & damp bike safely
          this.vx *= 0.15;
          this.vz *= 0.15;
          this.wheelieAngle = 0;
          this.onTwoWheelerCrash?.(impactSpeedMs, hitX, hitZ);
        }
      }
    }
  }

  _resolveDynamicCollisions(spec) {
    const playerRadius = (spec.track || 1.66) * 0.55;
    const pTotalHalf = ((spec.wheelbase || 2.68) + 1.78) * 0.5;
    const pOffset = Math.max(0.75, pTotalHalf - playerRadius);
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const mPlayer = spec.massKg || 1860;

    // 1. Player Vehicle vs AI Traffic Vehicles
    for (let i = 0; i < this.aiVehicles.length; i++) {
      const ai = this.aiVehicles[i];
      if (!ai.mesh?.visible) continue;
      const cs = ai.mesh.userData?.collisionSpec;
      const aiRad = cs ? Math.max(0.45, cs.w * 0.52) : 0.95;
      const aiHalfLen = cs ? cs.l * 0.5 : 2.0;
      const aiSpan = Math.max(0, aiHalfLen - aiRad);
      const ax = ai.mesh.position.x, az = ai.mesh.position.z;
      const maxCheck = pTotalHalf + aiHalfLen + 1.5;
      if ((this.x - ax) ** 2 + (this.z - az) ** 2 > maxCheck * maxCheck) continue;

      const aiYaw = ai.mesh.rotation.y || 0;
      const aFwdX = Math.sin(aiYaw), aFwdZ = Math.cos(aiYaw);

      for (const pEnd of [pOffset, -pOffset]) {
        const px = this.x + fwdX * pEnd;
        const pz = this.z + fwdZ * pEnd;
        for (const aEnd of [aiSpan, 0, -aiSpan]) {
          const ex = ax + aFwdX * aEnd;
          const ez = az + aFwdZ * aEnd;
          const dx = px - ex, dz = pz - ez;
          const minDist = playerRadius + aiRad;
          const d2 = dx * dx + dz * dz;
          if (d2 < minDist * minDist) {
            const d = Math.sqrt(d2) || 0.01;
            const pen = minDist - d;
            const nx = dx / d, nz = dz / d;
            const mAi = cs?.mass || 1200;
            const pShare = mAi / (mPlayer + mAi);
            const aShare = mPlayer / (mPlayer + mAi);
            this.x += nx * pen * pShare;
            this.z += nz * pen * pShare;
            if (this.onAiCollision) {
              this.onAiCollision(ai, this, spec);
            } else if (ai.bumpX !== undefined) {
              ai.bumpX -= nx * pen * aShare;
              ai.bumpZ -= nz * pen * aShare;
              ai.stunTimer = Math.max(ai.stunTimer || 0, 1.4);
            }
            this._applyWallResponse(nx, nz, 0.28, 0.92, cs?.kind || "traffic_vehicle", 0.5 * (px + ex), 0.5 * (pz + ez));
          }
        }
      }
    }

    // 2. Player Vehicle vs Pedestrians (prevent phantom pass-through)
    for (let i = 0; i < this.pedestrians.length; i++) {
      const ped = this.pedestrians[i];
      const dx = ped.x - this.x, dz = ped.z - this.z;
      const minD = playerRadius + 0.55;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2) || 0.01;
        const pen = minD - d;
        ped.x += (dx / d) * (pen + 0.15);
        ped.z += (dz / d) * (pen + 0.15);
        ped.dir = -ped.dir;
      }
    }
  }

  _stepVehicle(dt, input, spec, wetRoad) {
    this._activeSpec = spec;
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = -fwdZ; // -X in local +Z forward (RHD right side)
    const rightZ = fwdX;

    let vForward = this.vx * fwdX + this.vz * fwdZ;
    let vLateral = this.vx * rightX + this.vz * rightZ;
    const speedAbs = Math.abs(vForward);

    // 4-Corner Surface Contact & Tire Grip Query
    const halfWb = spec.wheelbase * 0.5;
    const halfTr = spec.track * 0.5;
    // Exact order matching scorpio.js wheelCoords: FL (+track/2 in local +X -> -rightX? wait!)
    // Local +X in world frame when heading=0 (+Z fwd): cross(up(0,1,0), fwd(0,0,1)) = (+1, 0, 0).
    // Note: rightX = -fwdZ = -cos(h) -> local -X! So local +X is (-rightX, -rightZ)!
    const localLeftX = fwdZ, localLeftZ = -fwdX;
    const corners = spec.wheels === 2
      ? [[0, halfWb], [0, -halfWb]]
      : (spec.wheels === 3
          ? [[0, halfWb], [-halfTr, -halfWb], [halfTr, -halfWb]]
          : [[-halfTr, halfWb], [halfTr, halfWb], [-halfTr, -halfWb], [halfTr, -halfWb]]);

    let avgGround = 0;
    let avgFriction = 0;
    const gHeights = [];
    const cornerPos = [];
    for (let i = 0; i < corners.length; i++) {
      const [lx, lz] = corners[i];
      // Transform local (lx, lz) with local +X = (localLeftX, localLeftZ) and local +Z = (fwdX, fwdZ)
      const wx = this.x + fwdX * lz + localLeftX * lx;
      const wz = this.z + fwdZ * lz + localLeftZ * lx;
      // Strict local raycast origin: chassisCenterY (= y + 0.85 m) + 0.45 m ceiling
      const surf = this.surfaceSampler(wx, wz, this.y + 0.85);
      gHeights.push(surf.y);
      cornerPos.push({ wx, wz, surf });
      avgGround += surf.y / corners.length;
      avgFriction += surf.friction / corners.length;
    }

    // Query TIA Airport Surface Material physics (Runway vs Concrete Apron vs Turf Strip)
    const cProbe = this.surfaceSampler(this.x, this.z, this.y + 0.85);
    const swCenter = toRunwaySW(this.x, this.z);
    const tiaMat = classifyTIASurfaceMaterial(this.x, this.z, cProbe.kind, swCenter.s, swCenter.w);
    this.lastTiaSurfaceType = tiaMat ? tiaMat.surfaceType : null;
    this.lastTiaRollingDrag = tiaMat ? tiaMat.rollingDrag : 0.015;

    // GTA V Handling: speed-sensitive steering curve, key-held-only acceleration, & exponential coasting
    const steerLockRad = THREE.MathUtils.degToRad(spec.steerLockDeg ?? 34);
    const steerScale = THREE.MathUtils.lerp(1.0, 0.34, THREE.MathUtils.clamp(speedAbs / 36.0, 0, 1));
    const targetSteer = THREE.MathUtils.clamp(input.steer || 0, -1, 1) * steerLockRad * steerScale;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, 9.5 * dt);

    // Transmission & RPM curve (clean 820 RPM idle when parked/coasting)
    const speedKmh = speedAbs * 3.6;
    if (vForward < -0.5) {
      this.gear = -1;
    } else {
      const thresholds = [0, 22, 46, 74, 108, 140];
      this.gear = 1;
      for (let g = 1; g < thresholds.length; g++) {
        if (speedKmh >= thresholds[g]) this.gear = g + 1;
      }
    }
    const effAccel = input.accel !== undefined ? Math.max(0, input.accel) : Math.max(0, input.throttle || 0);
    const effBrakeRev = input.brakeOrReverse !== undefined ? Math.max(0, input.brakeOrReverse) : Math.max(0, -(input.throttle || 0));
    const gearMax = [26, 48, 76, 108, 142, 178][Math.max(0, this.gear - 1)] || 48;
    const targetRpm = 825 + THREE.MathUtils.clamp(speedKmh / gearMax, 0, 1) * 3100 + effAccel * 380;
    this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, 9.0 * dt);

    const surfaceGrip = tiaMat
      ? (wetRoad ? tiaMat.wetGrip : tiaMat.dryGrip)
      : avgFriction * (wetRoad ? 0.76 : 1.0);
    const extraRollingDrag = tiaMat ? tiaMat.rollingDrag : 0.015;
    const maxMs = spec.maxKmh / 3.6;
    const revMaxMs = (spec.reverseMaxKmh ?? 36) / 3.6;
    const gearMult = [1.48, 1.26, 1.06, 0.88, 0.74, 0.62][Math.max(0, this.gear - 1)] || 1.0;
    const torqueCurve = 0.82 + 0.26 * Math.sin(THREE.MathUtils.clamp((this.rpm - 800) / 3000, 0, 1) * Math.PI);
    const engineAccel = ((spec.peakTorqueNm * 3.85) / spec.massKg) * torqueCurve * gearMult * 3.45;

    const isAccelerating = effAccel > 0.001 && !input.handbrake;
    const isBraking = input.handbrake || (effBrakeRev > 0.001 && vForward > 0.35);
    const isReversing = !input.handbrake && effBrakeRev > 0.001 && vForward <= 0.35;

    if (input.handbrake) {
      const decel = (spec.handbrakeDecel ?? 11.5) * surfaceGrip;
      if (Math.abs(vForward) <= decel * dt) vForward = 0.0;
      else vForward -= Math.sign(vForward) * decel * dt;
    } else if (isAccelerating) {
      if (vForward < maxMs) {
        vForward = Math.min(maxMs, vForward + effAccel * engineAccel * surfaceGrip * dt);
      }
      // Gentle aero drag above highway speed
      vForward -= Math.sign(vForward) * (spec.aeroDrag ?? 0.0022) * 0.22 * vForward * vForward * dt;
    } else if (isBraking) {
      const decel = effBrakeRev * (spec.brakeDecel ?? 16.0) * surfaceGrip;
      vForward = Math.max(0.0, vForward - decel * dt);
    } else if (isReversing) {
      if (vForward > -revMaxMs) {
        vForward = Math.max(-revMaxMs, vForward - effBrakeRev * (engineAccel * 0.56) * surfaceGrip * dt);
      }
    } else {
      // Exact framerate-independent exponential coasting speed decay + surface rolling drag (stronger on turf!)
      const aeroTerm = (spec.aeroDrag ?? 0.0022) * Math.abs(vForward);
      const turfDrag = Math.max(0, extraRollingDrag - 0.014) * 18.0;
      const effectiveDecayK = (spec.coastDecayK ?? 0.35) + aeroTerm + turfDrag;
      vForward *= Math.exp(-effectiveDecayK * dt);
      if (Math.abs(vForward) < 0.35) {
        vForward *= Math.exp(-7.5 * dt);
        if (Math.abs(vForward) < 0.04) vForward = 0.0;
      }
    }
    if (isAccelerating && extraRollingDrag > 0.03) {
      // Heavy soft-soil / turf rolling resistance while driving off runway onto 60m strip / 240m RESA
      vForward *= Math.exp(-(extraRollingDrag - 0.015) * 6.5 * dt);
    }

    if (Math.abs(vForward) > 0.12) {
      const yawRate = (vForward / spec.wheelbase) * Math.tan(this.steerAngle);
      this.heading += yawRate * dt;
    }
    const baseLatGrip = wetRoad ? (spec.latGripWet ?? 5.8) : (spec.latGripDry ?? 8.2);
    const latGrip = (input.handbrake ? (spec.driftLatGrip ?? 2.2) : baseLatGrip) * avgFriction;
    vLateral *= Math.exp(-latGrip * dt);

    const nFwdX = Math.sin(this.heading);
    const nFwdZ = Math.cos(this.heading);
    const nRightX = -nFwdZ;
    const nRightZ = nFwdX;
    this.vx = nFwdX * vForward + nRightX * vLateral;
    this.vz = nFwdZ * vForward + nRightZ * vLateral;

    // Tire slip ratio & handbrake drift state for skidmarks, smoke & screech SFX
    const latSlip = Math.abs(vLateral) / Math.max(2.5, speedAbs);
    const brakeSlip = (input.handbrake && speedAbs > 3.5) ? 0.65 : (input.throttle < 0 && vForward > 4.0 ? 0.35 : 0);
    this.tireSlip = THREE.MathUtils.clamp(latSlip * 1.45 + brakeSlip, 0, 1);
    this.isDrifting = this.tireSlip > 0.28 && speedAbs > 3.5;

    const prevX = this.x;
    const prevZ = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Continuous Collision Detection (CCD) midpoint sweep when moving fast so tires/bumper never tunnel thin barricades
    const speedMag = Math.hypot(this.vx, this.vz);
    if (speedMag * dt > 0.30) {
      const midCol = this.colliderGrid.resolveVehicleHull(
        0.5 * (prevX + this.x), 0.5 * (prevZ + this.z), this.heading, spec, this.disabledKnockables, speedMag >= 4.5, this.y
      );
      if (midCol.hit) {
        this.x = midCol.x;
        this.z = midCol.z;
        this._applyWallResponse(midCol.nx, midCol.nz, 0.15, 0.94, midCol.hitKind, midCol.hitX, midCol.hitZ);
      }
    }
    // Multi-body static hull collision + Knockable Prop launch (>= 4.5 m/s)
    const col = this.colliderGrid.resolveVehicleHull(
      this.x, this.z, this.heading, spec, this.disabledKnockables, speedMag >= 4.5, this.y
    );
    if (col.knockedOut && col.knockedOut.length) {
      for (const kHit of col.knockedOut) {
        if (this.disabledKnockables.has(kHit.id)) continue;
        this.disabledKnockables.add(kHit.id);
        this.knockedCount++;
        const kp = this.knockableById.get(kHit.id);
        if (kp) {
          kp.knocked = true;
          kp.timer = 0;
          kp.vx = this.vx * 1.25 - kHit.nx * 3.5;
          kp.vz = this.vz * 1.25 - kHit.nz * 3.5;
          kp.vy = Math.min(7.5, 2.8 + speedMag * 0.28);
          kp.avx = (this.vz >= 0 ? 1 : -1) * (4.0 + speedMag * 0.35);
          kp.avz = -(this.vx >= 0 ? 1 : -1) * (4.0 + speedMag * 0.35);
        }
        this.vx *= 0.90;
        this.vz *= 0.90;
        this.lastImpact = Math.max(this.lastImpact, 0.48);
        this.lastImpactSpeedMs = Number(speedMag.toFixed(2));
        this.lastCollisionKind = kHit.kind || "prop";
        this.collisionCount++;
        this.impactEvents.push({
          x: kHit.x, y: this.y + 0.8, z: kHit.z,
          nx: -kHit.nx, nz: -kHit.nz, speedMs: speedMag, strength: 0.55, kind: kHit.kind || "prop",
        });
      }
    }
    if (col.hit) {
      this.x = col.x;
      this.z = col.z;
      this._applyWallResponse(col.nx, col.nz, 0.15, 0.94, col.hitKind, col.hitX, col.hitZ);
    }

    // Elevated Flyover / MSE Ramp Upper Jersey Barriers (active ONLY when vehicle sits on elevated deck/ramp)
    if (this.upperBarriers.length > 0) {
      const pRad = (spec.track || 1.66) * 0.52;
      const pHalf = ((spec.wheelbase || 2.68) + 1.5) * 0.5;
      const pOff = Math.max(0.65, pHalf - pRad);
      for (let bi = 0; bi < this.upperBarriers.length; bi++) {
        const ub = this.upperBarriers[bi];
        if (this.y < ub.minY || (ub.maxY !== undefined && this.y > ub.maxY + 1.2)) continue;
        const maxD = pHalf + Math.hypot(ub.w * 0.5, ub.d * 0.5) + 0.5;
        if ((this.x - ub.x) ** 2 + (this.z - ub.z) ** 2 > maxD * maxD) continue;
        const cos = Math.cos(-ub.rot), sin = Math.sin(-ub.rot);
        const hw = ub.w * 0.5, hd = ub.d * 0.5;
        for (const end of [pOff, -pOff]) {
          const cx = this.x + nFwdX * end;
          const cz = this.z + nFwdZ * end;
          const dx = cx - ub.x, dz = cz - ub.z;
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;
          const qx = THREE.MathUtils.clamp(lx, -hw, hw);
          const qz = THREE.MathUtils.clamp(lz, -hd, hd);
          const rx = lx - qx, rz = lz - qz;
          const d2 = rx * rx + rz * rz;
          if (d2 < pRad * pRad) {
            const d = Math.sqrt(d2) || 0.001;
            const pen = pRad - d;
            const lnx = rx / d, lnz = rz / d;
            const wnx = lnx * cos + lnz * sin;
            const wnz = -lnx * sin + lnz * cos;
            this.x += wnx * pen;
            this.z += wnz * pen;
            this._applyWallResponse(wnx, wnz, 0.14, 0.94, ub.kind || "flyover_barrier", cx - wnx * pRad, cz - wnz * pRad);
          }
        }
      }
    }

    // Dynamic vehicle-to-vehicle and vehicle-to-pedestrian collisions
    this._resolveDynamicCollisions(spec);

    // Interactive drive-through median shrubs/hedges (gentle drag + leaf/petal scatter)
    if (this.shrubGrid) {
      const sh = this.shrubGrid.queryContact(this.x, this.z, 1.05, this.simTime);
      if (sh.hit) {
        this.vx *= Math.max(0.85, 1.0 - 2.4 * dt);
        this.vz *= Math.max(0.85, 1.0 - 2.4 * dt);
        if (sh.emitBurst) {
          this.shrubHitCount++;
          this.shrubEvents.push(sh);
        }
      }
    }

    // Re-sample 4 wheel corners + center safety floor so tire bottoms lock strictly onto final rendered surface!
    const centerSurf = this.surfaceSampler(this.x, this.z, this.y + 0.85);
    const nLeftX = nFwdZ, nLeftZ = -nFwdX;
    avgGround = 0;
    for (let i = 0; i < corners.length; i++) {
      const [lx, lz] = corners[i];
      const wx = this.x + nFwdX * lz + nLeftX * lx;
      const wz = this.z + nFwdZ * lz + nLeftZ * lx;
      const surf = this.surfaceSampler(wx, wz, this.y + 0.85);
      // Keep wheels supported cleanly near road edges & depress terrain spikes smoothly
      const clampedCornerY = centerSurf.kind !== "terrain" && (Math.abs(surf.y - centerSurf.y) > 0.24 || surf.kind === "terrain")
        ? centerSurf.y + THREE.MathUtils.clamp(surf.y - centerSurf.y, -0.18, 0.18)
        : surf.y;
      gHeights[i] = clampedCornerY;
      cornerPos[i] = { wx, wz, surf: { ...surf, y: clampedCornerY } };
      avgGround += clampedCornerY / corners.length;
    }
    avgGround = Math.max(avgGround, centerSurf.y - 0.02);
    // Strict Wheel Jounce Floor: guarantee NO wheel can ever sink beneath solid road/curb/sidewalk geometry!
    const maxJounce = 0.24;
    const maxDroop = 0.26;
    for (let i = 0; i < gHeights.length; i++) {
      if (gHeights[i] - maxJounce > avgGround) avgGround = gHeights[i] - maxJounce;
    }
    if (tiaMat && speedMag > 0.8) {
      const microBump = evaluateTIASurfaceMicroBump(tiaMat, swCenter.s, swCenter.w, speedMag);
      avgGround += microBump;
      if (tiaMat.kickupKind === "turf" && speedMag > 2.2) this.turfKickupCount++;
      else if (wetRoad && speedMag > 4.5) this.wetSprayCount++;
    }

    // Unsprung axle elevation (`this.y`): hard ground clamp uphill + safety floor preventing falling below roads
    const prevAvg = this.y;
    if (avgGround >= this.y - 0.015) {
      const stepUp = avgGround - this.y;
      this.y = avgGround;
      this.vy = 0;
      if (stepUp > 0.004) {
        this.chassisVelY -= Math.min(1.4, stepUp * 14.0);
      }
    } else {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= avgGround) {
        const landSpeed = -this.vy;
        this.y = avgGround;
        this.vy = 0;
        if (landSpeed > 0.35) this.chassisVelY -= Math.min(1.8, landSpeed * 0.5);
      }
    }
    // Hard Anti-Burial Safety Invariant: car can NEVER sink > 2 cm below exact rendered floor (strictly <= chassisCenterY + 0.45 m so parking roofs never pull upward!)
    if (this.renderedGround) {
      const topHit = this.renderedGround.queryHighestBelow(this.x, this.z, this.y + 1.30);
      if (topHit && this.y < topHit.y - 0.005) {
        this.y = topHit.y;
        this.vy = Math.max(0, this.vy);
        this.buriedCorrections++;
      }
    }
    if (this.y < centerSurf.y) {
      this.y = centerSurf.y;
      this.vy = Math.max(0, this.vy);
    }

    // Mass-derived quarter-car spring stiffness & critical damping (staticSag = 0.08 m, zeta = 0.42)
    const mW = (spec.massKg || 1860) / (spec.wheels || 4);
    const kSpring = (mW * GRAVITY) / 0.08;
    const cDamp = 2.0 * 0.42 * Math.sqrt(kSpring * mW);
    const bumpDelta = avgGround - prevAvg;
    const heaveAccel = (-kSpring * this.chassisHeave - cDamp * this.chassisVelY) / mW - bumpDelta * 4.0;
    this.chassisVelY += heaveAccel * dt;
    this.chassisHeave += this.chassisVelY * dt;
    if (this.chassisHeave < -0.085) {
      this.chassisHeave = -0.085;
      this.chassisVelY = Math.max(0, this.chassisVelY);
    } else if (this.chassisHeave > 0.095) {
      this.chassisHeave = 0.095;
      this.chassisVelY = Math.min(0, this.chassisVelY);
    }

    // Anti-roll stabilized dynamic body roll & pitch (clamped +/-0.22 rad so steep curbs never flip chassis!)
    const fGround = spec.wheels <= 3 ? gHeights[0] : 0.5 * (gHeights[0] + gHeights[1]);
    const rGround = spec.wheels === 2 ? gHeights[1] : (spec.wheels === 3 ? 0.5 * (gHeights[1] + gHeights[2]) : 0.5 * (gHeights[2] + gHeights[3]));
    const lGround = spec.wheels === 2 ? avgGround : (spec.wheels === 3 ? gHeights[2] : 0.5 * (gHeights[1] + gHeights[3]));
    const rtGround = spec.wheels === 2 ? avgGround : (spec.wheels === 3 ? gHeights[1] : 0.5 * (gHeights[0] + gHeights[2]));

    const terrainPitch = THREE.MathUtils.clamp(Math.atan2(rGround - fGround, spec.wheelbase), -0.22, 0.22);
    const terrainRoll = spec.wheels === 2 ? 0 : THREE.MathUtils.clamp(Math.atan2(lGround - rtGround, spec.track), -0.22, 0.22);
    const dynPitch = -input.throttle * 0.024 + (input.handbrake ? 0.026 : 0);
    // Two-wheelers execute dynamic counter-steer corner lean up to +/- 34 deg (0.593 rad), auto-uprighting cleanly at 0 km/h
    const dynRoll = spec.wheels === 2
      ? THREE.MathUtils.clamp(-this.steerAngle * Math.min(1, speedAbs / 6.5) * 1.18, -0.593, 0.593)
      : this.steerAngle * Math.min(1, speedAbs / 16.0) * 0.072;

    this.pitch = THREE.MathUtils.lerp(this.pitch, terrainPitch + dynPitch, 11 * dt);
    this.roll = THREE.MathUtils.lerp(this.roll, terrainRoll + dynRoll, (spec.wheels === 2 ? 8.5 : 11) * dt);

    // Controllable Two-Wheeler Wheelie Mechanic (Shift + Acceleration)
    this.wheelieScrape = false;
    if (spec.wheels === 2) {
      const targetW = (input.wheelie && effAccel > 0.2 && vForward > 1.5)
        ? (spec.bikeStyle === "dio" ? 0.24 : 0.46)
        : 0.0;
      this.wheelieAngle = THREE.MathUtils.lerp(this.wheelieAngle, targetW, (targetW > 0 ? 4.8 : 7.5) * dt);
      if (this.wheelieAngle > 0.42) {
        this.wheelieScrape = true;
        if (Math.random() < 0.35) {
          this.impactEvents.push({
            x: this.x - nFwdX * halfWb, y: this.y + 0.12, z: this.z - nFwdZ * halfWb,
            nx: 0, nz: 0, speedMs: 3.0, strength: 0.16, kind: "wheelie_scrape",
          });
        }
      }
    } else {
      this.wheelieAngle = 0;
    }
    if (!Number.isFinite(this.pitch)) this.pitch = 0;
    if (!Number.isFinite(this.roll)) this.roll = 0;
    this.wheelSpin += (vForward / spec.wheelRadius) * dt;

    // Exact per-wheel tire contact lock: wheels remain strictly inside wheel arches
    for (let i = 0; i < corners.length; i++) {
      const exactOff = gHeights[i] - this.y;
      const clampedOff = THREE.MathUtils.clamp(exactOff, -0.26, 0.24);
      this.wheelOffsets[i] = clampedOff;
      const tireBottomY = this.y + clampedOff;
      this.wheelDebug[i] = {
        wx: cornerPos[i].wx,
        wz: cornerPos[i].wz,
        surfY: gHeights[i],
        tireBottomY,
        penetrationM: Math.max(0, gHeights[i] - tireBottomY),
        kind: cornerPos[i].surf.kind,
        comp: THREE.MathUtils.clamp(clampedOff - this.chassisHeave, -0.14, 0.14),
      };
      this._prevGround[i] = gHeights[i];
    }
    this.doorOpen = THREE.MathUtils.lerp(this.doorOpen, 0.0, 5.0 * dt);
  }
}
