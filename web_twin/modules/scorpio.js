import * as THREE from "three";
import { createCarContactShadowTexture } from "./textures.js";

let _contactShadowTex = null;
function getContactShadowTex() {
  if (!_contactShadowTex) _contactShadowTex = createCarContactShadowTexture();
  return _contactShadowTex;
}

export const VEHICLE_SPECS = [
  {
    id: "scorpio_classic",
    name: "Mahindra Scorpio Classic W110 (RHD)",
    plate: "BAGMATI BAA 2952",
    plateBg: "#f4f6f8",
    plateFg: "#111111",
    maxKmh: 165,
    massKg: 1860,
    wheelbase: 2.68,
    track: 1.56,
    wheelRadius: 0.37,
    clearance: 0.21,
    bodyColor: 0xdcdede, // Capped off-white Pearl Scorpio Classic (preserves panel contours under sun)
    seatX: -0.42, // In local +Z forward, -X is RIGHT-hand side when facing +Z! Wait: check Three.js cross(up(0,1,0), fwd(0,0,1)) = (+1, 0, 0) = LEFT! So RIGHT is -X!
    wheels: 4,
    peakTorqueNm: 300,
    suspStiff: 36,
    suspDamp: 5.5,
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
    track: 1.64,
    wheelRadius: 0.38,
    clearance: 0.20,
    bodyColor: 0x1c354f, // Deep Forest/Napoli Blue
    seatX: -0.44,
    wheels: 4,
    peakTorqueNm: 400,
    suspStiff: 40,
    suspDamp: 6.0,
  },
  {
    id: "sajha_ev",
    name: "Sajha Yatayat 9m EV Bus (RHD)",
    plate: "BAGMATI BAB 9043",
    plateBg: "#fbc02d",
    plateFg: "#111111",
    maxKmh: 75,
    massKg: 11500,
    wheelbase: 4.70,
    track: 2.15,
    wheelRadius: 0.48,
    clearance: 0.26,
    bodyColor: 0x1b7a43,
    seatX: -0.76,
    wheels: 4,
    peakTorqueNm: 850,
    suspStiff: 52,
    suspDamp: 8.0,
  },
  {
    id: "safa_tempo",
    name: "Safa Tempo 3-Wheeler EV",
    plate: "BAGMATI BAB 8227",
    plateBg: "#fbc02d",
    plateFg: "#111111",
    maxKmh: 44,
    massKg: 760,
    wheelbase: 2.25,
    track: 1.24,
    wheelRadius: 0.30,
    clearance: 0.18,
    bodyColor: 0x2e8b57,
    seatX: 0.0,
    wheels: 3,
    peakTorqueNm: 145,
    suspStiff: 28,
    suspDamp: 4.2,
  },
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
  const grp = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.25, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.4, metalness: 0.7 });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.24, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  grp.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.25, 16), rimMat);
  rim.rotation.z = Math.PI / 2;
  grp.add(rim);

  // Brake disc & red caliper inside wheel
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.44, radius * 0.44, 0.06, 16), darkMat);
  disc.rotation.z = Math.PI / 2;
  grp.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 }));
  caliper.position.set(0, 0.08, -radius * 0.34);
  grp.add(caliper);

  // 5-spoke star geometry so wheel rotation is clearly visible!
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.255, radius * 0.56, 0.055), darkMat);
    spoke.rotation.x = (i * Math.PI * 2) / 5;
    grp.add(spoke);
  }
  return grp;
}

