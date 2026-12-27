import * as THREE from "three";
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
import { mergeVertices, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { createCarContactShadowTexture } from "./textures.js";
import { buildSculptedWheel, buildSculptedFallbackVehicle } from "../src/vehicles/SculptedVehicleFactory.js";
import { TWO_WHEELER_SPECS, buildTwoWheelerRig } from "../src/vehicles/TwoWheelerController.js";

let _contactShadowTex = null;
function getContactShadowTex() {
  if (!_contactShadowTex) _contactShadowTex = createCarContactShadowTexture();
  return _contactShadowTex;
}

export const VEHICLE_SPECS = [
  {
    id: "toyota_fortuner",
    name: "Toyota Fortuner 2.8L 4x4 (2021, RHD)",
    plate: "BAGMATI BAA 0001",
    plateBg: "#f4f6f8",
    plateFg: "#111111",
    maxKmh: 176,
    massKg: 2135,
    wheelbase: 2.694,
    track: 1.518,
    wheelRadius: 0.365,
    clearance: 0.221,
    bodyColor: 0xeef2f6, // Pearl White Fortuner
    seatX: -0.44,
    wheels: 4,
    peakTorqueNm: 500,
    suspStiff: 42,
    suspDamp: 6.4,
    coastDecayK: 0.34,
    aeroDrag: 0.0022,
    brakeDecel: 16.5,
    handbrakeDecel: 11.5,
    reverseMaxKmh: 38,
    steerLockDeg: 34,
    latGripDry: 8.4,
    latGripWet: 6.0,
    driftLatGrip: 2.2,
  },
  {
    id: "scorpio_classic",
    name: "Mahindra Scorpio Classic W110 (RHD)",
    plate: "BAGMATI BAA 2952",
    plateBg: "#f4f6f8",
    plateFg: "#111111",
    maxKmh: 165,
    massKg: 1860,
    wheelbase: 2.674,
    track: 1.561,
    wheelRadius: 0.354,
    clearance: 0.209,
    bodyColor: 0xcfd4d8,
    seatX: -0.42,
    wheels: 4,
    peakTorqueNm: 300,
    suspStiff: 36,
    suspDamp: 5.5,
    coastDecayK: 0.36,
    aeroDrag: 0.0024,
    brakeDecel: 14.8,
    handbrakeDecel: 10.5,
    reverseMaxKmh: 35,
    steerLockDeg: 33,
    latGripDry: 7.8,
    latGripWet: 5.6,
    driftLatGrip: 2.1,
  },
  {
    id: "scorpio_n",
    name: "Mahindra Scorpio-N Z101 (RHD)",
    plate: "BAGMATI BAA 6235",
    plateBg: "#f4f6f8",
    plateFg: "#111111",
    maxKmh: 175,
    massKg: 1950,
    wheelbase: 2.75,
    track: 1.68,
    wheelRadius: 0.38,
    clearance: 0.20,
    bodyColor: 0x1c354f, // Deep Forest/Napoli Blue
    seatX: -0.44,
    wheels: 4,
    peakTorqueNm: 400,
    suspStiff: 40,
    suspDamp: 6.0,
    coastDecayK: 0.32,
    aeroDrag: 0.0021,
    brakeDecel: 17.2,
    handbrakeDecel: 12.0,
    reverseMaxKmh: 40,
    steerLockDeg: 35,
    latGripDry: 8.8,
    latGripWet: 6.4,
    driftLatGrip: 2.4,
  },
  {
    id: "sajha_ev",
    name: "Sajha Yatayat 9m EV Bus (RHD)",
    plate: "BAGMATI BAB 9043",
    plateBg: "#fbc02d",
    plateFg: "#111111",
    maxKmh: 75,
    massKg: 11500,
    wheelbase: 5.00,
    track: 1.96,
    wheelRadius: 0.46,
    clearance: 0.28,
    bodyColor: 0x0d8a32,
    seatX: -0.72,
    wheels: 4,
    peakTorqueNm: 850,
    suspStiff: 52,
    suspDamp: 8.0,
    coastDecayK: 0.42,
    aeroDrag: 0.0032,
    brakeDecel: 12.5,
    handbrakeDecel: 9.0,
    reverseMaxKmh: 22,
    steerLockDeg: 38,
    latGripDry: 6.8,
    latGripWet: 5.0,
    driftLatGrip: 3.0,
  },
  {
    id: "nepal_yatayat",
    name: "Nepal Yatayat Valley Bus (RHD)",
    plate: "BA 2 KHA 4082",
    plateBg: "#111111",
    plateFg: "#ffffff",
    maxKmh: 78,
    massKg: 7400,
    wheelbase: 4.60,
    track: 1.92,
    wheelRadius: 0.43,
    clearance: 0.30,
    bodyColor: 0xd49934,
    seatX: -0.62,
    wheels: 4,
    peakTorqueNm: 620,
    suspStiff: 48,
    suspDamp: 7.4,
    coastDecayK: 0.40,
    aeroDrag: 0.0031,
    brakeDecel: 12.0,
    handbrakeDecel: 8.8,
    reverseMaxKmh: 22,
    steerLockDeg: 38,
    latGripDry: 6.9,
    latGripWet: 5.1,
    driftLatGrip: 2.8,
  },
  {
    id: "safa_tempo",
    name: "Safa Tempo 3-Wheeler EV",
    plate: "BAGMATI BAB 8227",
    plateBg: "#fbc02d",
    plateFg: "#111111",
    maxKmh: 44,
    massKg: 1050,
    wheelbase: 2.14,
    track: 1.24,
    wheelRadius: 0.28,
    clearance: 0.20,
    bodyColor: 0x0e803b,
    seatX: 0.0,
    wheels: 3,
    peakTorqueNm: 145,
    suspStiff: 28,
    suspDamp: 4.2,
    coastDecayK: 0.48,
    aeroDrag: 0.0036,
    brakeDecel: 11.0,
    handbrakeDecel: 8.5,
    reverseMaxKmh: 18,
    steerLockDeg: 36,
    latGripDry: 6.4,
    latGripWet: 4.8,
    driftLatGrip: 2.6,
  },
  ...TWO_WHEELER_SPECS,
];

function makePlateTexture(text, bg, fg) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = "#222";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  // Nepal flag strip
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(6, 6, 30, 52);
  ctx.fillStyle = "#dc143c";
  ctx.beginPath();
  ctx.moveTo(11, 10); ctx.lineTo(30, 22); ctx.lineTo(18, 22); ctx.lineTo(30, 35); ctx.lineTo(11, 35);
  ctx.fill();
  ctx.fillStyle = "#003893";
  ctx.font = "bold 11px sans-serif";
  ctx.fillText("NEP", 10, 50);
  ctx.fillStyle = fg;
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(text, 44, 40);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGaugeTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0d131a";
  ctx.fillRect(0, 0, 256, 128);
  for (const cx of [64, 192]) {
    ctx.strokeStyle = "#4ef0b8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, 64, 48, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cx === 64 ? "RPM x1000" : "KM/H", cx, 98);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWheelMesh(radius) {
  return buildSculptedWheel(radius, 0.24);
}

export function buildVehicleRig(spec, assetLib = null) {
  const root = new THREE.Group();
  const chassis = new THREE.Group(); // Sprung body (rolls/pitches/heaves)
  root.add(chassis);

  // Under-chassis soft contact shadow so the vehicle always sits planted on asphalt
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.wheels === 2 ? 1.05 : (spec.wheels === 3 ? 2.1 : 2.55), spec.wheels === 2 ? 2.25 : ((spec.id === "sajha_ev" || spec.id === "nepal_yatayat") ? 9.6 : 5.25)),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTex(),
      transparent: true,
      opacity: 0.80,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const isPearlWhite = spec.id === "toyota_fortuner";
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: isPearlWhite ? 0xd8dce2 : spec.bodyColor,
    roughness: isPearlWhite ? 0.22 : 0.26,
    metalness: isPearlWhite ? 0.08 : 0.12,
    clearcoat: isPearlWhite ? 0.95 : 0.72,
    clearcoatRoughness: isPearlWhite ? 0.06 : 0.12,
    envMapIntensity: isPearlWhite ? 1.05 : 0.75,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.78, metalness: 0.14 });
  const wheelWellMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.95 });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xcfd5dc, roughness: 0.18, metalness: 0.88, clearcoat: 0.4, envMapIntensity: 0.75 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101d28,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 0.9,
    clearcoatRoughness: 0.05,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0.58,
  });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x3b332d, roughness: 0.85 });

  let driverDoor = null;
  let steeringWheel = null;
  let brakeMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0xff1e1e, emissiveIntensity: 0.35, roughness: 0.2 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 0.15, roughness: 0.25 });
  const reverseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffffff, emissiveIntensity: 0.0 });
  const headGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff1c9, emissiveIntensity: 0.0 });

  let mountedGlbWheels = null;
  let mountedGlbWheelCoords = null;
  let twoWheelerRig = null;

  if (spec.wheels === 2 || spec.twoWheeler) {
    twoWheelerRig = buildTwoWheelerRig(spec, paintMat, trimMat, chromeMat, glassMat, brakeMat, headGlowMat);
    chassis.add(twoWheelerRig.wheeliePivot);
    const wheels = [
      { pivot: twoWheelerRig.frontWheelPivot, spinGrp: twoWheelerRig.frontSpin, wx: 0, wz: spec.wheelbase * 0.5, isSteer: true, baseY: 0 },
      { pivot: twoWheelerRig.rearWheelPivot, spinGrp: twoWheelerRig.rearSpin, wx: 0, wz: -spec.wheelbase * 0.5, isSteer: false, baseY: spec.wheelRadius },
    ];
    const headLight = new THREE.SpotLight(0xfff4d6, 0, 110, Math.PI / 5, 0.45, 1.4);
    headLight.position.set(0, 0.9, 1.0);
    const headTarget = new THREE.Object3D();
    headTarget.position.set(0, 0.2, 26);
    chassis.add(headLight, headTarget);
    headLight.target = headTarget;
    return { root, chassis, wheels, contactShadow, steeringWheel: null, driverDoor: null, headLight, brakeMat, reverseMat, headGlowMat, spec, twoWheelerRig };
  }

  if (spec.id === "toyota_fortuner" || spec.id === "scorpio_classic" || spec.id === "scorpio_n") {
    const isFortuner = spec.id === "toyota_fortuner";
    const isN = spec.id === "scorpio_n";
    const bodyLen = isFortuner ? 4.70 : (isN ? 4.55 : 4.39);
    const glbSrc = isFortuner
      ? assetLib?.models?.toyota_fortuner
      : (isN ? (assetLib?.models?.scorpio_n || assetLib?.models?.mahindra_scorpio_real) : (assetLib?.models?.mahindra_scorpio_real || assetLib?.models?.scorpio_classic));

    if (glbSrc) {
      const clone = glbSrc.clone();
      const chassisNode = clone.getObjectByName("Chassis");
      const wheelNodes = isFortuner
        ? {
            FR: clone.getObjectByName("WHEEL_RF"),
            FL: clone.getObjectByName("WHEEL_LF"),
            RR: clone.getObjectByName("WHEEL_RR"),
            RL: clone.getObjectByName("WHEEL_LR"),
          }
        : {
            FR: clone.getObjectByName("Wheel_FR"),
            FL: clone.getObjectByName("Wheel_FL"),
            RR: clone.getObjectByName("Wheel_RR"),
            RL: clone.getObjectByName("Wheel_RL"),
          };
      if (chassisNode) {
        chassisNode.traverse((sub) => {
          if (!sub.isMesh || !sub.material) return;
          const mName = (sub.material.name || "").toLowerCase();
          if (mName.includes("pearlwhite") || mName.includes("carpaint") || mName.includes("car_paint") || mName.includes("body_d2")) {
            if (isN) paintMat.color.setHex(0x1c354f);
            sub.material = paintMat;
            // Weld coincident seam vertices & compute smooth 38-deg creased normals to eliminate rear bumper/tailgate/roof pinches
            if (sub.geometry) {
              try {
                const gClean = sub.geometry.clone();
                if (gClean.attributes.tangent) gClean.deleteAttribute("tangent");
                const welded = mergeVertices(gClean, 1e-4);
                gClean.dispose();
                const creased = toCreasedNormals(welded, THREE.MathUtils.degToRad(38));
                welded.dispose();
                sub.geometry = creased;
              } catch {}
            }
          } else if (mName.includes("brakelight") || mName.includes("r_tailight") || mName.includes("red_light") || mName.includes("brake_light")) {
            sub.material = brakeMat;
          } else if (mName.includes("headlight")) {
            sub.material = headGlowMat;
          } else if (mName.includes("glass") || mName.includes("window")) {
            sub.material = glassMat;
          }
        });
        if (isN && !assetLib?.models?.scorpio_n) chassisNode.scale.set(1.04, 0.96, 1.04);
        chassis.add(chassisNode);
      }
      if (wheelNodes.FR && wheelNodes.FL && wheelNodes.RR && wheelNodes.RL) {
        mountedGlbWheels = [wheelNodes.FR, wheelNodes.FL, wheelNodes.RR, wheelNodes.RL];
        if (isN && assetLib?.models?.scorpio_n) {
          mountedGlbWheelCoords = mountedGlbWheels.map((w) => [w.position.x, w.position.y, w.position.z]);
        }
      }
    } else {
      chassis.add(buildSculptedFallbackVehicle(spec.id, spec, paintMat, glassMat, trimMat, chromeMat));
    }

    // Mount Bagmati License Plates cleanly on bumper surfaces (skip duplicate cockpit if GLB interior already exists)
    if (!isFortuner && !glbSrc) {
      const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.16), new THREE.MeshBasicMaterial({ map: makeGaugeTexture() }));
      gaugePanel.position.set(spec.seatX, 1.30, 0.44);
      gaugePanel.rotation.y = Math.PI;
      chassis.add(gaugePanel);

      steeringWheel = new THREE.Group();
      steeringWheel.position.set(spec.seatX, 1.32, 0.36);
      steeringWheel.rotation.x = -0.35;
      const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 20), trimMat);
      const swSpoke = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6), chromeMat);
      swSpoke.rotation.z = Math.PI * 0.5;
      steeringWheel.add(swRim, swSpoke);
      chassis.add(steeringWheel);
    }

    const plateTex = makePlateTexture(spec.plate, spec.plateBg, spec.plateFg);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.2, emissive: 0xffffff, emissiveMap: plateTex, emissiveIntensity: 0.16 });
    const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    fPlate.position.set(0, 0.48, isFortuner ? 2.34 : bodyLen * 0.5 + 0.06);
    const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    rPlate.position.set(0, isFortuner ? 0.72 : 0.78, isFortuner ? -2.385 : -bodyLen * 0.5 - 0.14);
    rPlate.rotation.y = Math.PI;
    chassis.add(fPlate, rPlate);
  } else {
    // Detailed Sajha EV Bus, Nepal Yatayat Bus, or Safa Tempo 3W (photo-matched GLBs)
    const isTempo = spec.wheels === 3;
    const isNepalYatayat = spec.id === "nepal_yatayat";
    const glbKey = isTempo ? "safa_tempo" : (isNepalYatayat ? "nepal_yatayat_bus" : "sajha_ev_bus");
    const glbSrc = assetLib?.models?.[glbKey];
    const l = isTempo ? 3.12 : (isNepalYatayat ? 8.60 : 9.00);
    if (glbSrc) {
      const clone = glbSrc.clone();
      const wheelList = isTempo
        ? [clone.getObjectByName("Wheel_F"), clone.getObjectByName("Wheel_RR"), clone.getObjectByName("Wheel_RL")]
        : [clone.getObjectByName("Wheel_FR"), clone.getObjectByName("Wheel_FL"), clone.getObjectByName("Wheel_RR"), clone.getObjectByName("Wheel_RL")];
      if (wheelList.every(Boolean)) {
        mountedGlbWheelCoords = wheelList.map((w) => [w.position.x, w.position.y, w.position.z]);
        for (const w of wheelList) {
          w.parent?.remove(w);
        }
        mountedGlbWheels = wheelList;
      }
      clone.traverse((sub) => {
        if (!sub.isMesh || !sub.material) return;
        const mn = (sub.material.name || "").toLowerCase();
        if (mn.includes("brake")) sub.material = brakeMat;
        else if (mn.includes("headlight")) sub.material = headGlowMat;
      });
      chassis.add(clone);
    } else {
      chassis.add(buildSculptedFallbackVehicle(glbKey, { ...spec, l }, paintMat, glassMat, trimMat, chromeMat));
    }

    steeringWheel = new THREE.Group();
    steeringWheel.position.set(spec.seatX, spec.wheelRadius + (isTempo ? 0.72 : 1.05), l * 0.38);
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 16), trimMat);
    steeringWheel.add(sw);
    chassis.add(steeringWheel);
  }

  // Headlight SpotLight (facing +Z forward)
  const headLight = new THREE.SpotLight(0xfff4d6, 0, 140, Math.PI / 5, 0.45, 1.4);
  headLight.position.set(0, 0.95, 2.2);
  const headTarget = new THREE.Object3D();
  headTarget.position.set(0, 0.2, 32);
  chassis.add(headLight, headTarget);
  headLight.target = headTarget;

  // 4 or 3 Independent Wheel Assemblies
  const halfTrack = spec.track * 0.5;
  const halfWb = spec.wheelbase * 0.5;
  const wheelCoords = mountedGlbWheelCoords
    ? mountedGlbWheelCoords.map(([gx, , gz], idx) => [gx, gz, spec.wheels === 3 ? idx === 0 : idx < 2])
    : (spec.wheels === 3
        ? [[0, halfWb, true], [-halfTrack, -halfWb, false], [halfTrack, -halfWb, false]]
        : [[-halfTrack, halfWb, true], [halfTrack, halfWb, true], [-halfTrack, -halfWb, false], [halfTrack, -halfWb, false]]);

  const wheels = wheelCoords.map(([wx, wz, isSteer], idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, spec.wheelRadius, wz);
    let spinGrp;
    if (mountedGlbWheels && mountedGlbWheels[idx]) {
      spinGrp = mountedGlbWheels[idx];
      spinGrp.position.set(0, 0, 0);
    } else {
      spinGrp = buildWheelMesh(spec.wheelRadius);
    }
    pivot.add(spinGrp);
    root.add(pivot);
    return { pivot, spinGrp, wx, wz, isSteer, baseY: spec.wheelRadius };
  });

  return { root, chassis, wheels, contactShadow, steeringWheel, driverDoor, headLight, brakeMat, reverseMat, headGlowMat, spec };
}

