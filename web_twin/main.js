import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import { VEHICLE_SPECS, buildVehicleRig, buildTrafficVehicleMesh, buildCharacterMesh } from "./modules/scorpio.js";
import { BuildingColliderGrid, VehiclePhysicsController } from "./modules/physics.js";
import { KathmanduAudioEngine } from "./modules/audio.js";
import { setTextureMaxAnisotropy } from "./modules/textures.js";
import { setFoliageAnisotropy } from "./modules/foliage_and_highway_textures.js";
import { registerMaterialWithCSMAndShader } from "./modules/pbr_shaders.js";
import { loadKathmanduAssetLibrary } from "./modules/asset_library.js";
import { createWebGPURenderEngine } from "./src/rendering/WebGPURenderEngine.js";
import { buildSkyAndValleyRim, buildDetailedTerrain, buildKathmanduWorld } from "./modules/world.js";
import { createRoadSurfaceSystem } from "./modules/road_surface.js";
import { PhysicsDebugVisualizer } from "./modules/physics_debug.js";
import { CollisionVFXManager } from "./modules/collision_vfx.js";
import { VehicleInputManager } from "./src/input/VehicleInputManager.js";
import { KathmanduTrafficManager } from "./src/ai/KathmanduTrafficManager.js";
import { NepaliCrowdManager } from "./src/ai/NepaliCrowdManager.js";
import { TrafficSignalController } from "./src/ai/TrafficSignalController.js";
import { buildKathmanduTrafficSignals } from "./src/world/TrafficSignalBuilder.js";
import { KathmanduAmbientAudio } from "./src/audio/KathmanduAmbientAudio.js";
import { NepaliRadioEngine } from "./src/audio/NepaliRadioEngine.js";
import { GTAVRadioWheel } from "./src/ui/GTAVRadioWheel.js";
import { GTAVControllerManager } from "./src/input/GTAVControllerManager.js";
import { NepalPoliceSystem } from "./src/gameplay/NepalPoliceSystem.js";
import { KathmanduJobsManager } from "./src/gameplay/KathmanduJobsManager.js";
import { NepaliPhoneUI } from "./src/ui/NepaliPhoneUI.js";
import { animateTwoWheeler } from "./src/vehicles/TwoWheelerController.js";
import { JetBlastSystem } from "./src/physics/JetBlastSystem.js";
import { createFullGameQAHarness } from "./src/debug/AutoQAPlaytester.js";
import { AIRCRAFT_SPECS, buildPlayableAircraftRig, AircraftPhysicsController } from "./src/vehicles/AircraftFlightModel.js";

const ORIGIN_E = 335902.95;
const ORIGIN_N = 3064008.09;
const ORIGIN_Z = 1308.0;

const GRAPHICS_PRESETS = [
  { id: "ultra", label: "Graphics: Ultra (P)", pixelCap: 2.0, composer: true, ao: true, aoRes: 1.0, bloom: true, smaa: true, shadowSize: 2048, bldgShadow: true, tanks: true, maxTraffic: 36 },
  { id: "high", label: "Graphics: High (P)", pixelCap: 1.5, composer: true, ao: true, aoRes: 0.5, bloom: true, smaa: true, shadowSize: 2048, bldgShadow: true, tanks: true, maxTraffic: 26 },
  { id: "medium", label: "Graphics: Medium (P)", pixelCap: 1.25, composer: true, ao: false, aoRes: 0.5, bloom: true, smaa: false, shadowSize: 1024, bldgShadow: false, tanks: true, maxTraffic: 18 },
  { id: "recovery", label: "Perf: Recovery (P)", pixelCap: 1.0, composer: false, ao: false, aoRes: 0.5, bloom: false, smaa: false, shadowSize: 1024, bldgShadow: false, tanks: false, maxTraffic: 12 },
];

