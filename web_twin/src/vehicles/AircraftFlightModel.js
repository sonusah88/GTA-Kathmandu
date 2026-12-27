import * as THREE from "three";
import { classifyTIASurfaceMaterial } from "../physics/AirportSurfaceMaterials.js";
import { toRunwaySW } from "../../modules/tia_highland.js";

const GRAVITY = 9.81;

export const AIRCRAFT_SPECS = [
  {
    id: "ktm_a320",
    name: "Nepal Airlines / KTM Airbus A320neo",
    plate: "9N-AKW (VNKT)",
    isAircraft: true,
    aircraftType: "jet",
    massKg: 58000,
    wingspanM: 35.8,
    lengthM: 37.5,
    noseGearZ: 13.2,
    mainGearZ: -1.8,
    mainTrackM: 7.6,
    wheelRadius: 0.54,
    oleoRestM: 0.42,
    maxThrustAccel: 5.6,
    vrKts: 118,
    stallKts: 98,
    maxKts: 295,
    blastLenM: 45.0,
    blastWidthM: 14.0,
    modelKey: "tia_a319",
  },
  {
    id: "ktm_atr72",
    name: "Buddha / Yeti KTM-ATR72-600 Turboprop",
    plate: "9N-AMD (VNKT)",
    isAircraft: true,
    aircraftType: "turboprop",
    massKg: 21500,
    wingspanM: 27.05,
    lengthM: 27.17,
    noseGearZ: 10.2,
    mainGearZ: -1.1,
    mainTrackM: 4.1,
    wheelRadius: 0.42,
    oleoRestM: 0.34,
    maxThrustAccel: 3.3,
    vrKts: 94,
    stallKts: 76,
    maxKts: 235,
    blastLenM: 28.0,
    blastWidthM: 9.0,
    modelKey: null,
  },
];

/**
 * Builds visual 3-point oleo-strut gear + spinning turbofans/propellers for playable TIA aircraft.
 */
export function buildPlayableAircraftRig(spec, assetLib) {
  const root = new THREE.Group();
  const bodyGrp = new THREE.Group();
  root.add(bodyGrp);

  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xebeef2, roughness: 0.28, metalness: 0.14, clearcoat: 0.72, envMapIntensity: 0.75 });
  const tailBlueMat = new THREE.MeshStandardMaterial({ color: spec.aircraftType === "jet" ? 0x0b3b8c : 0x15803d, roughness: 0.40 });
  const redTrimMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.38, metalness: 0.72 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.88 });
  const propMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.55 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 2.6 });

  const gearShiftY = spec.aircraftType === "jet" ? 2.15 : 1.55;
  const propsToSpin = [];

  if (spec.modelKey && assetLib?.models?.[spec.modelKey]) {
    const model = assetLib.models[spec.modelKey].clone();
    model.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    // Center bounding box vertically so main wheels sit cleanly on y = 0
    const box = new THREE.Box3().setFromObject(model);
    if (Number.isFinite(box.min.y)) {
      model.position.y += gearShiftY - box.min.y - 0.55;
    } else {
      model.position.y += gearShiftY;
    }
    bodyGrp.add(model);
  } else {
    // Detailed KTM-ATR72-600 High-Wing Twin Turboprop
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 22.8, 16), whiteMat);
    fuse.rotation.x = Math.PI * 0.5;
    fuse.position.y = gearShiftY + 1.45;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.38, 14, 12), whiteMat);
    nose.scale.set(1, 0.95, 2.2);
    nose.position.set(0, gearShiftY + 1.40, 11.4);
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.36, 4.8, 14), whiteMat);
    tailCone.rotation.x = -Math.PI * 0.5;
    tailCone.position.set(0, gearShiftY + 1.55, -13.6);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(spec.wingspanM, 0.34, 3.0), whiteMat);
    wing.position.set(0, gearShiftY + 2.85, 0.4);
    const vStab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 3.2), tailBlueMat);
    vStab.position.set(0, gearShiftY + 4.3, -12.2);
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.22, 1.55), tailBlueMat);
    hStab.position.set(0, gearShiftY + 6.4, -12.8);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.40, 1.40, 18.0, 14), redTrimMat);
    stripe.rotation.x = Math.PI * 0.5;
    stripe.scale.set(1.01, 0.14, 1.0);
    stripe.position.set(0, gearShiftY + 1.50, 0);

    for (const side of [-1, 1]) {
      const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 3.6, 10), whiteMat);
      nac.rotation.x = Math.PI * 0.5;
      nac.position.set(side * 4.35, gearShiftY + 2.65, 1.9);
      const hub = new THREE.Group();
      hub.position.set(side * 4.35, gearShiftY + 2.65, 3.85);
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.75, 0.04), propMat);
        blade.rotation.z = (b / 6) * Math.PI * 2;
        hub.add(blade);
      }
      propsToSpin.push(hub);
      bodyGrp.add(nac, hub);
    }
    bodyGrp.add(fuse, nose, tailCone, wing, vStab, hStab, stripe);
  }

  // Articulated 3-Point Oleo-Strut Landing Gear (Nose + Main L/R)
  const makeStrut = (isMain, x, z) => {
    const grpG = new THREE.Group();
    grpG.position.set(x, spec.wheelRadius, z);
    const strutLen = gearShiftY + 0.5;
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(isMain ? 0.16 : 0.11, isMain ? 0.16 : 0.11, strutLen, 8), darkMetalMat);
    piston.position.y = strutLen * 0.5;
    grpG.add(piston);
    const tireOffsets = isMain ? [-0.36, 0.36] : [-0.24, 0.24];
    for (const ox of tireOffsets) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, 0.30, 14), tireMat);
      wheel.rotation.z = Math.PI * 0.5;
      wheel.position.set(ox, 0, 0);
      grpG.add(wheel);
    }
    root.add(grpG);
    return { grp: grpG, baseY: spec.wheelRadius, x, z };
  };

  const noseGear = makeStrut(false, 0, spec.noseGearZ);
  const mainGearL = makeStrut(true, -spec.mainTrackM * 0.5, spec.mainGearZ);
  const mainGearR = makeStrut(true, spec.mainTrackM * 0.5, spec.mainGearZ);

  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), beaconMat);
  strobe.position.set(0, gearShiftY + 2.95, 0);
  bodyGrp.add(strobe);

  return {
    root,
    bodyGrp,
    noseGear,
    mainGearL,
    mainGearR,
    propsToSpin,
    strobe,
  };
}

