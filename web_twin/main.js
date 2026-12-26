import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { VEHICLE_SPECS, buildVehicleRig, buildCharacterMesh } from "./modules/scorpio.js";
import { BuildingColliderGrid, VehiclePhysicsController } from "./modules/physics.js";
import { KathmanduAudioEngine } from "./modules/audio.js";
import { buildSkyAndValleyRim, buildDetailedTerrain, buildKathmanduWorld } from "./modules/world.js";

const ORIGIN_E = 335902.95;
const ORIGIN_N = 3064008.09;
const ORIGIN_Z = 1308.0;

const WEATHER_PRESETS = [
  { name: "Clear Winter Morning", elev: 22, azim: 128, turb: 2.2, rayleigh: 1.4, mie: 0.004, fog: 0xa6c8e4, fogDensity: 0.00010, sunInt: 3.1, sunCol: 0xfff5e0, ambInt: 0.72, night: false, rain: false, wet: false, exp: 0.95 },
  { name: "Clear Afternoon", elev: 58, azim: 175, turb: 3.2, rayleigh: 1.8, mie: 0.005, fog: 0x9ec5e6, fogDensity: 0.00013, sunInt: 3.3, sunCol: 0xffffff, ambInt: 0.78, night: false, rain: false, wet: false, exp: 0.95 },
  { name: "Cloudy Afternoon", elev: 44, azim: 160, turb: 8.5, rayleigh: 2.8, mie: 0.014, fog: 0x8d9aa8, fogDensity: 0.00028, sunInt: 1.4, sunCol: 0xdce4ed, ambInt: 0.92, night: false, rain: false, wet: false, exp: 0.90 },
  { name: "Kathmandu Valley Haze", elev: 26, azim: 135, turb: 9.8, rayleigh: 3.4, mie: 0.032, fog: 0xc8b89a, fogDensity: 0.00048, sunInt: 2.1, sunCol: 0xffd79e, ambInt: 0.76, night: false, rain: false, wet: false, exp: 0.92 },
  { name: "Monsoon Rainstorm", elev: 32, azim: 155, turb: 10.0, rayleigh: 3.5, mie: 0.04, fog: 0x455362, fogDensity: 0.00062, sunInt: 0.9, sunCol: 0xb6c7d8, ambInt: 0.70, night: false, rain: true, wet: true, exp: 0.85 },
  { name: "Wet-Road Post-Rain", elev: 36, azim: 215, turb: 3.6, rayleigh: 1.9, mie: 0.008, fog: 0x8cb3d4, fogDensity: 0.00016, sunInt: 2.8, sunCol: 0xfff0d4, ambInt: 0.76, night: false, rain: false, wet: true, exp: 0.96 },
  { name: "Golden-Hour Sunset", elev: 7, azim: 258, turb: 6.5, rayleigh: 3.2, mie: 0.018, fog: 0xd17e54, fogDensity: 0.00026, sunInt: 2.6, sunCol: 0xff944d, ambInt: 0.55, night: false, rain: false, wet: false, exp: 0.92 },
  { name: "Nighttime Urban + TIA", elev: -8, azim: 290, turb: 1.0, rayleigh: 0.4, mie: 0.002, fog: 0x0b1220, fogDensity: 0.00032, sunInt: 0.35, sunCol: 0x7da0d6, ambInt: 0.32, night: true, rain: false, wet: false, exp: 1.05 },
];

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
document.getElementById("canvas-wrap").appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 28000);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enabled = false;
orbit.enableDamping = true;

// Calibrated Directional Sunlight with player-tracking shadow frustum
const sun = new THREE.DirectionalLight(0xfff5e0, 3.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 750;
sun.shadow.camera.left = -145;
sun.shadow.camera.right = 145;
sun.shadow.camera.top = 145;
sun.shadow.camera.bottom = -145;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

const amb = new THREE.HemisphereLight(0xb8d7f5, 0x3b352c, 0.72);
scene.add(amb);

const audio = new KathmanduAudioEngine();
const keys = {};
let worldData = null;
let worldRefs = null;
let terrainSampler = () => 0;
let phys = null;
let vehIdx = 0;
let vehicleRig = null;
let charRig = null;
let camMode = 0; // 0=Chase, 1=RHD Cockpit, 2=Orbit
let era2026 = false;
let currentWeather = 0;
let rainSystem = null;
let aiTraffic = [];
const sunDirVec = new THREE.Vector3(0.4, 0.6, -0.5).normalize();

function rebuildVehicle(idx) {
  if (vehicleRig) scene.remove(vehicleRig.root);
  vehIdx = idx;
  const spec = VEHICLE_SPECS[vehIdx];
  vehicleRig = buildVehicleRig(spec);
  scene.add(vehicleRig.root);
  document.getElementById("veh-label").textContent = spec.name;
  document.getElementById("plate-label").textContent = `Plate: ${spec.plate}`;
}

function buildRain() {
  const count = 2800;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = (Math.random() - 0.5) * 140;
    arr[i * 3 + 1] = Math.random() * 55;
    arr[i * 3 + 2] = (Math.random() - 0.5) * 140;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  rainSystem = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xc2dbf2, size: 0.4, transparent: true, opacity: 0.6 }));
  rainSystem.visible = false;
  scene.add(rainSystem);
}