export function buildVehicleRig(spec) {
  const root = new THREE.Group();
  const chassis = new THREE.Group(); // Sprung body (rolls/pitches/heaves)
  root.add(chassis);

  // Under-chassis soft contact shadow so the vehicle always sits planted on asphalt
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.wheels === 3 ? 2.1 : 2.55, spec.id === "sajha_ev" ? 9.6 : 5.25),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTex(),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.78, metalness: 0.14 });
  const wheelWellMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.95 });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xe8edf3, roughness: 0.12, metalness: 0.94, clearcoat: 0.5, envMapIntensity: 1.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101d28,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85,
    transparent: true,
    opacity: 0.58,
  });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x3b332d, roughness: 0.85 });

  let driverDoor = null;
  let steeringWheel = null;
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0xff1e1e, emissiveIntensity: 1.45, roughness: 0.2 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 0.65, roughness: 0.25 });
  const reverseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffffff, emissiveIntensity: 0.0 });
  const headGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff1c9, emissiveIntensity: 0.6 });

  if (spec.id === "scorpio_classic" || spec.id === "scorpio_n") {
    const isN = spec.id === "scorpio_n";
    const bodyLen = isN ? 4.55 : 4.35;

    // 1. Sculpted beveled SUV silhouette extruded horizontally across width (-X..+X)
    const sideProfile = new THREE.Shape();
    const hb = bodyLen * 0.5;
    sideProfile.moveTo(-hb + 0.08, 0.44);
    sideProfile.lineTo(hb - 0.14, 0.44);
    sideProfile.lineTo(hb, 0.68);
    sideProfile.lineTo(hb - 0.05, 1.06);
    sideProfile.lineTo(0.86, 1.24); // Hood cowl
    sideProfile.lineTo(0.42, 1.84); // Sloped A-pillar
    sideProfile.lineTo(-hb + 0.24, 1.86); // Roofline
    sideProfile.lineTo(-hb + 0.04, 1.24); // Rear D-pillar
    sideProfile.lineTo(-hb, 0.58);
    sideProfile.closePath();

    const lowerGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: 1.66,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    lowerGeo.rotateY(Math.PI / 2);
    // Align X center to 0 (shape Z maps to local +Z forward!)
    lowerGeo.computeBoundingBox();
    const cx = (lowerGeo.boundingBox.min.x + lowerGeo.boundingBox.max.x) * 0.5;
    lowerGeo.translate(-cx, 0, 0);

    // Build cleanly sculpted lower body + recessed cabin greenhouse
    const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.66, bodyLen), paintMat);
    lowerTub.position.set(0, 0.77, 0);
    lowerTub.castShadow = true;
    lowerTub.receiveShadow = true;
    chassis.add(lowerTub);

    // Beveled sculpted hood cap + air scoop
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(-0.79, -0.66);
    hoodShape.lineTo(0.79, -0.66);
    hoodShape.lineTo(0.74, 0.66);
    hoodShape.lineTo(-0.74, 0.66);
    hoodShape.closePath();
    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
    hoodGeo.rotateX(Math.PI / 2);
    const hood = new THREE.Mesh(hoodGeo, paintMat);
    hood.position.set(0, 1.23, 1.48);
    hood.rotation.x = 0.055;
    hood.castShadow = true;
    chassis.add(hood);

    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.56), trimMat);
    scoop.position.set(0, 1.27, 1.42);
    chassis.add(scoop);

    // Dark recessed wheel wells + half-torus wheel arch fender flares
    for (const sx of [-0.76, 0.76]) {
      for (const wz of [spec.wheelbase * 0.5, -spec.wheelbase * 0.5]) {
        const well = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.34, 16), wheelWellMat);
        well.rotation.z = Math.PI / 2;
        well.position.set(sx, 0.48, wz);
        chassis.add(well);

        const flare = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.055, 8, 16, Math.PI), trimMat);
        flare.rotation.y = Math.PI / 2;
        flare.position.set(sx < 0 ? -0.90 : 0.90, 0.48, wz);
        chassis.add(flare);
      }
    }

    // Front & rear rugged SUV bumpers + silver skid plate
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.34, 0.28), trimMat);
    fBumper.position.set(0, 0.51, bodyLen * 0.5 + 0.02);
    fBumper.castShadow = true;
    chassis.add(fBumper);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.18, 0.12), chromeMat);
    skid.position.set(0, 0.39, bodyLen * 0.5 + 0.12);
    chassis.add(skid);

    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.32, 0.24), trimMat);
    rBumper.position.set(0, 0.51, -bodyLen * 0.5 - 0.01);
    rBumper.castShadow = true;
    chassis.add(rBumper);

    // Iconic 7-slat vertical chrome Scorpio grille
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.08), trimMat);
    grilleBox.position.set(0, 0.92, bodyLen * 0.5 + 0.02);
    chassis.add(grilleBox);
    for (let s = -3; s <= 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.10), chromeMat);
      slat.position.set(s * 0.135, 0.92, bodyLen * 0.5 + 0.03);
      chassis.add(slat);
    }

    // Multi-segment headlights, fog lamps, vertical Scorpio rear taillights & indicators
    for (const sx of [-0.68, 0.68]) {
      const hlPod = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.23, 0.07), trimMat);
      hlPod.position.set(sx, 0.92, bodyLen * 0.5);
      chassis.add(hlPod);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.09), headGlowMat);
      hl.position.set(sx, 0.92, bodyLen * 0.5 + 0.01);
      chassis.add(hl);
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12), headGlowMat);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(sx * 1.05, 0.51, bodyLen * 0.5 + 0.14);
      chassis.add(fog);

      // Multi-segment recessed vertical Scorpio tail lamps + amber turn + reverse lamp
      const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.64, 0.08), trimMat);
      tlHousing.position.set(sx * 1.15, 1.18, -bodyLen * 0.5);
      chassis.add(tlHousing);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.36, 0.09), brakeMat);
      tl.position.set(sx * 1.15, 1.28, -bodyLen * 0.5 - 0.01);
      chassis.add(tl);
      const amber = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.10, 0.09), amberMat);
      amber.position.set(sx * 1.15, 1.04, -bodyLen * 0.5 - 0.01);
      chassis.add(amber);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.09), reverseMat);
      rev.position.set(sx * 1.15, 0.92, -bodyLen * 0.5 - 0.01);
      chassis.add(rev);

      // Side step footboards
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 2.0), trimMat);
      step.position.set(sx * 1.40, 0.42, 0.0);
      chassis.add(step);

      // Roof rails
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.45), chromeMat);
      rail.position.set(sx * 0.96, 1.96, -0.35);
      chassis.add(rail);

      // ORVM side mirrors
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.13, 0.12), paintMat);
      mirror.position.set(sx * 1.45, 1.28, 0.62);
      chassis.add(mirror);
    }

    // Subtle valley road-dust weathering rocker skirt
    const dustSkirt = new THREE.Mesh(
      new THREE.BoxGeometry(1.80, 0.14, bodyLen + 0.01),
      new THREE.MeshStandardMaterial({ color: 0x766c5d, roughness: 0.95 })
    );
    dustSkirt.position.set(0, 0.46, 0);
    chassis.add(dustSkirt);

    // Tailgate spoiler, rear wiper & chrome trim bar
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.24), paintMat);
    spoiler.position.set(0, 1.88, -bodyLen * 0.5 + 0.08);
    chassis.add(spoiler);
    const rearWiper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.025, 0.025), trimMat);
    rearWiper.position.set(0.08, 1.18, -bodyLen * 0.5 - 0.02);
    rearWiper.rotation.z = 0.18;
    chassis.add(rearWiper);
    for (const wx of [-0.25, 0.35]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.025), trimMat);
      wiper.position.set(wx, 1.24, 1.04);
      wiper.rotation.z = 0.15;
      chassis.add(wiper);
    }
    const rearChromeBar = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.08, 0.06), chromeMat);
    rearChromeBar.position.set(0, 1.02, -bodyLen * 0.5 - 0.01);
    chassis.add(rearChromeBar);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 10), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.55, 0.34, -bodyLen * 0.5 - 0.05);
    chassis.add(exhaust);

    // Tapered Roof cap & A/B/C/D pillars + tinted reflective glass
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 2.75), paintMat);
    roof.position.set(0, 1.88, -0.42);
    roof.castShadow = true;
    chassis.add(roof);

    for (const px of [-0.75, 0.75]) {
      for (const [pz, tilt] of [[0.78, -0.42], [-0.05, 0.0], [-0.92, 0.0], [-1.72, 0.12]]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.74, 0.11), trimMat);
        pil.position.set(px, 1.50, pz);
        pil.rotation.x = tilt;
        chassis.add(pil);
      }
      const sideG = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.56, 2.25), glassMat);
      sideG.position.set(px * 1.01, 1.48, -0.52);
      chassis.add(sideG);
    }
    const fWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 0.04), glassMat);
    fWindshield.position.set(0, 1.49, 0.84);
    fWindshield.rotation.x = -0.46;
    chassis.add(fWindshield);

    const rWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.60, 0.04), glassMat);
    rWindshield.position.set(0, 1.49, -1.82);
    rWindshield.rotation.x = 0.12;
    chassis.add(rWindshield);

    // Hinged RHD Driver Door (Right side = -X when +Z forward)
    driverDoor = new THREE.Group();
    driverDoor.position.set(-0.90, 0.82, 0.70);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 1.02), paintMat);
    doorPanel.position.set(0, 0, -0.51);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.16), chromeMat);
    handle.position.set(-0.045, 0.18, -0.85);
    driverDoor.add(doorPanel, handle);
    chassis.add(driverDoor);
    const psHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.16), chromeMat);
    psHandle.position.set(0.91, 1.00, -0.15);
    chassis.add(psHandle);

    // Full RHD Interior Cockpit (Dashboard, Gauges, Seats, Gear Lever, RHD Steering Wheel at -0.42)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.34, 0.42), dashMat);
    dash.position.set(0, 1.18, 0.66);
    chassis.add(dash);

    const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.16), new THREE.MeshBasicMaterial({ map: makeGaugeTexture() }));
    gaugePanel.position.set(spec.seatX, 1.30, 0.44);
    gaugePanel.rotation.y = Math.PI;
    chassis.add(gaugePanel);

    steeringWheel = new THREE.Group();
    steeringWheel.position.set(spec.seatX, 1.32, 0.36);
    steeringWheel.rotation.x = -0.35;
    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 20), trimMat);
    const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.02), chromeMat);
    steeringWheel.add(swRim, swSpoke);
    chassis.add(steeringWheel);

    const gearStick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.24, 8), chromeMat);
    gearStick.position.set(0, 0.96, 0.32);
    gearStick.rotation.x = -0.15;
    chassis.add(gearStick);

    for (const sx of [-0.42, 0.42]) {
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.50), seatMat);
      seatBase.position.set(sx, 0.84, -0.05);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.14), seatMat);
      seatBack.position.set(sx, 1.16, -0.26);
      seatBack.rotation.x = -0.14;
      chassis.add(seatBase, seatBack);
    }
    const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.20, 0.52), seatMat);
    rearBench.position.set(0, 0.86, -0.95);
    chassis.add(rearBench);

    const plateTex = makePlateTexture(spec.plate, spec.plateBg, spec.plateFg);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.2, emissive: 0xffffff, emissiveMap: plateTex, emissiveIntensity: 0.18 });
    const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    fPlate.position.set(0, 0.52, bodyLen * 0.5 + 0.17);
    const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    rPlate.position.set(0, 0.84, -bodyLen * 0.5 - 0.03);
    rPlate.rotation.y = Math.PI;
    chassis.add(fPlate, rPlate);
  } else {
    // Detailed Sajha EV Bus or Safa Tempo 3W with clearcoat paint, reflective glass & lights
    const isTempo = spec.wheels === 3;
    const w = isTempo ? 1.46 : 2.48;
    const h = isTempo ? 1.72 : 2.95;
    const l = isTempo ? 3.05 : 8.90;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.62, l), paintMat);
    body.position.set(0, spec.wheelRadius + h * 0.34, 0);
    body.castShadow = true;
    chassis.add(body);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.36, l * 0.96), isTempo ? new THREE.MeshPhysicalMaterial({ color: 0xf4f6f8, roughness: 0.35, clearcoat: 0.8 }) : paintMat);
    upper.position.set(0, spec.wheelRadius + h * 0.82, 0);
    upper.castShadow = true;
    chassis.add(upper);

    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, h * 0.25, l * 0.88), glassMat);
    glassBand.position.set(0, spec.wheelRadius + h * 0.78, 0);
    chassis.add(glassBand);

    for (const sx of [-w * 0.36, w * 0.36]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), headGlowMat);
      hl.position.set(sx, spec.wheelRadius + 0.48, l * 0.502);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.08), brakeMat);
      tl.position.set(sx, spec.wheelRadius + 0.56, -l * 0.502);
      chassis.add(hl, tl);
    }

    steeringWheel = new THREE.Group();
    steeringWheel.position.set(spec.seatX, spec.wheelRadius + 1.0, l * 0.36);
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 16), trimMat);
    steeringWheel.add(sw);
    chassis.add(steeringWheel);

    const plateTex = makePlateTexture(spec.plate, spec.plateBg, spec.plateFg);
    const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), new THREE.MeshBasicMaterial({ map: plateTex }));
    fPlate.position.set(0, spec.wheelRadius + 0.25, l * 0.505);
    chassis.add(fPlate);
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
  const wheelCoords = spec.wheels === 3
    ? [[0, halfWb, true], [-halfTrack, -halfWb, false], [halfTrack, -halfWb, false]]
    : [[-halfTrack, halfWb, true], [halfTrack, halfWb, true], [-halfTrack, -halfWb, false], [halfTrack, -halfWb, false]];

  const wheels = wheelCoords.map(([wx, wz, isSteer]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, spec.wheelRadius, wz);
    const spinGrp = buildWheelMesh(spec.wheelRadius);
    pivot.add(spinGrp);
    root.add(pivot);
    return { pivot, spinGrp, wx, wz, isSteer, baseY: spec.wheelRadius };
  });

  return { root, chassis, wheels, steeringWheel, driverDoor, headLight, brakeMat, reverseMat, headGlowMat, spec };
}