/**
 * Playable Aircraft Ground-Handling, Sloped Runway 02/20 Gravity,
 * 3-Point Oleo Strut Suspension, Kathmandu Crosswind & Flight Physics Controller.
 */
export class AircraftPhysicsController {
  constructor(surfaceSys, airportPhys = null, colliderGrid = null) {
    this.surfaceSys = surfaceSys;
    this.airportPhys = airportPhys;
    this.colliderGrid = colliderGrid;
    this.active = false;
    this.spec = AIRCRAFT_SPECS[0];

    this.x = 2048;
    this.y = 21.5;
    this.z = -900;
    this.heading = 0;
    this.pitch = 0;
    this.roll = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.throttleN1 = 0.08; // 8% idle N1 -> 100% TOGA
    this.parkingBrake = true;
    this.onGround = true;
    this.gearCompressed = [0, 0, 0];
    this.gearDebug = [
      { name: "NoseGear", surfY: 0, wheelBottomY: 0, penMm: 0, surfaceType: "APRON_CONCRETE_SLABS" },
      { name: "MainGear_L", surfY: 0, wheelBottomY: 0, penMm: 0, surfaceType: "APRON_CONCRETE_SLABS" },
      { name: "MainGear_R", surfY: 0, wheelBottomY: 0, penMm: 0, surfaceType: "APRON_CONCRETE_SLABS" },
    ];
    this.noseSteerRad = 0;
    this.propSpin = 0;
    this.lastSlopeRad = 0;
    this.lastSurfaceType = "APRON_CONCRETE_SLABS";
    this.lastWindKts = 8;
    this.collisionCount = 0;
    this.lastCollisionKind = "";
  }

  spawnAt(x, z, heading, spec = AIRCRAFT_SPECS[0], brakeOn = true) {
    this.spec = spec;
    this.x = x;
    this.z = z;
    this.heading = heading;
    const surf = this.surfaceSys.sampleSurface(x, z);
    this.y = surf.y;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.pitch = 0;
    this.roll = 0;
    this.throttleN1 = 0.08;
    this.parkingBrake = brakeOn;
    this.onGround = true;
    this.noseSteerRad = 0;
    this.gearCompressed = [0, 0, 0];
  }

