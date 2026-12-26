import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { CSM } from "three/addons/csm/CSM.js";
import { VEHICLE_SPECS, buildVehicleRig, buildTrafficVehicleMesh, buildCharacterMesh } from "./modules/scorpio.js";
import { BuildingColliderGrid, VehiclePhysicsController } from "./modules/physics.js";
import { KathmanduAudioEngine } from "./modules/audio.js";
import { setTextureMaxAnisotropy } from "./modules/textures.js";
import { createGTAVisualComposer, registerMaterialWithCSMAndShader, sanitizeSkyMaterial } from "./modules/pbr_shaders.js";
import { loadKathmanduAssetLibrary } from "./modules/asset_library.js";
import { buildSkyAndValleyRim, buildDetailedTerrain, buildKathmanduWorld } from "./modules/world.js";
import { createRoadSurfaceSystem } from "./modules/road_surface.js";
import { PhysicsDebugVisualizer } from "./modules/physics_debug.js";
import { CollisionVFXManager } from "./modules/collision_vfx.js";

const ORIGIN_E = 335902.95;
const ORIGIN_N = 3064008.09;
const ORIGIN_Z = 1308.0;

const GRAPHICS_PRESETS = [
  { id: "ultra", label: "Graphics: Ultra (P)", pixelCap: 2.0, composer: true, ao: true, bloom: true, smaa: false, bldgShadow: true, tanks: true, maxTraffic: 44, expBias: 0.0 },
  { id: "high", label: "Graphics: High (P)", pixelCap: 1.5, composer: true, ao: true, bloom: true, smaa: false, bldgShadow: true, tanks: true, maxTraffic: 36, expBias: 0.0 },
  { id: "medium", label: "Graphics: Medium (P)", pixelCap: 1.25, composer: true, ao: false, bloom: true, smaa: false, bldgShadow: false, tanks: true, maxTraffic: 24, expBias: 0.0 },
  { id: "recovery", label: "Perf: Recovery (P)", pixelCap: 1.0, composer: false, ao: false, bloom: false, smaa: false, bldgShadow: false, tanks: false, maxTraffic: 16, expBias: 0.0 },
];

const WEATHER_PRESETS = [
  {
    name: "Clear Winter Morning", elev: 42, azim: 132, turb: 2.2, rayleigh: 1.4, mie: 0.004,
    fog: 0x9cb8d4, fogDensity: 0.00050, sunInt: 2.0, sunCol: 0xfff0d8, ambInt: 0.55, envInt: 0.42,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.94, bloomThresh: 2.35, bloomStr: 0.08, bloomRad: 0.22,
    grade: { expTrim: 0.98, black: 0.018, contrast: 1.12, sat: 1.08, vib: 0.22, temp: 0.04, tint: -0.01, sh: [0.86, 0.93, 1.04], hi: [1.06, 1.01, 0.93], vig: 0.22 },
  },
  {
    name: "Clear Afternoon", elev: 50, azim: 215, turb: 2.6, rayleigh: 1.5, mie: 0.004,
    fog: 0x9cb8d4, fogDensity: 0.00055, sunInt: 2.1, sunCol: 0xfff3de, ambInt: 0.55, envInt: 0.44,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.92, bloomThresh: 2.35, bloomStr: 0.08, bloomRad: 0.22,
    grade: { expTrim: 0.96, black: 0.020, contrast: 1.14, sat: 1.06, vib: 0.20, temp: 0.02, tint: -0.01, sh: [0.85, 0.92, 1.04], hi: [1.05, 1.01, 0.94], vig: 0.22 },
  },
  {
    name: "Cloudy Afternoon", elev: 44, azim: 150, turb: 7.0, rayleigh: 2.2, mie: 0.010,
    fog: 0x7d8a98, fogDensity: 0.00065, sunInt: 1.3, sunCol: 0xdbe3ec, ambInt: 0.48, envInt: 0.36,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.90, bloomThresh: 2.35, bloomStr: 0.08, bloomRad: 0.22,
    grade: { expTrim: 0.98, black: 0.022, contrast: 1.14, sat: 1.04, vib: 0.24, temp: -0.05, tint: 0.0, sh: [0.84, 0.91, 1.03], hi: [1.00, 1.00, 0.99], vig: 0.24 },
  },
  {
    name: "Kathmandu Valley Haze", elev: 38, azim: 142, turb: 8.5, rayleigh: 2.8, mie: 0.018,
    fog: 0xb29e84, fogDensity: 0.00065, sunInt: 1.8, sunCol: 0xffd79e, ambInt: 0.50, envInt: 0.40,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.92, bloomThresh: 2.35, bloomStr: 0.08, bloomRad: 0.22,
    grade: { expTrim: 0.97, black: 0.022, contrast: 1.12, sat: 1.05, vib: 0.22, temp: 0.10, tint: 0.01, sh: [0.88, 0.91, 1.00], hi: [1.08, 1.00, 0.90], vig: 0.24 },
  },
  {
    name: "Monsoon Rainstorm", elev: 38, azim: 150, turb: 8.8, rayleigh: 2.8, mie: 0.022,
    fog: 0x5c6b7a, fogDensity: 0.00095, sunInt: 1.1, sunCol: 0xb4c4d4, ambInt: 0.44, envInt: 0.35,
    night: false, rain: true, wet: true, lightsOn: true, exp: 0.88, bloomThresh: 2.35, bloomStr: 0.08, bloomRad: 0.22,
    grade: { expTrim: 0.96, black: 0.024, contrast: 1.16, sat: 1.02, vib: 0.24, temp: -0.10, tint: -0.02, sh: [0.82, 0.91, 1.05], hi: [0.98, 1.01, 1.03], vig: 0.26 },
  },
  {
    name: "Wet-Road Post-Rain", elev: 44, azim: 215, turb: 3.8, rayleigh: 1.9, mie: 0.008,
    fog: 0x6c7e90, fogDensity: 0.00075, sunInt: 1.4, sunCol: 0xfff0d8, ambInt: 0.42, envInt: 0.38,
    night: false, rain: false, wet: true, lightsOn: false, exp: 0.88, bloomThresh: 2.35, bloomStr: 0.08, bloomRad: 0.22,
    grade: { expTrim: 0.94, black: 0.024, contrast: 1.16, sat: 1.08, vib: 0.24, temp: 0.01, tint: -0.01, sh: [0.84, 0.92, 1.05], hi: [1.05, 1.01, 0.94], vig: 0.25 },
  },
  {
    name: "Golden-Hour Sunset", elev: 14, azim: 245, turb: 5.8, rayleigh: 2.9, mie: 0.014,
    fog: 0xb8754e, fogDensity: 0.00065, sunInt: 1.6, sunCol: 0xffad66, ambInt: 0.45, envInt: 0.40,
    night: false, rain: false, wet: false, lightsOn: true, exp: 0.92, bloomThresh: 1.85, bloomStr: 0.16, bloomRad: 0.28,
    grade: { expTrim: 0.98, black: 0.020, contrast: 1.14, sat: 1.10, vib: 0.24, temp: 0.20, tint: 0.02, sh: [0.86, 0.90, 1.04], hi: [1.10, 0.98, 0.84], vig: 0.25 },
  },
  {
    name: "Nighttime Urban + TIA", elev: -8, azim: 290, turb: 1.0, rayleigh: 0.4, mie: 0.002,
    fog: 0x0b1220, fogDensity: 0.00075, sunInt: 0.25, sunCol: 0xa8c2ff, ambInt: 0.20, envInt: 0.18,
    night: true, rain: false, wet: false, lightsOn: true, exp: 1.00, bloomThresh: 1.15, bloomStr: 0.38, bloomRad: 0.35,
    grade: { expTrim: 1.00, black: 0.014, contrast: 1.14, sat: 1.08, vib: 0.20, temp: -0.06, tint: 0.0, sh: [0.86, 0.93, 1.06], hi: [1.06, 1.00, 0.92], vig: 0.28 },
  },
];