/**
 * Upgraded Kathmandu AI traffic mesh (Sajha EV green, Nepal Yatayat blue/cream,
 * White Taxi, Safa Tempo, Commuter Motorcycle) with clearcoat paint, glass, taillights & contact shadow.
 */
export function buildTrafficVehicleMesh(idx) {
  const grp = new THREE.Group();
  const kind = idx % 5; // 0=Sajha Bus, 1=White Taxi, 2=Safa Tempo, 3=Nepal Yatayat, 4=Motorcycle/Scooter
  const specs = [
    { w: 2.38, h: 2.75, l: 8.6, col: 0x1b7a43 },
    { w: 1.56, h: 1.44, l: 3.65, col: 0xdcdede },
    { w: 1.42, h: 1.72, l: 2.95, col: 0x2e8b57 },
    { w: 2.18, h: 2.55, l: 7.4, col: 0x1e40af },
    { w: 0.65, h: 1.05, l: 1.95, col: 0xb91c1c },
  ];
  const s = specs[kind];

  const paintMat = new THREE.MeshPhysicalMaterial({ color: s.col, roughness: 0.26, metalness: 0.22, clearcoat: 0.85, envMapIntensity: 0.95 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x122230, roughness: 0.06, metalness: 0.15, clearcoat: 1.0, envMapIntensity: 1.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.85 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xff1e1e, emissiveIntensity: 1.3 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(s.w * 1.35, s.l * 1.15),
    new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.82;
  grp.add(shadow);

  const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h * 0.56, s.l), paintMat);
  body.position.y = s.h * 0.28 - 0.55;
  body.castShadow = true;
  grp.add(body);

  if (kind !== 4) {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.92, s.h * 0.42, s.l * (kind === 1 ? 0.56 : 0.88)), glassMat);
    cabin.position.set(0, s.h * 0.68 - 0.55, kind === 1 ? -0.25 : 0);
    cabin.castShadow = true;
    grp.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.90, 0.08, s.l * (kind === 1 ? 0.54 : 0.86)), kind === 2 ? new THREE.MeshStandardMaterial({ color: 0xf4f6f8 }) : paintMat);
    roof.position.set(0, s.h * 0.90 - 0.55, kind === 1 ? -0.25 : 0);
    grp.add(roof);
  }

  for (const wx of [-s.w * 0.46, s.w * 0.46]) {
    for (const wz of [-s.l * 0.34, s.l * 0.34]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.20, 12), trimMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(kind === 4 ? 0 : wx, -0.53, wz);
      grp.add(wheel);
    }
    if (kind !== 4) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.06), tailMat);
      tl.position.set(wx * 0.72, -0.22, -s.l * 0.505);
      grp.add(tl);
    }
  }
  return grp;
}

export function buildCharacterMesh() {
  const grp = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x264653, roughness: 0.8 });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68b59, roughness: 0.7 });
  const topiMat = new THREE.MeshStandardMaterial({ color: 0x8d2b2b, roughness: 0.9 }); // Dhaka Topi accent

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.24), coatMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), skinMat);
  head.position.y = 1.58;
  head.castShadow = true;
  const topi = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.10, 12), topiMat);
  topi.position.y = 1.70;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.72, 0.16), pantMat);
  legL.position.set(0.11, 0.44, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.72, 0.16), pantMat);
  legR.position.set(-0.11, 0.44, 0);
  legR.castShadow = true;
  grp.add(torso, head, topi, legL, legR);
  return { grp, legL, legR };
}
