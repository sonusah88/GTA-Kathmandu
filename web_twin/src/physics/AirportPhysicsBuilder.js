import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * 1:1 Multi-Level Tribhuvan International Airport (VNKT) Physics Builder:
 * - Breakable Inner Airside Chain-Link Fence (solid < 55 km/h; snaps flat >= 55 km/h -> 3-Star Wanted!)
 * - Articulated Automatic Security Boom Gates (lift smoothly <= 25 km/h; snap off hinge if rammed!)
 * - Sleeping Dynamic Airport Props (luggage trolleys, water-filled chicanes, cones, exit bollards)
 * - Overhead Canopies / Golden Gate Lintels / Parking Ceiling Slabs / Hangar Roofs (zero roof-snapping!)
 */
export class AirportPhysicsSystem {
  constructor({
    scene,
    grp,
    surfaceSys,
    colliderGrid,
    fromRunwaySW,
    runwayElevationAtS,
    terrainSampler,
    rwyYaw,
  }) {
    this.scene = scene;
    this.grp = grp;
    this.surfaceSys = surfaceSys;
    this.colliderGrid = colliderGrid;
    this.fromRunwaySW = fromRunwaySW;
    this.runwayElevationAtS = runwayElevationAtS;
    this.terrainSampler = terrainSampler;
    this.rwyYaw = rwyYaw;

    this.fencePanels = [];       // Inner chain-link 12m breakable panels
    this.fenceInstRefs = [];     // { inst, baseMat4, childMatrixWorld }
    this.boomGates = [];         // Articulated automatic security boom gates
    this.sleepingProps = [];     // Water chicanes, luggage trolleys, cones, bollards
    this.upperCeilingDecks = []; // Overhead roofs / canopies / parking deck ceiling slabs
    this.parkedAirlinerZones = [];

    this._dummy = new THREE.Object3D();
    this._tmpMat = new THREE.Matrix4();
    this._waterBurstPool = [];
    this.lastBreachTime = -10;
    this.breachedFenceCount = 0;
    this.snappedBoomCount = 0;
    this.knockedPropCount = 0;
    this.waterSplashCount = 0;
  }

  registerFenceVisualInst(inst, childWorldMatrix, panelBaseMats, panelCoords) {
    this.fenceInstRefs.push({ inst, childWorldMatrix, panelBaseMats });
    if (this.fencePanels.length === 0 && panelCoords?.length) {
      for (let i = 0; i < panelCoords.length; i++) {
        const pc = panelCoords[i];
        this.fencePanels.push({
          idx: i,
          x: pc.x,
          y: pc.y,
          z: pc.z,
          yaw: pc.yaw,
          len: pc.len || 12.0,
          broken: false,
          breakProgress: 0,
        });
      }
    }
  }

  registerBoomGate(bm) {
    this.boomGates.push({
      ...bm,
      angle: 0,
      broken: false,
      armedOpen: false,
      brokenProp: null,
      beepCooldown: 0,
    });
  }

  registerParkedAirliner(x, z, w, d, rot) {
    this.parkedAirlinerZones.push({ x, z, w, d, rot });
  }