function sendDiag(stage, extra = {}) {
  const payload = { stage, ts: Math.round(performance.now()), ...extra };
  console.log("[KTM_DIAG]", payload);
  fetch("/_diag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

function showFatalError(msg) {
  const el = document.getElementById("loading");
  if (el) {
    el.style.display = "flex";
    document.getElementById("load-status").innerHTML =
      `<span style="color:#ff6b6b;font-weight:700;">Runtime Error:</span> ${String(msg)}`;
  }
  sendDiag("fatal_error", { msg: String(msg) });
}

window.addEventListener("error", (e) => showFatalError(`${e.message || e.error} @ ${e.filename}:${e.lineno}`));
window.addEventListener("unhandledrejection", (e) => showFatalError(e.reason?.stack || e.reason));

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // High (GTA V Balanced) default
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.info.autoReset = false;
setTextureMaxAnisotropy(renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 16);
renderer.domElement.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  showFatalError("WebGL context lost — GPU driver reset or VRAM limit hit.");
});
document.getElementById("canvas-wrap").appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envSky = new Sky();
envSky.scale.setScalar(1000);
sanitizeSkyMaterial(envSky, 1.6);
envScene.add(envSky);
let activeEnvRT = null;

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 28000);

// 3-Cascade Shadow Maps (0-54m ultra-sharp around player, 54-154m street, 154-320m broad city)
const csm = new CSM({
  maxFar: 320,
  cascades: 3,
  mode: "custom",
  customSplitsCallback: (amount, near, far, target) => {
    target.push(0.17, 0.48, 1.0);
  },
  parent: scene,
  shadowMapSize: 2048,
  shadowBias: -0.0003,
  lightNear: 1,
  lightFar: 1200,
  lightMargin: 120,
  lightDirection: new THREE.Vector3(-0.4, -0.6, 0.5).normalize(),
  camera,
});
for (const l of csm.lights) {
  l.shadow.normalBias = 0.035;
}

const amb = new THREE.HemisphereLight(0x7fb3ed, 0x4a443b, 0.55);
scene.add(amb);

const sharedUniforms = {
  uWetness: { value: 0.0 },
  uNightMix: { value: 0.0 },
  uTime: { value: 0.0 },
};

const visualComposer = createGTAVisualComposer(renderer, scene, camera, window.innerWidth, window.innerHeight);

const audio = new KathmanduAudioEngine();
const keys = {};
let worldData = null;
let worldRefs = null;
let terrainSampler = () => 0;
let surfaceSys = null;
let colliderGrid = null;
let phys = null;
let physDebug = null;
let vfx = null;
let camShake = 0;
let vehIdx = 0;
let vehicleRig = null;
let charRig = null;
let camMode = 0; // 0=3P Chase (rear 3/4), 1=Rear Driving, 2=1P RHD Cockpit
let era2026 = false;
let presetIdx = 1; // 1 = High (GTA V Balanced) default
let hudCollapsed = false;
let currentWeather = 0;
let rainSystem = null;
let aiTraffic = [];
let minimapBg = null;
let lowFpsStreak = 0;
let assetLib = null;

// Pre-allocated scratch vectors (zero GC allocations inside animate loop)
const sunDirVec = new THREE.Vector3(0.4, 0.6, -0.5).normalize();
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();
const smoothLookAt = new THREE.Vector3();

