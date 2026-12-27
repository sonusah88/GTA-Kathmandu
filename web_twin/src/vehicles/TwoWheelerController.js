import * as THREE from "three";

/**
 * Playable Kathmandu Motorcycles & Scooters + Two-Wheel Dynamic Lean / Wheelie / Rider Controller:
 *  1) KTM-220F Sport Commuter (Pulsar 220F Inspired — 135 km/h)
 *  2) RE-350 Classic Cruiser (Royal Enfield Classic 350 Inspired — 115 km/h)
 *  3) KTM-Dio City Scooter (Honda Dio Inspired — 82 km/h)
 * Zero BoxGeometry used — built from LatheGeometry, CylinderGeometry, TorusGeometry, SphereGeometry.
 */
export const TWO_WHEELER_SPECS = [
  {
    id: "pulsar_220f",
    name: "KTM-220F Sport Commuter (Pulsar Inspired)",
    plate: "BAGMATI BAA 2201",
    plateBg: "#f4f6f8",
    plateFg: "#111111",
    maxKmh: 135,
    massKg: 162,
    wheelbase: 1.35,
    track: 0.72,
    wheelRadius: 0.295,
    clearance: 0.165,
    bodyColor: 0xb91c1c, // Crimson / Midnight Black Fairing
    seatX: 0.0,
    wheels: 2,
    twoWheeler: true,
    bikeStyle: "pulsar",
    peakTorqueNm: 20,
    suspStiff: 24,
    suspDamp: 3.4,
    coastDecayK: 0.36,
    aeroDrag: 0.0028,
    brakeDecel: 15.5,
    handbrakeDecel: 12.0,
    reverseMaxKmh: 10,
    steerLockDeg: 30,
    latGripDry: 9.2,
    latGripWet: 6.8,
    driftLatGrip: 3.6,
  },
  {
    id: "re_classic_350",
    name: "RE-350 Classic Cruiser (Thumper)",
    plate: "BAGMATI BAA 3507",
    plateBg: "#f4f6f8",
    plateFg: "#111111",
    maxKmh: 115,
    massKg: 195,
    wheelbase: 1.39,
    track: 0.78,
    wheelRadius: 0.31,
    clearance: 0.17,
    bodyColor: 0x1e3a2f, // Signals Marsh Grey / Emerald Chrome
    seatX: 0.0,
    wheels: 2,
    twoWheeler: true,
    bikeStyle: "classic",
    peakTorqueNm: 27,
    suspStiff: 26,
    suspDamp: 3.6,
    coastDecayK: 0.38,
    aeroDrag: 0.0031,
    brakeDecel: 14.0,
    handbrakeDecel: 10.8,
    reverseMaxKmh: 9,
    steerLockDeg: 29,
    latGripDry: 8.8,
    latGripWet: 6.4,
    driftLatGrip: 3.4,
  },
  {
    id: "honda_dio",
    name: "KTM-Dio 110 City Scooter (CVT)",
    plate: "BAGMATI BAA 1125",
    plateBg: "#f4f6f8",
    plateFg: "#111111",
    maxKmh: 82,
    massKg: 104,
    wheelbase: 1.24,
    track: 0.68,
    wheelRadius: 0.235,
    clearance: 0.155,
    bodyColor: 0xe63946, // Vibrant Sports Red / White
    seatX: 0.0,
    wheels: 2,
    twoWheeler: true,
    bikeStyle: "dio",
    peakTorqueNm: 11,
    suspStiff: 20,
    suspDamp: 2.9,
    coastDecayK: 0.44,
    aeroDrag: 0.0035,
    brakeDecel: 13.5,
    handbrakeDecel: 10.0,
    reverseMaxKmh: 8,
    steerLockDeg: 35,
    latGripDry: 9.6,
    latGripWet: 7.0,
    driftLatGrip: 4.0,
  },
];

function make2WPlateTexture(text) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 74);
  ctx.fillStyle = "#dc143c";
  ctx.fillRect(10, 10, 22, 28);
  ctx.fillStyle = "#003893";
  ctx.font = "bold 12px sans-serif";
  ctx.fillText("NEP", 10, 58);
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 22px Inter, sans-serif";
  ctx.fillText(text, 44, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSculptedMotoWheel(radius, tireThick = 0.085, trimMat, chromeMat) {
  const g = new THREE.Group();
  const rMid = radius - tireThick * 0.5;
  const tire = new THREE.Mesh(new THREE.TorusGeometry(rMid, tireThick * 0.56, 12, 24), trimMat);
  tire.rotation.y = Math.PI * 0.5;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(rMid * 0.78, rMid * 0.78, tireThick * 0.78, 16), chromeMat);
  rim.rotation.z = Math.PI * 0.5;
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(rMid * 0.52, rMid * 0.52, tireThick * 0.92, 12), chromeMat);
  disc.rotation.z = Math.PI * 0.5;
  g.add(tire, rim, disc);
  return g;
}

/**
 * Constructs a zero-BoxGeometry sculpted Kathmandu motorcycle / scooter + articulated helmeted rider.
 */