const WEATHER_PRESETS = [
  {
    name: "Clear Winter Morning", hdri: "morning", cloudCov: 0.22, cloudDens: 0.34, elev: 36, azim: 118, turb: 1.9, rayleigh: 1.35, mie: 0.0035,
    fog: 0xa8bfd4, fogDensity: 0.00038, sunInt: 1.74, sunCol: 0xfff0d6, ambInt: 1.05, envInt: 0.78,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.94, bloomThresh: 1.70, bloomStr: 0.14, bloomRad: 0.26,
    grade: { expTrim: 1.00, black: 0.006, contrast: 1.05, sat: 1.05, temp: 0.02, sh: [0.90, 0.95, 1.04], hi: [1.04, 1.01, 0.95], vig: 0.14 },
  },
  {
    name: "Clear Afternoon", hdri: "morning", cloudCov: 0.36, cloudDens: 0.45, elev: 50, azim: 215, turb: 2.6, rayleigh: 1.5, mie: 0.004,
    fog: 0x9cb8d4, fogDensity: 0.00048, sunInt: 1.72, sunCol: 0xfff3de, ambInt: 0.95, envInt: 0.68,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.93, bloomThresh: 1.70, bloomStr: 0.14, bloomRad: 0.26,
    grade: { expTrim: 1.00, black: 0.006, contrast: 1.06, sat: 1.05, temp: 0.02, sh: [0.90, 0.95, 1.04], hi: [1.04, 1.01, 0.95], vig: 0.15 },
  },
  {
    name: "Cloudy Afternoon", hdri: "overcast", cloudCov: 0.72, cloudDens: 0.62, elev: 44, azim: 150, turb: 7.0, rayleigh: 2.2, mie: 0.010,
    fog: 0x7d8a98, fogDensity: 0.00058, sunInt: 1.32, sunCol: 0xdbe3ec, ambInt: 0.86, envInt: 0.56,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.94, bloomThresh: 1.70, bloomStr: 0.14, bloomRad: 0.26,
    grade: { expTrim: 1.00, black: 0.008, contrast: 1.06, sat: 1.03, temp: -0.04, sh: [0.89, 0.94, 1.03], hi: [1.00, 1.00, 0.99], vig: 0.16 },
  },
  {
    name: "Kathmandu Valley Haze", hdri: "dusk", cloudCov: 0.44, cloudDens: 0.48, elev: 36, azim: 142, turb: 8.2, rayleigh: 2.6, mie: 0.016,
    fog: 0xb6a187, fogDensity: 0.00062, sunInt: 1.56, sunCol: 0xffd79e, ambInt: 0.56, envInt: 0.40,
    night: false, rain: false, wet: false, lightsOn: false, exp: 0.92, bloomThresh: 1.65, bloomStr: 0.15, bloomRad: 0.26,
    grade: { expTrim: 1.00, black: 0.008, contrast: 1.06, sat: 1.04, temp: 0.08, sh: [0.91, 0.94, 1.01], hi: [1.05, 1.00, 0.93], vig: 0.16 },
  },
  {
    name: "Monsoon Rainstorm", hdri: "overcast", cloudCov: 0.86, cloudDens: 0.72, elev: 38, azim: 150, turb: 8.8, rayleigh: 2.8, mie: 0.022,
    fog: 0x5c6b7a, fogDensity: 0.00084, sunInt: 1.22, sunCol: 0xb4c4d4, ambInt: 0.54, envInt: 0.38,
    night: false, rain: true, wet: true, lightsOn: true, exp: 0.94, bloomThresh: 1.60, bloomStr: 0.16, bloomRad: 0.28,
    grade: { expTrim: 1.00, black: 0.008, contrast: 1.07, sat: 1.03, temp: -0.08, sh: [0.88, 0.94, 1.04], hi: [0.98, 1.01, 1.03], vig: 0.18 },
  },
  {
    name: "Wet-Road Post-Rain", hdri: "overcast", cloudCov: 0.56, cloudDens: 0.52, elev: 44, azim: 215, turb: 3.8, rayleigh: 1.9, mie: 0.008,
    fog: 0x6c7e90, fogDensity: 0.00066, sunInt: 1.54, sunCol: 0xfff0d8, ambInt: 0.56, envInt: 0.44,
    night: false, rain: false, wet: true, lightsOn: false, exp: 0.94, bloomThresh: 1.60, bloomStr: 0.16, bloomRad: 0.28,
    grade: { expTrim: 1.00, black: 0.008, contrast: 1.08, sat: 1.06, temp: 0.01, sh: [0.89, 0.95, 1.04], hi: [1.04, 1.01, 0.95], vig: 0.16 },
  },
  {
    name: "Golden-Hour Sunset", hdri: "sunset", cloudCov: 0.42, cloudDens: 0.48, elev: 14, azim: 245, turb: 5.8, rayleigh: 2.9, mie: 0.014,
    fog: 0xb8754e, fogDensity: 0.00054, sunInt: 1.56, sunCol: 0xffad66, ambInt: 0.72, envInt: 0.58,
    night: false, rain: false, wet: false, lightsOn: true, exp: 0.94, bloomThresh: 1.50, bloomStr: 0.18, bloomRad: 0.28,
    grade: { expTrim: 1.00, black: 0.006, contrast: 1.06, sat: 1.08, temp: 0.15, sh: [0.90, 0.93, 1.04], hi: [1.08, 0.98, 0.88], vig: 0.16 },
  },
  {
    name: "Nighttime Urban + TIA", hdri: "night", cloudCov: 0.22, cloudDens: 0.35, elev: -8, azim: 290, turb: 1.0, rayleigh: 0.4, mie: 0.002,
    fog: 0x0b1220, fogDensity: 0.00070, sunInt: 0.36, sunCol: 0xa8c2ff, ambInt: 0.24, envInt: 0.22,
    night: true, rain: false, wet: false, lightsOn: true, exp: 1.04, bloomThresh: 1.05, bloomStr: 0.42, bloomRad: 0.38,
    grade: { expTrim: 1.02, black: 0.008, contrast: 1.10, sat: 1.08, temp: -0.05, sh: [0.88, 0.94, 1.06], hi: [1.06, 1.00, 0.92], vig: 0.20 },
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

const isExtensionError = (srcOrStack = "") => {
  const s = String(srcOrStack || "");
  return s.includes("chrome-extension://") || s.includes("moz-extension://") || s.includes("safari-extension://");
};

window.addEventListener("error", (e) => {
  if (isExtensionError(e.filename) || isExtensionError(e.error?.stack) || isExtensionError(e.message)) return;
  showFatalError(`${e.message || e.error} @ ${e.filename}:${e.lineno}`);
});
window.addEventListener("unhandledrejection", (e) => {
  const txt = String(e.reason?.stack || e.reason || "");
  if (isExtensionError(txt)) return;
  showFatalError(txt);
});

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, 6500);
let engine = null;
let renderer = null;
let csm = null;
let sky = null;

const uWetnessNode = uniform(0.0);
const uNightMixNode = uniform(0.0);
const uTimeNode = uniform(0.0);
const uWindStrengthNode = uniform(1.0);
const uSunDirNode = uniform(new THREE.Vector3(0.4, 0.7, 0.4).normalize());

const sharedUniforms = {
  uWetnessNode,
  uNightMixNode,
  uTimeNode,
  uWindStrengthNode,
  uSunDirNode,
  uWetness: uWetnessNode,
  uNightMix: uNightMixNode,
  uTime: uTimeNode,
  uWindStrength: uWindStrengthNode,
  uSunDir: uSunDirNode,
};

const audio = new KathmanduAudioEngine();
const inputMgr = new VehicleInputManager();
const keys = inputMgr.keys;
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
let trafficMgr = null;
let crowdMgr = null;
let signalCtrl = null;
let signalVisuals = null;
let ambientAudio = null;
let radioEngine = null;
let radioWheel = null;
let controllerMgr = null;
let policeSys = null;
let jobsMgr = null;
let phoneUI = null;
let photoModeActive = false;
let photoFov = 58;
let cashPopupTimer = 0;
let bustedBannerTimer = 0;
let camOrbitYaw = 0;
let camOrbitPitch = 0;
const TRAFFIC_MODES = [
  { id: "normal", label: "Traffic: Normal" },
  { id: "heavy", label: "Traffic: Heavy Rush" },
  { id: "low", label: "Traffic: Low" },
];
let trafficModeIdx = 0;
let minimapBg = null;
let lowFpsStreak = 0;
let assetLib = null;
let skyBackdropRefs = null;
let camOverride = null;
let jetBlastSys = null;
let acPhys = null;
let acRig = null;
let acSpecIdx = 0;
let acPitchUp = false;
let acPitchDown = false;

// Pre-allocated scratch vectors (zero GC allocations inside animate loop)
const sunDirVec = new THREE.Vector3(0.4, 0.6, -0.5).normalize();
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();
const smoothLookAt = new THREE.Vector3();

function computeCameraTarget(outPos, outLook) {
  if (camOverride) {
    outPos.set(camOverride.x, camOverride.y, camOverride.z);
    outLook.set(camOverride.tx, camOverride.ty, camOverride.tz);
    return;
  }
  if (acPhys && acPhys.active) {
    const fwdX = Math.sin(acPhys.heading), fwdZ = Math.cos(acPhys.heading);
    const back = acPhys.spec.aircraftType === "jet" ? 36.0 : 28.0;
    let cx = acPhys.x - fwdX * back;
    let cz = acPhys.z - fwdZ * back;
    if (Math.abs(camOrbitYaw) > 0.002) {
      const cy = Math.cos(camOrbitYaw), sy = Math.sin(camOrbitYaw);
      const rx = fwdX * cy + fwdZ * sy, rz = -fwdX * sy + fwdZ * cy;
      cx = acPhys.x - rx * back;
      cz = acPhys.z - rz * back;
    }
    const gMin = (surfaceSys ? surfaceSys.sampleSurface(cx, cz).y : terrainSampler(cx, cz)) + 2.5;
    outPos.set(cx, Math.max(gMin, acPhys.y + 8.5 + camOrbitPitch * 8.0), cz);
    outLook.set(acPhys.x + fwdX * 14.0, acPhys.y + 3.2, acPhys.z + fwdZ * 14.0);
    return;
  }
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
    // 1. GTA V Third-person chase camera: blends smoothly toward velocity direction during turns/drifts
    let chaseFwdX = fwdX, chaseFwdZ = fwdZ;
    if (speedMs > 4.0) {
      const invS = 1.0 / speedMs;
      const vxDir = phys.vx * invS, vzDir = phys.vz * invS;
      const fwdDot = vxDir * fwdX + vzDir * fwdZ;
      if (fwdDot > 0.2) {
        chaseFwdX = THREE.MathUtils.lerp(fwdX, vxDir, 0.38);
        chaseFwdZ = THREE.MathUtils.lerp(fwdZ, vzDir, 0.38);
        const cLen = Math.hypot(chaseFwdX, chaseFwdZ) || 1;
        chaseFwdX /= cLen;
        chaseFwdZ /= cLen;
      }
    }
    const chaseLen = Math.hypot(chaseFwdX, chaseFwdZ) || 1;
    let cFwdX = chaseFwdX / chaseLen, cFwdZ = chaseFwdZ / chaseLen;
    if (Math.abs(camOrbitYaw) > 0.002) {
      const cy = Math.cos(camOrbitYaw), sy = Math.sin(camOrbitYaw);
      const rx = cFwdX * cy + cFwdZ * sy;
      const rz = -cFwdX * sy + cFwdZ * cy;
      cFwdX = rx; cFwdZ = rz;
    }
    const chaseRightX = -cFwdZ, chaseRightZ = cFwdX;
    const is2W = Boolean(spec.twoWheeler || spec.wheels === 2);
    const back = (is2W ? 5.6 : 8.4) + Math.min(2.6, speedMs * 0.075);
    const side = Math.abs(camOrbitYaw) > 0.05 ? 0.0 : (is2W ? 0.72 : 1.35);
    let cx = focusX - cFwdX * back + chaseRightX * side;
    let cz = focusZ - cFwdZ * back + chaseRightZ * side;
    const col = colliderGrid.resolveCircle(cx, cz, 0.8);
    cx = col.x;
    cz = col.z;
    const minY = (surfaceSys ? surfaceSys.sampleSurface(cx, cz).y : terrainSampler(cx, cz)) + (is2W ? 1.1 : 1.35);
    outPos.set(cx, Math.max(minY, focusY + (is2W ? 2.35 : 3.20) + camOrbitPitch * 3.8), cz);
    outLook.set(focusX + cFwdX * 9.5, focusY + (is2W ? 1.12 : 1.35) - camOrbitPitch * 1.4, focusZ + cFwdZ * 9.5);
  } else if (camMode === 1) {
    // 2. Rear driving camera (centered directly behind vehicle + 360° orbit support)
    let rFwdX = fwdX, rFwdZ = fwdZ;
    if (Math.abs(camOrbitYaw) > 0.002) {
      const cy = Math.cos(camOrbitYaw), sy = Math.sin(camOrbitYaw);
      rFwdX = fwdX * cy + fwdZ * sy;
      rFwdZ = -fwdX * sy + fwdZ * cy;
    }
    const back = 6.2;
    let cx = focusX - rFwdX * back;
    let cz = focusZ - rFwdZ * back;
    const col = colliderGrid.resolveCircle(cx, cz, 0.8);
    cx = col.x;
    cz = col.z;
    const minY = (surfaceSys ? surfaceSys.sampleSurface(cx, cz).y : terrainSampler(cx, cz)) + 1.15;
    outPos.set(cx, Math.max(minY, focusY + 2.45 + camOrbitPitch * 3.2), cz);
    outLook.set(focusX + rFwdX * 14.0, focusY + 1.25 - camOrbitPitch * 1.2, focusZ + rFwdZ * 14.0);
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

function spawnLHTTraffic() {
  // Delegated cleanly to KathmanduTrafficManager (directed LHT lane graph & 2026 fleet)
}

function setGraphicsPreset(idx) {
  presetIdx = idx % GRAPHICS_PRESETS.length;
  const g = GRAPHICS_PRESETS[presetIdx];
  engine?.configureQuality({
    ao: g.ao,
    aoRes: g.aoRes,
    bloom: g.bloom,
    smaa: g.smaa,
    shadowSize: g.shadowSize,
    pixelCap: g.pixelCap,
  });

  if (worldRefs) {
    worldRefs.bldgInst.castShadow = g.bldgShadow;
    worldRefs.tankInst.visible = g.tanks;
    worldRefs.crownInst.castShadow = g.id === "ultra" || g.id === "high";
    if (worldRefs.curbInst) worldRefs.curbInst.visible = true;
    worldRefs.vegetation?.setQualityTier(g.id);
    trafficMgr?.setQualityTier(g.id);
    crowdMgr?.setQualityTier(g.id);
  }
  const btn = document.getElementById("btn-perf");
  btn.textContent = g.label;
  btn.classList.toggle("active", g.id === "recovery" || g.id === "ultra");
}

function applyWeather(skyObj, idx) {
  currentWeather = idx;
  const p = WEATHER_PRESETS[idx];
  const phi = THREE.MathUtils.degToRad(90 - p.elev);
  const theta = THREE.MathUtils.degToRad(p.azim);
  sunDirVec.setFromSphericalCoords(1, phi, theta);

  const activeSky = skyObj || engine?.sky;
  if (activeSky) {
    if (activeSky.rayleigh) activeSky.rayleigh.value = p.rayleigh;
    if (activeSky.mieCoefficient) activeSky.mieCoefficient.value = p.mie * Math.max(0.5, p.turb * 0.5);
    if (activeSky.mieDirectionalG) activeSky.mieDirectionalG.value = 0.82;
    if (activeSky.cloudCoverage) activeSky.cloudCoverage.value = p.cloudCov;
    if (activeSky.cloudDensity) activeSky.cloudDensity.value = p.cloudDens;
    if (activeSky.sunPosition) activeSky.sunPosition.value.copy(sunDirVec);
  }

  engine?.setEnvironmentByKey(p.hdri, p.envInt);
  scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);
  if (engine) {
    engine.sunLight.intensity = p.sunInt;
    engine.sunLight.color.setHex(p.sunCol);
    engine.ambLight.intensity = p.ambInt;
    engine.renderer.toneMappingExposure = p.exp;
    engine.bloomPass.threshold.value = p.bloomThresh;
    engine.bloomPass.strength.value = p.bloomStr;
    engine.bloomPass.radius.value = p.bloomRad;
    const gU = engine.gradeUniforms;
    gU.uExpTrim.value = p.grade.expTrim;
    gU.uBlack.value = p.grade.black;
    gU.uContrast.value = p.grade.contrast;
    gU.uSaturation.value = p.grade.sat;
    gU.uTemp.value = p.grade.temp;
    gU.uShadowTint.value.setRGB(p.grade.sh[0], p.grade.sh[1], p.grade.sh[2]);
    gU.uHighlightTint.value.setRGB(p.grade.hi[0], p.grade.hi[1], p.grade.hi[2]);
    gU.uVignette.value = p.grade.vig;
  }
  sharedUniforms.uWetnessNode.value = p.wet ? 1.0 : 0.0;
  sharedUniforms.uNightMixNode.value = p.night ? 1.0 : 0.0;
  sharedUniforms.uWindStrengthNode.value = p.rain ? 2.4 : (idx === 2 || idx === 5 ? 1.45 : 1.0);
  sharedUniforms.uSunDirNode.value.copy(sunDirVec);

  if (vehicleRig) {
    vehicleRig.headLight.intensity = p.lightsOn ? (p.night ? 110 : 35) : 0;
    vehicleRig.headGlowMat.emissiveIntensity = p.lightsOn ? (p.night ? 2.8 : 1.1) : 0.0;
  }
  if (worldRefs) {
    worldRefs.nightLightsGroup.visible = p.night;
    worldRefs.tiaController?.setNightMode?.(p.night);
    worldRefs.lampMat.color.setHex(p.night ? 0xffdf8e : 0x333842);
    worldRefs.lampMat.emissiveIntensity = p.night ? 3.5 : 0.0;
    if (worldRefs.highwayRefs?.medianLampMat) {
      worldRefs.highwayRefs.medianLampMat.emissiveIntensity = p.night ? 3.4 : 0.0;
    }
    if (worldRefs.highwayRefs?.studMat) {
      worldRefs.highwayRefs.studMat.emissiveIntensity = p.night ? 1.85 : (idx === 6 ? 0.85 : 0.15);
    }
    if (worldRefs.highwayRefs?.gantryMats) {
      for (const gm of worldRefs.highwayRefs.gantryMats) {
        gm.emissiveIntensity = p.night ? 0.95 : (idx === 6 ? 0.35 : 0.10);
      }
    }
    if (worldRefs.bridges?.lampBulbMat) {
      worldRefs.bridges.lampBulbMat.emissiveIntensity = p.night ? 3.2 : 0.0;
    }
    if (worldRefs.dividers?.lampBulbMat) {
      worldRefs.dividers.lampBulbMat.emissiveIntensity = p.night ? 3.4 : 0.0;
    }
    if (worldRefs.archRefs?.signMat) {
      worldRefs.archRefs.signMat.emissiveIntensity = p.night ? 1.32 : (idx === 6 ? 0.52 : 0.10);
    }
    if (worldRefs.archRefs?.openShopMat) {
      worldRefs.archRefs.openShopMat.emissiveIntensity = p.night ? 1.45 : (idx === 6 ? 0.78 : 0.55);
    }
    skyBackdropRefs?.mountainBackdrop?.update?.(camera?.position, sunDirVec, p);
    // Keep solid background building facades dark at night (windows, open shops, & signs emit warm glow cleanly!)
    worldRefs.bldgMat.emissive.setHex(0x000000);
    worldRefs.bldgMat.emissiveIntensity = 0.0;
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
    if (worldRefs.biccPostFireRuins) worldRefs.biccPostFireRuins.visible = era2026;
  }
  const btn = document.getElementById("btn-era");
  btn.textContent = era2026 ? "Era: 2026 Post-Fire (N)" : "Era: Pre-2025 (N)";
  btn.classList.toggle("active", era2026);
}

function populateLandmarks(landmarks) {
  const container = document.getElementById("landmark-list");
  const list = [
    ...landmarks,
    {
      index: 16,
      id: "dharahara",
      name: "Dharahara Tower (Sundhara)",
      ue5_cm: { x: -232510.0, y: -116270.0, z: 0 },
    },
  ];
  for (const lm of list) {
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
  const toMx = (wx) => ((wx - t.west_x_m) / t.width_m) * canvas.width;
  const toMy = (wz) => ((wz - t.north_z_m) / t.depth_m) * canvas.height;

  // 1. Glowing LHT GPS Route Polyline (Jobs & KTM GPS)
  if (jobsMgr && jobsMgr.routePoints.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(124, 58, 237, 0.65)";
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    jobsMgr.routePoints.forEach((p, idx) => (idx ? ctx.lineTo(toMx(p.x), toMy(p.z)) : ctx.moveTo(toMx(p.x), toMy(p.z))));
    ctx.stroke();

    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    jobsMgr.routePoints.forEach((p, idx) => (idx ? ctx.lineTo(toMx(p.x), toMy(p.z)) : ctx.moveTo(toMx(p.x), toMy(p.z))));
    ctx.stroke();

    const dst = jobsMgr.routePoints[jobsMgr.routePoints.length - 1];
    ctx.fillStyle = jobsMgr.mode === "RIDE_TO_PICKUP" || jobsMgr.mode === "SAJHA_BUS" ? "#facc15" : "#22c55e";
    ctx.beginPath();
    ctx.arc(toMx(dst.x), toMy(dst.z), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Translucent Red/Blue Rotating Police Vision Cones + Blips
  if (policeSys && policeSys.wantedLevel > 0) {
    const units = policeSys.getMinimapOverlayData();
    const pxPerM = canvas.width / t.width_m;
    const flashBlue = Math.floor(performance.now() * 0.006) % 2 === 0;
    ctx.save();
    for (const u of units) {
      const ux = toMx(u.x);
      const uy = toMy(u.z);
      const conePx = Math.max(14, u.coneLen * pxPerM * 3.8);
      const ang = Math.atan2(Math.cos(u.heading), Math.sin(u.heading));
      ctx.fillStyle = u.inLos
        ? (flashBlue ? "rgba(59, 130, 246, 0.34)" : "rgba(239, 68, 68, 0.34)")
        : "rgba(148, 163, 184, 0.24)";
      ctx.beginPath();
      ctx.moveTo(ux, uy);
      ctx.arc(ux, uy, conePx, ang - u.coneHalfAngle, ang + u.coneHalfAngle);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = flashBlue ? "#3b82f6" : "#ef4444";
      ctx.beginPath();
      ctx.arc(ux, uy, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const px = toMx(acPhys?.active ? acPhys.x : (phys.onFoot ? phys.charX : phys.x));
  const py = toMy(acPhys?.active ? acPhys.z : (phys.onFoot ? phys.charZ : phys.z));
  const h = acPhys?.active ? acPhys.heading : (phys.onFoot ? phys.charHeading : phys.heading);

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
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch {}
  }
  const loadStatusEl = document.getElementById("load-status");
  if (loadStatusEl) loadStatusEl.textContent = "Initializing WebGPU / WebGL2 RenderPipeline...";
  engine = await createWebGPURenderEngine(document.getElementById("canvas-wrap"), scene, camera);
  renderer = engine.renderer;
  csm = engine.csmNode;
  sky = engine.sky;
  const maxAniso = renderer.capabilities?.getMaxAnisotropy ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 16;
  setTextureMaxAnisotropy(maxAniso);
  sendDiag("backend_ready", { backend: engine.activeBackendLabel, isWebGPU: engine.isWebGPU });
  await engine.preloadHdris;
  const loadBarEl = document.getElementById("load-bar-fill");
  const onAssetProgress = (done, total, id) => {
    const pct = Math.min(92, Math.round((done / Math.max(1, total)) * 88));
    if (loadBarEl) loadBarEl.style.width = `${pct}%`;
    if (loadStatusEl) loadStatusEl.textContent = `Decoding Meshopt GLBs (${done}/${total}): ${id}`;
  };
  const [worldRes, bldgRes, loadedLib] = await Promise.all([
    fetch("./data/ktm_world.json"),
    fetch("./data/ktm_buildings.json"),
    loadKathmanduAssetLibrary(csm, maxAniso, renderer, onAssetProgress),
  ]);
  worldData = await worldRes.json();
  const buildings = await bldgRes.json();
  assetLib = loadedLib;
  if (loadBarEl) loadBarEl.style.width = "95%";
  if (loadStatusEl) loadStatusEl.textContent = "Pre-compiling GPU vehicle shaders & textures...";
  if (assetLib.registry?.warmupGpu) {
    await assetLib.registry.warmupGpu(renderer, scene, camera);
  }
  if (assetLib.autoImporter?.warmupGpu) {
    await assetLib.autoImporter.warmupGpu(renderer, scene, camera);
  }
  if (loadBarEl) loadBarEl.style.width = "100%";
  sendDiag("json_loaded", {
    roads: worldData.roads.length,
    buildings: buildings.length,
    cc0Pbr: Object.keys(assetLib.pbr),
    glbModels: Object.keys(assetLib.models),
  });

  setFoliageAnisotropy(maxAniso);
  skyBackdropRefs = buildSkyAndValleyRim(scene, assetLib, sharedUniforms);
  terrainSampler = buildDetailedTerrain(scene, worldData, buildings, csm, sharedUniforms, assetLib);
  surfaceSys = createRoadSurfaceSystem(worldData, terrainSampler, terrainSampler.rawDemSampler);
  colliderGrid = new BuildingColliderGrid(buildings, 32);
  worldRefs = buildKathmanduWorld(scene, worldData, buildings, terrainSampler, sharedUniforms, csm, assetLib, surfaceSys, colliderGrid, maxAniso);
  colliderGrid.rebuildWithWorld(buildings, worldRefs.obstacleColliders, surfaceSys, worldRefs.archRefs?.handledIndices);
  phys = new VehiclePhysicsController(surfaceSys, colliderGrid);
  phys.setUpperBarriers(worldRefs.bridges?.upperBarriers || []);
  phys.setRenderedGroundCollider?.(worldRefs.renderedGroundCollider);
  phys.recoverVehicle();
  const tiaAirportPhys = worldRefs.tiaController?.complex?.airportPhys || null;
  jetBlastSys = new JetBlastSystem(surfaceSys, tiaAirportPhys);
  if (worldRefs.tiaController?.spoolingJet) {
    jetBlastSys.registerEmitter(worldRefs.tiaController.spoolingJet);
  }
  acPhys = new AircraftPhysicsController(surfaceSys, tiaAirportPhys, colliderGrid);
  physDebug = new PhysicsDebugVisualizer(scene, surfaceSys, colliderGrid);
  vfx = new CollisionVFXManager(scene, surfaceSys);

  rebuildVehicle(0);
  charRig = buildCharacterMesh(assetLib);
  charRig.grp.visible = false;
  scene.add(charRig.grp);

  signalCtrl = new TrafficSignalController(surfaceSys);
  signalVisuals = buildKathmanduTrafficSignals(scene, signalCtrl, surfaceSys, csm);
  let barricadeHintTimer = 0;
  let lastBarricadeToastId = "";
  trafficMgr = new KathmanduTrafficManager(scene, surfaceSys, worldRefs.dividers, colliderGrid, assetLib, csm, signalCtrl, worldRefs.roadClosedBarricades);
  crowdMgr = new NepaliCrowdManager(scene, surfaceSys, worldRefs.dividers, colliderGrid, buildings, csm, signalCtrl, assetLib);
  ambientAudio = new KathmanduAmbientAudio(audio);
  radioEngine = new NepaliRadioEngine(audio);
  radioWheel = new GTAVRadioWheel(radioEngine);
  controllerMgr = new GTAVControllerManager();
  policeSys = new NepalPoliceSystem(scene, worldData, surfaceSys, colliderGrid, trafficMgr, crowdMgr, audio, assetLib, csm);
  jobsMgr = new KathmanduJobsManager(scene, surfaceSys, trafficMgr, ambientAudio, audio, worldData, assetLib);

  const updateWalletHud = (delta = 0) => {
    const el = document.getElementById("cash-display");
    if (el && jobsMgr) el.textContent = `NPR ${jobsMgr.walletNpr.toLocaleString()}`;
    if (delta !== 0) {
      const pop = document.getElementById("cash-popup");
      if (pop) {
        pop.textContent = delta > 0 ? `+NPR ${delta.toLocaleString()}` : `-NPR ${Math.abs(delta).toLocaleString()}`;
        pop.style.color = delta > 0 ? "#4ade80" : "#f87171";
        pop.style.display = "block";
        cashPopupTimer = 2.6;
      }
    }
  };
  updateWalletHud(0);
  jobsMgr.onWalletPopup = (d) => updateWalletHud(d);
  jobsMgr.onToast = (msg) => phoneUI?.showToast(msg);

  const summonVehicleToCurb = (idx) => {
    const px = phys.onFoot ? phys.charX : phys.x;
    const pz = phys.onFoot ? phys.charZ : phys.z;
    const tx = px + Math.sin(phys.heading) * 14.5;
    const tz = pz + Math.cos(phys.heading) * 14.5;
    const res = colliderGrid.resolveCircle(tx, tz, 1.5);
    rebuildVehicle(idx % VEHICLE_SPECS.length);
    applyWeather(sky, currentWeather);
    phys.teleportTo(res.x, res.z, phys.heading);
    charRig.grp.visible = false;
    radioEngine?.onEnterVehicle(vehIdx, phys.x, phys.z);
    snapCameraBehindPlayer();
  };

  phoneUI = new NepaliPhoneUI({
    getAudio: () => audio,
    getJobs: () => jobsMgr?.getStateSnapshot(phys.x, phys.z),
    startRide: () => jobsMgr?.startRideJob(phys.x, phys.z, true),
    startSajha: () => {
      if (VEHICLE_SPECS[vehIdx].id !== "sajha_ev") {
        const sajhaIdx = VEHICLE_SPECS.findIndex((s) => s.id === "sajha_ev");
        if (sajhaIdx >= 0) summonVehicleToCurb(sajhaIdx);
      }
      jobsMgr?.startSajhaBusRoute(phys.x, phys.z);
    },
    cancelJob: () => jobsMgr?.cancelJob(),
    getVehicles: () => VEHICLE_SPECS.map((s, idx) => ({ idx, id: s.id, name: s.name, wheels: s.wheels })),
    summonVehicle: (idx) => summonVehicleToCurb(idx),
    getLandmarks: () => worldData.landmarks,
    plotGps: (idx) => {
      const lm = worldData.landmarks[idx];
      if (!lm) return;
      jobsMgr.mode = "GPS_ONLY";
      jobsMgr.plotGpsTo(lm.ue5_cm.x / 100, lm.ue5_cm.y / 100, lm.name, phys.x, phys.z);
    },
    teleportLandmark: (idx) => {
      const lm = worldData.landmarks[idx];
      if (!lm) return;
      phys.teleportTo(lm.ue5_cm.x / 100, lm.ue5_cm.y / 100, Math.PI);
      charRig.grp.visible = false;
      snapCameraBehindPlayer();
    },
    getRadio: () => radioEngine?.getStateSnapshot(),
    cycleStation: (dir) => { radioEngine?.cycleStation(dir); radioWheel?.showQuickBanner(); },
    setVolume: (dv) => radioEngine?.adjustVolume(dv),
    getSettings: () => ({
      weatherName: WEATHER_PRESETS[currentWeather]?.name,
      era2026,
      preset: GRAPHICS_PRESETS[presetIdx]?.id?.toUpperCase(),
      wanted: policeSys?.wantedLevel || 0,
    }),
    nextWeather: () => applyWeather(sky, (currentWeather + 1) % WEATHER_PRESETS.length),
    toggleEra,
    nextPreset: () => setGraphicsPreset((presetIdx + 1) % GRAPHICS_PRESETS.length),
    clearWanted: () => policeSys?.clearWanted(),
    setWeather: (i) => applyWeather(sky, i),
    setCameraFov: (f) => { photoFov = f; camera.fov = f; camera.updateProjectionMatrix(); },
    setPhotoDof: (on) => { if (engine) engine.bloomPass.strength.value = on ? 0.34 : WEATHER_PRESETS[currentWeather].bloomStr; },
    setPhotoMode: (on) => {
      photoModeActive = on;
      document.getElementById("top-left").style.display = on ? "none" : "";
      document.getElementById("top-right").style.display = on ? "none" : "";
      document.getElementById("minimap-box").style.display = on ? "none" : "";
      document.getElementById("speedo").style.display = on ? "none" : "";
      document.getElementById("gtav-hud-cluster").style.display = on ? "none" : "flex";
    },
    capturePng: () => {
      engine?.renderFrame(camera.position, sunDirVec);
      const url = renderer.domElement.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `gta_kathmandu_${Date.now()}.png`;
      a.click();
      phoneUI?.showToast("Saved PNG Screenshot!");
      return url.length;
    },
  });

  policeSys.onFineOrBusted = (fine, rx, rz, rHead, label) => {
    jobsMgr?.addCash(-fine, label);
    const ban = document.getElementById("busted-banner");
    const sub = document.getElementById("busted-sub");
    if (ban && sub) {
      sub.textContent = `Fine: -NPR ${fine} • Respawned outside Police Station`;
      ban.style.display = "flex";
      bustedBannerTimer = 2.8;
    }
    phys.teleportTo(rx, rz, rHead);
    charRig.grp.visible = false;
    snapCameraBehindPlayer();
  };
  policeSys.onWantedChanged = (stars) => {
    if (stars > 0) jobsMgr?.notifyWantedTrigger();
  };
  phys.onTwoWheelerCrash = () => {
    if (!phys.onFoot) {
      handleEnterExit();
      phoneUI?.showToast("Motorcycle Crash! Press E to remount.");
    }
  };
  radioEngine.discoverLiveStreams();
  radioEngine.onEnterVehicle(vehIdx, phys.x, phys.z);
  const updateControlsPrompt = (dev) => {
    const el = document.getElementById("controls-prompt");
    if (!el) return;
    el.innerHTML = dev === "gamepad"
      ? `<b>Drive:</b> <code>RT / LT / LS</code> | <b>Brake:</b> <code>RB</code> | <b>Radio:</b> <code>Hold ◀ D-Pad / Tap</code> | <b>Exit:</b> <code>Y</code>`
      : `<b>Drive:</b> <code>WASD</code> | <b>Brake:</b> <code>Space</code> | <b>Radio:</b> <code>Hold Q / . ,</code> | <b>Exit:</b> <code>F / E</code>`;
  };
  controllerMgr.onToast = (msg) => radioWheel?.showControllerToast(msg);
  controllerMgr.onDeviceChange = (dev) => {
    radioWheel?.setInputMode(dev);
    updateControlsPrompt(dev);
  };
  aiTraffic = trafficMgr.vehicles;
  phys.setDynamicBodies(trafficMgr.vehicles, [], worldRefs.knockableProps, worldRefs.vegetation?.shrubGrid || null);
  phys.setOnAiCollision((ai, pPhys, pSpec) => {
    const impactV = Math.hypot(pPhys.vx, pPhys.vz);
    policeSys?.onPlayerHitAi(ai, impactV);
    jobsMgr?.notifyCollision(impactV);
    trafficMgr.handlePlayerImpact(ai, pPhys, pSpec, (v, str) => {
      audio.playImpact(Math.max(0.32, str), v.kind, { x: ai.x, y: pPhys.y + 1.0, z: ai.z });
      audio.triggerNepaliBark(impactV >= 9.0 ? "crash" : "nearmiss", { x: ai.x, y: pPhys.y + 1.5, z: ai.z });
      radioEngine?.triggerDuck(1.6);
    });
  });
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
  bindBtn("btn-phone", () => phoneUI?.toggle());
  bindBtn("btn-phone-pill", () => phoneUI?.toggle());
  bindBtn("btn-cam", () => {
    camMode = (camMode + 1) % 3;
    document.getElementById("btn-cam").textContent = ["Cam: 3P Chase (C)", "Cam: Rear Drive (C)", "Cam: RHD Cockpit (C)"][camMode];
    snapCameraBehindPlayer();
  });
  bindBtn("btn-veh", () => {
    rebuildVehicle((vehIdx + 1) % VEHICLE_SPECS.length);
    applyWeather(sky, currentWeather);
    if (!phys.onFoot) radioEngine?.onEnterVehicle(vehIdx, phys.x, phys.z);
  });
  bindBtn("btn-era", toggleEra);
  bindBtn("btn-perf", () => setGraphicsPreset((presetIdx + 1) % GRAPHICS_PRESETS.length));
  bindBtn("btn-traffic", () => {
    trafficModeIdx = (trafficModeIdx + 1) % TRAFFIC_MODES.length;
    const m = TRAFFIC_MODES[trafficModeIdx];
    trafficMgr?.setDensityMode(m.id);
    crowdMgr?.setDensityMode(m.id);
    document.getElementById("btn-traffic").textContent = m.label;
  });
  bindBtn("btn-fms", () => {
    audio.unlock();
    radioEngine?.unlock();
    radioWheel?.toggleDrawer();
  });
  const toggleToneMapping = () => {
    const isAgx = renderer.toneMapping === THREE.AgXToneMapping;
    renderer.toneMapping = isAgx ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
    document.getElementById("btn-tonemap").textContent = isAgx ? "Tone: ACES (L)" : "Tone: AgX (L)";
  };
  bindBtn("btn-tonemap", toggleToneMapping);
  bindBtn("btn-mute", () => {
    audio.unlock();
    radioEngine?.unlock();
    const m = audio.toggleMute();
    radioEngine?.setMuted(m);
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

  const handleEnterExit = () => {
    const nowOnFoot = phys.toggleEnterExit();
    charRig.grp.visible = nowOnFoot;
    audio.playDoorAndIgnition(!nowOnFoot);
    if (nowOnFoot) {
      charRig.grp.position.set(phys.charX, phys.charY, phys.charZ);
      charRig.grp.rotation.y = phys.charHeading;
      radioWheel?.close(false);
      radioEngine?.onExitVehicle(phys.x, phys.z);
    } else {
      radioEngine?.onEnterVehicle(vehIdx, phys.x, phys.z);
      radioWheel?.showQuickBanner();
    }
    snapCameraBehindPlayer();
    return nowOnFoot;
  };

  audio.attachUnlockListeners();
  window.addEventListener("pointerdown", () => {
    audio.unlock();
    radioEngine?.unlock();
  }, { once: false, capture: true, passive: true });
  window.addEventListener("mousemove", (e) => {
    controllerMgr?.notifyKeyboardOrMouseActivity();
    if (radioWheel?.isOpen) radioWheel.selectByPointerXY(e.clientX, e.clientY);
  });
  window.addEventListener("wheel", (e) => {
    if (phys.onFoot || radioWheel?.drawerOpen) return;
    if (e.target && e.target.closest?.("#top-right, #gtav-radio-drawer")) return;
    audio.unlock();
    radioEngine?.unlock();
    controllerMgr?.notifyKeyboardOrMouseActivity();
    radioEngine?.cycleStation(e.deltaY > 0 ? 1 : -1);
    radioWheel?.showQuickBanner();
  }, { passive: true });
  window.addEventListener("blur", () => radioWheel?.close(true));

  inputMgr.attach((e) => {
    audio.unlock();
    radioEngine?.unlock();
    controllerMgr?.notifyKeyboardOrMouseActivity();
    if (e.code === "ArrowUp") {
      phoneUI?.toggle();
      return;
    }
    if (phoneUI?.handleNavKey(e.code)) return;
    if (e.code === "KeyJ") {
      if (jobsMgr.mode === "IDLE") {
        if (VEHICLE_SPECS[vehIdx].id === "sajha_ev") jobsMgr.startSajhaBusRoute(phys.x, phys.z);
        else jobsMgr.startRideJob(phys.x, phys.z, true);
      } else {
        jobsMgr.cancelJob();
      }
    }
    if (e.code === "KeyQ" && !phys.onFoot) {
      radioWheel?.open();
    }
    if (radioWheel?.isOpen && (e.code === "KeyA" || e.code === "ArrowLeft")) radioWheel.stepHover(-1);
    if (radioWheel?.isOpen && (e.code === "KeyD" || e.code === "ArrowRight")) radioWheel.stepHover(1);
    if (e.code === "Period" && !phys.onFoot) {
      radioEngine?.cycleStation(1);
      radioWheel?.showQuickBanner();
    }
    if (e.code === "Comma" && !phys.onFoot) {
      radioEngine?.cycleStation(-1);
      radioWheel?.showQuickBanner();
    }
    if (e.code === "Minus" && !phys.onFoot) radioEngine?.adjustVolume(-0.08);
    if (e.code === "Equal" && !phys.onFoot) radioEngine?.adjustVolume(+0.08);

    if (e.code === "KeyI") acPitchUp = true;
    if (e.code === "KeyK") acPitchDown = true;
    if (e.code === "KeyG") toggleHud();
    if (e.code === "KeyC") document.getElementById("btn-cam").click();
    if (e.code === "KeyV") document.getElementById("btn-veh").click();
    if (e.code === "KeyB") togglePhysDebug();
    if (e.code === "KeyN") toggleEra();
    if (e.code === "KeyP") setGraphicsPreset((presetIdx + 1) % GRAPHICS_PRESETS.length);
    if (e.code === "KeyL") toggleToneMapping();
    if (e.code === "KeyM") document.getElementById("btn-mute").click();
    if (e.code === "KeyR") {
      inputMgr.resetAll();
      phys.recoverVehicle();
      vfx?.clearAll();
      camShake = 0;
      snapCameraBehindPlayer();
    }
    if (e.code === "KeyH") audio.startHorn(VEHICLE_SPECS[vehIdx]?.id);
    if (e.code === "KeyE") {
      if (phys.onFoot && signalCtrl) {
        const nearPel = signalCtrl.getNearestInteractivePelican(phys.charX, phys.charZ, 4.4);
        if (nearPel) {
          signalCtrl.pressPelicanButton(nearPel.pel.idx);
          signalVisuals?.syncVisuals();
          ambientAudio?.playPoliceWhistle?.(nearPel.post);
          return;
        }
      }
      handleEnterExit();
    }
    if (e.code === "KeyF") handleEnterExit();
    if (e.code === "KeyT") applyWeather(sky, (currentWeather + 1) % WEATHER_PRESETS.length);
    if (e.code === "F4") togglePhysDebug();
  }, (e) => {
    if (e.code === "KeyH") audio.stopHorn();
    if (e.code === "KeyI") acPitchUp = false;
    if (e.code === "KeyK") acPitchDown = false;
    if (e.code === "KeyQ" && radioWheel?.isOpen) {
      radioWheel.close(true);
    }
  });
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    const g = GRAPHICS_PRESETS[presetIdx];
    engine?.resize(window.innerWidth, window.innerHeight, g.pixelCap);
  });

  let lastT = performance.now(), fpsAcc = 0, fpsCount = 0, frameTimes = [], totalFrames = 0;
  const getSceneStats = () => ({
    calls: engine?.lastDrawCalls || renderer?.info?.render?.drawCalls || renderer?.info?.render?.calls || 0,
    tris: engine?.lastTriangles || renderer?.info?.render?.triangles || 0,
  });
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
        totalLeavesEmitted: vfx?.totalLeavesEmitted || 0,
        skidQuads: vfx?.skidCount || 0,
      },
      shrubHitCount: phys.shrubHitCount,
      vegetationStats: worldRefs.vegetation?.stats || {},
      aiTrafficCount: trafficMgr?.targetPoolCount || 0,
      pedestrianCount: crowdMgr?.activeCount || 0,
      policeCount: crowdMgr?.policeOfficers?.length || 0,
      trafficDensityMode: TRAFFIC_MODES[trafficModeIdx].id,
      trafficAudit: trafficMgr?.auditStats || {},
      dodgeEvents: crowdMgr?.dodgeEvents || 0,
      pedImpactEvents: crowdMgr?.pedImpactEvents || 0,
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
      crowdEvents: crowdMgr?.auditStats || {},
      signalCounts: signalVisuals?.counts || {},
      playerWrongWay: Boolean(trafficMgr?.playerWrongWay),
      kmh: Number((Math.hypot(phys.vx, phys.vz) * 3.6).toFixed(1)),
      physDebug: Boolean(physDebug?.enabled),
      timeScale: Number((radioWheel?.timeScale ?? 1.0).toFixed(3)),
      radioWheelOpen: Boolean(radioWheel?.isOpen),
      radioHoverIdx: radioWheel?.hoverIdx ?? 0,
      radio: radioEngine ? radioEngine.getStateSnapshot() : null,
      activeInputDevice: controllerMgr?.activeDevice || "keyboard",
      orbitYaw: Number(camOrbitYaw.toFixed(3)),
      orbitPitch: Number(camOrbitPitch.toFixed(3)),
      police: policeSys ? policeSys.getStateSnapshot() : null,
      jobs: jobsMgr ? jobsMgr.getStateSnapshot(phys.x, phys.z) : null,
      phoneOpen: Boolean(phoneUI?.isOpen),
      phoneApp: phoneUI?.activeApp || "home",
      vehicleId: acPhys?.active ? acPhys.spec.id : VEHICLE_SPECS[vehIdx]?.id,
      wheelieAngle: Number((phys.wheelieAngle || 0).toFixed(3)),
      wheelieScrape: Boolean(phys.wheelieScrape),
      tiaSurfaceType: phys.lastTiaSurfaceType,
      tiaRollingDrag: phys.lastTiaRollingDrag,
      turfKickupCount: phys.turfKickupCount || 0,
      wetSprayCount: phys.wetSprayCount || 0,
      jetBlastPushMs2: jetBlastSys?.lastPlayerPushMs2 || 0,
      jetBlastN1: jetBlastSys?.lastPlayerN1 || 0,
      activeDynamicBodies: worldRefs.tiaController?.complex?.airportPhys?.getActiveDynamicBodyCount?.() ?? 0,
      breachedFenceCount: worldRefs.tiaController?.complex?.airportPhys?.breachedFenceCount ?? 0,
      snappedBoomCount: worldRefs.tiaController?.complex?.airportPhys?.snappedBoomCount ?? 0,
      knockedPropCount: worldRefs.tiaController?.complex?.airportPhys?.knockedPropCount ?? 0,
      waterSplashCount: worldRefs.tiaController?.complex?.airportPhys?.waterSplashCount ?? 0,
      buriedCorrections: phys.buriedCorrections || 0,
      aircraft: acPhys?.active ? {
        id: acPhys.spec.id,
        speedKts: Number(acPhys.getSpeedKts().toFixed(2)),
        pitchDeg: Number((acPhys.pitch * 57.2958).toFixed(2)),
        rollDeg: Number((acPhys.roll * 57.2958).toFixed(2)),
        headingDeg: Number((acPhys.heading * 57.2958).toFixed(2)),
        throttleN1: Number(acPhys.throttleN1.toFixed(3)),
        parkingBrake: acPhys.parkingBrake,
        onGround: acPhys.onGround,
        y: Number(acPhys.y.toFixed(3)),
        surfaceType: acPhys.lastSurfaceType,
        slopeDeg: Number((acPhys.lastSlopeRad * 57.2958).toFixed(3)),
        windKts: acPhys.lastWindKts,
        gearDebug: acPhys.gearDebug,
        collisionCount: acPhys.collisionCount,
        lastCollisionKind: acPhys.lastCollisionKind,
      } : null,
    };
  };

  function processCollisionAndDriftVfx(dt, input) {
    if (!vfx) return;
    for (const ev of phys.impactEvents) {
      if (ev.speedMs > 2.2) {
        vfx.emitSparks(ev.x, ev.y, ev.z, ev.nx, ev.nz, Math.min(28, Math.round(10 + ev.strength * 20)), Math.min(1.6, ev.strength + 0.5));
        vfx.emitDustOrSmoke(ev.x, ev.y - 0.3, ev.z, Math.round(5 + ev.strength * 8), false, 1.4);
        if (ev.kind === "tree_trunk") {
          vfx.emitLeavesBurst(ev.x, ev.y + 3.2, ev.z, 0x4ca64c, 18);
        }
        camShake = Math.max(camShake, ev.strength * 0.48);
        audio.playImpact(ev.speedMs, ev.kind, { x: ev.x, y: ev.y, z: ev.z });
        if (ev.speedMs > 4.5 && (ev.kind === "concrete_divider" || ev.kind === "guardrail" || ev.kind === "building")) {
          audio.playWallScrape(ev.speedMs);
        }
        if (ev.speedMs >= 7.5 && (ev.kind === "ai_vehicle" || ev.kind === "building" || ev.kind === "concrete_divider" || ev.kind === "pole")) {
          audio.triggerNepaliBark("crash", { x: ev.x, y: ev.y + 1.4, z: ev.z });
        }
        if (ev.strength > 0.35) radioEngine?.triggerDuck(1.2);
      }
    }
    for (const sh of phys.shrubEvents) {
      vfx.emitLeavesBurst(sh.x, sh.y, sh.z, sh.colorHex || 0xdb2777, 14);
    }
    const spec = VEHICLE_SPECS[vehIdx];
    const speedMs = Math.hypot(phys.vx, phys.vz);
    const skidActive = speedMs >= 3.0 && (phys.isDrifting || (input.handbrake && phys.tireSlip >= 0.25));
    for (let i = 0; i < phys.wheelDebug.length; i++) {
      const wd = phys.wheelDebug[i];
      if (skidActive && i >= (spec.wheels === 3 ? 1 : 2)) {
        vfx.stampWheelSkid(i, wd.wx, wd.surfY, wd.wz, phys.heading, 0.14);
        if (Math.random() < 0.45) vfx.emitDustOrSmoke(wd.wx, wd.surfY + 0.04, wd.wz, 1, true, 0.35);
      } else {
        vfx.clearWheelSkidChain(i);
      }
    }
    // Note: Hood smoke disabled cleanly — zero white smoke clouds floating over hood/windshield!
    vfx.update(dt);
  }

  window.__ktmControls = {
    setWeather: (i) => applyWeather(sky, i),
    setPreset: (i) => setGraphicsPreset(i),
    toggleHud,
    toggleToneMapping,
    setPhysDebug: (f) => togglePhysDebug(Boolean(f)),
    teleportTo: (x, z, heading = null, targetY = null) => {
      camOverride = null;
      barricadeHintTimer = 0;
      lastBarricadeToastId = "";
      const barEl = document.getElementById("barricade-hint");
      if (barEl) barEl.style.display = "none";
      if (acPhys?.active) {
        acPhys.active = false;
        if (acRig) acRig.root.visible = false;
        vehicleRig.root.visible = true;
      }
      phys.teleportTo(x, z, heading, 2.0, targetY);
      charRig.grp.visible = false;
      vfx?.clearWheelSkidChain(0); vfx?.clearWheelSkidChain(1); vfx?.clearWheelSkidChain(2); vfx?.clearWheelSkidChain(3);
      snapCameraBehindPlayer();
    },
    enterAircraft: (id = "ktm_a320", x = 2048.0, z = -900.0, heading = Math.atan2(2809.22 - 1554.28, -2278.44 - 827.62), parkingBrake = true) => {
      camOverride = null;
      const idx = AIRCRAFT_SPECS.findIndex((a) => a.id === id);
      const specA = AIRCRAFT_SPECS[idx >= 0 ? idx : 0];
      if (acRig) scene.remove(acRig.root);
      acRig = buildPlayableAircraftRig(specA, assetLib);
      scene.add(acRig.root);
      acPhys.active = true;
      acPhys.spawnAt(x, z, heading, specA, parkingBrake);
      acPhys.syncVisualRig(acRig);
      if (vehicleRig) vehicleRig.root.visible = false;
      charRig.grp.visible = false;
      document.getElementById("veh-label").textContent = specA.name;
      document.getElementById("plate-label").textContent = `Reg: ${specA.plate}`;
      snapCameraBehindPlayer();
      return window.__ktmTelemetry();
    },
    exitAircraft: () => {
      if (acPhys?.active) {
        acPhys.active = false;
        if (acRig) acRig.root.visible = false;
        if (vehicleRig) vehicleRig.root.visible = true;
        document.getElementById("veh-label").textContent = VEHICLE_SPECS[vehIdx].name;
        document.getElementById("plate-label").textContent = `Plate: ${VEHICLE_SPECS[vehIdx].plate}`;
        snapCameraBehindPlayer();
      }
      return window.__ktmTelemetry();
    },
    stepAircraftSynthetic: (seconds, acInput = {}) => {
      if (!acPhys?.active) return null;
      const steps = Math.max(1, Math.round(seconds / (1 / 60)));
      const wPreset = WEATHER_PRESETS[currentWeather];
      for (let i = 0; i < steps; i++) {
        acPhys.step(1 / 60, acInput, wPreset.wet, wPreset.rain);
        if (acInput.parkingBrakeToggle) acInput.parkingBrakeToggle = false;
      }
      acPhys.syncVisualRig(acRig);
      physDebug?.update(phys, VEHICLE_SPECS[vehIdx], aiTraffic, acPhys);
      snapCameraBehindPlayer();
      drawMinimap();
      return window.__ktmTelemetry();
    },
    getTIAPhysicsAudit: () => {
      const ap = worldRefs.tiaController?.complex?.airportPhys;
      const sj = worldRefs.tiaController?.spoolingJet;
      return {
        boomGates: (ap?.boomGates || []).map((b, i) => ({ idx: i, x: +b.x.toFixed(1), z: +b.z.toFixed(1), angleDeg: +((b.angle * 180) / Math.PI).toFixed(1), broken: b.broken })),
        brokenFenceCount: ap?.breachedFenceCount ?? 0,
        totalFencePanels: ap?.fencePanels?.length ?? 0,
        snappedBoomCount: ap?.snappedBoomCount ?? 0,
        sleepingPropsTotal: ap?.sleepingProps?.length ?? 0,
        activeDynamicBodies: ap?.getActiveDynamicBodyCount?.() ?? 0,
        knockedPropCount: ap?.knockedPropCount ?? 0,
        waterSplashCount: ap?.waterSplashCount ?? 0,
        spoolingJet: sj ? { x: +sj.x.toFixed(1), z: +sj.z.toFixed(1), exhaustDirX: +sj.exhaustDirX.toFixed(3), exhaustDirZ: +sj.exhaustDirZ.toFixed(3), n1Pct: sj.n1Pct } : null,
      };
    },
    resetTIAInteractive: () => {
      worldRefs.tiaController?.complex?.airportPhys?.resetAllInteractive?.();
      phys.collisionCount = 0;
      phys.lastCollisionKind = "";
    },
    setDebugCamPose: (x, y, z, tx, ty, tz) => {
      camOverride = { x, y, z, tx, ty, tz };
      camera.position.set(x, y, z);
      smoothLookAt.set(tx, ty, tz);
      camera.lookAt(smoothLookAt);
    },
    clearDebugCamPose: () => {
      camOverride = null;
      snapCameraBehindPlayer();
    },
    setKey: (code, down) => inputMgr.setKey(code, down),
    resetInputs: () => inputMgr.resetAll(),
    getInputState: () => ({
      throttle: inputMgr.effectiveThrottle,
      brake: inputMgr.effectiveBrake,
      steer: inputMgr.effectiveSteer,
      accelHeld: inputMgr.isAccelHeld(),
    }),
    stepSynthetic: (seconds, syntheticOverride = null) => {
      const steps = Math.round(seconds / (1 / 120));
      const spec = VEHICLE_SPECS[vehIdx];
      const wPreset = WEATHER_PRESETS[currentWeather];
      let lastInput = { throttle: 0, accel: 0, brakeOrReverse: 0, steer: 0, handbrake: false };
      for (let i = 0; i < steps; i++) {
        lastInput = inputMgr.sampleAndStep(1 / 120, syntheticOverride);
        phys.step(1 / 120, lastInput, spec, wPreset.wet);
        worldRefs?.tiaController?.complex?.airportPhys?.stepInteractive?.(1 / 120, phys, spec, policeSys, vfx, audio);
        jetBlastSys?.step?.(1 / 120, phys, spec, vfx, audio, wPreset.wet);
        processCollisionAndDriftVfx(1 / 120, lastInput);
        if (i % 4 === 0) {
          signalCtrl?.step(4 / 120);
          trafficMgr?.step(4 / 120, phys, spec, wPreset.night, wPreset.lightsOn, crowdMgr, ambientAudio);
          crowdMgr?.step(4 / 120, phys, trafficMgr, ambientAudio);
          policeSys?.update(4 / 120, phys, spec, signalCtrl);
          jobsMgr?.update(4 / 120, phys, spec);
          worldRefs?.tiaController?.update?.(4 / 120, phys.x, phys.z);
        }
      }
      signalVisuals?.syncVisuals();
      audio.update(camera, phys, lastInput.throttle, wPreset.rain, wPreset.wet, camMode === 2, null, spec, trafficMgr, crowdMgr, wPreset, 0.05);
      const p = phys.getRenderPose();
      vehicleRig.root.position.set(p.x, p.y, p.z);
      vehicleRig.root.rotation.set(0, p.heading, 0);
      vehicleRig.chassis.position.set(0, p.chassisHeave, -phys.frontDamage * 0.06 + phys.rearDamage * 0.06);
      vehicleRig.chassis.rotation.set(p.pitch, 0, p.roll);
      if (vehicleRig.twoWheelerRig) {
        animateTwoWheeler(vehicleRig.twoWheelerRig, p, Math.hypot(phys.vx, phys.vz), p.wheelieAngle || 0);
      } else {
        for (let i = 0; i < vehicleRig.wheels.length; i++) {
          const w = vehicleRig.wheels[i];
          w.pivot.position.y = w.baseY + (p.wheelOffsets[i] || 0);
          w.pivot.rotation.y = w.isSteer ? p.steerAngle : 0;
          w.spinGrp.rotation.x = p.wheelSpin;
        }
      }
      if (phys.onFoot) {
        charRig.grp.position.set(p.charX, p.charY, p.charZ);
        charRig.grp.rotation.y = p.charHeading;
        charRig.animateWalk?.(phys.charWalkPhase, Math.abs(lastInput.throttle) > 0.05);
      }
      physDebug?.update(phys, spec, aiTraffic);
      snapCameraBehindPlayer();
      syncGameplayHud(seconds, performance.now() * 0.001);
      drawMinimap();
      return window.__ktmTelemetry();
    },
    toggleEnterExit: () => {
      const nowOnFoot = handleEnterExit();
      return { onFoot: nowOnFoot, isBalen: Boolean(charRig.isBalen) };
    },
    switchVehicle: (idx) => {
      const t0 = performance.now();
      rebuildVehicle(idx % VEHICLE_SPECS.length);
      applyWeather(sky, currentWeather);
      if (!phys.onFoot) radioEngine?.onEnterVehicle(vehIdx, phys.x, phys.z);
      snapCameraBehindPlayer();
      const switchMs = Number((performance.now() - t0).toFixed(2));
      const tel = window.__ktmTelemetry();
      tel.switchMs = switchMs;
      return tel;
    },
    renderOnce: () => {
      camera.updateMatrixWorld();
      engine?.renderFrame(camera.position, sunDirVec);
      return getSceneStats();
    },
    getRenderAudit: () => {
      let boxVehicles = 0;
      let stickFigureHumans = 0;
      let billboardTrees = 0;
      if (vehicleRig?.root) {
        vehicleRig.root.traverse((o) => { if (o.isMesh && o.geometry?.type === "BoxGeometry") boxVehicles++; });
      }
      if (trafficMgr?.vehicles) {
        for (const v of trafficMgr.vehicles) {
          v.grp?.traverse((o) => { if (o.isMesh && o.geometry?.type === "BoxGeometry") boxVehicles++; });
        }
      }
      if (crowdMgr?.pedestrians) {
        for (const p of crowdMgr.pedestrians) {
          p.grp?.traverse((o) => {
            if (o.isMesh && (o.geometry?.type === "BoxGeometry" || o.geometry?.type === "SphereGeometry")) stickFigureHumans++;
          });
        }
      }
      if (worldRefs?.showcase?.pedestrians) {
        for (const p of worldRefs.showcase.pedestrians) {
          p.grp?.traverse((o) => {
            if (o.isMesh && (o.geometry?.type === "BoxGeometry" || o.geometry?.type === "SphereGeometry")) stickFigureHumans++;
          });
        }
      }
      if (worldRefs?.vegetation?.allTreeCrowns) {
        for (const c of worldRefs.vegetation.allTreeCrowns) {
          if (c?.geometry?.type === "PlaneGeometry") billboardTrees++;
        }
      }
      const st = getSceneStats();
      return {
        backend: engine?.activeBackendLabel || "Unknown",
        isWebGPU: Boolean(engine?.isWebGPU),
        preset: GRAPHICS_PRESETS[presetIdx]?.id,
        weather: WEATHER_PRESETS[currentWeather]?.name,
        loadedHdris: engine?.loadedHdris || [],
        loadedPbrCount: assetLib?.loadedPbrIds?.length || 0,
        loadedPbrIds: assetLib?.loadedPbrIds || [],
        loadedOptimizedModels: assetLib?.loadedOptimizedModels || [],
        boxVehicles,
        stickFigureHumans,
        billboardTrees,
        calls: st.calls,
        tris: st.tris,
        memGeometries: renderer?.info?.memory?.geometries ?? 0,
        memTextures: renderer?.info?.memory?.textures ?? 0,
      };
    },
    getVehicleRegistryAudit: () => {
      let playerBoxCount = 0;
      let aiBoxCount = 0;
      if (vehicleRig?.root) {
        vehicleRig.root.traverse((o) => {
          if (o.isMesh && o.geometry?.type === "BoxGeometry") playerBoxCount++;
        });
      }
      if (trafficMgr?.vehicles) {
        for (const v of trafficMgr.vehicles) {
          v.grp?.traverse((o) => {
            if (o.isMesh && o.geometry?.type === "BoxGeometry") aiBoxCount++;
          });
        }
      }
      return {
        ...(assetLib?.registry?.stats || {}),
        autoImporter: assetLib?.autoImporter?.stats || null,
        playerBoxCount,
        aiBoxCount,
        memGeometries: renderer.info.memory.geometries,
        memTextures: renderer.info.memory.textures,
        sceneBreakdown: scene.children.map((ch) => {
          let visMeshes = 0, castMeshes = 0;
          ch.traverse((o) => { if (o.isMesh && o.visible) { visMeshes++; if (o.castShadow) castMeshes++; } });
          return { name: ch.name || ch.type, vis: ch.visible, visMeshes, castMeshes };
        }).filter((x) => x.vis && x.visMeshes > 0).sort((a, b) => (b.visMeshes + b.castMeshes * 3) - (a.visMeshes + a.castMeshes * 3)).slice(0, 18),
      };
    },
    getAudio: () => audio,
    getRadioEngine: () => radioEngine,
    getRadioWheel: () => radioWheel,
    getControllerMgr: () => controllerMgr,
    openRadioWheel: () => { audio.unlock(); radioEngine?.unlock(); radioWheel?.open(); },
    closeRadioWheel: (applyTune = true) => radioWheel?.close(applyTune),
    unlockAudio: async () => { await audio.unlock(); radioEngine?.unlock(); return audio.getAudioMetrics(); },
    getAudioMetrics: () => audio.getAudioMetrics(),
    setAudioChannel: (ch, v) => audio.setChannelVolume(ch, v),
    setProfanityEnabled: (on) => audio.setProfanityEnabled(on),
    playImpact: (spd, kind = "ai_vehicle", pos = null) => audio.playImpact(spd, kind, pos),
    triggerBark: (cat = "crash", pos = null, force = true) => audio.triggerNepaliBark(cat, pos, force),
    setHornHeld: (held) => held ? audio.startHorn(VEHICLE_SPECS[vehIdx]?.id) : audio.stopHorn(),
    setMockGamepad: (m) => controllerMgr?.setMockGamepadState(m),
    forceSignalPhase: (interIdx, phaseTimeSec) => {
      const inter = signalCtrl?.forceIntersectionPhaseTime(interIdx, phaseTimeSec);
      signalVisuals?.syncVisuals();
      return inter ? { id: inter.id, name: inter.name, axis1State: inter.axis1State, axis2State: inter.axis2State, pedState: inter.pedState, axis1Countdown: inter.axis1Countdown, pedCountdown: inter.pedCountdown } : null;
    },
    clearSignalOverrides: () => { signalCtrl?.clearIntersectionPhaseOverrides(); },
    pressPelicanButton: (pelIdx) => {
      const ok = signalCtrl?.pressPelicanButton(pelIdx);
      signalVisuals?.syncVisuals();
      return ok;
    },
    getPelicans: () => (signalCtrl?.pelicans || []).map((p) => ({
      idx: p.idx, name: p.name, x: p.x, y: p.y, z: p.z,
      state: p.state, vehState: p.vehState, pedState: p.pedState, waitLit: p.waitLit,
      posts: p.posts, stopBars: p.stopBars,
    })),
    getIntersections: () => (signalCtrl?.intersections || []).map((it) => ({
      idx: it.idx, id: it.id, name: it.name, x: it.x, y: it.y, z: it.z,
      axis1State: it.axis1State, axis2State: it.axis2State, pedState: it.pedState,
      axis1Countdown: it.axis1Countdown, pedCountdown: it.pedCountdown,
    })),
    getCrowdAudit: () => ({
      ...(crowdMgr?.auditStats || {}),
      crosswalkCount: crowdMgr?.zebraCrossings?.length || 0,
      crossingStates: (crowdMgr?.pedestrians || []).slice(0, crowdMgr?.activeCount || 0).reduce((acc, p) => {
        acc[p.crossingState] = (acc[p.crossingState] || 0) + 1;
        return acc;
      }, {}),
    }),
    getTIAAudit: () => {
      const r02 = surfaceSys.sampleSurface(1554.28, 827.62);
      const r20 = surfaceSys.sampleSurface(2809.22, -2278.44);
      // Sample 18 points around TIA Landside Loop (Golden Gate -> Blvd -> Roundabout -> Domestic -> Departure -> Ramp -> Arrivals -> Exit Arch)
      const Ux = (2809.22 - 1554.28) / Math.hypot(2809.22 - 1554.28, -2278.44 - 827.62);
      const Uz = (-2278.44 - 827.62) / Math.hypot(2809.22 - 1554.28, -2278.44 - 827.62);
      const Ex = -Uz, Ez = Ux;
      const fromSW = (s, w) => ({ x: 1554.28 + s * Ux + w * Ex, z: 827.62 + s * Uz + w * Ez });
      const taxPPt = fromSW(800, -172.5);
      const taxP = surfaceSys.sampleSurface(taxPPt.x, taxPPt.z);
      const loopSamples = [
        ["GoldenGate", fromSW(1388, -193)],
        ["BlvdMid", fromSW(1520, -218)],
        ["CentralRoundabout", fromSW(1675, -267.5)],
        ["DomAvenue", fromSW(1975, -240)],
        ["DomParking", fromSW(2200, -250)],
        ["DomTerminalRoad", fromSW(2195, -216)],
        ["IntlDepartureCanopy", fromSW(1765, -210)],
        ["DescentRamp", fromSW(1608, -228)],
        ["LowerArrivalsPlaza", fromSW(1555, -242)],
        ["ExitArchGate", fromSW(1498, -228)],
      ].map(([name, pt]) => {
        const s = surfaceSys.sampleSurface(pt.x, pt.z);
        return { name, x: +pt.x.toFixed(1), z: +pt.z.toFixed(1), surfY: +s.y.toFixed(3), amslM: +(1308.0 + s.y).toFixed(2), kind: s.kind };
      });
      return {
        rwy02AmslM: +(1308.0 + r02.y).toFixed(2),
        rwy20AmslM: +(1308.0 + r20.y).toFixed(2),
        rwy02Kind: r02.kind,
        rwy20Kind: r20.kind,
        taxiwayPKind: taxP.kind,
        boomGates: (worldRefs.tiaController?.complex?.boomGates || []).map((b, i) => ({ idx: i, angleDeg: +((b.angle * 180) / Math.PI).toFixed(1) })),
        forestStats: worldRefs.tiaController?.forestStats || null,
        loopSamples,
      };
    },
    toggleEra: () => { toggleEra(); return { era2026 }; },
    querySurface: (x, z) => surfaceSys.sampleSurface(x, z),
    queryNearbyColliders: (x, z, r = 60) => colliderGrid.queryNearby(x, z, r).map((c) => ({ x: c.x, z: c.z, kind: c.kind, type: c.type, r: c.r })),
    getNearestAiTarget: (kindFilter = null) => {
      const active = (trafficMgr?.vehicles || []).filter((v) => v.grp?.visible && (!kindFilter || v.kind.includes(kindFilter)));
      if (!active.length) return null;
      let best = null, bd = 1e9;
      for (const tr of active) {
        const d = Math.hypot(tr.grp.position.x - phys.x, tr.grp.position.z - phys.z);
        if (d < bd) { bd = d; best = tr; }
      }
      return best ? { x: best.grp.position.x, y: best.grp.position.y, z: best.grp.position.z, rotY: best.yaw, speed: best.speed, kind: best.kind, mass: best.spec.mass } : null;
    },
    getTrafficSnapshot: () => ({
      activeCount: trafficMgr?.targetPoolCount || 0,
      pedCount: crowdMgr?.activeCount || 0,
      policeCount: crowdMgr?.policeOfficers?.length || 0,
      police: (crowdMgr?.policeOfficers || []).map((c) => ({ name: c.name || c.grp.name, x: c.x, y: c.y, z: c.z })),
      nearestPed: (() => {
        const list = crowdMgr?.pedestrians || [];
        let b = null, bd = 1e9;
        for (let i = 0; i < (crowdMgr?.activeCount || 0); i++) {
          const p = list[i];
          if (p.stationary || p.knockedTimer > 0) continue;
          const d = Math.hypot(p.x - phys.x, p.z - phys.z);
          if (d < bd) { bd = d; b = p; }
        }
        return b ? { x: b.x, y: b.y, z: b.z } : null;
      })(),
      audit: trafficMgr?.auditStats || {},
      dodgeEvents: crowdMgr?.dodgeEvents || 0,
      pedImpactEvents: crowdMgr?.pedImpactEvents || 0,
      samples: (trafficMgr?.vehicles || []).filter((v) => v.grp?.visible).slice(0, 12).map((v) => ({
        kind: v.kind,
        x: +v.grp.position.x.toFixed(2),
        y: +v.grp.position.y.toFixed(3),
        z: +v.grp.position.z.toFixed(2),
        surfY: +surfaceSys.sampleSurface(v.grp.position.x, v.grp.position.z).y.toFixed(3),
        speed: +v.speed.toFixed(2),
        knocked: v.knockedTimer > 0,
      })),
    }),
    getNearestKnockable: () => {
      if (!worldRefs.knockableProps.length) return null;
      const kp = worldRefs.knockableProps.find((k) => !k.knocked && Math.abs(k.origX) < 160);
      return kp ? { id: kp.id, x: kp.origX, z: kp.origZ, kind: kp.kind } : null;
    },
    getSampleShrub: () => {
      const sg = worldRefs.vegetation?.shrubGrid;
      if (!sg) return null;
      for (const list of sg.buckets.values()) {
        if (list.length) return { x: list[0].x, y: list[0].y, z: list[0].z };
      }
      return null;
    },
    auditRoadCorridors: (sampleCount = 500) => {
      const segs = surfaceSys.roadField.allSegs;
      const step = Math.max(1, Math.floor(segs.length / sampleCount));
      let checked = 0;
      let badTerrainCount = 0;
      let minClearance = Infinity;
      for (let i = 0; i < segs.length && checked < sampleCount; i += step) {
        const s = segs[i];
        if (s.br) continue;
        const mx = 0.5 * (s.x0 + s.x1);
        const mz = 0.5 * (s.z0 + s.z1);
        const roadY = 0.5 * (s.y0 + s.y1);
        const terrY = terrainSampler(mx, mz);
        const clr = roadY - terrY;
        if (clr < minClearance) minClearance = clr;
        if (terrY >= roadY - 0.15) badTerrainCount++;
        checked++;
      }
      let polesOnAsphalt = 0;
      for (const [px, , pz] of (worldRefs.polePositions || [])) {
        if (surfaceSys.isPointInAsphaltOrJunction(px, pz, -1, 0.25)) polesOnAsphalt++;
      }
      for (const [mx, , mz] of (worldRefs.highwayRefs?.medianLightSamples || [])) {
        const surf = surfaceSys.sampleSurface(mx, mz);
        if (surf.kind !== "median") polesOnAsphalt++;
      }
      return {
        checkedRoads: checked,
        badTerrainCount,
        minClearanceM: Number(minClearance.toFixed(3)),
        polesOnAsphalt,
        roadRejectTrees: worldRefs.vegetation?.stats?.roadRejectCount || 0,
      };
    },
    auditFlyoverAndUrban: () => {
      const roadAudit = window.__ktmControls.auditRoadCorridors(500);
      let piersInLane = 0;
      for (const pc of (worldRefs.bridges?.pierColliders || [])) {
        if (surfaceSys.isPointInAsphaltOrJunction(pc.x, pc.z, -1, 0.15)) piersInLane++;
      }
      // Sample commercial storefronts near Koteshwor to ensure 0 terrain mounds bury shutters
      const padElevs = terrainSampler.urbanPadData?.buildingPadElevs || [];
      let buriedShutters = 0;
      let checkedStorefronts = 0;
      for (let i = 0; i < buildings.length && checkedStorefronts < 80; i++) {
        const [bx, , bz, bw, , bd, brot] = buildings[i];
        if (Math.hypot(bx - 1315, bz - 1323) > 360) continue;
        const padY = padElevs[i] ?? terrainSampler(bx, bz);
        const fz = bz + Math.cos(brot) * (bd * 0.5 + 1.2);
        const fx = bx + Math.sin(brot) * (bd * 0.5 + 1.2);
        const tFront = terrainSampler(fx, fz);
        if (tFront > padY + 0.18) buriedShutters++;
        checkedStorefronts++;
      }
      return {
        ...roadAudit,
        bridges: worldRefs.bridges?.clearanceAudit || [],
        piersInLane,
        checkedStorefronts,
        buriedShutters,
        elevatedDecksCount: worldRefs.bridges?.elevatedDecks?.length || 0,
        upperBarriersCount: worldRefs.bridges?.upperBarriers?.length || 0,
        archStats: worldRefs.archRefs?.stats || {},
        divStats: worldRefs.dividers?.stats || {},
        tinkuneStats: worldRefs.tinkune?.stats || {},
        graphStats: surfaceSys.roadField?.graphStats || {},
        renderedGroundTris: worldRefs.renderedGroundCollider?.triangleCount || 0,
        buriedCorrections: phys.buriedCorrections || 0,
      };
    },
    getDividerTestTargets: () => {
      const runs = worldRefs.dividers?.closedRuns || [];
      const ops = worldRefs.dividers?.openings || [];
      // Pick closed run near Koteshwor or Baneshwor and nearest mid-block U-Turn opening
      const pickRun = (rx, rz) => {
        let best = null, bd = 1e9;
        for (const r of runs) {
          if (r.length < 4) continue;
          const m = r[Math.floor(r.length * 0.5)];
          const d = Math.hypot(m.x - rx, m.z - rz);
          if (d < bd) {
            bd = d;
            const prev = r[Math.floor(r.length * 0.5) - 1];
            const next = r[Math.floor(r.length * 0.5) + 1];
            best = { x: m.x, y: m.y, z: m.z, dx: next.x - prev.x, dz: next.z - prev.z, len: r.length };
          }
        }
        return best;
      };
      return {
        koteshworRun: pickRun(1325, 1318),
        baneshworRun: pickRun(-45, 0),
        uturnOpening: ops[0] || null,
        openingsCount: ops.length,
      };
    },
    triggerWanted: (stars = 3, reason = "High-Speed Mayhem") => {
      policeSys?.setWantedLevel(stars, reason);
      policeSys?.update(0.05, phys, VEHICLE_SPECS[vehIdx], signalCtrl);
      return policeSys?.getStateSnapshot();
    },
    clearWanted: () => {
      policeSys?.clearWanted();
      bustedBannerTimer = 0;
      const ban = document.getElementById("busted-banner");
      if (ban) ban.style.display = "none";
      syncGameplayHud(0, performance.now() * 0.001);
      return policeSys?.getStateSnapshot();
    },
    setPoliceUnitsOutOfLos: () => {
      if (!policeSys) return;
      for (const u of policeSys.units) {
        u.x += 500;
        u.z += 500;
        u.inLos = false;
      }
      policeSys.inLineOfSight = false;
    },
    openPhone: (appId = "home") => { phoneUI?.open(appId); return { open: phoneUI?.isOpen, app: phoneUI?.activeApp }; },
    closePhone: () => { phoneUI?.close(); },
    startRideJob: () => jobsMgr?.startRideJob(phys.x, phys.z, true),
    startSajhaRoute: () => jobsMgr?.startSajhaBusRoute(phys.x, phys.z),
    summonVehicleById: (id) => {
      const idx = VEHICLE_SPECS.findIndex((s) => s.id === id);
      if (idx >= 0) summonVehicleToCurb(idx);
      return VEHICLE_SPECS[vehIdx];
    },
    plotGpsLandmark: (idx = 4) => {
      const lm = worldData.landmarks[idx];
      if (lm) {
        jobsMgr.mode = "GPS_ONLY";
        jobsMgr.plotGpsTo(lm.ue5_cm.x / 100, lm.ue5_cm.y / 100, lm.name, phys.x, phys.z);
      }
      return jobsMgr?.getStateSnapshot(phys.x, phys.z);
    },
    capturePhotoLength: () => {
      if (GRAPHICS_PRESETS[presetIdx].composer) visualComposer.renderWithOptions(GRAPHICS_PRESETS[presetIdx].ao);
      else renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png").length;
    },
    getJobsAudit: () => jobsMgr?.getStateSnapshot(phys.x, phys.z),
    getPoliceAudit: () => policeSys?.getStateSnapshot(),
    getBarricades: () => (worldRefs?.roadClosedBarricades?.barricades || []),
  };

  window.__runFullGameQA = createFullGameQAHarness({
    scene,
    camera,
    engine,
    renderer,
    phys,
    surfaceSys,
    colliderGrid,
    worldRefs,
    trafficMgr,
    crowdMgr,
    acPhys,
    controls: window.__ktmControls,
    VEHICLE_SPECS,
    buildings,
  });

  function syncGameplayHud(realDt, tSec) {
    if (cashPopupTimer > 0) {
      cashPopupTimer -= realDt;
      if (cashPopupTimer <= 0) {
        const pop = document.getElementById("cash-popup");
        if (pop) pop.style.display = "none";
      }
    }
    if (bustedBannerTimer > 0) {
      bustedBannerTimer -= realDt;
      if (bustedBannerTimer <= 0) {
        const ban = document.getElementById("busted-banner");
        if (ban) ban.style.display = "none";
      }
    }
    const wEl = document.getElementById("wanted-stars");
    if (wEl && policeSys) {
      if (policeSys.wantedLevel <= 0) {
        wEl.style.display = "none";
      } else {
        wEl.style.display = "block";
        const filled = "★".repeat(policeSys.wantedLevel);
        const empty = "☆".repeat(5 - policeSys.wantedLevel);
        wEl.textContent = `${filled}${empty}`;
        if (policeSys.inLineOfSight) {
          wEl.style.color = Math.floor(tSec * 6.5) % 2 === 0 ? "#ef4444" : "#3b82f6";
        } else {
          wEl.style.color = Math.floor(tSec * 2.4) % 2 === 0 ? "#f8fafc" : "#94a3b8";
        }
      }
    }
    const jmEl = document.getElementById("job-meter");
    if (jmEl && jobsMgr) {
      const j = jobsMgr.getStateSnapshot(phys.x, phys.z);
      if (j.mode === "IDLE") {
        jmEl.style.display = "none";
      } else {
        jmEl.style.display = "block";
        if (j.mode === "SAJHA_BUS") {
          jmEl.innerHTML = `<b>🚌 Sajha Route:</b> ${j.targetName}<br>${j.distM} m away • Hold 3s (+NPR 350)`;
        } else if (j.mode === "GPS_ONLY") {
          jmEl.innerHTML = `<b>📍 ${j.targetName}</b> • ${j.distM} m`;
        } else {
          jmEl.innerHTML = `<b>🚕 ${j.targetName}</b> (${j.distM} m)<br>Meter: <b>NPR ${j.fareNpr}</b> ${j.cleanBonusActive ? '<span style="color:#4ade80;">(+30% Clean)</span>' : ''}`;
        }
      }
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const realDt = Math.max(0.0, Math.min(0.05, (now - lastT) / 1000));
    lastT = now;

    const gp = controllerMgr.poll(realDt, {
      isInVehicle: !phys.onFoot,
      radioWheel,
      radioEngine,
      actions: {
        togglePhone: () => phoneUI?.toggle(),
        enterExit: handleEnterExit,
        horn: () => audio.playHorn(),
        toggleLights: () => applyWeather(sky, currentWeather === 7 ? 0 : 7),
        cycleCamera: () => document.getElementById("btn-cam").click(),
      },
    });
    camOrbitYaw = gp.orbitYaw;
    camOrbitPitch = gp.orbitPitch;
    const policeTimeScale = policeSys?.getStateSnapshot().timeScale ?? 1.0;
    const timeScale = radioWheel.stepTimeScale(realDt) * policeTimeScale;
    const dt = realDt * timeScale;

    const spec = VEHICLE_SPECS[vehIdx];
    const gPreset = GRAPHICS_PRESETS[presetIdx];
    const wPreset = WEATHER_PRESETS[currentWeather];
    skyBackdropRefs?.mountainBackdrop?.update?.(camera.position, sunDirVec, wPreset);
    const liveInput = inputMgr.sampleAndStep(dt, null, gp);
    const { throttle, steer, handbrake } = liveInput;

    if (acPhys && acPhys.active) {
      acPhys.step(dt, {
        accel: liveInput.accel,
        brakeOrReverse: liveInput.brakeOrReverse,
        steer: liveInput.steer,
        handbrake: liveInput.handbrake,
        pitchUp: acPitchUp,
        pitchDown: acPitchDown,
      }, wPreset.wet, wPreset.rain);
      acPhys.syncVisualRig(acRig);
    } else {
      phys.step(dt, liveInput, spec, wPreset.wet);
      worldRefs?.tiaController?.complex?.airportPhys?.stepInteractive?.(dt, phys, spec, policeSys, vfx, audio);
      jetBlastSys?.step?.(dt, phys, spec, vfx, audio, wPreset.wet);
      processCollisionAndDriftVfx(dt, liveInput);
    }

    // Dynamic speed FOV punch (disabled while Photo Mode slider controls FOV)
    if (!photoModeActive) {
      if (!phys.onFoot && camMode !== 2) {
        const spdKmH = Math.hypot(phys.vx, phys.vz) * 3.6;
        const targetFov = 60 + THREE.MathUtils.clamp((spdKmH - 35) / 115, 0, 1) * 6.0;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1.0 - Math.exp(-4.0 * dt));
          camera.updateProjectionMatrix();
        }
      } else if (camera.fov !== 60) {
        camera.fov = 60;
        camera.updateProjectionMatrix();
      }
    }

    // Sync Vehicle Mesh & 4 Independent Wheels (or 2W Lean + Wheelie + Articulated Rider)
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

    if (vehicleRig.twoWheelerRig) {
      animateTwoWheeler(vehicleRig.twoWheelerRig, pose, Math.hypot(phys.vx, phys.vz), pose.wheelieAngle || 0);
    } else {
      for (let i = 0; i < vehicleRig.wheels.length; i++) {
        const w = vehicleRig.wheels[i];
        w.pivot.position.y = w.baseY + (pose.wheelOffsets[i] || 0);
        w.pivot.rotation.y = w.isSteer ? pose.steerAngle : 0;
        w.spinGrp.rotation.x = pose.wheelSpin;
      }
    }

    if (phys.onFoot) {
      charRig.grp.position.set(pose.charX, pose.charY, pose.charZ);
      charRig.grp.rotation.y = pose.charHeading;
      if (charRig.animateWalk) {
        charRig.animateWalk(phys.charWalkPhase, Math.abs(throttle) > 0.05);
      }
    }

    physDebug?.update(phys, spec, aiTraffic, acPhys);

    const focusX = acPhys?.active ? acPhys.x : (phys.onFoot ? pose.charX : pose.x);
    const focusY = acPhys?.active ? acPhys.y : (phys.onFoot ? pose.charY : pose.y);
    const focusZ = acPhys?.active ? acPhys.z : (phys.onFoot ? pose.charZ : pose.z);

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
    if (worldRefs.dividers?.bollardBulbMat) {
      worldRefs.dividers.bollardBulbMat.emissiveIntensity = 0.85 + 0.95 * (0.5 + 0.5 * Math.sin(tSec * 4.8));
    }
    if (worldRefs.roadClosedBarricades?.beaconBulbMat) {
      // 1.2 Hz solar hazard strobe pulse for clear night/monsoon map-edge visibility
      const pulse = Math.sin(tSec * Math.PI * 2 * 1.2) > 0 ? 1.0 : 0.12;
      worldRefs.roadClosedBarricades.beaconBulbMat.emissiveIntensity = (wPreset.night || wPreset.rain ? 3.2 : 1.8) * pulse;
    }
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
    worldRefs.tiaController?.update?.(dt, phys.x, phys.z);
    for (const ac of worldRefs.aiAircraft) {
      ac.phase = (ac.phase + dt * 0.04) % 1;
      const ap = ac.p0.clone().lerp(ac.p1, ac.phase * 1.6 - 0.3);
      const altArc = ac.phase > 0.65 ? Math.pow((ac.phase - 0.65) * 3.0, 2) * 180 : ac.phase < 0.25 ? Math.pow((0.25 - ac.phase) * 4.0, 2) * 120 : 2.0;
      ac.mesh.position.set(ap.x, ap.y + altArc, ap.z);
      ac.mesh.lookAt(ac.p1.x, ac.p1.y + altArc + 20, ac.p1.z);
      if (!firstJetPos) firstJetPos = ac.mesh.position;
    }

    // Update Synchronized Traffic Signals, LHT Fleet, Signal-Only Nepali Crowd, Police & Jobs
    signalCtrl?.step(dt);
    signalVisuals?.syncVisuals();
    trafficMgr?.step(dt, phys, spec, wPreset.night, wPreset.lightsOn, crowdMgr, ambientAudio);
    crowdMgr?.step(dt, phys, trafficMgr, ambientAudio);
    policeSys?.update(dt, phys, spec, signalCtrl);
    jobsMgr?.update(dt, phys, spec);
    phoneUI?.update(realDt);
    ambientAudio?.update(phys, trafficMgr, crowdMgr);

    // Update Wanted Stars, NPR Cash Popups, Fare Meter & Busted Banner
    syncGameplayHud(realDt, tSec);

    const wwEl = document.getElementById("wrong-way-banner");
    if (wwEl) wwEl.style.display = trafficMgr?.playerWrongWay ? "block" : "none";

    const barEl = document.getElementById("barricade-hint");
    if (barEl && worldRefs.roadClosedBarricades) {
      const nearBar = worldRefs.roadClosedBarricades.getNearestAhead(focusX, focusZ, 15.0);
      if (nearBar && nearBar.kind === "map_boundary") {
        if (lastBarricadeToastId !== nearBar.id) {
          lastBarricadeToastId = nearBar.id;
          barricadeHintTimer = 3.0;
        }
      } else if (barricadeHintTimer <= 0) {
        lastBarricadeToastId = "";
      }
      if (barricadeHintTimer > 0) {
        barricadeHintTimer -= realDt;
        barEl.style.display = "block";
      } else {
        barEl.style.display = "none";
      }
    }
    const pelEl = document.getElementById("pelican-prompt");
    if (pelEl) {
      if (phys.onFoot && signalCtrl) {
        const nearP = signalCtrl.getNearestInteractivePelican(pose.charX, pose.charZ, 4.4);
        if (nearP) {
          pelEl.style.display = "block";
          pelEl.textContent = nearP.pel.state === "IDLE"
            ? "[E] Press Pelican Crossing Button • बाटो काट्न बटन थिच्नुहोस्"
            : `Pelican Active: ${nearP.pel.pedState === "WALK" ? "GREEN WALK (" + nearP.pel.countdown + "s)" : "WAIT • पर्खनुहोस्"}`;
        } else {
          pelEl.style.display = "none";
        }
      } else {
        pelEl.style.display = "none";
      }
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

    audio.update(camera, phys, throttle, wPreset.rain, wPreset.wet, camMode === 2, firstJetPos, spec, trafficMgr, crowdMgr, wPreset, realDt);
    radioEngine?.update(realDt, focusX, focusZ, 0);
    const rHud = document.getElementById("radio-hud-line");
    if (rHud && radioEngine) {
      const st = radioEngine.stations[radioEngine.currentStationIdx];
      const prompt = controllerMgr?.activeDevice === "gamepad" ? "◀ D-Pad" : "Hold Q";
      rHud.textContent = phys.onFoot
        ? `📻 Parked: ${st.isOff ? "OFF" : st.freq + " " + st.name}`
        : `📻 ${st.isOff ? "RADIO OFF" : st.freq + " " + st.name} (${prompt})`;
    }

    // HUD & Telemetry
    const spdEl = document.getElementById("speed-num");
    spdEl.textContent = acPhys?.active
      ? Math.round(acPhys.getSpeedKts())
      : (phys.onFoot ? "WALK" : Math.round(Math.abs(fwdSpeed) * 3.6));
    if (spdEl?.nextElementSibling) {
      spdEl.nextElementSibling.textContent = acPhys?.active ? "KTS" : "km/h";
    }
    const gearEl = document.getElementById("gear-rpm");
    if (acPhys?.active) {
      gearEl.textContent = `N1 ${Math.round(acPhys.throttleN1 * 100)}% • ${acPhys.parkingBrake ? "PARK BRK" : (acPhys.onGround ? "GND TAXI" : "AIRBORNE")} • I/K Pitch`;
    } else if (phys.onFoot) {
      gearEl.textContent = charRig?.isBalen ? "Balen Shah (On Foot • E to enter)" : "On Foot (E to enter)";
    } else {
      gearEl.textContent = `${phys.gear === -1 ? "R" : "G" + phys.gear} • ${Math.round(phys.rpm)} RPM`;
    }
    const utmE = (ORIGIN_E + focusX).toFixed(1);
    const utmN = (ORIGIN_N - focusZ).toFixed(1);
    const elev = (ORIGIN_Z + focusY).toFixed(1);
    document.getElementById("coords-readout").textContent = `UTM E: ${utmE} | N: ${utmN} | Elev: ${elev} m`;
    drawMinimap();

    camera.updateMatrixWorld();
    engine?.renderFrame(camera.position, sunDirVec);

    const stNow = getSceneStats();
    frameTimes.push(dt * 1000);
    fpsAcc += 1 / Math.max(0.001, dt);
    fpsCount++;
    if (fpsCount >= 20) {
      const avgFps = Math.round(fpsAcc / fpsCount);
      document.getElementById("fps-label").textContent = `FPS: ${avgFps} (${gPreset.id.toUpperCase()} • ${engine?.activeBackendLabel || "WebGPU"}) | Calls: ${stNow.calls} | Tris: ${(stNow.tris / 1000).toFixed(0)}k`;
      if (avgFps < 18 && presetIdx < 2 && totalFrames > 140) {
        lowFpsStreak++;
        if (lowFpsStreak >= 5) {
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
        backend: engine?.activeBackendLabel,
        fps: totalFrames === 1 ? 0 : Math.round(1000 / Math.max(1, frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length)),
        calls: stNow.calls,
        tris: stNow.tris,
        preset: gPreset.id,
        crowdEvents: crowdMgr?.auditStats || {},
      signalCounts: signalVisuals?.counts || {},
      playerWrongWay: Boolean(trafficMgr?.playerWrongWay),
      kmh: Number((Math.hypot(phys.vx, phys.vz) * 3.6).toFixed(1)),
      });
    }
  }
  requestAnimationFrame(animate);
}

init().catch(showFatalError);