function computeCameraTarget(outPos, outLook) {
  const focusX = phys.onFoot ? phys.charX : phys.x;
  const focusY = phys.onFoot ? phys.charY : phys.y;
  const focusZ = phys.onFoot ? phys.charZ : phys.z;
  const h = phys.onFoot ? phys.charHeading : phys.heading;
  const fwdX = Math.sin(h);
  const fwdZ = Math.cos(h);
  const rightX = -fwdZ; // -X in local +Z forward
  const rightZ = fwdX;

  if (phys.onFoot) {
    if (camMode === 2) {
      outPos.set(focusX, focusY + 1.62, focusZ);
      outLook.set(focusX + fwdX * 20, focusY + 1.55, focusZ + fwdZ * 20);
    } else {
      const cx = focusX - fwdX * 4.2 + rightX * 0.4;
      const cz = focusZ - fwdZ * 4.2 + rightZ * 0.4;
      const col = colliderGrid.resolveCircle(cx, cz, 0.6);
      outPos.set(col.x, Math.max(terrainSampler(col.x, col.z) + 1.0, focusY + 2.1), col.z);
      outLook.set(focusX + fwdX * 5, focusY + 1.4, focusZ + fwdZ * 5);
    }
    return;
  }

  const spec = VEHICLE_SPECS[vehIdx];
  const speedMs = Math.hypot(phys.vx, phys.vz);

  if (camMode === 0) {
    // 1. Third-person chase camera (rear three-quarter angle behind vehicle)
    const back = 8.4 + Math.min(2.8, speedMs * 0.08);
    const side = 1.45; // Slight rear three-quarter offset
    let cx = focusX - fwdX * back + rightX * side;
    let cz = focusZ - fwdZ * back + rightZ * side;
    const col = colliderGrid.resolveCircle(cx, cz, 0.8);
    cx = col.x;
    cz = col.z;
    const minY = (surfaceSys ? surfaceSys.sampleSurface(cx, cz).y : terrainSampler(cx, cz)) + 1.35;
    outPos.set(cx, Math.max(minY, focusY + 3.25), cz);
    outLook.set(focusX + fwdX * 9.0, focusY + 1.35, focusZ + fwdZ * 9.0);
  } else if (camMode === 1) {
    // 2. Rear driving camera (centered directly behind vehicle)
    const back = 6.2;
    let cx = focusX - fwdX * back;
    let cz = focusZ - fwdZ * back;
    const col = colliderGrid.resolveCircle(cx, cz, 0.8);
    cx = col.x;
    cz = col.z;
    const minY = (surfaceSys ? surfaceSys.sampleSurface(cx, cz).y : terrainSampler(cx, cz)) + 1.15;
    outPos.set(cx, Math.max(minY, focusY + 2.45), cz);
    outLook.set(focusX + fwdX * 14.0, focusY + 1.25, focusZ + fwdZ * 14.0);
  } else {
    // 3. First-person RHD cockpit camera
    const seatOffRight = -spec.seatX; // seatX is negative (-0.42), so +0.42 along right vector
    outPos.set(
      focusX + rightX * seatOffRight + fwdX * 0.08,
      focusY + 1.46,
      focusZ + rightZ * seatOffRight + fwdZ * 0.08
    );
    outLook.set(focusX + fwdX * 35.0, focusY + 1.38, focusZ + fwdZ * 35.0);
  }
}

function snapCameraBehindPlayer() {
  computeCameraTarget(desiredCamPos, desiredLookAt);
  camera.position.copy(desiredCamPos);
  smoothLookAt.copy(desiredLookAt);
  camera.lookAt(smoothLookAt);
}

function rebuildVehicle(idx) {
  if (vehicleRig) scene.remove(vehicleRig.root);
  vehIdx = idx;
  const spec = VEHICLE_SPECS[vehIdx];
  vehicleRig = buildVehicleRig(spec, assetLib);
  vehicleRig.root.traverse((o) => {
    if (o.isMesh && o.material && !Array.isArray(o.material) && o.material.isMeshStandardMaterial) {
      registerMaterialWithCSMAndShader(o.material, csm, `ktm_veh_${spec.id}_${o.id}`);
    }
  });
  scene.add(vehicleRig.root);
  document.getElementById("veh-label").textContent = spec.name;
  document.getElementById("plate-label").textContent = `Plate: ${spec.plate}`;
}

function buildRain() {
  const count = 2200;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = (Math.random() - 0.5) * 120;
    arr[i * 3 + 1] = Math.random() * 50;
    arr[i * 3 + 2] = (Math.random() - 0.5) * 120;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  rainSystem = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xc2dbf2, size: 0.4, transparent: true, opacity: 0.6 }));
  rainSystem.visible = false;
  scene.add(rainSystem);
}

function spawnLHTTraffic(roads) {
  const arterial = roads.filter((r) => (r.hw.includes("trunk") || r.hw.includes("primary")) && r.pts.length >= 4);
  for (let i = 0; i < Math.min(44, arterial.length); i++) {
    const r = arterial[(i * 7) % arterial.length];
    const isBus = i % 5 === 0 || i % 5 === 3;
    const mesh = buildTrafficVehicleMesh(i, assetLib);
    scene.add(mesh);
    aiTraffic.push({
      mesh,
      pts: r.pts,
      t: (i * 0.13) % 1,
      speed: isBus ? 0.024 : 0.042,
      dir: i % 2 === 0 ? 1 : -1,
      bumpX: 0,
      bumpZ: 0,
      stunTimer: 0,
    });
  }
}

function setGraphicsPreset(idx) {
  presetIdx = idx % GRAPHICS_PRESETS.length;
  const g = GRAPHICS_PRESETS[presetIdx];
  const dpr = Math.min(window.devicePixelRatio || 1, g.pixelCap);
  renderer.setPixelRatio(dpr);
  visualComposer.resize(window.innerWidth, window.innerHeight, dpr);
  visualComposer.aoPass.enabled = g.ao;
  visualComposer.bloomPass.enabled = g.bloom;
  visualComposer.smaaPass.enabled = g.smaa;

  if (worldRefs) {
    worldRefs.bldgInst.castShadow = g.bldgShadow;
    worldRefs.tankInst.visible = g.tanks;
    worldRefs.crownInst.castShadow = g.id !== "recovery";
    if (worldRefs.curbInst) worldRefs.curbInst.visible = g.id !== "recovery";
  }
  const btn = document.getElementById("btn-perf");
  btn.textContent = g.label;
  btn.classList.toggle("active", g.id === "recovery" || g.id === "ultra");
}

