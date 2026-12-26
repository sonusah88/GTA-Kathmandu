import * as THREE from "three";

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
    bodyColor: 0xd8dce2, // Pearl White Scorpio Classic (distinct from black box)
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

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1d2128, roughness: 0.75, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15, metalness: 0.92 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x182b3a,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.68,
  });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x3b332d, roughness: 0.85 });

  let driverDoor = null;
  let steeringWheel = null;
  let brakeMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x330000, emissiveIntensity: 0.4 });
  let reverseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xffffff, emissiveIntensity: 0.0 });
  let headGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff3d0, emissiveIntensity: 0.4 });

  if (spec.id === "scorpio_classic" || spec.id === "scorpio_n") {
    const isN = spec.id === "scorpio_n";
    // 1. Lower sculpted chassis tub + wheel arch flares + side steps
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, isN ? 4.55 : 4.35), paintMat);
    lowerBody.position.set(0, 0.78, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    chassis.add(lowerBody);

    // Sculpted hood + hood scoop bulge
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.16, 1.32), paintMat);
    hood.position.set(0, 1.17, 1.48);
    hood.rotation.x = 0.06;
    hood.castShadow = true;
    chassis.add(hood);

    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.56), trimMat);
    scoop.position.set(0, 1.24, 1.42);
    chassis.add(scoop);

    // Front & rear rugged SUV bumpers + silver skid plate
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.34, 0.28), trimMat);
    fBumper.position.set(0, 0.52, 2.18);
    chassis.add(fBumper);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.12), chromeMat);
    skid.position.set(0, 0.40, 2.28);
    chassis.add(skid);

    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.32, 0.24), trimMat);
    rBumper.position.set(0, 0.52, -2.16);
    chassis.add(rBumper);

    // Iconic 7-slat vertical chrome Scorpio grille
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.08), trimMat);
    grilleBox.position.set(0, 0.92, 2.19);
    chassis.add(grilleBox);
    for (let s = -3; s <= 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.10), chromeMat);
      slat.position.set(s * 0.135, 0.92, 2.20);
      chassis.add(slat);
    }

    // Dual projector headlights + fog lamps
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.08), headGlowMat);
      hl.position.set(sx, 0.92, 2.18);
      chassis.add(hl);
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12), headGlowMat);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(sx * 1.05, 0.52, 2.30);
      chassis.add(fog);

      // Vertical Scorpio signature rear tail lamps + reverse lamps
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.08), brakeMat);
      tl.position.set(sx * 1.15, 1.15, -2.18);
      chassis.add(tl);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.09), reverseMat);
      rev.position.set(sx * 1.15, 0.95, -2.19);
      chassis.add(rev);

      // Side step footboards & wheel arch cladding
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 1.95), trimMat);
      step.position.set(sx * 1.38, 0.42, 0.0);
      chassis.add(step);

      // Roof rails
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.4), trimMat);
      rail.position.set(sx * 0.96, 1.96, -0.35);
      chassis.add(rail);

      // ORVM side mirrors
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.12), paintMat);
      mirror.position.set(sx * 1.44, 1.28, 0.62);
      chassis.add(mirror);
    }

    // Subtle valley road-dust weathering rocker skirt along lower body
    const dustSkirt = new THREE.Mesh(
      new THREE.BoxGeometry(1.80, 0.16, isN ? 4.56 : 4.36),
      new THREE.MeshStandardMaterial({ color: 0x7d7262, roughness: 0.95, metalness: 0.0 })
    );
    dustSkirt.position.set(0, 0.44, 0);
    chassis.add(dustSkirt);

    // Flared wheel arches + windshield wipers + rear chrome Scorpio bar
    for (const sx of [-0.90, 0.90]) {
      for (const wz of [1.34, -1.34]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.86), trimMat);
        arch.position.set(sx, 0.72, wz);
        chassis.add(arch);
      }
    }
    for (const wx of [-0.25, 0.35]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.025), trimMat);
      wiper.position.set(wx, 1.24, 1.04);
      wiper.rotation.z = 0.15;
      chassis.add(wiper);
    }
    const rearChromeBar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.06), chromeMat);
    rearChromeBar.position.set(0, 1.02, -2.19);
    chassis.add(rearChromeBar);

    // Dual exhaust pipe
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.25, 10), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.55, 0.34, -2.22);
    chassis.add(exhaust);

    // Roof cap & A/B/C/D pillars + tinted windshield/rear/side glass
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.09, 2.75), paintMat);
    roof.position.set(0, 1.88, -0.42);
    roof.castShadow = true;
    chassis.add(roof);

    for (const px of [-0.74, 0.74]) {
      for (const [pz, tilt] of [[0.78, -0.42], [-0.05, 0.0], [-0.92, 0.0], [-1.72, 0.12]]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.10), trimMat);
        pil.position.set(px, 1.50, pz);
        pil.rotation.x = tilt;
        chassis.add(pil);
      }
      // Side glass panels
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
    driverDoor.position.set(-0.90, 0.82, 0.70); // Hinge at front A-pillar
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 1.02), paintMat);
    doorPanel.position.set(0, 0, -0.51);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), chromeMat);
    handle.position.set(-0.04, 0.18, -0.85);
    driverDoor.add(doorPanel, handle);
    chassis.add(driverDoor);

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

    // Front & Rear Embossed Bagmati License Plates
    const plateTex = makePlateTexture(spec.plate, spec.plateBg, spec.plateFg);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
    const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    fPlate.position.set(0, 0.54, 2.33);
    const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    rPlate.position.set(0, 0.84, -2.20);
    rPlate.rotation.y = Math.PI;
    chassis.add(fPlate, rPlate);
  } else {
    // Detailed Sajha EV Bus or Safa Tempo 3W
    const isTempo = spec.wheels === 3;
    const w = isTempo ? 1.46 : 2.48;
    const h = isTempo ? 1.72 : 2.95;
    const l = isTempo ? 3.05 : 8.90;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.62, l), paintMat);
    body.position.set(0, spec.wheelRadius + h * 0.34, 0);
    body.castShadow = true;
    chassis.add(body);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.36, l * 0.96), isTempo ? new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.6 }) : paintMat);
    upper.position.set(0, spec.wheelRadius + h * 0.82, 0);
    upper.castShadow = true;
    chassis.add(upper);

    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, h * 0.25, l * 0.88), glassMat);
    glassBand.position.set(0, spec.wheelRadius + h * 0.78, 0);
    chassis.add(glassBand);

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