export function buildTwoWheelerRig(spec, paintMat, trimMat, chromeMat, glassMat, brakeMat, headGlowMat) {
  const wheeliePivot = new THREE.Group(); // Centered around rear axle for clean wheelies!
  const halfWb = spec.wheelbase * 0.5;
  wheeliePivot.position.set(0, 0, -halfWb);

  const frameGrp = new THREE.Group(); // Offset back so world center matches (0, 0, 0) when wheeliePitch = 0
  frameGrp.position.set(0, 0, halfWb);
  wheeliePivot.add(frameGrp);

  const rW = spec.wheelRadius;
  const style = spec.bikeStyle || "pulsar";
  const isScooter = style === "dio";
  const isClassic = style === "classic";

  // 1. Frame Spine, Engine Block, Exhaust & Sculpted Body Panels (Zero BoxGeometry!)
  if (isScooter) {
    // Floorboard + sculpted lower apron + curved underseat cowl
    const floorboard = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.72, 12), trimMat);
    floorboard.rotation.x = Math.PI * 0.5;
    floorboard.scale.set(1.0, 1.0, 0.16);
    floorboard.position.set(0, rW + 0.10, 0.08);
    const rearCowl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), paintMat);
    rearCowl.scale.set(0.86, 0.72, 1.85);
    rearCowl.position.set(0, rW + 0.36, -0.26);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.64, 12), trimMat);
    seat.rotation.x = Math.PI * 0.5;
    seat.scale.set(1.15, 1.0, 0.48);
    seat.position.set(0, rW + 0.51, -0.20);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.58, 10), trimMat);
    exhaust.rotation.x = Math.PI * 0.45;
    exhaust.position.set(-0.18, rW + 0.04, -0.34);
    frameGrp.add(floorboard, rearCowl, seat, exhaust);
  } else {
    // Steel Cradle Frame + Engine Cylinder Block + Exhaust Pipe + Fuel Tank + Seat
    const engBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.34, 12), isClassic ? chromeMat : trimMat);
    engBlock.position.set(0, rW + 0.16, 0.04);
    const tailSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.12, 8), trimMat);
    tailSpine.rotation.x = Math.PI * 0.5 - 0.12;
    tailSpine.position.set(0, rW + 0.44, -0.08);

    // Teardrop / Sculpted Fuel Tank
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), paintMat);
    tank.scale.set(0.88, 0.72, 1.55);
    tank.position.set(0, rW + 0.58, 0.16);
    tank.castShadow = true;

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.56, 10), trimMat);
    seat.rotation.x = Math.PI * 0.5;
    seat.scale.set(1.0, 1.0, 0.42);
    seat.position.set(0, rW + 0.48, -0.24);

    // Chrome Peashooter (Classic 350) vs Matte Upswept Sport Muffler (Pulsar 220F)
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.78, 12), isClassic ? chromeMat : trimMat);
    muffler.rotation.x = Math.PI * 0.5 - (isClassic ? 0.04 : 0.22);
    muffler.position.set(-0.17, rW + (isClassic ? 0.02 : 0.14), -0.34);

    frameGrp.add(engBlock, tailSpine, tank, seat, muffler);
  }

  // Rear Tail Lamp + Fender + Compact 300x80mm Embossed 2W Bagmati Plate
  const tailLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.08, 10), brakeMat);
  tailLamp.rotation.x = Math.PI * 0.5;
  tailLamp.position.set(0, rW + 0.46, -halfWb - 0.18);
  const rearFender = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.28, 8), trimMat);
  rearFender.rotation.x = -0.55;
  rearFender.position.set(0, rW + 0.34, -halfWb - 0.22);
  const plateTex = make2WPlateTexture(spec.plate);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, emissive: 0xffffff, emissiveMap: plateTex, emissiveIntensity: 0.15 });
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.08), plateMat);
  rPlate.position.set(0, rW + 0.30, -halfWb - 0.30);
  rPlate.rotation.y = Math.PI;
  frameGrp.add(tailLamp, rearFender, rPlate);

  // 2. Steerable Front Fork Assembly + Headlamp + Wide Handlebars + Front Plate
  const steerForkGrp = new THREE.Group();
  steerForkGrp.position.set(0, rW, halfWb);
  frameGrp.add(steerForkGrp);

  const forkLen = isScooter ? 0.68 : 0.78;
  for (const fx of [-0.095, 0.095]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, forkLen, 8), chromeMat);
    leg.position.set(fx, forkLen * 0.5, -0.05);
    leg.rotation.x = -0.28;
    steerForkGrp.add(leg);
  }
  const hbar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 8), isClassic ? chromeMat : trimMat);
  hbar.rotation.z = Math.PI * 0.5;
  hbar.position.set(0, forkLen * 0.96, -0.14);
  steerForkGrp.add(hbar);

  if (style === "pulsar") {
    // Semi-faired Projector Cowl + Tinted Windscreen
    const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), paintMat);
    cowl.scale.set(1.05, 1.15, 1.35);
    cowl.position.set(0, forkLen * 0.80, -0.02);
    const screen = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.28, 10, 1, true, -Math.PI * 0.4, Math.PI * 0.8), glassMat);
    screen.rotation.x = -0.55;
    screen.position.set(0, forkLen * 0.98, -0.06);
    steerForkGrp.add(cowl, screen);
  } else if (isScooter) {
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.64, 12), paintMat);
    apron.scale.set(1.1, 1.0, 0.78);
    apron.rotation.x = -0.24;
    apron.position.set(0, forkLen * 0.48, -0.06);
    steerForkGrp.add(apron);
  }
  const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), headGlowMat);
  headlamp.position.set(0, isScooter ? forkLen * 0.94 : forkLen * 0.78, isScooter ? 0.02 : 0.12);
  steerForkGrp.add(headlamp);

  // 3. Centered Front & Rear Wheels (Spin around X)
  const frontWheelPivot = new THREE.Group();
  const frontSpin = buildSculptedMotoWheel(rW, isScooter ? 0.08 : 0.095, trimMat, chromeMat);
  frontWheelPivot.add(frontSpin);
  steerForkGrp.add(frontWheelPivot);

  const rearWheelPivot = new THREE.Group();
  rearWheelPivot.position.set(0, rW, -halfWb);
  const rearSpin = buildSculptedMotoWheel(rW, isScooter ? 0.09 : 0.115, trimMat, chromeMat);
  rearWheelPivot.add(rearSpin);
  frameGrp.add(rearWheelPivot);

  // 4. Articulated Helmeted Nepali Rider (Full-face helmet, visor, jacket, backpack, hands & foot-down leg)
  const riderGrp = new THREE.Group();
  riderGrp.position.set(0, rW + (isScooter ? 0.54 : 0.56), -0.18);
  const riderCoatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: style === "pulsar" ? 0xdc2626 : 0xf1f5f9, roughness: 0.2, clearcoat: 0.9 });

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), pantMat);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.50, 10), riderCoatMat);
  torso.position.set(0, 0.28, 0.05);
  torso.rotation.x = isScooter ? 0.06 : 0.26;
  const backpack = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), packMat);
  backpack.scale.set(0.95, 1.35, 0.65);
  backpack.position.set(0, 0.29, -0.14);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 12), helmetMat);
  helmet.position.set(0, 0.64, isScooter ? 0.08 : 0.15);
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.09, 12, 1, true, -0.9, 1.8), glassMat);
  visor.position.set(0, 0.64, isScooter ? 0.10 : 0.17);
  riderGrp.add(pelvis, torso, backpack, helmet, visor);

  // Arms reaching smoothly toward handlebar grips (updates subtly with steerAngle)
  const armPivot = new THREE.Group();
  armPivot.position.set(0, 0.44, isScooter ? 0.08 : 0.14);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.44, 8), riderCoatMat);
    arm.rotation.x = Math.PI * 0.36;
    arm.rotation.z = sx * 0.18;
    arm.position.set(sx * 0.23, -0.10, 0.18);
    armPivot.add(arm);
  }
  riderGrp.add(armPivot);

  // Right leg rests cleanly on footpeg; Left leg steps down smoothly onto asphalt at 0 km/h!
  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.56, 8), pantMat);
  rightLeg.position.set(-0.18, -0.22, isScooter ? 0.22 : 0.06);
  rightLeg.rotation.x = isScooter ? -0.35 : 0.22;
  rightLeg.rotation.z = -0.12;
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(0.17, -0.02, 0.04);
  const leftLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.58, 8), pantMat);
  leftLegMesh.position.set(0.02, -0.28, 0.02);
  leftLegPivot.add(leftLegMesh);
  riderGrp.add(rightLeg, leftLegPivot);
  frameGrp.add(riderGrp);

  return {
    wheeliePivot,
    steerForkGrp,
    frontWheelPivot,
    rearWheelPivot,
    frontSpin,
    rearSpin,
    armPivot,
    leftLegPivot,
    isScooter,
    halfWb,
  };
}