  /**
   * Spawns sleeping dynamic airport props across approach boulevard, departures & arrivals plazas.
   * All bodies remain asleep (0 simulation cost) until within 60m or impacted.
   */
  spawnSleepingProps() {
    const vColMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
    const bakePropGeo = (parts) => {
      const geos = [];
      const tmpC = new THREE.Color();
      for (const [rawG, tx, ty, tz, hex, rz = 0] of parts) {
        const g = rawG.index ? rawG.toNonIndexed() : rawG.clone();
        if (rz) g.rotateZ(rz);
        g.translate(tx, ty, tz);
        const cnt = g.attributes.position.count;
        const arr = new Float32Array(cnt * 3);
        tmpC.setHex(hex);
        for (let k = 0; k < cnt; k++) { arr[k * 3] = tmpC.r; arr[k * 3 + 1] = tmpC.g; arr[k * 3 + 2] = tmpC.b; }
        g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
        if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(cnt * 2), 2));
        geos.push(g);
      }
      return mergeGeometries(geos, false);
    };
    const chicaneGeo = bakePropGeo([
      [new THREE.BoxGeometry(1.75, 0.92, 0.56), 0, 0.46, 0, 0xdc2626],
      [new THREE.CylinderGeometry(0.10, 0.10, 0.12, 6), 0.55, 0.96, 0, 0x1e293b],
    ]);
    const trolleyGeo = bakePropGeo([
      [new THREE.BoxGeometry(0.66, 0.08, 1.05), 0, 0.24, 0, 0xcbd5e1],
      [new THREE.BoxGeometry(0.62, 0.42, 0.65), 0, 0.72, 0.12, 0x94a3b8],
      [new THREE.CylinderGeometry(0.03, 0.03, 0.60, 6), 0, 1.04, -0.45, 0xdc2626, Math.PI * 0.5],
    ]);
    const bollardGeo = bakePropGeo([
      [new THREE.CylinderGeometry(0.09, 0.11, 0.92, 6), 0, 0.46, 0, 0xfacc15],
      [new THREE.CylinderGeometry(0.095, 0.095, 0.20, 6), 0, 0.66, 0, 0x1e293b],
    ]);
    const coneGeo = bakePropGeo([
      [new THREE.ConeGeometry(0.24, 0.72, 8), 0, 0.36, 0, 0xf97316],
      [new THREE.BoxGeometry(0.46, 0.05, 0.46), 0, 0.025, 0, 0x1e293b],
    ]);

    const addProp = (kind, geo, s, w, yOverride, yawOff, radius, mass, dragCoef, bounce, isWater = false) => {
      const p = this.fromRunwaySW(s, w);
      const surfY = yOverride !== null ? yOverride : this.surfaceSys.sampleSurface(p.x, p.z).y;
      const yaw = this.rwyYaw + yawOff;
      const mesh = new THREE.Mesh(geo, vColMat);
      mesh.position.set(p.x, surfY, p.z);
      mesh.rotation.set(0, yaw, 0);
      this.grp.add(mesh);

      const id = `tia_prop_${this.sleepingProps.length}`;
      this.sleepingProps.push({
        id, kind, mesh, origX: p.x, origY: surfY, origZ: p.z, origYaw: yaw,
        x: p.x, y: surfY, z: p.z, yaw, vx: 0, vy: 0, vz: 0, avX: 0, avY: 0, avZ: 0, rx: 0, rz: 0,
        radius, mass, dragCoef, bounce, isWater, asleep: true, awakeTimer: 0, hitCount: 0,
      });
    };

    for (let i = 0; i < 6; i++) {
      const s = 1412 + i * 24;
      const w = i % 2 === 0 ? -198 : -208;
      addProp("water_chicane", chicaneGeo, s, w, null, 0.15, 0.92, 240, 6.2, 0.12, true);
    }
    for (const [s, w, yVal] of [
      [1728, -206, 23.54], [1748, -206, 23.54], [1788, -206, 23.54],
      [1545, -248, 17.04], [1568, -248, 17.04], [1586, -248, 17.04],
      [2160, -214, 26.04], [2200, -214, 26.04],
    ]) {
      addProp("luggage_trolley", trolleyGeo, s, w, yVal, 0.4, 0.62, 32, 1.35, 0.25, false);
    }
    for (let i = 0; i < 6; i++) {
      addProp("exit_bollard", bollardGeo, 1506 + i * 11, -227, null, 0, 0.35, 18, 4.0, 0.35, false);
    }
    for (let i = 0; i < 8; i++) {
      addProp("safety_cone", coneGeo, 1650 + i * 48, -158, null, 0, 0.34, 6, 4.5, 0.32, false);
    }
  }

  getActiveDynamicBodyCount() {
    let n = 0;
    for (let i = 0; i < this.sleepingProps.length; i++) {
      if (!this.sleepingProps[i].asleep) n++;
    }
    for (let i = 0; i < this.boomGates.length; i++) {
      if (this.boomGates[i].brokenProp && !this.boomGates[i].brokenProp.asleep) n++;
    }
    return n;
  }

  resetAllInteractive() {
    for (const pr of this.sleepingProps) {
      pr.asleep = true;
      pr.x = pr.origX; pr.y = pr.origY; pr.z = pr.origZ;
      pr.vx = pr.vy = pr.vz = pr.avX = pr.avY = pr.avZ = pr.rx = pr.rz = 0;
      pr.yaw = pr.origYaw;
      pr.mesh.position.set(pr.origX, pr.origY, pr.origZ);
      pr.mesh.rotation.set(0, pr.origYaw, 0);
    }
    for (const fp of this.fencePanels) {
      fp.broken = false;
      fp.breakProgress = 0;
      this._updateFencePanelMatrix(fp, 0);
    }
    for (const bm of this.boomGates) {
      bm.broken = false;
      bm.angle = 0;
      if (bm.armMesh) bm.armMesh.visible = true;
      if (bm.brokenProp) {
        this.grp.remove(bm.brokenProp.mesh);
        bm.brokenProp = null;
      }
    }
  }

  _updateFencePanelMatrix(fp, tiltRad) {
    this._dummy.position.set(fp.x, fp.y, fp.z);
    this._dummy.rotation.set(tiltRad, fp.yaw, 0);
    this._dummy.scale.set(1.0, 1.18, 1.0);
    this._dummy.updateMatrix();
    for (const ref of this.fenceInstRefs) {
      this._tmpMat.multiplyMatrices(this._dummy.matrix, ref.childWorldMatrix);
      ref.inst.setMatrixAt(fp.idx, this._tmpMat);
      ref.inst.instanceMatrix.needsUpdate = true;
    }
  }

  _resolveHorizontalCollision(phys, spec, vx, vz, speedMs, vfx, audio, policeSys) {
    if (phys.onFoot) return;
    const pRad = (spec.track || 1.7) * 0.54;
    const pHalfL = ((spec.wheelbase || 2.7) + 1.7) * 0.5;
    const fwdX = Math.sin(phys.heading), fwdZ = Math.cos(phys.heading);

    // 1. Inner Airside Breakable Chain-Link Fence (55 km/h = 15.27 m/s breach threshold!)
    for (let i = 0; i < this.fencePanels.length; i++) {
      const fp = this.fencePanels[i];
      if (fp.broken) continue;
      if ((phys.x - fp.x) ** 2 + (phys.z - fp.z) ** 2 > 110) continue;

      const axX = Math.cos(fp.yaw), axZ = -Math.sin(fp.yaw);
      const azX = Math.sin(fp.yaw), azZ = Math.cos(fp.yaw);
      const hw = fp.len * 0.5, hd = 0.28;
      let hitPanel = false;
      for (const endOff of [pHalfL - pRad, 0, -(pHalfL - pRad)]) {
        const px = phys.x + fwdX * endOff, pz = phys.z + fwdZ * endOff;
        const dx = px - fp.x, dz = pz - fp.z;
        const lx = dx * axX + dz * axZ;
        const lz = dx * azX + dz * azZ;
        const qx = THREE.MathUtils.clamp(lx, -hw, hw);
        const qz = THREE.MathUtils.clamp(lz, -hd, hd);
        const rx = lx - qx, rz = lz - qz;
        const d2 = rx * rx + rz * rz;
        if (d2 < pRad * pRad) {
          hitPanel = true;
          const breachSpeed = (spec.massKg || 1800) >= 1800 ? 13.8 : 15.28; // ~50-55 km/h
          if (speedMs >= breachSpeed) {
            fp.broken = true;
            fp.breakProgress = 0.01;
            this.breachedFenceCount++;
            this._updateFencePanelMatrix(fp, 1.42); // Knocked flat onto tarmac!
            phys.vx *= 0.78;
            phys.vz *= 0.78;
            phys.lastImpact = Math.max(phys.lastImpact || 0, 0.78);
            phys.lastImpactSpeedMs = Number(speedMs.toFixed(2));
            phys.lastCollisionKind = "tia_chainlink_breach";
            phys.collisionCount++;
            vfx?.emitSparks?.(px, phys.y + 0.9, pz, -fwdX, -fwdZ, 26, 1.4);
            vfx?.emitDustOrSmoke?.(px, phys.y + 0.3, pz, 10, false, 1.6);
            audio?.playImpact?.(0.85, "guardrail");
            if (policeSys && policeSys.wantedLevel < 3) {
              policeSys.setWantedLevel(3, "TIA Airside Perimeter Breach");
            }
          } else {
            // Solid wire rebound + rattle below breach speed
            const d = Math.sqrt(d2) || 0.001;
            const pen = pRad - d;
            const lnx = rx / d, lnz = rz / d;
            const wnx = lnx * axX + lnz * azX;
            const wnz = lnx * axZ + lnz * azZ;
            phys.x += wnx * pen;
            phys.z += wnz * pen;
            phys._applyWallResponse(wnx, wnz, 0.25, 0.90, "tia_chainlink_fence", px, pz);
            vfx?.emitSparks?.(px, phys.y + 0.8, pz, wnx, wnz, 8, 0.6);
          }
          break;
        }
      }
      if (hitPanel) break;
    }

    // 2. Physically Articulated Security Boom Gates (smooth open <= 25 km/h; snap off > 25 km/h!)
    for (let bi = 0; bi < this.boomGates.length; bi++) {
      const bm = this.boomGates[bi];
      if (bm.broken || bm.angle > 0.68) continue;
      const dx = phys.x - bm.x, dz = phys.z - bm.z;
      if (dx * dx + dz * dz > 42) continue;

      const axX = Math.cos(bm.yaw), axZ = -Math.sin(bm.yaw);
      const azX = Math.sin(bm.yaw), azZ = Math.cos(bm.yaw);
      // Arm center lies +2.6m along gate local +X
      const lx = dx * axX + dz * axZ - 2.6;
      const lz = dx * azX + dz * azZ;
      const qx = THREE.MathUtils.clamp(lx, -2.55, 2.55);
      const qz = THREE.MathUtils.clamp(lz, -0.24, 0.24);
      const rx = lx - qx, rz = lz - qz;
      const d2 = rx * rx + rz * rz;
      if (d2 < pRad * pRad) {
        if (speedMs > 6.95) { // > 25 km/h snaps the wooden/aluminum boom bar off its hinge!
          bm.broken = true;
          this.snappedBoomCount++;
          if (bm.armMesh) bm.armMesh.visible = false;
          // Launch broken red-and-white bar flying!
          const flyMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.06, 5.1, 8),
            bm.armMesh?.material || new THREE.MeshStandardMaterial({ color: 0xdc2626 })
          );
          flyMesh.rotation.z = Math.PI * 0.5;
          const wrapG = new THREE.Group();
          wrapG.add(flyMesh);
          const barY = phys.y + 0.95;
          wrapG.position.set(bm.x, barY, bm.z);
          this.grp.add(wrapG);
          bm.brokenProp = {
            mesh: wrapG,
            x: bm.x, y: barY, z: bm.z,
            vx: phys.vx * 1.15 + (Math.random() - 0.5) * 3.0,
            vy: 3.4 + speedMs * 0.18,
            vz: phys.vz * 1.15 + (Math.random() - 0.5) * 3.0,
            avX: 6.5, avY: 9.2, avZ: -5.4,
            rx: 0, yaw: bm.yaw, rz: 0,
            asleep: false,
            floorY: this.surfaceSys.sampleSurface(bm.x, bm.z, barY).y + 0.10,
          };
          phys.vx *= 0.94;
          phys.vz *= 0.94;
          phys.lastImpact = Math.max(phys.lastImpact || 0, 0.42);
          phys.lastImpactSpeedMs = Number(speedMs.toFixed(2));
          phys.lastCollisionKind = "tia_boom_snap";
          phys.collisionCount++;
          vfx?.emitSparks?.(phys.x, phys.y + 0.95, phys.z, -fwdX, -fwdZ, 10, 0.8);
          audio?.playImpact?.(0.55, "barrier");
        } else {
          // Gentle bounce at low speed if barrier hasn't lifted yet
          const d = Math.sqrt(d2) || 0.001;
          const pen = pRad - d;
          const lnx = rx / d, lnz = rz / d;
          const wnx = lnx * axX + lnz * azX;
          const wnz = lnx * axZ + lnz * azZ;
          phys.x += wnx * pen;
          phys.z += wnz * pen;
          phys._applyWallResponse(wnx, wnz, 0.18, 0.85, "tia_boom_gate", bm.x, bm.z);
        }
      }
    }

    // 3. Parked Airliners Alert Escalation (crashing into parked airliner stops SUV dead & triggers 3-star Security!)
    if (phys.lastCollisionKind === "parked_airliner" && phys.lastImpact > 0.15) {
      if (policeSys && policeSys.wantedLevel < 3) {
        policeSys.setWantedLevel(3, "TIA Airside Aircraft Collision");
      }
    }
  }

  _stepProps(dt, phys, spec, vfx, audio) {
    const px = phys.onFoot ? phys.charX : phys.x;
    const pz = phys.onFoot ? phys.charZ : phys.z;
    const pRad = phys.onFoot ? 0.45 : (spec.track || 1.7) * 0.56;
    const pHalf = phys.onFoot ? 0.45 : ((spec.wheelbase || 2.7) + 1.65) * 0.5;
    const fwdX = Math.sin(phys.heading), fwdZ = Math.cos(phys.heading);

    for (let i = 0; i < this.sleepingProps.length; i++) {
      const pr = this.sleepingProps[i];
      const dx = px - pr.x, dz = pz - pr.z;
      const distSq = dx * dx + dz * dz;

      // Sleeping optimization: completely zero CPU physics when player is > 60 m away and prop is at rest!
      if (pr.asleep && distSq > 3600) continue;

      // Check vehicle / player collision impulse when close
      const hitDist = pr.radius + pHalf;
      if (distSq < hitDist * hitDist) {
        for (const off of (phys.onFoot ? [0] : [pHalf - pRad, 0, -(pHalf - pRad)])) {
          const hx = px + fwdX * off, hz = pz + fwdZ * off;
          const rdx = pr.x - hx, rdz = pr.z - hz;
          const minD = pr.radius + pRad;
          const d2 = rdx * rdx + rdz * rdz;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2) || 0.01;
            const nx = rdx / d, nz = rdz / d;
            const pSpeed = Math.hypot(phys.vx || 0, phys.vz || 0);
            const relV = Math.max(2.6, pSpeed);

            if (pr.asleep) {
              pr.asleep = false;
              this.knockedPropCount++;
            }
            pr.x += nx * (minD - d + 0.05);
            pr.z += nz * (minD - d + 0.05);
            const impulseScale = THREE.MathUtils.clamp((spec.massKg || 1800) / (spec.massKg + pr.mass), 0.55, 0.98);
            pr.vx = (phys.vx || 0) * impulseScale + nx * relV * 0.55;
            pr.vz = (phys.vz || 0) * impulseScale + nz * relV * 0.55;
            pr.vy = Math.min(5.2, 1.4 + relV * 0.22);
            pr.avX = (pr.vz >= 0 ? 1 : -1) * (2.5 + relV * 0.28);
            pr.avY = (Math.random() - 0.5) * 6.5;
            pr.avZ = -(pr.vx >= 0 ? 1 : -1) * (2.5 + relV * 0.28);
            pr.awakeTimer = 4.5;
            pr.hitCount++;

            if (!phys.onFoot) {
              const slowFactor = pr.mass > 150 ? 0.84 : 0.97;
              phys.vx *= slowFactor;
              phys.vz *= slowFactor;
              phys.lastImpact = Math.max(phys.lastImpact || 0, pr.mass > 150 ? 0.45 : 0.22);
              phys.lastImpactSpeedMs = Number(pSpeed.toFixed(2));
              phys.lastCollisionKind = pr.kind;
              phys.collisionCount++;
            }
            if (pr.isWater) {
              this.waterSplashCount++;
              vfx?.emitDustOrSmoke?.(pr.x, pr.y + 0.45, pr.z, 12, true, 1.8);
              audio?.playImpact?.(0.55, "water_chicane");
            } else {
              vfx?.emitSparks?.(pr.x, pr.y + 0.3, pr.z, nx, nz, 8, 0.65);
              audio?.playImpact?.(0.32, pr.kind);
            }
            break;
          }
        }
      }

      if (!pr.asleep) {
        pr.vy -= 12.5 * dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.z += pr.vz * dt;
        pr.rx += pr.avX * dt;
        pr.yaw += pr.avY * dt;
        pr.rz += pr.avZ * dt;

        const floorY = this.surfaceSys.sampleSurface(pr.x, pr.z, pr.y + 0.8).y;
        if (pr.y <= floorY) {
          pr.y = floorY;
          pr.vy = Math.abs(pr.vy) > 1.1 ? -pr.vy * pr.bounce : 0;
          const damp = Math.exp(-pr.dragCoef * dt);
          pr.vx *= damp;
          pr.vz *= damp;
          pr.avX *= damp;
          pr.avY *= damp;
          pr.avZ *= damp;
          if (pr.kind === "luggage_trolley" || pr.kind === "exit_bollard") {
            pr.rx = THREE.MathUtils.lerp(pr.rx, 0, Math.min(1, 5 * dt));
            pr.rz = THREE.MathUtils.lerp(pr.rz, 0, Math.min(1, 5 * dt));
          }
        }
        pr.mesh.position.set(pr.x, pr.y, pr.z);
        pr.mesh.rotation.set(pr.rx, pr.yaw, pr.rz);

        const vTot = Math.hypot(pr.vx, pr.vy, pr.vz);
        if (vTot < 0.08 && Math.abs(pr.y - floorY) < 0.03) {
          pr.awakeTimer -= dt;
          if (pr.awakeTimer <= 0) pr.asleep = true;
        }
      }
    }

    // Update broken spinning boom bars
    for (const bm of this.boomGates) {
      const bp = bm.brokenProp;
      if (!bp || bp.asleep) continue;
      bp.vy -= 12.0 * dt;
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      bp.z += bp.vz * dt;
      bp.rx += bp.avX * dt;
      bp.yaw += bp.avY * dt;
      bp.rz += bp.avZ * dt;
      const fl = this.surfaceSys.sampleSurface(bp.x, bp.z, bp.y + 0.8).y + 0.08;
      if (bp.y <= fl) {
        bp.y = fl;
        bp.vy = Math.abs(bp.vy) > 1.2 ? -bp.vy * 0.35 : 0;
        bp.vx *= Math.exp(-4.5 * dt);
        bp.vz *= Math.exp(-4.5 * dt);
        bp.avX *= Math.exp(-5.0 * dt);
        bp.avY *= Math.exp(-5.0 * dt);
        bp.avZ *= Math.exp(-5.0 * dt);
        if (Math.hypot(bp.vx, bp.vz) < 0.10 && Math.abs(bp.vy) < 0.1) bp.asleep = true;
      }
      bp.mesh.position.set(bp.x, bp.y, bp.z);
      bp.mesh.rotation.set(bp.rx, bp.yaw, bp.rz);
    }
  }

  /**
   * Steps automatic boom barriers, chain-link breach checks & sleeping props per frame/substep.
   */
  stepInteractive(dt, phys, spec, policeSys, vfx, audio) {
    const px = phys.onFoot ? phys.charX : phys.x;
    const pz = phys.onFoot ? phys.charZ : phys.z;
    const speedMs = Math.hypot(phys.vx || 0, phys.vz || 0);

    // 1. Update Automatic Boom Gates (lift smoothly ONLY if approaching at <= 25 km/h!)
    for (let i = 0; i < this.boomGates.length; i++) {
      const bm = this.boomGates[i];
      if (bm.broken) continue;
      if (bm.beepCooldown > 0) bm.beepCooldown -= dt;
      const d = Math.hypot(px - bm.x, pz - bm.z);
      const shouldOpen = d < 11.5 && speedMs <= 6.95; // <= 25 km/h slow approach
      const target = shouldOpen ? 1.43 : 0.0;
      if (shouldOpen && bm.angle < 0.15 && bm.beepCooldown <= 0) {
        bm.beepCooldown = 2.5;
        audio?.playBeep?.();
      }
      bm.angle = THREE.MathUtils.lerp(bm.angle, target, Math.min(1, dt * 6.5));
      if (bm.pivot) bm.pivot.rotation.z = bm.angle;
    }

    // 2. Breakable Fence, Closed Boom Snap & Parked Airliner Escalation
    this._resolveHorizontalCollision(phys, spec, phys.vx || 0, phys.vz || 0, speedMs, vfx, audio, policeSys);

    // 3. Sleeping Dynamic Props Simulation
    this._stepProps(dt, phys, spec, vfx, audio);
  }
}