function applyWeather(sky, idx) {
  currentWeather = idx;
  const p = WEATHER_PRESETS[idx];
  const phi = THREE.MathUtils.degToRad(90 - p.elev);
  const theta = THREE.MathUtils.degToRad(p.azim);
  sunDirVec.setFromSphericalCoords(1, phi, theta);

  for (const skyObj of [sky, envSky]) {
    const uniforms = skyObj.material.uniforms;
    if (uniforms.turbidity) uniforms.turbidity.value = p.turb;
    uniforms.rayleigh.value = p.rayleigh;
    uniforms.mieCoefficient.value = p.mie;
    uniforms.mieDirectionalG.value = 0.82;
    uniforms.sunPosition.value.copy(sunDirVec);
  }

  // Bake live atmospheric sky cubemap for realistic paint, glass & wet-road reflections
  if (activeEnvRT) activeEnvRT.dispose();
  activeEnvRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = activeEnvRT.texture;
  scene.environmentIntensity = p.envInt;

  scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);
  csm.lightDirection.set(-sunDirVec.x, Math.min(-0.18, -sunDirVec.y), -sunDirVec.z).normalize();
  for (const l of csm.lights) {
    l.intensity = p.sunInt;
    l.color.setHex(p.sunCol);
  }
  amb.intensity = p.ambInt;
  renderer.toneMappingExposure = p.exp;
  sharedUniforms.uWetness.value = p.wet ? 1.0 : 0.0;
  sharedUniforms.uNightMix.value = p.night ? 1.0 : 0.0;

  // Tame HDR Bloom & drive GTA V Timecycle Color Grade uniforms per preset
  visualComposer.bloomPass.threshold = p.bloomThresh;
  visualComposer.bloomPass.strength = p.bloomStr;
  visualComposer.bloomPass.radius = p.bloomRad;
  const gU = visualComposer.gradePass.uniforms;
  gU.uExposureTrim.value = p.grade.expTrim;
  gU.uBlackPoint.value = p.grade.black;
  gU.uContrast.value = p.grade.contrast;
  gU.uSaturation.value = p.grade.sat;
  gU.uVibrance.value = p.grade.vib;
  gU.uTemperature.value = p.grade.temp;
  gU.uTint.value = p.grade.tint;
  gU.uShadowTint.value.setRGB(p.grade.sh[0], p.grade.sh[1], p.grade.sh[2]);
  gU.uHighlightTint.value.setRGB(p.grade.hi[0], p.grade.hi[1], p.grade.hi[2]);
  gU.uVignetteStrength.value = p.grade.vig;

  if (vehicleRig) {
    vehicleRig.headLight.intensity = p.lightsOn ? (p.night ? 110 : 35) : 0;
    vehicleRig.headGlowMat.emissiveIntensity = p.lightsOn ? (p.night ? 2.8 : 1.1) : 0.0;
  }
  if (worldRefs) {
    worldRefs.nightLightsGroup.visible = p.night;
    worldRefs.lampMat.color.setHex(p.night ? 0xffdf8e : 0x333842);
    worldRefs.lampMat.emissiveIntensity = p.night ? 3.5 : 0.0;
    worldRefs.bldgMat.emissive.setHex(p.night ? 0xffdca8 : 0x000000);
    worldRefs.bldgMat.emissiveIntensity = p.night ? 1.25 : 0.0;
    for (const rm of worldRefs.roadMats) {
      rm.roughness = p.wet ? 0.40 : 0.88;
      rm.metalness = p.wet ? 0.08 : 0.04;
      rm.envMapIntensity = p.wet ? 0.62 : 0.85;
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
  btn.textContent = era2026 ? "Era: 2026 Post-Fire (N)" : "Era: Pre-2025 (N)";
  btn.classList.toggle("active", era2026);
}

function populateLandmarks(landmarks) {
  const container = document.getElementById("landmark-list");
  for (const lm of landmarks) {
    const btn = document.createElement("button");
    btn.className = "lm-btn";
    btn.textContent = `${lm.index}. ${lm.name}`;
    btn.onclick = (e) => {
      e.currentTarget.blur();
      phys.teleportTo(lm.ue5_cm.x / 100, lm.ue5_cm.y / 100);
      charRig.grp.visible = false;
      document.getElementById("zone-name").textContent = lm.name;
      snapCameraBehindPlayer();
    };
    container.appendChild(btn);
  }
}

function buildStaticMinimapCache() {
  const canvas = document.getElementById("minimap");
  minimapBg = document.createElement("canvas");
  minimapBg.width = canvas.width;
  minimapBg.height = canvas.height;
  const ctx = minimapBg.getContext("2d");
  ctx.fillStyle = "#0e1520";
  ctx.fillRect(0, 0, minimapBg.width, minimapBg.height);

  const t = worldData.terrain;
  const toMx = (x) => ((x - t.west_x_m) / t.width_m) * minimapBg.width;
  const toMy = (z) => ((z - t.north_z_m) / t.depth_m) * minimapBg.height;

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
}

function drawMinimap() {
  if (!minimapBg) return;
  const canvas = document.getElementById("minimap");
  const ctx = canvas.getContext("2d");
  ctx.drawImage(minimapBg, 0, 0);

  const t = worldData.terrain;
  const px = (( (phys.onFoot ? phys.charX : phys.x) - t.west_x_m) / t.width_m) * canvas.width;
  const py = (( (phys.onFoot ? phys.charZ : phys.z) - t.north_z_m) / t.depth_m) * canvas.height;
  const h = phys.onFoot ? phys.charHeading : phys.heading;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-h + Math.PI);
  ctx.fillStyle = "#ff4d4d";
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4.5, 5);
  ctx.lineTo(-4.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

async function init() {
  sendDiag("init_start");
  const maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 16;
  const [worldRes, bldgRes, loadedLib] = await Promise.all([
    fetch("./data/ktm_world.json"),
    fetch("./data/ktm_buildings.json"),
    loadKathmanduAssetLibrary(csm, maxAniso),
  ]);
  worldData = await worldRes.json();
  const buildings = await bldgRes.json();
  assetLib = loadedLib;
  sendDiag("json_loaded", {
    roads: worldData.roads.length,
    buildings: buildings.length,
    cc0Pbr: Object.keys(assetLib.pbr),
    glbModels: Object.keys(assetLib.models),
  });

  const sky = buildSkyAndValleyRim(scene);
  terrainSampler = buildDetailedTerrain(scene, worldData.terrain, csm);
  surfaceSys = createRoadSurfaceSystem(worldData, terrainSampler);
  worldRefs = buildKathmanduWorld(scene, worldData, buildings, terrainSampler, sharedUniforms, csm, assetLib, surfaceSys);
  colliderGrid = new BuildingColliderGrid(buildings, 32, worldRefs.obstacleColliders);
  phys = new VehiclePhysicsController(surfaceSys, colliderGrid);
  physDebug = new PhysicsDebugVisualizer(scene, surfaceSys, colliderGrid);
  vfx = new CollisionVFXManager(scene, surfaceSys);

  rebuildVehicle(0);
  charRig = buildCharacterMesh();
  charRig.grp.visible = false;
  scene.add(charRig.grp);

  spawnLHTTraffic(surfaceSys.roads);
  phys.setDynamicBodies(aiTraffic, worldRefs.showcase.pedestrians, worldRefs.knockableProps);
  buildRain();
  buildStaticMinimapCache();
  populateLandmarks(worldData.landmarks);
  setGraphicsPreset(1); // High (GTA V Balanced) default
  applyWeather(sky, 0);
  snapCameraBehindPlayer();

  const toggleHud = (forceState) => {
    hudCollapsed = typeof forceState === "boolean" ? forceState : !hudCollapsed;
    document.getElementById("top-left").classList.toggle("hud-collapsed", hudCollapsed);
    document.getElementById("top-right").classList.toggle("hud-collapsed", hudCollapsed);
  };
  toggleHud(true); // Clean GTA V viewport by default; press G or click HUD to expand controls & teleports

  document.getElementById("loading").style.display = "none";
  sendDiag("scene_ready", {
    pos: [Number(phys.x.toFixed(1)), Number(phys.y.toFixed(1)), Number(phys.z.toFixed(1))],
    cam: [Number(camera.position.x.toFixed(1)), Number(camera.position.y.toFixed(1)), Number(camera.position.z.toFixed(1))],
  });

  // UI Handlers (blur after click so WASD/Space always drive the game!)
  const bindBtn = (id, fn) => {
    document.getElementById(id).addEventListener("click", (e) => {
      e.currentTarget.blur();
      fn();
    });
  };
  bindBtn("btn-hud", () => toggleHud());
  bindBtn("btn-cam", () => {
    camMode = (camMode + 1) % 3;
    document.getElementById("btn-cam").textContent = ["Cam: 3P Chase (C)", "Cam: Rear Drive (C)", "Cam: RHD Cockpit (C)"][camMode];
    snapCameraBehindPlayer();
  });
  bindBtn("btn-veh", () => {
    rebuildVehicle((vehIdx + 1) % VEHICLE_SPECS.length);
    applyWeather(sky, currentWeather);
  });
  bindBtn("btn-era", toggleEra);
  bindBtn("btn-perf", () => setGraphicsPreset((presetIdx + 1) % GRAPHICS_PRESETS.length));
  const toggleToneMapping = () => {
    const isAgx = renderer.toneMapping === THREE.AgXToneMapping;
    renderer.toneMapping = isAgx ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
    document.getElementById("btn-tonemap").textContent = isAgx ? "Tone: ACES (L)" : "Tone: AgX (L)";
  };
  bindBtn("btn-tonemap", toggleToneMapping);
  bindBtn("btn-mute", () => {
    audio.unlock();
    const m = audio.toggleMute();
    document.getElementById("btn-mute").textContent = m ? "Audio: Off (M)" : "Audio: On (M)";
  });
  bindBtn("btn-showcase", () => {
    phys.teleportTo(-7.2, 42.0, Math.atan2(13.3, -74.8));
    charRig.grp.visible = false;
    snapCameraBehindPlayer();
    document.getElementById("zone-name").textContent = "New Baneshwor 300m Showcase • नयाँ बानेश्वर";
  });
  const togglePhysDebug = (forceState) => {
    if (!physDebug) return;
    const next = typeof forceState === "boolean" ? forceState : !physDebug.enabled;
    physDebug.setEnabled(next);
    const b = document.getElementById("btn-phys-debug");
    if (b) b.classList.toggle("active", next);
  };
  bindBtn("btn-phys-debug", () => togglePhysDebug());
  document.getElementById("sel-weather").addEventListener("change", (e) => {
    e.currentTarget.blur();
    applyWeather(sky, Number(e.target.value));
  });

  window.addEventListener("pointerdown", () => audio.unlock(), { once: true });
  window.addEventListener("keydown", (e) => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    audio.unlock();
    keys[e.code] = true;
    if (e.code === "KeyG") toggleHud();
    if (e.code === "KeyC") document.getElementById("btn-cam").click();
    if (e.code === "KeyV") document.getElementById("btn-veh").click();
    if (e.code === "KeyB") togglePhysDebug();
    if (e.code === "KeyN") toggleEra();
    if (e.code === "KeyP") setGraphicsPreset((presetIdx + 1) % GRAPHICS_PRESETS.length);
    if (e.code === "KeyL") toggleToneMapping();
    if (e.code === "KeyM") document.getElementById("btn-mute").click();
    if (e.code === "KeyR") {
      phys.recoverVehicle();
      vfx?.clearAll();
      camShake = 0;
      snapCameraBehindPlayer();
    }
    if (e.code === "KeyH") audio.playHorn();
    if (e.code === "KeyE") {
      const nowOnFoot = phys.toggleEnterExit();
      charRig.grp.visible = nowOnFoot;
      snapCameraBehindPlayer();
    }
    if (e.code === "KeyT") applyWeather(sky, (currentWeather + 1) % WEATHER_PRESETS.length);
    if (e.code === "F4") togglePhysDebug();
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    const g = GRAPHICS_PRESETS[presetIdx];
    const dpr = Math.min(window.devicePixelRatio || 1, g.pixelCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    visualComposer.resize(window.innerWidth, window.innerHeight, dpr);
    csm.updateFrustums();
  });

  let lastT = performance.now(), fpsAcc = 0, fpsCount = 0, frameTimes = [], totalFrames = 0;
  const getSceneStats = () => (GRAPHICS_PRESETS[presetIdx].composer
    ? { calls: visualComposer.statsPass.calls, tris: visualComposer.statsPass.triangles }
    : { calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  window.__ktmTelemetry = () => {
    const st = getSceneStats();
    const spec = VEHICLE_SPECS[vehIdx];
    const surfHere = surfaceSys.sampleSurface(phys.x, phys.z);
    return {
      fps: fpsCount ? Math.round(fpsAcc / fpsCount) : 0,
      calls: st.calls,
      triangles: st.tris,
      camMode,
      preset: GRAPHICS_PRESETS[presetIdx].id,
      toneMapping: renderer.toneMapping === THREE.AgXToneMapping ? "AgX" : "ACESFilmic",
      pos: { x: Number(phys.x.toFixed(3)), y: Number(phys.y.toFixed(3)), z: Number(phys.z.toFixed(3)) },
      heading: Number(phys.heading.toFixed(4)),
      surfaceY: Number(surfHere.y.toFixed(3)),
      surfaceKind: surfHere.kind,
      chassisHeave: Number(phys.chassisHeave.toFixed(4)),
      wheelSpin: Number(phys.wheelSpin.toFixed(3)),
      pitch: Number(phys.pitch.toFixed(4)),
      roll: Number(phys.roll.toFixed(4)),
      collisionCount: phys.collisionCount,
      knockedCount: phys.knockedCount,
      lastImpactSpeedMs: phys.lastImpactSpeedMs,
      lastCollisionKind: phys.lastCollisionKind,
      tireSlip: Number(phys.tireSlip.toFixed(3)),
      isDrifting: phys.isDrifting,
      frontDamage: Number(phys.frontDamage.toFixed(3)),
      vfxStats: {
        sparks: vfx?.activeSparkCount || 0,
        puffs: vfx?.activePuffCount || 0,
        totalSparksEmitted: vfx?.totalSparksEmitted || 0,
        totalPuffsEmitted: vfx?.totalPuffsEmitted || 0,
        skidQuads: vfx?.skidCount || 0,
      },
      groundClearanceM: Number(((spec.clearance || 0.21) + phys.chassisHeave).toFixed(4)),
      maxPenetrationM: Number(Math.max(...phys.wheelDebug.map((w) => w.penetrationM)).toFixed(5)),
      physicsMs: Number(phys.physicsMs.toFixed(3)),
      staticColliders: colliderGrid.totalStaticBodies,
      wheels: phys.wheelDebug.map((w) => ({
        kind: w.kind,
        surfY: Number(w.surfY.toFixed(3)),
        tireBottomY: Number(w.tireBottomY.toFixed(3)),
        penetrationMm: Number((w.penetrationM * 1000).toFixed(2)),
      })),
      kmh: Number((Math.hypot(phys.vx, phys.vz) * 3.6).toFixed(1)),
      physDebug: Boolean(physDebug?.enabled),
    };
  };

  function processCollisionAndDriftVfx(dt, input) {
    if (!vfx) return;
    for (const ev of phys.impactEvents) {
      if (ev.speedMs > 2.2) {
        vfx.emitSparks(ev.x, ev.y, ev.z, ev.nx, ev.nz, Math.min(28, Math.round(10 + ev.strength * 20)), Math.min(1.6, ev.strength + 0.5));
        vfx.emitDustOrSmoke(ev.x, ev.y - 0.3, ev.z, Math.round(5 + ev.strength * 8), false, 1.4);
        camShake = Math.max(camShake, ev.strength * 0.48);
        audio.playImpact(ev.strength, ev.kind);
      }
    }
    const spec = VEHICLE_SPECS[vehIdx];
    const skidActive = phys.isDrifting || (input.handbrake && Math.hypot(phys.vx, phys.vz) > 3.0);
    for (let i = 0; i < phys.wheelDebug.length; i++) {
      const wd = phys.wheelDebug[i];
      if (skidActive && i >= (spec.wheels === 3 ? 1 : 2)) {
        vfx.stampWheelSkid(i, wd.wx, wd.surfY, wd.wz, phys.heading, 0.14);
        if (Math.random() < 0.65) vfx.emitDustOrSmoke(wd.wx, wd.surfY, wd.wz, 2, true, 0.65);
      } else {
        vfx.clearWheelSkidChain(i);
      }
    }
    if (phys.frontDamage > 0.35 && Math.random() < 0.35) {
      const fx = phys.x + Math.sin(phys.heading) * 1.9;
      const fz = phys.z + Math.cos(phys.heading) * 1.9;
      vfx.emitDustOrSmoke(fx, phys.y + 1.15, fz, 1, true, 0.4);
    }
    vfx.update(dt);
  }

  window.__ktmControls = {
    setWeather: (i) => applyWeather(sky, i),
    setPreset: (i) => setGraphicsPreset(i),
    toggleHud,
    toggleToneMapping,
    setPhysDebug: (f) => togglePhysDebug(Boolean(f)),
    teleportTo: (x, z, heading = null) => {
      phys.teleportTo(x, z, heading);
      charRig.grp.visible = false;
      vfx?.clearWheelSkidChain(0); vfx?.clearWheelSkidChain(1); vfx?.clearWheelSkidChain(2); vfx?.clearWheelSkidChain(3);
      snapCameraBehindPlayer();
    },
    setKey: (code, down) => { keys[code] = Boolean(down); },
    stepSynthetic: (seconds, input) => {
      const steps = Math.round(seconds / (1 / 120));
      const spec = VEHICLE_SPECS[vehIdx];
      const wPreset = WEATHER_PRESETS[currentWeather];
      for (let i = 0; i < steps; i++) {
        phys.step(1 / 120, input, spec, wPreset.wet);
        processCollisionAndDriftVfx(1 / 120, input);
      }
      const p = phys.getRenderPose();
      vehicleRig.root.position.set(p.x, p.y, p.z);
      vehicleRig.root.rotation.set(0, p.heading, 0);
      vehicleRig.chassis.position.set(0, p.chassisHeave, -phys.frontDamage * 0.06 + phys.rearDamage * 0.06);
      vehicleRig.chassis.rotation.set(p.pitch, 0, p.roll);
      for (let i = 0; i < vehicleRig.wheels.length; i++) {
        const w = vehicleRig.wheels[i];
        w.pivot.position.y = w.baseY + (p.wheelOffsets[i] || 0);
        w.pivot.rotation.y = w.isSteer ? p.steerAngle : 0;
        w.spinGrp.rotation.x = p.wheelSpin;
      }
      physDebug?.update(phys, spec, aiTraffic);
      snapCameraBehindPlayer();
      return window.__ktmTelemetry();
    },
    querySurface: (x, z) => surfaceSys.sampleSurface(x, z),
    queryNearbyColliders: (x, z, r = 60) => colliderGrid.queryNearby(x, z, r).map((c) => ({ x: c.x, z: c.z, kind: c.kind, type: c.type, r: c.r })),
    getNearestAiTarget: () => {
      const tr = aiTraffic.find((a) => a.mesh && a.mesh.visible);
      if (!tr) return null;
      return { x: tr.mesh.position.x, z: tr.mesh.position.z, rotY: tr.mesh.rotation.y, speed: tr.speed };
    },
    getNearestKnockable: () => {
      if (!worldRefs.knockableProps.length) return null;
      const kp = worldRefs.knockableProps.find((k) => !k.knocked && Math.abs(k.origX) < 160);
      return kp ? { id: kp.id, x: kp.origX, z: kp.origZ, kind: kp.kind } : null;
    },
  };

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.max(0.0, Math.min(0.05, (now - lastT) / 1000));
    lastT = now;

    const spec = VEHICLE_SPECS[vehIdx];
    const gPreset = GRAPHICS_PRESETS[presetIdx];
    const wPreset = WEATHER_PRESETS[currentWeather];
    const throttle = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    const handbrake = Boolean(keys.Space);

    phys.step(dt, { throttle, steer, handbrake }, spec, wPreset.wet);
    processCollisionAndDriftVfx(dt, { throttle, steer, handbrake });

    // Sync Vehicle Mesh & 4 Independent Wheels using fixed-timestep interpolated pose + procedural damage
    const pose = phys.getRenderPose();
    vehicleRig.root.position.set(pose.x, pose.y, pose.z);
    vehicleRig.root.rotation.set(0, pose.heading, 0);
    vehicleRig.chassis.position.set(0, pose.chassisHeave, -phys.frontDamage * 0.06 + phys.rearDamage * 0.06);
    vehicleRig.chassis.rotation.set(pose.pitch, 0, pose.roll);
    if (vehicleRig.steeringWheel) vehicleRig.steeringWheel.rotation.z = -pose.steerAngle * 2.4;
    if (vehicleRig.driverDoor) vehicleRig.driverDoor.rotation.y = phys.doorOpen * 0.95;

    const fwdSpeed = phys.vx * Math.sin(phys.heading) + phys.vz * Math.cos(phys.heading);
    const braking = handbrake || (throttle < 0 && fwdSpeed > 0.3);
    vehicleRig.brakeMat.emissiveIntensity = braking ? (wPreset.night ? 3.2 : 1.4) : (wPreset.lightsOn ? 0.65 : 0.25);
    vehicleRig.reverseMat.emissiveIntensity = (throttle < 0 && fwdSpeed < -0.2) ? (wPreset.night ? 2.4 : 0.9) : 0.0;

    for (let i = 0; i < vehicleRig.wheels.length; i++) {
      const w = vehicleRig.wheels[i];
      w.pivot.position.y = w.baseY + (pose.wheelOffsets[i] || 0);
      w.pivot.rotation.y = w.isSteer ? pose.steerAngle : 0;
      w.spinGrp.rotation.x = pose.wheelSpin;
    }

    if (phys.onFoot) {
      charRig.grp.position.set(pose.charX, pose.charY, pose.charZ);
      charRig.grp.rotation.y = pose.charHeading;
      charRig.legL.rotation.x = Math.sin(phys.charWalkPhase) * 0.45;
      charRig.legR.rotation.x = -Math.sin(phys.charWalkPhase) * 0.45;
    }

    physDebug?.update(phys, spec, aiTraffic);

    const focusX = phys.onFoot ? pose.charX : pose.x;
    const focusY = phys.onFoot ? pose.charY : pose.y;
    const focusZ = phys.onFoot ? pose.charZ : pose.z;

    // Smooth camera follow + impact camera shake (or rigid snap in 1P cockpit)
    computeCameraTarget(desiredCamPos, desiredLookAt);
    if (camShake > 0.004) {
      const sx = (Math.random() - 0.5) * camShake;
      const sy = (Math.random() - 0.5) * camShake * 0.7;
      desiredCamPos.x += sx;
      desiredCamPos.y += sy;
      camShake *= Math.exp(-9.0 * dt);
    } else {
      camShake = 0;
    }
    if (camMode === 2) {
      camera.position.copy(desiredCamPos);
      camera.lookAt(desiredLookAt);
    } else {
      const followLerp = 1.0 - Math.exp(-10.0 * dt);
      camera.position.lerp(desiredCamPos, followLerp);
      smoothLookAt.lerp(desiredLookAt, followLerp);
      camera.lookAt(smoothLookAt);
    }

    const tSec = now * 0.001;
    sharedUniforms.uTime.value = tSec;
    const { flagMesh, flagBasePos } = worldRefs.getFlag();
    if (flagMesh && flagBasePos) {
      const pos = flagMesh.geometry.attributes.position;
      const tFlag = tSec * 3.0;
      for (let i = 0; i < pos.count; i++) {
        const bx = flagBasePos[i * 3];
        const bz = flagBasePos[i * 3 + 2];
        const pin = THREE.MathUtils.clamp(bx / 8.2, 0, 1);
        pos.setY(i, flagBasePos[i * 3 + 1] + Math.sin(bx * 0.9 - tFlag * 2.5 + bz * 0.4) * 0.95 * pin);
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

    // Distance-culled LHT traffic grounded onto RoadSurfaceSystem (supports bridge ramps + impact offset)
    const maxTraff = Math.min(aiTraffic.length, gPreset.maxTraffic);
    for (let i = 0; i < aiTraffic.length; i++) {
      const tr = aiTraffic[i];
      tr.mesh.visible = i < maxTraff;
      if (!tr.mesh.visible) continue;
      if (tr.stunTimer > 0) {
        tr.stunTimer = Math.max(0, tr.stunTimer - dt);
        tr.bumpX *= Math.max(0, 1 - 2.5 * dt);
        tr.bumpZ *= Math.max(0, 1 - 2.5 * dt);
      } else {
        tr.t = (tr.t + tr.dir * tr.speed * dt + 1) % 1;
        tr.bumpX *= Math.max(0, 1 - 4.0 * dt);
        tr.bumpZ *= Math.max(0, 1 - 4.0 * dt);
      }
      const segF = tr.t * (tr.pts.length - 1);
      const idx = Math.min(tr.pts.length - 2, Math.floor(segF));
      const frac = segF - idx;
      const a = tr.pts[idx], b = tr.pts[idx + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const lx = (dz / len) * 2.3 * tr.dir;
      const lz = (-dx / len) * 2.3 * tr.dir;
      const tx = a.x + dx * frac + lx + tr.bumpX;
      const tz = a.z + dz * frac + lz + tr.bumpZ;
      const ty = a.y + (b.y - a.y) * frac;
      tr.mesh.position.set(tx, ty, tz);
      tr.mesh.lookAt(tx + dx * tr.dir, ty, tz + dz * tr.dir);
    }

    if (rainSystem && rainSystem.visible) {
      rainSystem.position.set(focusX, focusY, focusZ);
    }

    if (worldRefs.riverNormal) {
      worldRefs.riverNormal.offset.y -= 0.08 * dt;
    }
    if (worldRefs.showcase && worldRefs.showcase.pedestrians) {
      for (const ped of worldRefs.showcase.pedestrians) {
        ped.x += ped.dir * ped.speed * dt;
        if (ped.x > 120) ped.dir = -1;
        if (ped.x < -120) ped.dir = 1;
        ped.grp.position.set(ped.x, surfaceSys.sampleSurface(ped.x, ped.z).y, ped.z);
        ped.grp.rotation.y = ped.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        const swing = Math.sin(tSec * ped.speed * 5.0) * 0.42;
        ped.legL.rotation.x = swing;
        ped.legR.rotation.x = -swing;
      }
    }

    audio.update(camera, phys, throttle, wPreset.rain, wPreset.wet, camMode === 2, firstJetPos);

    // HUD & Telemetry
    document.getElementById("speed-num").textContent = phys.onFoot ? "WALK" : Math.round(Math.abs(fwdSpeed) * 3.6);
    document.getElementById("gear-rpm").textContent = phys.onFoot ? "On Foot (E to enter)" : `${phys.gear === -1 ? "R" : "G" + phys.gear} • ${Math.round(phys.rpm)} RPM`;
    const utmE = (ORIGIN_E + focusX).toFixed(1);
    const utmN = (ORIGIN_N - focusZ).toFixed(1);
    const elev = (ORIGIN_Z + focusY).toFixed(1);
    document.getElementById("coords-readout").textContent = `UTM E: ${utmE} | N: ${utmN} | Elev: ${elev} m`;
    drawMinimap();

    camera.updateMatrixWorld();
    csm.update();
    if (gPreset.composer) {
      visualComposer.renderWithOptions(gPreset.ao);
    } else {
      renderer.info.reset();
      renderer.render(scene, camera);
    }

    const stNow = getSceneStats();
    frameTimes.push(dt * 1000);
    fpsAcc += 1 / Math.max(0.001, dt);
    fpsCount++;
    if (fpsCount >= 20) {
      const avgFps = Math.round(fpsAcc / fpsCount);
      document.getElementById("fps-label").textContent = `FPS: ${avgFps} (${gPreset.id.toUpperCase()}) | Calls: ${stNow.calls} | Tris: ${(stNow.tris / 1000).toFixed(0)}k`;
      if (avgFps < 28 && presetIdx < 3 && totalFrames > 90) {
        lowFpsStreak++;
        if (lowFpsStreak >= 3) {
          setGraphicsPreset(presetIdx + 1);
          lowFpsStreak = 0;
        }
      } else {
        lowFpsStreak = 0;
      }
      fpsAcc = 0; fpsCount = 0;
      if (frameTimes.length > 300) frameTimes.length = 0;
    }

    totalFrames++;
    if (totalFrames === 1 || totalFrames === 60) {
      sendDiag(`frame_${totalFrames}`, {
        fps: totalFrames === 1 ? 0 : Math.round(1000 / Math.max(1, frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length)),
        calls: stNow.calls,
        tris: stNow.tris,
        preset: gPreset.id,
        kmh: Number((Math.hypot(phys.vx, phys.vz) * 3.6).toFixed(1)),
      });
    }
  }
  requestAnimationFrame(animate);
}

init().catch(showFatalError);