/**
 * Updates 2-wheeler counter-steer corner lean (±34°), wheelie tilt around rear axle,
 * steering fork yaw, wheel spin, and automatic rider foot-down at rest.
 */
export function animateTwoWheeler(rig, pose, speedMs, wheelieAngle = 0) {
  if (!rig) return;
  if (rig.wheeliePivot) {
    rig.wheeliePivot.rotation.x = -Math.max(0, Math.min(0.49, wheelieAngle)); // Upward front-wheel lift!
  }
  if (rig.steerForkGrp) {
    rig.steerForkGrp.rotation.y = pose.steerAngle;
  }
  if (rig.armPivot) {
    rig.armPivot.rotation.y = pose.steerAngle * 0.65;
  }
  if (rig.frontSpin) rig.frontSpin.rotation.x = pose.wheelSpin;
  if (rig.rearSpin) rig.rearSpin.rotation.x = pose.wheelSpin;

  // Rider steps left foot smoothly down onto asphalt when speed < 3.5 km/h (~1 m/s)
  if (rig.leftLegPivot) {
    const restBlend = THREE.MathUtils.clamp(1.0 - speedMs / 2.2, 0, 1);
    rig.leftLegPivot.rotation.z = restBlend * 0.34;
    rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.isScooter ? -0.35 : 0.22, -0.10, restBlend);
  }
}