function spawnLHTTraffic(roads) {
  const arterial = roads.filter((r) => (r.hw.includes("trunk") || r.hw.includes("primary")) && r.pts.length >= 4);
  const colors = [0x1b7a43, 0x2e8b57, 0xf2f4f7, 0xc62828, 0x264653, 0xe9c46a];
  for (let i = 0; i < Math.min(44, arterial.length); i++) {
    const r = arterial[(i * 7) % arterial.length];
    const isBus = i % 5 === 0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(isBus ? 2.4 : 1.65, isBus ? 2.9 : 1.45, isBus ? 8.5 : 3.9),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.4, metalness: 0.2 })
    );
    mesh.castShadow = true;
    scene.add(mesh);
    aiTraffic.push({ mesh, pts: r.pts, t: (i * 0.13) % 1, speed: isBus ? 0.024 : 0.044, dir: i % 2 === 0 ? 1 : -1 });
  }
}

function applyWeather(sky, idx) {
  currentWeather = idx;
  const p = WEATHER_PRESETS[idx];
  const phi = THREE.MathUtils.degToRad(90 - p.elev);
  const theta = THREE.MathUtils.degToRad(p.azim);
  sunDirVec.setFromSphericalCoords(1, phi, theta);

  const uniforms = sky.material.uniforms;
  uniforms.turbidity.value = p.turb;
  uniforms.rayleigh.value = p.rayleigh;
  uniforms.mieCoefficient.value = p.mie;
  uniforms.mieDirectionalG.value = 0.82;
  uniforms.sunPosition.value.copy(sunDirVec);

  scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);
  sun.intensity = p.sunInt;
  sun.color.setHex(p.sunCol);
  amb.intensity = p.ambInt;
  renderer.toneMappingExposure = p.exp;
  scene.environmentIntensity = p.night ? 0.18 : 0.45;

  if (vehicleRig) {
    vehicleRig.headLight.intensity = p.night ? 95 : 0;
    vehicleRig.headGlowMat.emissiveIntensity = p.night ? 2.5 : 0.35;
  }
  if (worldRefs) {
    worldRefs.nightLightsGroup.visible = p.night;
    worldRefs.lampMat.color.setHex(p.night ? 0xffdf8e : 0x333842);
    worldRefs.bldgMat.emissive.setHex(p.night ? 0xffdca8 : 0x000000);
    worldRefs.bldgMat.emissiveIntensity = p.night ? 1.15 : 0.0;
    for (const rm of worldRefs.roadMats) {
      rm.roughness = p.wet ? 0.24 : 0.84;
      rm.metalness = p.wet ? 0.18 : 0.02;
    }
  }
  if (rainSystem) rainSystem.visible = p.rain;
  document.getElementById("sel-weather").value = String(idx);
}

function toggleEra() {
  era2026 = !era2026;
  if (worldRefs) {
    worldRefs.biccClassicRoof.visible = !era2026;
    worldRefs.biccFireRoof.visible = era2026;
  }
  const btn = document.getElementById("btn-era");
  btn.textContent = era2026 ? "Era: 2026 Post-Fire (B)" : "Era: Pre-2025 (B)";
  btn.classList.toggle("active", era2026);
}

function populateLandmarks(landmarks) {
  const container = document.getElementById("landmark-list");
  for (const lm of landmarks) {
    const btn = document.createElement("button");
    btn.className = "lm-btn";
    btn.textContent = `${lm.index}. ${lm.name}`;
    btn.onclick = () => {
      phys.x = lm.ue5_cm.x / 100;
      phys.z = lm.ue5_cm.y / 100;
      phys.y = terrainSampler(phys.x, phys.z);
      phys.vx = 0;
      phys.vz = 0;
      phys.onFoot = false;
      document.getElementById("zone-name").textContent = lm.name;
    };
    container.appendChild(btn);
  }
}

