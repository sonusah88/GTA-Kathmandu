import * as THREE from "three";

const FIXED_DT = 1 / 120;

export class BuildingColliderGrid {
  constructor(buildings, cellSize = 32) {
    this.cellSize = cellSize;
    this.buckets = new Map();
    for (let i = 0; i < buildings.length; i++) {
      const [x, , z, w, h, d, rot] = buildings[i];
      if (h < 1.5) continue;
      const r = 0.5 * Math.hypot(w, d);
      const minC = Math.floor((x - r) / cellSize);
      const maxC = Math.floor((x + r) / cellSize);
      const minR = Math.floor((z - r) / cellSize);
      const maxR = Math.floor((z + r) / cellSize);
      const item = { x, z, hw: w * 0.5, hd: d * 0.5, cos: Math.cos(-rot), sin: Math.sin(-rot), r };
      for (let c = minC; c <= maxC; c++) {
        for (let row = minR; row <= maxR; row++) {
          const key = `${c},${row}`;
          if (!this.buckets.has(key)) this.buckets.set(key, []);
          this.buckets.get(key).push(item);
        }
      }
    }
  }

  resolveCircle(x, z, radius) {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    let nx = x, nz = z, hit = false, hitStrength = 0;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.buckets.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          const rx = nx - b.x;
          const rz = nz - b.z;
          if (rx * rx + rz * rz > (b.r + radius) * (b.r + radius)) continue;
          // Transform circle center into building local OBB space
          const lx = rx * b.cos - rz * b.sin;
          const lz = rx * b.sin + rz * b.cos;
          const clampX = THREE.MathUtils.clamp(lx, -b.hw, b.hw);
          const clampZ = THREE.MathUtils.clamp(lz, -b.hd, b.hd);
          const diffX = lx - clampX;
          const diffZ = lz - clampZ;
          const d2 = diffX * diffX + diffZ * diffZ;
          if (d2 < radius * radius) {
            const d = Math.sqrt(d2) || 0.001;
            const pen = radius - d;
            const plx = (diffX / d) * pen;
            const plz = (diffZ / d) * pen;
            // Rotate push back to world space
            nx += plx * b.cos + plz * b.sin;
            nz += -plx * b.sin + plz * b.cos;
            hit = true;
            hitStrength = Math.max(hitStrength, pen);
          }
        }
      }
    }
    return { x: nx, z: nz, hit, hitStrength };
  }
}

export class VehiclePhysicsController {
  constructor(terrainSampler, colliderGrid) {
    this.terrainSampler = terrainSampler;
    this.colliderGrid = colliderGrid;
    this.accum = 0;

    this.x = 1325.0; // Koteshwor Ring Road LHT lane (northbound toward Tinkune)
    this.y = terrainSampler(this.x, 1318.0);
    this.z = 1318.0;
    this.heading = Math.PI; // Facing North (-Z) along Koteshwor -> Tinkune Ring Road
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.pitch = 0;
    this.roll = 0;
    this.rpm = 820;
    this.gear = 1;
    this.onFoot = false;
    this.charX = this.x - 1.9;
    this.charY = this.y;
    this.charZ = this.z;
    this.charHeading = this.heading;
    this.charWalkPhase = 0;
    this.doorOpen = 0;
    this.lastImpact = 0;
    this.wheelOffsets = [0, 0, 0, 0];
  }

  recoverVehicle() {
    this.y = this.terrainSampler(this.x, this.z) + 0.35;
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.pitch = 0;
    this.roll = 0;
  }