/**
 * Upgraded Kathmandu AI traffic mesh anchored strictly at Y=0.0 tire ground plane.
 */
export function buildTrafficVehicleMesh(idx, assetLib = null) {
  const grp = new THREE.Group();
  const kind = idx % 5; // 0=Sajha Bus, 1=White Taxi, 2=Safa Tempo, 3=Nepal Yatayat, 4=Motorcycle/Scooter
  const specs = [
    { key: "sajha_ev_bus", w: 2.38, h: 2.75, l: 8.6, col: 0x1b7a43, mass: 11500 },
    { key: "white_taxi", w: 1.56, h: 1.44, l: 3.65, col: 0xcfd4d8, mass: 960 },
    { key: "safa_tempo", w: 1.42, h: 1.72, l: 2.95, col: 0x2e8b57, mass: 780 },
    { key: "nepal_yatayat_bus", w: 2.18, h: 2.55, l: 7.4, col: 0x1e40af, mass: 8800 },
    { key: "commuter_bike", w: 0.65, h: 1.05, l: 1.95, col: 0xb91c1c, mass: 185 },
  ];
  const s = specs[kind];

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(s.w * 1.35, s.l * 1.15),
    new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  grp.add(shadow);

  const glbSrc = assetLib?.models?.[s.key];
  if (glbSrc) {
    const clone = glbSrc.clone();
    clone.position.y = 0.0; // GLB tire bottom already sits exactly at Y=0.000
    grp.add(clone);
    grp.userData.collisionSpec = { w: s.w, l: s.l, mass: s.mass, kind: s.key };
    return grp;
  }

  const paintMat = new THREE.MeshPhysicalMaterial({ color: s.col, roughness: 0.28, metalness: 0.12, clearcoat: 0.70, envMapIntensity: 0.60 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x122230, roughness: 0.06, metalness: 0.15, clearcoat: 0.9, envMapIntensity: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe2, roughness: 0.2, metalness: 0.88 });
  grp.add(buildSculptedFallbackVehicle(s.key, { ...s, twoWheeler: kind === 4, wheels: kind === 2 ? 3 : 4 }, paintMat, glassMat, trimMat, chromeMat));
  grp.userData.collisionSpec = { w: s.w, l: s.l, mass: s.mass, kind: s.key };
  return grp;
}