function drawMinimap() {
  const canvas = document.getElementById("minimap");
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0e1520";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const t = worldData.terrain;
  const toMx = (x) => ((x - t.west_x_m) / t.width_m) * canvas.width;
  const toMy = (z) => ((z - t.north_z_m) / t.depth_m) * canvas.height;

  ctx.strokeStyle = "#2d7bb8";
  ctx.lineWidth = 2;
  for (const rv of worldData.rivers) {
    ctx.beginPath();
    rv.pts.forEach((p, idx) => (idx ? ctx.lineTo(toMx(p[0]), toMy(p[2])) : ctx.moveTo(toMx(p[0]), toMy(p[2]))));
    ctx.stroke();
  }
  ctx.strokeStyle = "#6e7a8c";
  ctx.lineWidth = 0.8;
  for (const rd of worldData.roads) {
    ctx.beginPath();
    rd.pts.forEach((p, idx) => (idx ? ctx.lineTo(toMx(p[0]), toMy(p[2])) : ctx.moveTo(toMx(p[0]), toMy(p[2]))));
    ctx.stroke();
  }
  for (const lm of worldData.landmarks) {
    ctx.fillStyle = "#4ef0b8";
    ctx.fillRect(toMx(lm.ue5_cm.x / 100) - 2, toMy(lm.ue5_cm.y / 100) - 2, 4, 4);
  }

  const px = toMx(phys.onFoot ? phys.charX : phys.x);
  const py = toMy(phys.onFoot ? phys.charZ : phys.z);
  ctx.fillStyle = "#ff4d4d";
  ctx.beginPath();
  ctx.arc(px, py, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

async function init() {
  const [worldRes, bldgRes] = await Promise.all([fetch("./data/ktm_world.json"), fetch("./data/ktm_buildings.json")]);
  worldData = await worldRes.json();
  const buildings = await bldgRes.json();

  const sky = buildSkyAndValleyRim(scene);
  terrainSampler = buildDetailedTerrain(scene, worldData.terrain);
  worldRefs = buildKathmanduWorld(scene, worldData, buildings, terrainSampler);
  const colliderGrid = new BuildingColliderGrid(buildings, 32);
  phys = new VehiclePhysicsController(terrainSampler, colliderGrid);

  rebuildVehicle(0);
  charRig = buildCharacterMesh();
  charRig.grp.visible = false;
  scene.add(charRig.grp);

  spawnLHTTraffic(worldData.roads);
  buildRain();
  populateLandmarks(worldData.landmarks);
  applyWeather(sky, 0);

  document.getElementById("loading").style.display = "none";

  // UI & Keyboard controls
  document.getElementById("btn-cam").onclick = () => {
    camMode = (camMode + 1) % 3;
    document.getElementById("btn-cam").textContent = ["Cam: Chase (C)", "Cam: RHD Cockpit (C)", "Cam: Free Orbit (C)"][camMode];
    orbit.enabled = camMode === 2;
    if (orbit.enabled) orbit.target.set(phys.x, phys.y + 1.5, phys.z);
  };
  document.getElementById("btn-veh").onclick = () => {
    rebuildVehicle((vehIdx + 1) % VEHICLE_SPECS.length);
    applyWeather(sky, currentWeather);
  };
  document.getElementById("btn-era").onclick = toggleEra;
  document.getElementById("btn-mute").onclick = () => {
    audio.unlock();
    const m = audio.toggleMute();
    document.getElementById("btn-mute").textContent = m ? "Audio: Off (M)" : "Audio: On (M)";
  };
  document.getElementById("sel-weather").onchange = (e) => applyWeather(sky, Number(e.target.value));

  window.addEventListener("pointerdown", () => audio.unlock(), { once: true });
  window.addEventListener("keydown", (e) => {
    audio.unlock();
    keys[e.code] = true;
    if (e.code === "KeyC") document.getElementById("btn-cam").click();
    if (e.code === "KeyV") document.getElementById("btn-veh").click();
    if (e.code === "KeyB") toggleEra();
    if (e.code === "KeyM") document.getElementById("btn-mute").click();
    if (e.code === "KeyR") phys.recoverVehicle();
    if (e.code === "KeyH") audio.playHorn();
    if (e.code === "KeyE") {
      const nowOnFoot = phys.toggleEnterExit();
      charRig.grp.visible = nowOnFoot;
    }
    if (e.code === "KeyT") {
      applyWeather(sky, (currentWeather + 1) % WEATHER_PRESETS.length);
    }
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Automated QA helper exposed for verification
  window.__ktmRunQA = () => {
    const pre = { x: phys.x, y: phys.y, z: phys.z };
    const spec = VEHICLE_SPECS[vehIdx];
    for (let i = 0; i < 180; i++) phys.step(1 / 60, { throttle: 1, steer: 0, handbrake: false }, spec, false);
    const accelKmh = Math.hypot(phys.vx, phys.vz) * 3.6;
    for (let i = 0; i < 60; i++) phys.step(1 / 60, { throttle: 0, steer: 0, handbrake: true }, spec, false);
    const brakeKmh = Math.hypot(phys.vx, phys.vz) * 3.6;
    return {
      spawn: pre,
      after_3s_throttle_kmh: Number(accelKmh.toFixed(1)),
      after_1s_handbrake_kmh: Number(brakeKmh.toFixed(1)),
      rpm: Math.round(phys.rpm),
      gear: phys.gear,
      wheelOffsets: phys.wheelOffsets.map((v) => Number(v.toFixed(3))),
    };
  };

  let lastT = performance.now(), fpsAcc = 0, fpsCount = 0;
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    const spec = VEHICLE_SPECS[vehIdx];
    const wPreset = WEATHER_PRESETS[currentWeather];
    const throttle = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    const handbrake = Boolean(keys.Space);

    phys.step(dt, { throttle, steer, handbrake }, spec, wPreset.wet);
    if (phys.lastImpact > 0.1) audio.playImpact(phys.lastImpact);

    // Sync Vehicle Mesh & 4 Independent Wheels + RHD Steering + Lights + Door
    vehicleRig.root.position.set(phys.x, phys.y, phys.z);
    vehicleRig.root.rotation.set(0, phys.heading, 0);
    vehicleRig.chassis.rotation.set(phys.pitch, 0, phys.roll);
    if (vehicleRig.steeringWheel) vehicleRig.steeringWheel.rotation.z = -phys.steerAngle * 2.4;
    if (vehicleRig.driverDoor) vehicleRig.driverDoor.rotation.y = phys.doorOpen * 0.95;

    const fwdSpeed = phys.vx * Math.sin(phys.heading) + phys.vz * Math.cos(phys.heading);
    vehicleRig.brakeMat.emissiveIntensity = (handbrake || (throttle < 0 && fwdSpeed > 0.3)) ? 2.4 : 0.35;
    vehicleRig.reverseMat.emissiveIntensity = (throttle < 0 && fwdSpeed < -0.2) ? 2.0 : 0.0;

    for (let i = 0; i < vehicleRig.wheels.length; i++) {
      const w = vehicleRig.wheels[i];
      w.pivot.position.y = w.baseY + (phys.wheelOffsets[i] || 0);
      w.pivot.rotation.y = w.isSteer ? phys.steerAngle : 0;
      w.spinGrp.rotation.x = phys.wheelSpin;
    }

    // Sync On-Foot Character
    if (phys.onFoot) {
      charRig.grp.position.set(phys.charX, phys.charY, phys.charZ);
      charRig.grp.rotation.y = phys.charHeading;
      charRig.legL.rotation.x = Math.sin(phys.charWalkPhase) * 0.45;
      charRig.legR.rotation.x = -Math.sin(phys.charWalkPhase) * 0.45;
    }

    // Shadow frustum follows active focus
    const focusX = phys.onFoot ? phys.charX : phys.x;
    const focusY = phys.onFoot ? phys.charY : phys.y;
    const focusZ = phys.onFoot ? phys.charZ : phys.z;
    sun.position.set(focusX + sunDirVec.x * 260, focusY + Math.max(40, sunDirVec.y * 260), focusZ + sunDirVec.z * 260);
    sun.target.position.set(focusX, focusY, focusZ);

    // Camera modes with anti-clipping terrain clamp
    if (camMode === 0) {
      const targetH = phys.onFoot ? phys.charHeading : phys.heading;
      const back = phys.onFoot ? 4.2 : (8.8 + Math.min(4.0, Math.abs(fwdSpeed) * 0.1));
      const height = phys.onFoot ? 2.1 : 3.4;
      const cx = focusX - Math.sin(targetH) * back;
      const cz = focusZ - Math.cos(targetH) * back;
      const minCamY = terrainSampler(cx, cz) + 1.2;
      camera.position.lerp(new THREE.Vector3(cx, Math.max(minCamY, focusY + height), cz), 8.5 * dt);
      camera.lookAt(focusX + Math.sin(targetH) * 5, focusY + (phys.onFoot ? 1.4 : 1.5), focusZ + Math.cos(targetH) * 5);
    } else if (camMode === 1) {
      if (phys.onFoot) {
        camera.position.set(phys.charX, phys.charY + 1.62, phys.charZ);
        camera.lookAt(phys.charX + Math.sin(phys.charHeading) * 20, phys.charY + 1.55, phys.charZ + Math.cos(phys.charHeading) * 20);
      } else {
        // RHD 1st-person cockpit view (Right side = -X in +Z forward local frame -> world right = -cos, +sin)
        const rightX = -Math.cos(phys.heading) * (-spec.seatX);
        const rightZ = Math.sin(phys.heading) * (-spec.seatX);
        camera.position.set(
          phys.x + rightX + Math.sin(phys.heading) * 0.08,
          phys.y + 1.46,
          phys.z + rightZ + Math.cos(phys.heading) * 0.08
        );
        camera.lookAt(phys.x + Math.sin(phys.heading) * 35, phys.y + 1.38, phys.z + Math.cos(phys.heading) * 35);
      }
    } else {
      orbit.update();
    }

    // Animate Flag, Aircraft & LHT Traffic
    const { flagMesh, flagBasePos } = worldRefs.getFlag();
    if (flagMesh && flagBasePos) {
      const pos = flagMesh.geometry.attributes.position;
      const tSec = now * 0.003;
      for (let i = 0; i < pos.count; i++) {
        const bx = flagBasePos[i * 3];
        const bz = flagBasePos[i * 3 + 2];
        const pin = THREE.MathUtils.clamp(bx / 8.2, 0, 1);
        pos.setY(i, flagBasePos[i * 3 + 1] + Math.sin(bx * 0.9 - tSec * 2.5 + bz * 0.4) * 0.95 * pin);
      }
      pos.needsUpdate = true;
    }

    let firstJetPos = null;
    for (const ac of worldRefs.aiAircraft) {
      ac.phase = (ac.phase + dt * 0.04) % 1;
      const ap = ac.p0.clone().lerp(ac.p1, ac.phase * 1.6 - 0.3);
      const altArc = ac.phase > 0.65 ? Math.pow((ac.phase - 0.65) * 3.0, 2) * 180 : ac.phase < 0.25 ? Math.pow((0.25 - ac.phase) * 4.0, 2) * 120 : 2.0;
      ac.mesh.position.set(ap.x, ap.y + altArc, ap.z);
      ac.mesh.lookAt(ac.p1.x, ac.p1.y + altArc + 20, ac.p1.z);
      if (!firstJetPos) firstJetPos = ac.mesh.position;
    }

    for (const tr of aiTraffic) {
      tr.t = (tr.t + tr.dir * tr.speed * dt + 1) % 1;
      const segF = tr.t * (tr.pts.length - 1);
      const idx = Math.min(tr.pts.length - 2, Math.floor(segF));
      const frac = segF - idx;
      const a = tr.pts[idx], b = tr.pts[idx + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2];
      const len = Math.hypot(dx, dz) || 1;
      const lx = (dz / len) * 2.3 * tr.dir;
      const lz = (-dx / len) * 2.3 * tr.dir;
      tr.mesh.position.set(a[0] + dx * frac + lx, a[1] + (b[1] - a[1]) * frac + 0.85, a[2] + dz * frac + lz);
      tr.mesh.lookAt(tr.mesh.position.x + dx * tr.dir, tr.mesh.position.y, tr.mesh.position.z + dz * tr.dir);
    }

    if (rainSystem && rainSystem.visible) {
      rainSystem.position.set(focusX, focusY, focusZ);
    }

    audio.update(camera, phys, throttle, wPreset.rain, wPreset.wet, camMode === 1, firstJetPos);

    // HUD Updates
    document.getElementById("speed-num").textContent = phys.onFoot ? "WALK" : Math.round(Math.abs(fwdSpeed) * 3.6);
    document.getElementById("gear-rpm").textContent = phys.onFoot ? "On Foot (E to enter)" : `${phys.gear === -1 ? "R" : "G" + phys.gear} • ${Math.round(phys.rpm)} RPM`;
    const utmE = (ORIGIN_E + focusX).toFixed(1);
    const utmN = (ORIGIN_N - focusZ).toFixed(1);
    const elev = (ORIGIN_Z + focusY).toFixed(1);
    document.getElementById("coords-readout").textContent = `UTM E: ${utmE} | N: ${utmN} | Elev: ${elev} m`;
    drawMinimap();

    fpsAcc += 1 / Math.max(0.001, dt);
    fpsCount++;
    if (fpsCount >= 15) {
      document.getElementById("fps-label").textContent = `FPS: ${Math.round(fpsAcc / fpsCount)} | Shadow + IBL Active`;
      fpsAcc = 0; fpsCount = 0;
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
}

init();