  toggleEnterExit() {
    if (!this.onFoot) {
      // Exit on right-hand driver side (-X in local +Z forward frame)
      const rightX = -Math.cos(this.heading);
      const rightZ = Math.sin(this.heading);
      let ex = this.x + rightX * 1.85;
      let ez = this.z + rightZ * 1.85;
      const col = this.colliderGrid.resolveCircle(ex, ez, 0.45);
      ex = col.x;
      ez = col.z;
      this.charX = ex;
      this.charZ = ez;
      this.charY = this.terrainSampler(ex, ez);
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
    return this.onFoot;
  }

  step(frameDt, input, spec, wetRoad = false) {
    this.lastImpact = 0;
    this.accum = Math.min(0.1, this.accum + Math.min(0.05, frameDt));

    while (this.accum >= FIXED_DT) {
      this.accum -= FIXED_DT;
      if (this.onFoot) {
        this._stepCharacter(FIXED_DT, input);
      } else {
        this._stepVehicle(FIXED_DT, input, spec, wetRoad);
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
    this.charY = this.terrainSampler(this.charX, this.charZ);
    this.doorOpen = THREE.MathUtils.lerp(this.doorOpen, 0.0, 4.0 * dt);
  }

  _stepVehicle(dt, input, spec, wetRoad) {
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = -fwdZ; // -X in local +Z forward
    const rightZ = fwdX;

    let vForward = this.vx * fwdX + this.vz * fwdZ;
    let vLateral = this.vx * rightX + this.vz * rightZ;
    const speedAbs = Math.abs(vForward);

    // Speed-sensitive steering limit so highway speed stays stable
    const maxSteer = THREE.MathUtils.lerp(0.56, 0.16, THREE.MathUtils.clamp(speedAbs / 38.0, 0, 1));
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, input.steer * maxSteer, 7.5 * dt);

    // Transmission & RPM curve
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
    const gearMax = [25, 45, 72, 106, 138, 175][Math.max(0, this.gear - 1)] || 45;
    const targetRpm = 820 + THREE.MathUtils.clamp(speedKmh / gearMax, 0, 1) * 3100 + Math.abs(input.throttle) * 350;
    this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, 9.0 * dt);

    // Longitudinal acceleration + realistic SUV gear multiplication + rolling/aero drag
    const gripFactor = wetRoad ? 0.74 : 1.0;
    const maxMs = spec.maxKmh / 3.6;
    const gearMult = [1.45, 1.25, 1.05, 0.88, 0.74, 0.62][Math.max(0, this.gear - 1)] || 1.0;
    const torqueCurve = 0.82 + 0.25 * Math.sin(THREE.MathUtils.clamp((this.rpm - 800) / 3000, 0, 1) * Math.PI);
    const engineAccel = ((spec.peakTorqueNm * 3.8) / spec.massKg) * torqueCurve * gearMult * 3.48;

    if (input.handbrake) {
      vForward *= Math.max(0, 1 - 4.8 * dt);
    } else if (input.throttle > 0) {
      if (vForward < maxMs) vForward += input.throttle * engineAccel * gripFactor * dt;
    } else if (input.throttle < 0) {
      if (vForward > 0.4) {
        vForward += input.throttle * 13.5 * gripFactor * dt; // Strong braking
      } else if (vForward > -maxMs * 0.25) {
        vForward += input.throttle * (engineAccel * 0.55) * dt; // Reverse
      }
    } else {
      // Realistic coast-down rolling resistance (~0.25 m/s^2)
      vForward -= Math.sign(vForward) * Math.min(Math.abs(vForward), 0.28 * dt);
    }
    // Realistic SUV aerodynamic drag (at 1340 m altitude, rho ~ 1.06 kg/m^3)
    vForward -= Math.sign(vForward) * 0.00034 * vForward * vForward * dt;

    // Bicycle / cornering angular rate & lateral tire friction
    if (Math.abs(vForward) > 0.15) {
      const yawRate = (vForward / spec.wheelbase) * Math.tan(this.steerAngle);
      this.heading += yawRate * dt;
    }
    const latGrip = (input.handbrake ? 2.4 : 7.5) * gripFactor;
    vLateral *= Math.max(0, 1 - latGrip * dt);

    const nFwdX = Math.sin(this.heading);
    const nFwdZ = Math.cos(this.heading);
    const nRightX = -nFwdZ;
    const nRightZ = nFwdX;
    this.vx = nFwdX * vForward + nRightX * vLateral;
    this.vz = nFwdZ * vForward + nRightZ * vLateral;

    const prevV = Math.hypot(this.vx, this.vz);
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Building collision resolution
    const col = this.colliderGrid.resolveCircle(this.x, this.z, 1.45);
    if (col.hit) {
      this.x = col.x;
      this.z = col.z;
      this.vx *= 0.35;
      this.vz *= 0.35;
      this.lastImpact = Math.max(this.lastImpact, Math.min(1.0, prevV / 12.0));
    }

    // 4-Corner suspension sampling (FL, FR, RL, RR)
    const halfWb = spec.wheelbase * 0.5;
    const halfTr = spec.track * 0.5;
    const corners = [
      [halfTr, halfWb],
      [-halfTr, halfWb],
      [halfTr, -halfWb],
      [-halfTr, -halfWb],
    ];
    let avgGround = 0;
    const gHeights = [];
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = corners[i];
      const wx = this.x + nFwdX * lz + nRightX * lx;
      const wz = this.z + nFwdZ * lz + nRightZ * lx;
      const gh = this.terrainSampler(wx, wz);
      gHeights.push(gh);
      avgGround += gh * 0.25;
    }

    // Vertical spring-damper body heave
    const disp = avgGround - this.y;
    this.vy += (disp * spec.suspStiff - this.vy * spec.suspDamp) * dt;
    this.y += this.vy * dt;
    if (this.y < avgGround - 0.14) {
      this.y = avgGround - 0.14;
      this.vy = Math.max(0, this.vy);
    }

    // Terrain pitch/roll + dynamic acceleration squat / brake dive / corner roll
    const frontGround = 0.5 * (gHeights[0] + gHeights[1]);
    const rearGround = 0.5 * (gHeights[2] + gHeights[3]);
    const leftGround = 0.5 * (gHeights[0] + gHeights[2]);
    const rightGround = 0.5 * (gHeights[1] + gHeights[3]);

    const terrainPitch = Math.atan2(rearGround - frontGround, spec.wheelbase);
    const terrainRoll = Math.atan2(leftGround - rightGround, spec.track);
    const dynPitch = -input.throttle * 0.025 + (input.handbrake ? 0.025 : 0);
    const dynRoll = this.steerAngle * Math.min(1, speedAbs / 16.0) * 0.09;

    this.pitch = THREE.MathUtils.lerp(this.pitch, terrainPitch + dynPitch, 10 * dt);
    this.roll = THREE.MathUtils.lerp(this.roll, terrainRoll + dynRoll, 10 * dt);
    this.wheelSpin += (vForward / spec.wheelRadius) * dt;

    for (let i = 0; i < 4; i++) {
      const targetWheelOff = THREE.MathUtils.clamp(gHeights[i] - this.y, -0.14, 0.14);
      this.wheelOffsets[i] = THREE.MathUtils.lerp(this.wheelOffsets[i], targetWheelOff, 18 * dt);
    }
    this.doorOpen = THREE.MathUtils.lerp(this.doorOpen, 0.0, 5.0 * dt);
  }
}