  getSpeedKts() {
    return Math.hypot(this.vx, this.vz) * 1.94384;
  }

  getForwardSpeedMs() {
    return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading);
  }

  _sampleGearCorner(lx, lz) {
    const fwdX = Math.sin(this.heading), fwdZ = Math.cos(this.heading);
    const leftX = fwdZ, leftZ = -fwdX;
    const wx = this.x + fwdX * lz + leftX * lx;
    const wz = this.z + fwdZ * lz + leftZ * lx;
    // Strict local raycast origin (+1.85 m above current aircraft y, never sky-snapping canopy roofs!)
    const s = this.surfaceSys.sampleSurface(wx, wz, this.y + 1.85);
    const sw = toRunwaySW(wx, wz);
    const mat = classifyTIASurfaceMaterial(wx, wz, s.kind, sw.s, sw.w, 0);
    return { wx, wz, surf: s, mat };
  }

  step(dt, input, isWet = false, isMonsoon = false) {
    if (!this.active) return;
    const clampedDt = Math.min(0.04, Math.max(0.001, dt));
    const subSteps = 3;
    const hDt = clampedDt / subSteps;

    for (let st = 0; st < subSteps; st++) {
      this._stepSub(hDt, input, isWet, isMonsoon);
    }
  }

  _stepSub(dt, input, isWet, isMonsoon) {
    const spec = this.spec;
    const fwdX = Math.sin(this.heading), fwdZ = Math.cos(this.heading);
    const rightX = -fwdZ, rightZ = fwdX;

    // Parking brake toggles off automatically if full throttle pushed or manual toggle
    if (input.parkingBrakeToggle) this.parkingBrake = !this.parkingBrake;
    const wheelBrake = Boolean(input.handbrake) || (this.onGround && (input.brakeOrReverse > 0.15 && this.getForwardSpeedMs() > 0.2));

    // Throttle spool (W increases N1 up to 1.0, S decreases N1 down to idle 0.08 or reverse thrust after landing)
    if ((input.accel || 0) > 0.05) {
      this.throttleN1 = Math.min(1.0, this.throttleN1 + 0.55 * dt);
      if (this.throttleN1 > 0.22) this.parkingBrake = false;
    } else if ((input.brakeOrReverse || 0) > 0.05) {
      this.throttleN1 = Math.max(0.04, this.throttleN1 - 0.65 * dt);
    }
    this.propSpin += (4.0 + this.throttleN1 * 38.0) * dt;

    // Sample all 3 landing gear contact points
    const gNose = this._sampleGearCorner(0, spec.noseGearZ);
    const gMainL = this._sampleGearCorner(-spec.mainTrackM * 0.5, spec.mainGearZ);
    const gMainR = this._sampleGearCorner(spec.mainTrackM * 0.5, spec.mainGearZ);
    const mainAvgY = 0.5 * (gMainL.surf.y + gMainR.surf.y);
    const avgGearY = (gNose.surf.y + gMainL.surf.y + gMainR.surf.y) / 3.0;
    const mainMat = gMainL.mat || gNose.mat;
    this.lastSurfaceType = mainMat?.surfaceType || "BOULEVARD_ASPHALT";

    const slopeAngle = Math.atan2(gNose.surf.y - mainAvgY, spec.noseGearZ - spec.mainGearZ);
    this.lastSlopeRad = slopeAngle;

    let vFwd = this.vx * fwdX + this.vz * fwdZ;
    let vLat = this.vx * rightX + this.vz * rightZ;
    const spdKts = Math.hypot(vFwd, vLat) * 1.94384;

    // Nosewheel & aerodynamic control
    const maxSteerDeg = THREE.MathUtils.lerp(58, 6, THREE.MathUtils.clamp((spdKts - 20) / 60, 0, 1));
    const targetSteer = THREE.MathUtils.clamp(input.steer || 0, -1, 1) * THREE.MathUtils.degToRad(maxSteerDeg);
    this.noseSteerRad = THREE.MathUtils.lerp(this.noseSteerRad, targetSteer, 7.5 * dt);

    // Kathmandu Valley Crosswind (4–12 kts clear, 14–22 kts monsoon)
    const windKts = isMonsoon ? 17.5 : 8.0;
    this.lastWindKts = windKts;
    const windMs = windKts * 0.514444;
    const windX = -windMs * 0.85; // West-to-east valley breeze
    const windZ = windMs * 0.52;

    if (this.onGround) {
      // 1. Sloped Runway Gravity + Thrust + Surface Drag + Differential Wheel Brakes
      const slopeGravityAccel = -GRAVITY * Math.sin(slopeAngle) * 1.45;
      const thrustAccel = (this.throttleN1 > 0.10 ? (this.throttleN1 - 0.08) * spec.maxThrustAccel : 0);
      const dragCoef = mainMat ? mainMat.rollingDrag : 0.014;
      const grip = mainMat ? (isWet ? mainMat.wetGrip : mainMat.dryGrip) : 1.0;

      if (this.parkingBrake && Math.abs(vFwd) < 1.5 && this.throttleN1 <= 0.18) {
        // Parking brake holds aircraft firmly at 0.0 kts even on 1.2% RWY slope!
        vFwd = 0.0;
        vLat = 0.0;
      } else {
        const brakeDecel = wheelBrake ? 5.6 * grip : 0;
        const rollDrag = vFwd * dragCoef * 1.45 + 0.00018 * vFwd * Math.abs(vFwd);
        const netFwdAccel = thrustAccel + slopeGravityAccel - rollDrag;
        vFwd += netFwdAccel * dt;
        if (brakeDecel > 0) {
          if (Math.abs(vFwd) <= brakeDecel * dt) vFwd = 0;
          else vFwd -= Math.sign(vFwd) * brakeDecel * dt;
        }
        vLat *= Math.exp(-6.5 * grip * dt);
      }

      if (Math.abs(vFwd) > 0.15) {
        const yawRate = (vFwd / (spec.noseGearZ - spec.mainGearZ)) * Math.tan(this.noseSteerRad);
        this.heading += yawRate * dt;
      }

      // 2. Takeoff Lift Check above Vr (or explicit pitch-up)
      const rotateCmd = input.pitchUp ? 1 : (input.pitchDown ? -1 : (spdKts >= spec.vrKts && this.throttleN1 > 0.72 ? 0.65 : 0));
      if (spdKts >= spec.stallKts && rotateCmd > 0) {
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0.19 * rotateCmd, 2.2 * dt);
        const liftFactor = THREE.MathUtils.clamp((spdKts - spec.stallKts * 0.92) / (spec.vrKts * 0.25), 0, 1.3);
        const climbRate = liftFactor * rotateCmd * 11.5;
        if (climbRate > 0.6 && spdKts >= spec.vrKts * 0.95) {
          this.onGround = false;
          this.vy = Math.max(2.5, climbRate);
        }
      } else {
        // Nose dip under braking + smooth terrain slope match
        const brakeDip = wheelBrake && vFwd > 3 ? -0.025 : (this.throttleN1 > 0.6 ? 0.014 : 0);
        this.pitch = THREE.MathUtils.lerp(this.pitch, slopeAngle + brakeDip, 6.0 * dt);
      }
      this.roll = THREE.MathUtils.lerp(this.roll, -this.noseSteerRad * Math.min(1, spdKts / 25) * 0.06, 6.0 * dt);

      const nFx = Math.sin(this.heading), nFz = Math.cos(this.heading);
      const nRx = -nFz, nRz = nFx;
      this.vx = nFx * vFwd + nRx * vLat;
      this.vz = nFz * vFwd + nRz * vLat;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      if (this.onGround) {
        this.y = avgGearY;
        this.vy = 0;
      } else {
        this.y += this.vy * dt;
      }

      // Keep aircraft out of solid walls/hangar walls (allow taxiing INSIDE open East Hangars!)
      if (this.colliderGrid) {
        const col = this.colliderGrid.resolveCircle(this.x, this.z, spec.wingspanM * 0.28, null, false, null, this.y);
        if (col.hit) {
          this.x = col.x;
          this.z = col.z;
          this.vx *= 0.2;
          this.vz *= 0.2;
          this.collisionCount++;
          this.lastCollisionKind = col.hitKind || "obstacle";
        }
      }
    } else {
      // Airborne 6-DOF Flight + Kathmandu Valley Crosswind Drift
      const pitchCmd = input.pitchUp ? 1 : (input.pitchDown ? -1 : 0);
      const rollCmd = input.steer || 0;
      this.roll = THREE.MathUtils.lerp(this.roll, THREE.MathUtils.clamp(-rollCmd * 0.58, -0.62, 0.62), 3.4 * dt);
      // Smooth direct pitch-rate integration (I/K) with gentle hands-off flare stabilization
      if (pitchCmd !== 0) {
        this.pitch = THREE.MathUtils.clamp(this.pitch + pitchCmd * 0.34 * dt, -0.26, 0.32);
      } else {
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0.02, Math.min(1, 0.65 * dt));
      }

      // Coordinated bank turn
      this.heading += Math.sin(-this.roll) * 0.48 * dt;

      const airSpd = Math.max(20, Math.hypot(this.vx, this.vz));
      const desiredSpd = THREE.MathUtils.lerp(spec.stallKts * 0.5144, spec.maxKts * 0.5144, this.throttleN1);
      const nextAirSpd = THREE.MathUtils.lerp(airSpd, desiredSpd, 0.48 * dt);

      const nFx = Math.sin(this.heading), nFz = Math.cos(this.heading);
      // Apply valley wind above runway ground
      const altAboveGround = Math.max(0, this.y - avgGearY);
      const windBlend = THREE.MathUtils.clamp(altAboveGround / 35, 0.08, 1.0);
      this.vx = nFx * nextAirSpd + windX * 0.16 * windBlend;
      this.vz = nFz * nextAirSpd + windZ * 0.16 * windBlend;

      const targetVy = Math.sin(this.pitch) * nextAirSpd + (this.throttleN1 - 0.52) * 8.0;
      this.vy = THREE.MathUtils.lerp(this.vy, targetVy, 2.5 * dt);

      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.z += this.vz * dt;

      // Re-sample ground below for smooth oleo touchdown
      const postNose = this._sampleGearCorner(0, spec.noseGearZ);
      const postML = this._sampleGearCorner(-spec.mainTrackM * 0.5, spec.mainGearZ);
      const postMR = this._sampleGearCorner(spec.mainTrackM * 0.5, spec.mainGearZ);
      const touchY = (postNose.surf.y + postML.surf.y + postMR.surf.y) / 3.0;
      if (this.y <= touchY) {
        const impactVy = Math.abs(this.vy);
        this.y = touchY;
        this.vy = 0;
        this.onGround = true;
        // Oleo-strut touchdown absorption!
        const compress = THREE.MathUtils.clamp(impactVy * 0.08, 0.04, 0.26);
        this.gearCompressed = [compress * 0.4, compress, compress];
      }
    }

    // Update exact 3-point gear ground contact telemetry (`|gearWheelBottomY - runwayY| <= 0.015 m`)
    const finalPoints = [
      ["NoseGear", gNose, 0],
      ["MainGear_L", gMainL, 1],
      ["MainGear_R", gMainR, 2],
    ];
    for (let i = 0; i < 3; i++) {
      const [name, g, idx] = finalPoints[i];
      this.gearCompressed[idx] = THREE.MathUtils.lerp(this.gearCompressed[idx], 0, Math.min(1, 6.5 * dt));
      const wheelBotY = this.onGround ? g.surf.y : (this.y + (g.surf.y - avgGearY));
      this.gearDebug[idx] = {
        name,
        wx: Number(g.wx.toFixed(2)),
        wz: Number(g.wz.toFixed(2)),
        surfY: Number(g.surf.y.toFixed(3)),
        wheelBottomY: Number(wheelBotY.toFixed(3)),
        penMm: Number((Math.max(0, g.surf.y - wheelBotY) * 1000).toFixed(2)),
        surfaceType: g.mat?.surfaceType || "BOULEVARD_ASPHALT",
      };
    }
  }

  syncVisualRig(rig) {
    if (!rig) return;
    rig.root.position.set(this.x, this.y, this.z);
    rig.root.rotation.order = "YXZ";
    rig.root.rotation.set(this.pitch, this.heading, this.roll);
    const bodyDrop = 0.5 * (this.gearCompressed[1] + this.gearCompressed[2]);
    rig.bodyGrp.position.y = -bodyDrop;
    rig.noseGear.grp.position.y = rig.noseGear.baseY + this.gearCompressed[0] * 0.5;
    rig.noseGear.grp.rotation.y = this.noseSteerRad;
    rig.mainGearL.grp.position.y = rig.mainGearL.baseY + this.gearCompressed[1] * 0.5;
    rig.mainGearR.grp.position.y = rig.mainGearR.baseY + this.gearCompressed[2] * 0.5;
    for (const p of rig.propsToSpin) p.rotation.z = this.propSpin;
  }
}