export function buildCharacterMesh(assetLib = null) {
  const grp = new THREE.Group();
  const balenSrc = assetLib?.models?.balen_shah;
  if (balenSrc) {
    const model = skeletonClone(balenSrc);
    model.scale.setScalar(1.0);
    const bones = {};
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.isBone) {
        const n = obj.name || "";
        if (n.includes("LeftArm_")) bones.lArm = obj;
        else if (n.includes("RightArm_")) bones.rArm = obj;
        else if (n.includes("LeftForeArm_")) bones.lFore = obj;
        else if (n.includes("RightForeArm_")) bones.rFore = obj;
        else if (n.includes("LeftUpLeg_")) bones.lLeg = obj;
        else if (n.includes("RightUpLeg_")) bones.rLeg = obj;
        else if (n.includes("LeftLeg_")) bones.lKnee = obj;
        else if (n.includes("RightLeg_")) bones.rKnee = obj;
        else if (n.includes("Spine_")) bones.spine = obj;
      }
    });
    // Store bind-pose quaternions so lowering T-pose arms along local X & swinging legs work cleanly
    for (const k of Object.keys(bones)) {
      bones[k].userData.baseQuat = bones[k].quaternion.clone();
    }
    const qLowerArm = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.24);
    const qBendElbow = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.20);
    const applyIdlePose = () => {
      if (bones.lArm) bones.lArm.quaternion.copy(bones.lArm.userData.baseQuat).multiply(qLowerArm);
      if (bones.rArm) bones.rArm.quaternion.copy(bones.rArm.userData.baseQuat).multiply(qLowerArm);
      if (bones.lFore) bones.lFore.quaternion.copy(bones.lFore.userData.baseQuat).multiply(qBendElbow);
      if (bones.rFore) bones.rFore.quaternion.copy(bones.rFore.userData.baseQuat).multiply(qBendElbow);
    };
    applyIdlePose();
    grp.add(model);
    const qSwing = new THREE.Quaternion();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const yAxis = new THREE.Vector3(0, 1, 0);
    return {
      grp,
      isBalen: true,
      bones,
      animateWalk: (phase, moving) => {
        const amp = moving ? 0.48 : 0.0;
        const armAmp = moving ? 0.34 : 0.0;
        const sw = Math.sin(phase);
        if (bones.lLeg) {
          qSwing.setFromAxisAngle(xAxis, -sw * amp);
          bones.lLeg.quaternion.copy(bones.lLeg.userData.baseQuat).multiply(qSwing);
        }
        if (bones.rLeg) {
          qSwing.setFromAxisAngle(xAxis, sw * amp);
          bones.rLeg.quaternion.copy(bones.rLeg.userData.baseQuat).multiply(qSwing);
        }
        if (bones.lKnee) {
          qSwing.setFromAxisAngle(xAxis, moving ? Math.max(0, -sw) * 0.45 : 0);
          bones.lKnee.quaternion.copy(bones.lKnee.userData.baseQuat).multiply(qSwing);
        }
        if (bones.rKnee) {
          qSwing.setFromAxisAngle(xAxis, moving ? Math.max(0, sw) * 0.45 : 0);
          bones.rKnee.quaternion.copy(bones.rKnee.userData.baseQuat).multiply(qSwing);
        }
        if (bones.lArm) {
          qSwing.setFromAxisAngle(yAxis, -sw * armAmp);
          bones.lArm.quaternion.copy(bones.lArm.userData.baseQuat).premultiply(qSwing).multiply(qLowerArm);
        }
        if (bones.rArm) {
          qSwing.setFromAxisAngle(yAxis, -sw * armAmp);
          bones.rArm.quaternion.copy(bones.rArm.userData.baseQuat).premultiply(qSwing).multiply(qLowerArm);
        }
      },
    };
  }

  const coatMat = new THREE.MeshStandardMaterial({ color: 0x264653, roughness: 0.8 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68b59, roughness: 0.7 });
  const topiMat = new THREE.MeshStandardMaterial({ color: 0x8d2b2b, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 4, 8), coatMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), skinMat);
  head.position.y = 1.58;
  head.castShadow = true;
  const topi = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.10, 12), topiMat);
  topi.position.y = 1.70;
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.56, 4, 8), pantMat);
  legL.position.set(0.11, 0.44, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.56, 4, 8), pantMat);
  legR.position.set(-0.11, 0.44, 0);
  legR.castShadow = true;
  grp.add(torso, head, topi, legL, legR);
  return {
    grp,
    isBalen: false,
    legL,
    legR,
    animateWalk: (phase, moving) => {
      const s = moving ? Math.sin(phase) * 0.45 : 0;
      legL.rotation.x = s;
      legR.rotation.x = -s;
    },
  };
}
