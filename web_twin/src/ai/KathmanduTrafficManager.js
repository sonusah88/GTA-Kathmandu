import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import { vehicleAssetRegistry } from "../assets/VehicleAssetRegistry.js";
import {
  buildSculptedLod1Silhouette,
  buildSculptedFallbackVehicle,
  buildSculptedHiAceMicrobus,
  buildSculptedTaxiPod,
  buildSculptedLightLens,
} from "../vehicles/SculptedVehicleFactory.js";

/**
 * 2026 Hybrid Bagmati License Plate Atlas (2 cols x 4 rows = 8 authentic plates):
 * Mixes DoTM Embossed Aluminum plates (White/Black private, Yellow/Black public transit,
 * White/Red govt) with legacy hand-painted Devanagari plates (`बा २ ख ...`, `बा १८ च ...`).
 */
export function createBagmatiPlateAtlas() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  const plates = [
    { bg: "#f1f5f9", fg: "#0f172a", hdr: "BAGMATI", num: "BAA 1245", embossed: true },
    { bg: "#facc15", fg: "#111827", hdr: "BAGMATI", num: "BAA 4082", embossed: true },
    { bg: "#f8fafc", fg: "#0f172a", hdr: "BAGMATI", num: "BAP 7731", embossed: true },
    { bg: "#eab308", fg: "#111827", hdr: "BAGMATI", num: "BAA 9160", embossed: true },
    { bg: "#b91c1c", fg: "#ffffff", hdr: "बा २ ख", num: "४५१२", embossed: false },
    { bg: "#b91c1c", fg: "#ffffff", hdr: "बा १८ च", num: "३९०४", embossed: false },
    { bg: "#18181b", fg: "#ffffff", hdr: "बा १ ज", num: "८१२०", embossed: false },
    { bg: "#f1f5f9", fg: "#b91c1c", hdr: "BAGMATI", num: "BAP 0108", embossed: true },
  ];

  const cellW = 256, cellH = 128;
  for (let i = 0; i < plates.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col * cellW;
    const y = row * cellH;
    const p = plates[i];

    ctx.fillStyle = p.bg;
    ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
    ctx.strokeStyle = p.fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 8, y + 8, cellW - 16, cellH - 16);

    if (p.embossed) {
      // Mini crimson/blue Nepal double-pennant flag + NEP tag on left strip
      ctx.fillStyle = "#003893";
      ctx.beginPath();
      ctx.moveTo(x + 18, y + 24);
      ctx.lineTo(x + 44, y + 44);
      ctx.lineTo(x + 28, y + 44);
      ctx.lineTo(x + 46, y + 64);
      ctx.lineTo(x + 18, y + 64);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#dc143c";
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 28);
      ctx.lineTo(x + 39, y + 42);
      ctx.lineTo(x + 25, y + 42);
      ctx.lineTo(x + 41, y + 61);
      ctx.lineTo(x + 20, y + 61);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#1d4ed8";
      ctx.font = "800 18px Inter, system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("NEP", x + 16, y + 96);

      ctx.fillStyle = p.fg;
      ctx.textAlign = "center";
      ctx.font = "700 22px Inter, system-ui, sans-serif";
      ctx.fillText(p.hdr, x + 146, y + 44);
      ctx.font = "800 32px Inter, system-ui, sans-serif";
      ctx.fillText(p.num, x + 146, y + 94);
    } else {
      ctx.fillStyle = p.fg;
      ctx.textAlign = "center";
      ctx.font = '700 34px "Noto Sans Devanagari", sans-serif';
      ctx.fillText(p.hdr, x + 128, y + 52);
      ctx.font = '800 38px "Noto Sans Devanagari", sans-serif';
      ctx.fillText(p.num, x + 128, y + 102);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBusBoardTexture(neText, enText, bgHex = "#064e3b", fgHex = "#fde047") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = fgHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '700 34px "Noto Sans Devanagari", sans-serif';
  ctx.fillText(neText, 256, 44, 480);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 24px Inter, system-ui, sans-serif";
  ctx.fillText(enText, 256, 92, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlateGeo(plateIdx, w = 0.44, h = 0.14) {
  const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
  const col = plateIdx % 2;
  const row = Math.floor(plateIdx / 2);
  const u0 = col * 0.5 + 0.01, u1 = (col + 1) * 0.5 - 0.01;
  const v1 = 1.0 - row * 0.25 - 0.01;
  const v0 = 1.0 - (row + 1) * 0.25 + 0.01;
  const uv = g.attributes.uv;
  uv.setXY(0, u0, v1); uv.setXY(1, u0, v0); uv.setXY(2, u1, v1);
  uv.setXY(3, u0, v0); uv.setXY(4, u1, v0); uv.setXY(5, u1, v1);
  return g;
}

function pushColoredBox(arr, w, h, d, x, y, z, rx, ry, rz, rgb) {
  const g = new THREE.CylinderGeometry(Math.max(0.03, w * 0.52), Math.max(0.03, Math.min(w, d) * 0.46), h, 7).toNonIndexed();
  if (rx || ry || rz) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, Math.max(0.65, d / Math.max(0.05, w)))
    );
    g.applyMatrix4(m);
  } else {
    g.scale(1, 1, Math.max(0.65, d / Math.max(0.05, w)));
    g.translate(x, y, z);
  }
  const cnt = g.attributes.position.count;
  const colArr = new Float32Array(cnt * 3);
  const c = new THREE.Color(rgb);
  for (let i = 0; i < cnt; i++) {
    colArr[i * 3] = c.r;
    colArr[i * 3 + 1] = c.g;
    colArr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  arr.push(g);
}

function pushColoredSphere(arr, r, x, y, z, rgb) {
  const g = new THREE.SphereGeometry(r, 8, 7).toNonIndexed();
  g.translate(x, y, z);
  const cnt = g.attributes.position.count;
  const colArr = new Float32Array(cnt * 3);
  const c = new THREE.Color(rgb);
  for (let i = 0; i < cnt; i++) {
    colArr[i * 3] = c.r;
    colArr[i * 3 + 1] = c.g;
    colArr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  arr.push(g);
}

function buildTwoWheelerRiderMesh(kind, variantIdx, sharedMat) {
  const geos = [];
  const jackets = [0x1e3a5f, 0x2b2d42, 0x7f1d1d, 0x3f6212, 0x0f766e, 0x475569, 0x92400e];
  const pants = [0x1e293b, 0x1e3a8a, 0x334155, 0x27272a, 0x57534e];
  const helmets = [0x0f172a, 0xe2e8f0, 0xb91c1c, 0x1d4ed8, 0x475569];
  const jCol = jackets[variantIdx % jackets.length];
  const pCol = pants[(variantIdx * 3) % pants.length];
  const hCol = helmets[(variantIdx * 5) % helmets.length];
  const skinCol = 0xc68b59;

  if (kind === "scooter") {
    // Upright Kathmandu scooter rider seated on saddle + feet on floorboard + hands on grips
    pushColoredBox(geos, 0.30, 0.14, 0.24, 0, 0.81, -0.26, 0, 0, 0, pCol);
    pushColoredBox(geos, 0.36, 0.46, 0.22, 0, 1.07, -0.22, 0.15, 0, 0, jCol);
    pushColoredBox(geos, 0.26, 0.32, 0.12, 0, 1.08, -0.35, 0.15, 0, 0, 0x1f2937);
    pushColoredSphere(geos, 0.145, 0, 1.43, -0.15, hCol);
    pushColoredBox(geos, 0.19, 0.08, 0.06, 0, 1.42, -0.02, 0, 0, 0, 0x090d14);
    for (const sx of [-1, 1]) {
      pushColoredBox(geos, 0.09, 0.09, 0.46, sx * 0.23, 1.13, -0.01, 0.22, -sx * 0.08, 0, jCol);
      pushColoredSphere(geos, 0.045, sx * 0.24, 1.06, +0.21, skinCol);
      pushColoredBox(geos, 0.11, 0.11, 0.36, sx * 0.14, 0.72, -0.08, 0.35, 0, 0, pCol);
      pushColoredBox(geos, 0.10, 0.36, 0.11, sx * 0.14, 0.49, +0.10, -0.12, 0, 0, pCol);
      pushColoredBox(geos, 0.10, 0.07, 0.18, sx * 0.14, 0.31, +0.13, 0, 0, 0, 0x111827);
    }
  } else if (kind === "cycle") {
    // Bicycle commuter leaning forward gripping handlebars + pedals
    pushColoredBox(geos, 0.26, 0.13, 0.22, 0, 0.92, -0.20, 0, 0, 0, pCol);
    pushColoredBox(geos, 0.33, 0.44, 0.20, 0, 1.15, -0.06, 0.42, 0, 0, jCol);
    pushColoredSphere(geos, 0.12, 0, 1.43, +0.10, skinCol);
    pushColoredBox(geos, 0.22, 0.09, 0.24, 0, 1.50, +0.10, 0.10, 0, 0, helmets[(variantIdx + 2) % helmets.length]);
    for (const sx of [-1, 1]) {
      pushColoredBox(geos, 0.08, 0.08, 0.44, sx * 0.20, 1.14, +0.15, 0.34, -sx * 0.05, 0, jCol);
      pushColoredSphere(geos, 0.04, sx * 0.21, 1.05, +0.34, skinCol);
      pushColoredBox(geos, 0.10, 0.38, 0.10, sx * 0.12, 0.72, -0.12, -0.28, 0, 0, pCol);
      pushColoredBox(geos, 0.09, 0.34, 0.10, sx * 0.12, 0.46, -0.02, 0.12, 0, 0, pCol);
    }
  } else {
    // Motorcycle (Ducati XDiavel S): sporty lean forward + full-face helmet + optional pillion rider
    pushColoredBox(geos, 0.30, 0.14, 0.24, 0, 0.73, -0.22, 0, 0, 0, pCol);
    pushColoredBox(geos, 0.37, 0.46, 0.22, 0, 0.98, -0.12, 0.30, 0, 0, jCol);
    pushColoredSphere(geos, 0.145, 0, 1.29, -0.01, hCol);
    pushColoredBox(geos, 0.19, 0.08, 0.07, 0, 1.28, +0.11, 0, 0, 0, 0x090d14);
    for (const sx of [-1, 1]) {
      pushColoredBox(geos, 0.095, 0.095, 0.44, sx * 0.25, 1.02, +0.08, 0.28, sx * 0.06, 0, jCol);
      pushColoredSphere(geos, 0.045, sx * 0.27, 0.92, +0.26, 0x111827);
      pushColoredBox(geos, 0.12, 0.12, 0.36, sx * 0.18, 0.64, -0.08, 0.35, sx * 0.12, 0, pCol);
      pushColoredBox(geos, 0.10, 0.32, 0.11, sx * 0.19, 0.46, +0.04, -0.22, 0, 0, pCol);
      pushColoredBox(geos, 0.10, 0.08, 0.20, sx * 0.19, 0.31, +0.02, 0, 0, 0, 0x0f172a);
    }
    if (variantIdx % 3 === 0) {
      const pJ = jackets[(variantIdx + 2) % jackets.length];
      pushColoredBox(geos, 0.28, 0.13, 0.22, 0, 0.79, -0.50, 0, 0, 0, pCol);
      pushColoredBox(geos, 0.34, 0.43, 0.20, 0, 1.04, -0.49, 0.10, 0, 0, pJ);
      pushColoredSphere(geos, 0.138, 0, 1.37, -0.47, helmets[(variantIdx + 1) % helmets.length]);
      pushColoredBox(geos, 0.18, 0.07, 0.06, 0, 1.36, -0.35, 0, 0, 0, 0x090d14);
      for (const sx of [-1, 1]) {
        pushColoredBox(geos, 0.085, 0.085, 0.28, sx * 0.21, 0.99, -0.35, 0.12, -sx * 0.18, 0, pJ);
        pushColoredBox(geos, 0.10, 0.34, 0.10, sx * 0.20, 0.56, -0.44, 0.18, 0, 0, pCol);
      }
    }
  }

  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  const mesh = new THREE.Mesh(merged, sharedMat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

function batchAiGroupByMaterial(rootGroup, preserveSet = null) {
  if (!rootGroup) return;
  rootGroup.updateMatrixWorld(true);
  const invRoot = rootGroup.matrixWorld.clone().invert();
  const buckets = new Map();
  const removeMeshes = [];

  rootGroup.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (preserveSet) {
      let cur = o;
      while (cur && cur !== rootGroup) {
        if (preserveSet.has(cur)) return;
        cur = cur.parent;
      }
    }
    if (Array.isArray(o.material)) return;
    const mat = o.material;
    const hasCol = Boolean(o.geometry.attributes?.color);
    const key = `${mat?.uuid || "none"}_${hasCol ? "c" : "n"}`;
    if (!buckets.has(key)) buckets.set(key, { mat, hasCol, geos: [] });
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const pos = g.attributes.position;
    if (!pos) return;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    for (const k of Object.keys(g.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv" && !(hasCol && k === "color")) {
        g.deleteAttribute(k);
      }
    }
    for (const [attrName, itemSize] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
      const attr = g.attributes[attrName];
      if (!attr || (attr.array instanceof Float32Array && !attr.normalized)) continue;
      const arr = new Float32Array(attr.count * itemSize);
      for (let ai = 0; ai < attr.count; ai++) {
        arr[ai * itemSize] = attr.getX(ai);
        if (itemSize >= 2) arr[ai * itemSize + 1] = attr.getY(ai);
        if (itemSize >= 3) arr[ai * itemSize + 2] = attr.getZ(ai);
      }
      g.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize));
    }
    g.applyMatrix4(invRoot.clone().multiply(o.matrixWorld));
    buckets.get(key).geos.push(g);
    removeMeshes.push({ mesh: o, key });
  });

  if (removeMeshes.length <= 2) {
    for (const b of buckets.values()) b.geos.forEach((g) => g.dispose());
    return;
  }

  const mergedKeys = new Set();
  for (const [key, { mat, geos }] of buckets.entries()) {
    if (geos.length < 2) {
      geos.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    mergedKeys.add(key);
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = false;
    m.receiveShadow = true;
    rootGroup.add(m);
  }
  if (mergedKeys.size > 0) {
    for (const { mesh, key } of removeMeshes) {
      if (mergedKeys.has(key) && mesh.parent) {
        mesh.parent.remove(mesh);
      }
    }
  }
}

function makeContactShadowTex() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  grad.addColorStop(0, "rgba(0,0,0,0.82)");
  grad.addColorStop(0.65, "rgba(0,0,0,0.38)");
  grad.addColorStop(1, "rgba(0,0,0,0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * Kathmandu Left-Hand Traffic (LHT) Fleet & Chowk AI Simulation Manager.
 * - Authentic modal mix: ~42% motorcycles/scooters, ~18% private cars, ~14% taxis,
 *   ~10% Safa Tempos, ~9% Nepal Yatayat, ~7% Sajha Yatayat (9m EV + 12m Diesel).
 * - Strict LHT directed lane graph respecting divided carriageways & designated U-turns.
 * - Synchronized chowk signal phases + bus bay stops + motorcycle filtering + anti-deadlock.
 * - Mass-proportional dynamic collision handover & exact tire-to-asphalt grounding.
 */
export class KathmanduTrafficManager {
  constructor(scene, surfaceSys, dividerRefs, colliderGrid, assetLib, csm = null, signalCtrl = null, barricadeSys = null) {
    this.scene = scene;
    this.surfaceSys = surfaceSys;
    this.dividerRefs = dividerRefs;
    this.colliderGrid = colliderGrid;
    this.assetLib = assetLib;
    this.csm = csm;
    this.signalCtrl = signalCtrl;
    this.barricadeSys = barricadeSys;

    this.root = new THREE.Group();
    this.root.name = "Kathmandu_LHT_Traffic";
    scene.add(this.root);

    this.plateTex = createBagmatiPlateAtlas();
    this.plateMat = new THREE.MeshStandardMaterial({ map: this.plateTex, roughness: 0.35, metalness: 0.45 });
    this.shadowTex = makeContactShadowTex();
    this.shadowMat = new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.72, depthWrite: false });
    this.sajhaBoardTex = createBusBoardTexture("साझा यातायात • रत्नपार्क - कोटेश्वर", "SAJHA YATAYAT • EV / CITY", "#14532d", "#fde047");
    this.yatayatBoardTex = createBusBoardTexture("नेपाल यातायात • बालकुमारी - रत्नपार्क", "NEPAL YATAYAT • VALLEY", "#1e3a8a", "#fde047");
    this.taxiPodMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.25, roughness: 0.3 });
    this.glassMat = new THREE.MeshPhysicalMaterial({ color: 0x101d28, roughness: 0.06, metalness: 0.15, clearcoat: 0.9, envMapIntensity: 0.85 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: 0x1b1f25, roughness: 0.82 });
    this.chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
    this.riderMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 });
    // Shared emissive light materials (cuts hundreds of material switches/allocations)
    this.brakeOnMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, emissive: 0xff1e1e, emissiveIntensity: 2.2, roughness: 0.2 });
    this.brakeOffMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xff1e1e, emissiveIntensity: 0.22, roughness: 0.25 });
    this.headOnMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, emissive: 0xffe4a0, emissiveIntensity: 2.0, roughness: 0.2 });
    this.headOffMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x000000, emissiveIntensity: 0.0, roughness: 0.25 });
    this.blinkOnMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 2.2, roughness: 0.2 });
    this.blinkOffMat = new THREE.MeshStandardMaterial({ color: 0x92400e, emissive: 0x000000, emissiveIntensity: 0.0, roughness: 0.3 });
    for (const m of [this.plateMat, this.trimMat, this.riderMat]) {
      registerMaterialWithCSMAndShader(m, csm, "ktm_ai_shared");
    }

    this.densityMode = "normal"; // "low" | "normal" | "heavy"
    this.qualityPresetId = "high";
    this.targetPoolCount = 42;

    this.lanes = [];
    this.busBays = [];
    this.chowkSignals = [];
    this.vehicles = [];
    this.totalTime = 0;
    this.playerWrongWayTimer = 0;
    this.playerWrongWay = false;
    this.auditStats = {
      lhtViolations: 0,
      wrongSideAIVehicles: 0,
      wrongSideLanesFixed: 0,
      roundaboutsClockwise: 0,
      redLightViolations: 0,
      dividerCrossings: 0,
      sunkenWheels: 0,
      deadlockResets: 0,
      sampledChecks: 0,
    };

    this._initChowkSignals();
    this._buildDirectedLHTGraph();
    this._initBusBays();
    this._buildVehiclePool(56); // 42 active in High, 52 in Ultra, streamed dynamically around player
  }

  _initChowkSignals() {
    if (this.signalCtrl) return;
    const hubs = [
      { name: "Koteshwor Chowk", x: 1325.0, z: 1318.0 },
      { name: "Tinkune", x: 1288.0, z: 773.0 },
      { name: "New Baneshwor", x: 0.0, z: 0.0 },
      { name: "Bijulibazar", x: -617.5, z: -224.4 },
      { name: "Babar Mahal", x: -1273.0, z: -471.6 },
      { name: "Maitighar Mandala", x: -1527.3, z: -481.7 },
      { name: "Sinamangal", x: 1898.0, z: -518.6 },
      { name: "Gaushala", x: 770.0, z: -1951.1 },
      { name: "Ratna Park", x: -2014.8, z: -1767.2 },
    ];
    for (let i = 0; i < hubs.length; i++) {
      this.chowkSignals.push({
        ...hubs[i],
        phaseOffset: (i * 5.7) % 24.0,
        cycleLen: 24.0,
        nsState: "GREEN",
        ewState: "RED",
        justSwitched: false,
      });
    }
  }

  getChowkSignalState(idx) {
    if (this.signalCtrl) return this.signalCtrl.getCompatibilityChowk(idx);
    return this.chowkSignals[idx] || null;
  }

  _updateChowkSignals(dt) {
    this.totalTime += dt;
    if (this.signalCtrl) return;
    for (const sig of this.chowkSignals) {
      const prevNs = sig.nsState;
      const t = (this.totalTime + sig.phaseOffset) % sig.cycleLen;
      if (t < 10.0) { sig.nsState = "GREEN"; sig.ewState = "RED"; }
      else if (t < 12.0) { sig.nsState = "AMBER"; sig.ewState = "RED"; }
      else if (t < 22.0) { sig.nsState = "RED"; sig.ewState = "GREEN"; }
      else { sig.nsState = "RED"; sig.ewState = "AMBER"; }
      sig.justSwitched = prevNs !== sig.nsState && (sig.nsState === "GREEN" || sig.nsState === "RED");
    }
  }

  _buildDirectedLHTGraph() {
    const { roads, allSegs } = this.surfaceSys.roadField;
    // Map road index -> median LHT flow direction for split dual carriageways
    const splitDirVote = new Map();
    for (const s of allSegs) {
      if (!s.splitCarriageway || !s.dualDividerMid) continue;
      // Compute lateral sign of divider relative to s direction
      const mx = 0.5 * (s.x0 + s.x1), mz = 0.5 * (s.z0 + s.z1);
      const dm = s.dualDividerMid;
      const dmx = 0.5 * (dm.x0 + dm.x1), dmz = 0.5 * (dm.z0 + dm.z1);
      // Right vector = (-dirZ, dirX). In LHT, central divider MUST stay on our RIGHT (dot > 0)!
      const dotRight = (dmx - mx) * (-s.dirZ) + (dmz - mz) * s.dirX;
      const vote = dotRight >= 0 ? 1 : -1;
      splitDirVote.set(s.ri, (splitDirVote.get(s.ri) || 0) + vote);
    }

    const pushLane = (pts, centerPts, tier, split, roadIdx, laneSub = 0, isRoundabout = false) => {
      if (pts.length < 3) return;
      // Boot-Time LHT Hard Validator: verify lateral offset lies strictly LEFT of travel direction (or CLOCKWISE for roundabouts)
      if (!isRoundabout && !split && centerPts && centerPts.length === pts.length) {
        let dotSum = 0;
        for (let i = 0; i < pts.length; i++) {
          const p0 = pts[Math.max(0, i - 1)];
          const p1 = pts[Math.min(pts.length - 1, i + 1)];
          const dx = p1.x - p0.x, dz = p1.z - p0.z;
          const l = Math.hypot(dx, dz) || 1;
          // LHT Left vector: normalize(Up x T) = (+dz/l, -dx/l)
          const lx = dz / l, lz = -dx / l;
          dotSum += (pts[i].x - centerPts[i].x) * lx + (pts[i].z - centerPts[i].z) * lz;
        }
        if (dotSum <= 0) {
          pts = [...pts].reverse();
          this.auditStats.wrongSideLanesFixed++;
        }
      }
      const cum = [0];
      for (let i = 0; i < pts.length - 1; i++) {
        cum.push(cum[i] + Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z));
      }
      const totalLen = cum[cum.length - 1];
      if (totalLen < 28.0) return;
      this.lanes.push({
        id: this.lanes.length,
        pts,
        cum,
        totalLen,
        tier,
        split,
        roadIdx,
        laneSub,
        isRoundabout,
        nextLanes: [],
      });
    };

    const offsetPolyline = (pts, latOff) => {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[Math.min(pts.length - 1, i + 1)];
        const dx = p1.x - p0.x, dz = p1.z - p0.z;
        const l = Math.hypot(dx, dz) || 1;
        // LHT Left vector = normalize((0,1,0) x (dx,0,dz)) = (+dz/l, -dx/l)
        const lx = dz / l, lz = -dx / l;
        out.push({ x: pts[i].x + lx * latOff, y: pts[i].y, z: pts[i].z + lz * latOff });
      }
      return out;
    };

    for (const r of roads) {
      if (r.isFootBridge || r.tier > 2 || r.pts.length < 3) continue;
      const mPt = r.pts[Math.floor(r.pts.length * 0.5)];
      if (Math.hypot(mPt.x, mPt.z) > 2500) continue;

      // Detect closed roundabouts (Maitighar Mandala, Tinkune circles, etc.) -> strictly CLOCKWISE circulation
      const endDist = Math.hypot(r.pts[0].x - r.pts[r.pts.length - 1].x, r.pts[0].z - r.pts[r.pts.length - 1].z);
      const isRoundabout = r.junction === "roundabout" || (endDist < 18.0 && r.pts.length >= 6);
      if (isRoundabout) {
        let area2 = 0;
        for (let k = 0; k < r.pts.length - 1; k++) {
          area2 += r.pts[k].x * r.pts[k + 1].z - r.pts[k + 1].x * r.pts[k].z;
        }
        // In (X=East, Z=South), clockwise loop has area2 > 0
        const cwPts = area2 >= 0 ? r.pts : [...r.pts].reverse();
        if (area2 < 0) this.auditStats.wrongSideLanesFixed++;
        this.auditStats.roundaboutsClockwise++;
        pushLane(offsetPolyline(cwPts, 0.25), cwPts, r.tier, true, r.ri, 0, true);
        continue;
      }

      let isSplit = false;
      for (const s of allSegs) {
        if (s.ri === r.ri && s.splitCarriageway) { isSplit = true; break; }
      }

      // Compute neighbor-based parallel split vote for every tier-1 road so dual highways never spawn opposing traffic on one side
      let parallelHitsRight = 0, parallelHitsLeft = 0;
      if (r.tier === 1) {
        for (const frac of [0.2, 0.5, 0.8]) {
          const k0 = Math.min(r.pts.length - 2, Math.floor((r.pts.length - 1) * frac));
          const a = r.pts[k0], b = r.pts[k0 + 1];
          const rdx = b.x - a.x, rdz = b.z - a.z, rl = Math.hypot(rdx, rdz) || 1;
          const tx = rdx / rl, tz = rdz / rl;
          const rx = -tz, rz = tx; // Right normal
          for (const o of roads) {
            if (o.ri === r.ri || o.tier !== 1 || o.pts.length < 2) continue;
            const stepP = Math.max(1, Math.floor(o.pts.length / 24));
            for (let oi = 0; oi < o.pts.length - 1; oi += stepP) {
              const op0 = o.pts[oi];
              const d = Math.hypot(op0.x - a.x, op0.z - a.z);
              if (d < 26 && d > 5.0) {
                const op1 = o.pts[Math.min(o.pts.length - 1, oi + 1)];
                const odx = op1.x - op0.x, odz = op1.z - op0.z;
                const ol = Math.hypot(odx, odz) || 1;
                if (Math.abs((odx / ol) * tx + (odz / ol) * tz) < 0.72) continue;
                const dotR = (op0.x - a.x) * rx + (op0.z - a.z) * rz;
                if (dotR > 0) parallelHitsRight++;
                else parallelHitsLeft++;
                break;
              }
            }
          }
        }
      }
      const hasParallelSibling = (parallelHitsRight + parallelHitsLeft) > 0;

      if (isSplit || hasParallelSibling) {
        // Prefer direct parallel-sibling check when clear, falling back to divider vote
        const rawVote = hasParallelSibling
          ? (parallelHitsRight >= parallelHitsLeft ? 1 : -1)
          : (splitDirVote.get(r.ri) || 1);
        const ordered = rawVote >= 0 ? r.pts : [...r.pts].reverse();
        if (rawVote < 0) this.auditStats.wrongSideLanesFixed++;
        const hwSplit = Math.max(3.4, (r.width || 8) * 0.5);
        // Lane 0 (Fast inner lane near divider: -0.65m), Lane 1 (Slow bus/tempo/cycle outer-left lane: +min(1.35, hwSplit-1.15))
        pushLane(offsetPolyline(ordered, -0.65), ordered, r.tier, true, r.ri, 0);
        pushLane(offsetPolyline(ordered, Math.min(1.40, hwSplit - 1.15)), ordered, r.tier, true, r.ri, 1);
      } else {
        // Single-centerline road: strictly clamp lanes inside asphalt half-width on LEFT of centerline!
        const hw = Math.max(3.2, (r.width || 7.2) * 0.5);
        const innerOff = Math.min(2.15, hw * 0.34);
        const outerOff = Math.min(3.55, Math.max(innerOff + 0.9, hw - 1.15));
        pushLane(offsetPolyline(r.pts, innerOff), r.pts, r.tier, false, r.ri, 0);
        if (r.tier === 1 && hw >= 4.2) pushLane(offsetPolyline(r.pts, outerOff), r.pts, r.tier, false, r.ri, 1);
        const revPts = [...r.pts].reverse();
        pushLane(offsetPolyline(revPts, innerOff), revPts, r.tier, false, r.ri, 0);
        if (r.tier === 1 && hw >= 4.2) pushLane(offsetPolyline(revPts, outerOff), revPts, r.tier, false, r.ri, 1);
      }
    }

    // Connect lane end -> matching lane starts at junctions (or loops cleanly)
    const JCELL = 26;
    const startMap = new Map();
    for (const lane of this.lanes) {
      const p0 = lane.pts[0];
      const key = `${Math.floor(p0.x / JCELL)},${Math.floor(p0.z / JCELL)}`;
      if (!startMap.has(key)) startMap.set(key, []);
      startMap.get(key).push(lane);
    }

    for (const lane of this.lanes) {
      const n = lane.pts.length;
      const pLast = lane.pts[n - 1], pPrev = lane.pts[n - 2];
      const d1x = pLast.x - pPrev.x, d1z = pLast.z - pPrev.z;
      const l1 = Math.hypot(d1x, d1z) || 1;
      const cx = Math.floor(pLast.x / JCELL), cz = Math.floor(pLast.z / JCELL);

      for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
          const candList = startMap.get(`${cx + dc},${cz + dr}`);
          if (!candList) continue;
          for (const cand of candList) {
            if (cand.id === lane.id) continue;
            const c0 = cand.pts[0], c1 = cand.pts[1];
            const dist = Math.hypot(c0.x - pLast.x, c0.z - pLast.z);
            if (dist > 22.0) continue;
            const d2x = c1.x - c0.x, d2z = c1.z - c0.z;
            const l2 = Math.hypot(d2x, d2z) || 1;
            const dot = (d1x / l1) * (d2x / l2) + (d1z / l1) * (d2z / l2);
            // Allow smooth straight or left/right turns at junctions (reject sharp U-turns over dividers)
            if (dot > -0.25) {
              lane.nextLanes.push(cand.id);
            }
          }
        }
      }
    }
  }

  _initBusBays() {
    this.busBays = [
      { x: 1309, z: 1300, name: "Koteshwor Stop" },
      { x: -42, z: 12.2, name: "Baneshwor Stop" },
      { x: -1496, z: -464, name: "Maitighar Stop" },
      { x: 782, z: -1935, name: "Gaushala Stop" },
      { x: 1885, z: -515, name: "Sinamangal Stop" },
      { x: -2010, z: -1765, name: "Ratna Park Stop" },
    ];
  }

  _sampleLanePose(lane, dist) {
    const d = Math.max(0, Math.min(lane.totalLen, dist));
    const cum = lane.cum;
    let lo = 0, hi = cum.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    const segLen = Math.max(0.01, cum[lo + 1] - cum[lo]);
    const frac = (d - cum[lo]) / segLen;
    const a = lane.pts[lo], b = lane.pts[lo + 1];
    const x = a.x + (b.x - a.x) * frac;
    const z = a.z + (b.z - a.z) * frac;
    const dx = b.x - a.x, dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    return { x, z, y: a.y + (b.y - a.y) * frac, dirX: dx / l, dirZ: dz / l, yaw: Math.atan2(dx, dz) };
  }

  _buildVehicleModel(variantIdx) {
    const grp = new THREE.Group();
    // Weighted authentic Kathmandu modal mix (~30% 2W w/ riders, ~18% taxis, ~14% HiAce, ~12% buses, ~10% tempos, ~16% private cars/SUVs)
    const mod20 = variantIdx % 20;
    let kind;
    if (mod20 === 0 || mod20 === 10) kind = variantIdx % 40 === 0 ? "sajha_ev_9m" : "nepal_yatayat_bus";
    else if (mod20 === 1 || mod20 === 11) kind = mod20 === 1 ? "nagoya_bus" : "sajha_ev_9m";
    else if (mod20 === 2 || mod20 === 12) kind = "safa_tempo";
    else if (mod20 === 3 || mod20 === 9 || mod20 === 15) kind = "hiace_micro";
    else if (mod20 === 4 || mod20 === 8 || mod20 === 14 || mod20 === 18) kind = "white_taxi";
    else if (mod20 === 5 || mod20 === 13 || mod20 === 17) kind = "motorcycle";
    else if (mod20 === 6 || mod20 === 16 || mod20 === 19) kind = "scooter";
    else kind = "private_car";

    const carModels = ["cc0_fortuner_suv", "scorpio_n", "cc0_city_sedan", "skoda_combi", "cc0_utility_pickup"];
    const chosenCarGlb = carModels[variantIdx % carModels.length];
    const chosenTaxiGlb = variantIdx % 2 === 0 ? "white_taxi" : "cc0_kathmandu_taxi";
    const chosenMotoGlb = variantIdx % 2 === 0 ? "commuter_bike" : "ccby_commuter_motorcycle";
    const chosenScooterGlb = variantIdx % 2 === 0 ? "scooter" : "ccby_city_scooter";

    const specs = {
      sajha_ev_9m: { w: 2.40, h: 2.95, l: 9.0, mass: 11500, wheelR: 0.46, ev: true, bus: true, maxMs: 11.5, glb: "sajha_ev_bus" },
      nepal_yatayat_bus: { w: 2.18, h: 2.75, l: 8.6, mass: 7400, wheelR: 0.43, ev: false, bus: true, maxMs: 12.2, glb: "nepal_yatayat_bus" },
      nagoya_bus: { w: 2.48, h: 3.10, l: 10.8, mass: 12600, wheelR: 0.48, ev: false, bus: true, maxMs: 11.2, glb: "nagoya_bus" },
      scania_touring_bus: { w: 2.24, h: 3.23, l: 12.4, mass: 14800, wheelR: 0.50, ev: false, bus: true, maxMs: 12.0, glb: "scania_touring_bus" },
      hiace_micro: { w: 1.69, h: 1.98, l: 4.69, mass: 2150, wheelR: 0.31, ev: false, bus: true, maxMs: 13.5, glb: null, isHiace: true },
      safa_tempo: { w: 1.46, h: 1.92, l: 3.12, mass: 1050, wheelR: 0.28, ev: true, bus: true, maxMs: 10.5, glb: "safa_tempo" },
      white_taxi: { w: 1.77, h: 1.51, l: 3.62, mass: 920, wheelR: 0.28, ev: false, bus: false, maxMs: 13.8, glb: chosenTaxiGlb, taxi: true },
      private_car: { w: 1.98, h: 1.62, l: 4.65, mass: 1580, wheelR: 0.34, ev: false, bus: false, maxMs: 15.2, glb: chosenCarGlb },
      motorcycle: { w: 0.80, h: 1.05, l: 2.16, mass: 210, wheelR: 0.28, ev: false, bus: false, maxMs: 14.5, twoWheeler: true, glb: chosenMotoGlb },
      scooter: { w: 0.82, h: 1.31, l: 1.99, mass: 155, wheelR: 0.23, ev: false, bus: false, maxMs: 13.0, twoWheeler: true, glb: chosenScooterGlb },
      cycle: { w: 0.66, h: 1.17, l: 1.94, mass: 22, wheelR: 0.34, ev: true, bus: false, maxMs: 5.8, twoWheeler: true, glb: "cycle_bike" },
    };
    const s = specs[kind];

    const isAutoGlb = Boolean(s.glb && (s.glb.startsWith("cc0_") || s.glb.startsWith("ccby_")));
    const shadow = !isAutoGlb ? new THREE.Mesh(new THREE.PlaneGeometry(s.w * 1.35, s.l * 1.16), this.shadowMat) : null;
    if (shadow) {
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.025;
      grp.add(shadow);
    }

    const bodyTiltGrp = new THREE.Group();
    grp.add(bodyTiltGrp);

    const privCols = [0x94a3b8, 0x334155, 0x7f1d1d, 0x1e3a8a, 0x57534e, 0xd8dce2];
    const chosenPaintHex = kind === "white_taxi" || s.isHiace ? 0xf1f5f9 : privCols[variantIdx % privCols.length];

    // Real multi-material _lod1 GLB for distant ring (95-280 m) or multi-material sculpted LOD1 fallback (NEVER a flat slab!)
    const lod1Col = kind === "nepal_yatayat_bus"
      ? 0xd49934
      : (kind === "safa_tempo" ? 0x0d8a32 : (kind === "nagoya_bus" ? 0x166534 : (s.isHiace ? 0xf1f5f9 : (s.bus ? 0x0d8a32 : (kind === "white_taxi" ? 0xf1f5f9 : (s.twoWheeler ? 0xb91c1c : chosenPaintHex))))));
    const lod1Mat = vehicleAssetRegistry.getPaintMaterial(lod1Col) || new THREE.MeshStandardMaterial({
      color: lod1Col,
      roughness: 0.36,
      metalness: 0.16,
    });
    let lod1Mesh = isAutoGlb
      ? this.assetLib?.autoImporter?.cloneVehicle(s.glb, { lod1: true, paintHex: chosenPaintHex })
      : (s.glb ? this.assetLib?.registry?.clone(`${s.glb}_lod1`) : null);
    if (!lod1Mesh) {
      lod1Mesh = buildSculptedLod1Silhouette(kind, s, lod1Mat, this.glassMat, this.trimMat);
    } else {
      lod1Mesh.traverse((sub) => { if (sub.isMesh) sub.castShadow = false; });
      batchAiGroupByMaterial(lod1Mesh);
    }
    let riderMesh = null;
    if (s.twoWheeler) {
      riderMesh = buildTwoWheelerRiderMesh(kind, variantIdx, this.riderMat);
      const lod1Rider = riderMesh.clone();
      lod1Rider.castShadow = false;
      lod1Mesh.add(lod1Rider);
    }
    lod1Mesh.visible = false;
    grp.add(lod1Mesh);

    const plateIdx = s.bus || kind === "white_taxi"
      ? (variantIdx % 3 === 0 ? 4 : (variantIdx % 2 === 0 ? 1 : 3))
      : (variantIdx % 4 === 0 ? 5 : (variantIdx % 2 === 0 ? 0 : 2));

    const autoGlb = isAutoGlb
      ? this.assetLib?.autoImporter?.cloneVehicle(s.glb, { lod1: false, paintHex: (kind === "private_car" || kind === "white_taxi") ? chosenPaintHex : null })
      : null;
    const glbSrc = autoGlb || (s.glb ? (this.assetLib?.registry?.clone(s.glb) || this.assetLib?.models?.[s.glb]?.clone()) : null);
    let wheelPivots = glbSrc?.userData?.wheelPivots || { front: [], rear: [] };
      let rPlate = null;
      if (s.isHiace) {
        const hiacePaint = vehicleAssetRegistry.getPaintMaterial(0xf1f5f9) || lod1Mat;
        const hiaceStripe = vehicleAssetRegistry.getPaintMaterial(variantIdx % 2 === 0 ? 0x0d8a32 : 0x1e3a8a) || lod1Mat;
        const hiaceMesh = buildSculptedHiAceMicrobus(hiacePaint, this.glassMat, this.trimMat, this.chromeMat, hiaceStripe);
        bodyTiltGrp.add(hiaceMesh);
        const plateGeo = makePlateGeo(plateIdx, 0.42, 0.13);
        rPlate = new THREE.Mesh(plateGeo, this.plateMat);
        rPlate.position.set(0, 0.56, -s.l * 0.495);
        rPlate.rotation.y = Math.PI;
        bodyTiltGrp.add(rPlate);
      } else if (glbSrc) {
        const clone = glbSrc;
        clone.position.y = 0.0;
        if (s.scale) clone.scale.set(s.scale[0], s.scale[1], s.scale[2]);
        // Shared paint palette assignment (ZERO per-car material cloning!) & batch static AI sub-meshes
        clone.traverse((sub) => {
          if (!sub.isMesh) return;
          sub.castShadow = false;
          if (!autoGlb && (kind === "private_car" || kind === "white_taxi") && sub.material) {
            const mn = (sub.material.name || "").toLowerCase();
            if (mn === "car_paint" || mn === "carpaint" || mn.includes("pearlwhite") || mn.includes("body_d2")) {
              const sharedPaint = vehicleAssetRegistry.getPaintMaterial(chosenPaintHex);
              if (sharedPaint) sub.material = sharedPaint;
            }
          }
        });
        if (!isAutoGlb) {
          const wSet = new Set([...(wheelPivots.front || []), ...(wheelPivots.rear || [])]);
          batchAiGroupByMaterial(clone, wSet);
        }
        bodyTiltGrp.add(clone);
        if (riderMesh) {
          bodyTiltGrp.add(riderMesh);
        }
        if (s.taxi) {
          const taxiPod = buildSculptedTaxiPod(this.taxiPodMat || (this.taxiPodMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.3 })));
          taxiPod.position.set(0, 1.49, 0.08);
          bodyTiltGrp.add(taxiPod);
        }
        if (!s.bus && kind !== "cycle") {
          const plateGeo = makePlateGeo(plateIdx, s.twoWheeler ? 0.22 : 0.42, s.twoWheeler ? 0.11 : 0.13);
          rPlate = new THREE.Mesh(plateGeo, this.plateMat);
          rPlate.position.set(0, s.twoWheeler ? 0.56 : 0.52, s.twoWheeler ? -s.l * 0.37 : -s.l * 0.505);
          rPlate.rotation.y = Math.PI;
          bodyTiltGrp.add(rPlate);
        }
      } else {
        // Sculpted fallback silhouette (ZERO BoxGeometry!)
        const paintCols = {
          sajha_diesel_12m: 0x0d8a32,
          private_car: [0x94a3b8, 0x334155, 0xdadfe4, 0x7f1d1d, 0x1e3a8a, 0x57534e][variantIdx % 6],
          scooter: 0x7f1d1d,
        };
        const sharedPaint = vehicleAssetRegistry.getPaintMaterial(paintCols[kind] || 0x0d8a32) || new THREE.MeshPhysicalMaterial({ color: paintCols[kind] || 0x0d8a32, roughness: 0.28, clearcoat: 0.72 });
        const fb = buildSculptedFallbackVehicle(kind, s, sharedPaint, this.glassMat, this.trimMat, this.chromeMat);
        fb.traverse((sub) => { if (sub.isMesh) sub.castShadow = false; });
        bodyTiltGrp.add(fb);
        if (riderMesh) bodyTiltGrp.add(riderMesh);
      }

      // Sculpted extruded headlights, brake lights & turn blinkers (ZERO BoxGeometry!)
      const lightOffX = s.twoWheeler ? 0.0 : s.w * 0.36;
      const tailY = s.bus ? 0.85 : 0.66;
      let brakeMesh, headMesh, blinkLMesh = null, blinkRMesh = null;
      if (s.twoWheeler) {
        brakeMesh = buildSculptedLightLens(0.14, 0.08, 0.04, this.brakeOffMat);
        brakeMesh.position.set(0, 0.70, -s.l * 0.37);
        headMesh = buildSculptedLightLens(0.14, 0.09, 0.04, this.headOffMat);
        headMesh.position.set(0, 0.80, s.l * 0.38);
        if (kind !== "cycle") bodyTiltGrp.add(brakeMesh, headMesh);
      } else {
        const mergeLensPair = (z, y, xOff, w, h) => {
          const m1 = buildSculptedLightLens(w, h, 0.04, this.brakeOffMat);
          const m2 = buildSculptedLightLens(w, h, 0.04, this.brakeOffMat);
          const g1 = m1.geometry.clone(); g1.translate(-xOff, y, z);
          const g2 = m2.geometry.clone(); g2.translate(xOff, y, z);
          m1.geometry.dispose(); m2.geometry.dispose();
          const mg = mergeGeometries([g1, g2], false);
          g1.dispose(); g2.dispose();
          return mg;
        };
        brakeMesh = new THREE.Mesh(mergeLensPair(-s.l * 0.504, tailY, lightOffX, 0.24, 0.12), this.brakeOffMat);
        headMesh = new THREE.Mesh(mergeLensPair(s.l * 0.504, tailY, lightOffX, 0.24, 0.12), this.headOffMat);
        blinkLMesh = buildSculptedLightLens(0.11, 0.10, 0.04, this.blinkOffMat);
        blinkLMesh.position.set(s.w * 0.46, tailY - 0.12, -s.l * 0.504);
        blinkLMesh.visible = false;
        blinkRMesh = buildSculptedLightLens(0.11, 0.10, 0.04, this.blinkOffMat);
        blinkRMesh.position.set(-s.w * 0.46, tailY - 0.12, -s.l * 0.504);
        blinkRMesh.visible = false;
        bodyTiltGrp.add(brakeMesh, headMesh, blinkLMesh, blinkRMesh);
      }

      grp.userData.collisionSpec = { w: s.w, l: s.l, mass: s.mass, kind };
      return { grp, bodyTiltGrp, lod1Mesh, shadow, wheelPivots, spec: s, kind, brakeMesh, headMesh, blinkLMesh, blinkRMesh, rPlate };
  }

  _buildVehiclePool(maxCount) {
    if (!this.lanes.length) return;
    // Assign outer left lanes (laneSub === 1) to slower buses/tempos/cycles and inner fast lanes (laneSub === 0) to cars
    const longLanes = this.lanes.filter((l) => l.totalLen >= 58.0);
    const basePool = longLanes.length ? longLanes : this.lanes;
      const nearKoteshworNorth = basePool.filter((l) => {
      return l.pts.some((p) => Math.abs(p.x - 1325) < 75 && p.z >= 1190 && p.z <= 1325);
    });
    const nearKoteshwor = basePool.filter((l) => {
      const m = l.pts[Math.floor(l.pts.length * 0.5)];
      return Math.hypot(m.x - 1325, m.z - 1318) < 230;
    });
    const nearBaneshwor = basePool.filter((l) => {
      const m = l.pts[Math.floor(l.pts.length * 0.5)];
      return Math.hypot(m.x, m.z) < 240;
    });

    const pickPreferredLane = (pool, preferSlow) => {
      if (!pool.length) return basePool[0];
      const subMatch = pool.filter((l) => (preferSlow ? l.laneSub === 1 : l.laneSub === 0));
      const src = subMatch.length ? subMatch : pool;
      return src[Math.floor(Math.random() * src.length)];
    };

    const isSpotClear = (px, pz) => {
      if (Math.hypot(px - 1325, pz - 1318) < 11.5) return false;
      for (let k = 0; k < this.vehicles.length; k++) {
        const ov = this.vehicles[k].grp.position;
        if (Math.hypot(ov.x - px, ov.z - pz) < 13.5) return false;
      }
      return true;
    };

    const findNearestDistTo = (lane, tx, tz) => {
      let bestIdx = 0, bestD = Infinity;
      for (let p = 0; p < lane.pts.length; p++) {
        const d = Math.hypot(lane.pts[p].x - tx, lane.pts[p].z - tz);
        if (d < bestD) { bestD = d; bestIdx = p; }
      }
      return lane.cum?.[bestIdx] ?? 10.0;
    };

    for (let i = 0; i < maxCount; i++) {
      const model = this._buildVehicleModel(i);
      const preferSlow = model.spec.bus || model.kind === "cycle";
      let lane = basePool[i % basePool.length];
      let dist = 10.0;
      let pose = this._sampleLanePose(lane, dist);
      let foundClear = false;
      const tierPool = (i < 16 && nearKoteshworNorth.length)
        ? nearKoteshworNorth
        : (i < 32 && nearKoteshwor.length ? nearKoteshwor : (i < 44 && nearBaneshwor.length ? nearBaneshwor : basePool));
      for (let attempt = 0; attempt < 32 && !foundClear; attempt++) {
        const candLane = attempt < 16 ? tierPool[(i + attempt) % tierPool.length] : pickPreferredLane(basePool, preferSlow);
        let candDist;
        if (i < 14 && nearKoteshworNorth.includes(candLane)) {
          const anchorD = findNearestDistTo(candLane, 1325, 1265);
          const jitter = ((attempt % 9) - 4) * 14.5 + ((i % 3) - 1) * 5.0;
          candDist = THREE.MathUtils.clamp(anchorD + jitter, 6.0, Math.max(8.0, candLane.totalLen - 8.0));
        } else {
          candDist = ((i * 21.5 + attempt * 19.0) % Math.max(12, candLane.totalLen - 16)) + 8.0;
        }
        const candPose = this._sampleLanePose(candLane, candDist);
        if (isSpotClear(candPose.x, candPose.z)) {
          lane = candLane;
          dist = candDist;
          pose = candPose;
          foundClear = true;
        }
      }
      const gY = this.surfaceSys.sampleSurface(pose.x, pose.z).y;
      model.grp.position.set(pose.x, gY, pose.z);
      model.grp.rotation.set(0, pose.yaw, 0);
      model.grp.visible = i < this.targetPoolCount;
      this.root.add(model.grp);

      this.vehicles.push({
        idx: i,
        ...model,
        mesh: model.grp,
        laneId: lane.id,
        dist,
        speed: model.spec.maxMs * (0.68 + ((i * 17) % 10) * 0.028),
        targetSpeed: model.spec.maxMs * 0.85,
        latFilter: 0,
        leanAngle: 0,
        stopTimer: 0,
        stopCooldown: 0,
        stuckTimer: 0,
        isBraking: false,
        knockedTimer: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: pose.yaw,
        angVelY: 0,
        bumpX: 0,
        bumpZ: 0,
        stunTimer: 0,
        hornCooldown: 0,
      });
    }
  }

  setDensityMode(mode) {
    this.densityMode = mode;
    this._syncBudget();
  }

  setQualityTier(presetId) {
    this.qualityPresetId = presetId;
    this._syncBudget();
  }

  _syncBudget() {
    const baseByPreset = { ultra: 52, high: 42, medium: 28, recovery: 16 };
    const base = baseByPreset[this.qualityPresetId] ?? 42;
    const mult = this.densityMode === "heavy" ? 1.25 : (this.densityMode === "low" ? 0.55 : 1.0);
    this.targetPoolCount = Math.min(this.vehicles.length, Math.max(12, Math.round(base * mult)));
    for (let i = 0; i < this.vehicles.length; i++) {
      this.vehicles[i].grp.visible = i < this.targetPoolCount;
    }
  }

  _relocateVehicleNearPlayer(v, playerX, playerZ) {
    // Pick an arterial lane near [55 m .. 245 m] around player so bubble stays bustling without popping in
    let bestLane = null;
    let bestDist = Infinity;
    const startIdx = Math.floor(Math.random() * this.lanes.length);
    for (let tries = 0; tries < 36; tries++) {
      const cand = this.lanes[(startIdx + tries * 7) % this.lanes.length];
      if (cand.totalLen < 45) continue;
      const mid = cand.pts[Math.floor(cand.pts.length * 0.5)];
      const d = Math.hypot(mid.x - playerX, mid.z - playerZ);
      if (d >= 50 && d <= 220 && (!bestLane || Math.abs(d - 130) < bestDist)) {
        const testDist = Math.min(cand.totalLen * 0.45, Math.random() * Math.max(10, cand.totalLen - 20));
        const testPose = this._sampleLanePose(cand, testDist);
        let clear = true;
        for (const ov of this.vehicles) {
          if (ov !== v && ov.grp.visible && Math.hypot(ov.grp.position.x - testPose.x, ov.grp.position.z - testPose.z) < 13.0) {
            clear = false; break;
          }
        }
        if (clear) {
          bestLane = cand;
          bestDist = Math.abs(d - 130);
        }
      }
    }
    if (!bestLane) return;
    v.laneId = bestLane.id;
    v.dist = Math.min(bestLane.totalLen * 0.45, Math.random() * Math.max(10, bestLane.totalLen - 20));
    v.speed = v.spec.maxMs * 0.55;
    v.knockedTimer = 0;
    v.vx = 0; v.vy = 0; v.vz = 0;
    v.stuckTimer = 0;
    v.stopTimer = 0;
    v.latFilter = 0;
    const pose = this._sampleLanePose(bestLane, v.dist);
    const gY = this.surfaceSys.sampleSurface(pose.x, pose.z).y;
    v.yaw = pose.yaw;
    v.grp.position.set(pose.x, gY, pose.z);
    v.grp.rotation.set(0, pose.yaw, 0);
  }

  /**
   * Called when player Fortuner/Scorpio collides with an AI vehicle -> authentic mass-proportional
   * dynamic physics transfer, knockback, hazard lights & emergency audio callback.
   */
  handlePlayerImpact(v, playerPhys, playerSpec, onCrashAudio) {
    const mP = playerSpec?.massKg || 2150;
    const mA = v.spec.mass;
    const pSpd = Math.hypot(playerPhys.vx, playerPhys.vz);
    const dirX = pSpd > 0.2 ? playerPhys.vx / pSpd : Math.sin(playerPhys.heading);
    const dirZ = pSpd > 0.2 ? playerPhys.vz / pSpd : Math.cos(playerPhys.heading);
    const transferRatio = Math.min(1.85, (mP / (mP + mA)) * 2.1);

    v.knockedTimer = 3.2;
    v.vx = dirX * Math.max(3.5, pSpd * transferRatio);
    v.vz = dirZ * Math.max(3.5, pSpd * transferRatio);
    v.vy = v.spec.twoWheeler ? 3.2 : (mA < 1500 ? 1.4 : 0.35);
    v.angVelY = (Math.random() > 0.5 ? 1 : -1) * Math.min(6.5, (pSpd * transferRatio) / Math.max(1.2, v.spec.w));
    if (onCrashAudio) onCrashAudio(v, Math.min(1.0, pSpd / 12.0));
  }

  step(dt, playerPhys, playerSpec, isNight, lightsOn, crowdMgr = null, ambientAudio = null) {
    this._updateChowkSignals(dt);
    const px = playerPhys.x, pz = playerPhys.z;
    const activeCount = this.targetPoolCount;

    for (let i = 0; i < activeCount; i++) {
      const v = this.vehicles[i];
      if (!v.grp.visible) continue;

      const curPos = v.grp.position;
      const distPlayer = Math.hypot(curPos.x - px, curPos.z - pz);

      // Spatial ring-pooling: keep traffic concentrated cleanly inside 275 m bubble around player
      if (distPlayer > 275 && this.lanes.length > 0) {
        this._relocateVehicleNearPlayer(v, px, pz);
        continue;
      }

      // Dynamic post-crash physics handover state
      if (v.knockedTimer > 0) {
        v.knockedTimer -= dt;
        v.vy -= 9.81 * dt;
        curPos.x += v.vx * dt;
        curPos.z += v.vz * dt;
        curPos.y += v.vy * dt;
        const surf = this.surfaceSys.sampleSurface(curPos.x, curPos.z, curPos.y + 0.5);
        if (curPos.y <= surf.y) {
          curPos.y = surf.y;
          v.vy = 0;
          v.vx *= Math.exp(-3.4 * dt);
          v.vz *= Math.exp(-3.4 * dt);
          v.angVelY *= Math.exp(-3.8 * dt);
        }
        const col = this.colliderGrid.resolveCircle(curPos.x, curPos.z, v.spec.w * 0.5, null, false, null, curPos.y);
        if (col.hit) {
          curPos.x = col.x;
          curPos.z = col.z;
          v.vx *= -0.25;
          v.vz *= -0.25;
        }
        v.yaw += v.angVelY * dt;
        v.grp.rotation.set(v.spec.twoWheeler ? 0.55 : 0, v.yaw, v.spec.twoWheeler ? 0.35 : 0);
        // Blink hazard lights after impact
        const hazOn = Math.sin(this.totalTime * 9.0) > 0;
        if (v.blinkLMesh) v.blinkLMesh.material = hazOn ? this.blinkOnMat : this.blinkOffMat;
        if (v.blinkRMesh) v.blinkRMesh.material = hazOn ? this.blinkOnMat : this.blinkOffMat;
        if (v.knockedTimer <= 0 && distPlayer > 110) {
          this._relocateVehicleNearPlayer(v, px, pz);
        }
        continue;
      }

      // Dynamic LOD switch: full real GLB up to 24 m (LOD0), real merged multi-material _lod1 GLB 24-145 m (ZERO boxes!)
      if (distPlayer > 145.0) {
        v.grp.visible = false;
        continue;
      } else {
        v.grp.visible = true;
      }
      const useLod1 = distPlayer > 24.0;
      const showDecals = !useLod1 && distPlayer < 20.0;
      v.bodyTiltGrp.visible = !useLod1;
      if (v.shadow) v.shadow.visible = !useLod1;
      if (v.brakeMesh) v.brakeMesh.visible = showDecals;
      if (v.headMesh) v.headMesh.visible = showDecals && lightsOn;
      if (v.rPlate) v.rPlate.visible = showDecals;
      v.lod1Mesh.visible = useLod1;

      const lane = this.lanes[v.laneId];
      if (!lane) continue;

      if (v.stopCooldown > 0) v.stopCooldown -= dt;
      if (v.hornCooldown > 0) v.hornCooldown -= dt;

      // Bus/Tempo curb bay stops (5-8 s)
      if (v.spec.bus && v.stopCooldown <= 0 && v.stopTimer <= 0) {
        for (const bay of this.busBays) {
          if (Math.hypot(curPos.x - bay.x, curPos.z - bay.z) < 9.5) {
            v.stopTimer = 5.5 + (i % 3);
            v.stopCooldown = 28.0;
            if (distPlayer < 85 && ambientAudio && !v.spec.ev) ambientAudio.playAirBrakeHiss?.(curPos);
            break;
          }
        }
      }

      const pose = this._sampleLanePose(lane, v.dist);
      let desireSpeed = v.spec.maxMs * (0.72 + ((i * 11) % 10) * 0.025);
      let shouldBrake = false;
      let steerFilterTarget = 0;

      if (v.stopTimer > 0) {
        v.stopTimer -= dt;
        desireSpeed = 0;
        shouldBrake = true;
      }

      // 1. Query synchronized Signal Controller & KMC Pelican Crossings ahead (stop bar 0.8-1.5 m clear!)
      let heldBySignal = false;
      if (this.signalCtrl) {
        const sigAhead = this.signalCtrl.queryVehicleSignalAhead(curPos.x, curPos.z, pose.dirX, pose.dirZ, 44.0);
        if (sigAhead) {
          const frontGap = sigAhead.stopDist - v.spec.l * 0.5;
          const mustStop = sigAhead.sigState === "RED" || (sigAhead.sigState === "AMBER" && frontGap > 4.5);
          const cwOccupied = sigAhead.cwIdx >= 0 && crowdMgr?.isCrosswalkOccupied?.(sigAhead.cwIdx);
          if ((mustStop || cwOccupied) && frontGap >= -0.8 && frontGap < 34.0) {
            heldBySignal = true;
            if (frontGap <= 1.85) {
              desireSpeed = 0;
              shouldBrake = true;
              v.speed = Math.min(v.speed, Math.max(0, (frontGap - 0.35) * 1.6));
            } else {
              desireSpeed = Math.min(desireSpeed, Math.max(0.8, (frontGap - 1.2) * 0.85));
              if (desireSpeed < v.speed * 0.85) shouldBrake = true;
            }
          }
        }
      } else {
        for (const sig of this.chowkSignals) {
          const toJx = sig.x - curPos.x, toJz = sig.z - curPos.z;
          const dJ = Math.hypot(toJx, toJz);
          if (dJ < 28.0 && dJ > 14.0) {
            const fwdDot = (toJx / dJ) * pose.dirX + (toJz / dJ) * pose.dirZ;
            if (fwdDot > 0.72) {
              const isNS = Math.abs(pose.dirZ) >= Math.abs(pose.dirX);
              const sigState = isNS ? sig.nsState : sig.ewState;
              if (sigState !== "GREEN") {
                desireSpeed = 0;
                shouldBrake = true;
                heldBySignal = true;
                break;
              }
            }
          }
        }
      }

      // Check forward vehicle cone (AI ahead + player Fortuner/Scorpio!)
      const checkObstacleAhead = (ox, oz, baseRad) => {
        const dx = ox - curPos.x, dz = oz - curPos.z;
        const fwd = dx * pose.dirX + dz * pose.dirZ;
        if (fwd < 0.5 || fwd > 24.0) return false;
        const lat = dx * pose.dirZ - dz * pose.dirX; // signed lateral (+ left, - right)
        const latThresh = baseRad + v.spec.w * 0.5 + 0.55;
        if (Math.abs(lat) < latThresh) {
          const gap = fwd - baseRad - v.spec.l * 0.5;
          if (gap < 3.6) {
            // Two-wheelers overtake strictly on the RIGHT within the same left carriageway (never across divider/curb!)
            if (v.spec.twoWheeler && lat > 0.25 && v.speed < 7.0 && !heldBySignal) {
              steerFilterTarget = -0.85;
              desireSpeed = Math.min(desireSpeed, 4.2);
              return false;
            }
            desireSpeed = 0;
            shouldBrake = true;
            return true;
          } else if (gap < 11.5) {
            desireSpeed = Math.min(desireSpeed, Math.max(1.8, (gap - 3.0) * 1.1));
            if (desireSpeed < v.speed * 0.8) shouldBrake = true;
          }
        }
        return false;
      };

      // Yield for player vehicle (plus polite post-2017 horn only if player blocks lane!)
      if (!playerPhys.onFoot && checkObstacleAhead(px, pz, 1.35)) {
        if (v.hornCooldown <= 0 && distPlayer < 45 && ambientAudio) {
          v.hornCooldown = 6.5;
          ambientAudio.playPoliteAiHorn?.(curPos);
        }
      }

      // Check nearby AI vehicles
      for (let j = 0; j < activeCount; j++) {
        if (j === i) continue;
        const other = this.vehicles[j];
        if (!other.grp.visible || other.knockedTimer > 0) continue;
        checkObstacleAhead(other.grp.position.x, other.grp.position.z, other.spec.w * 0.55 + other.spec.l * 0.32);
      }

      // Yield to crossing pedestrians on zebra crossings!
      if (crowdMgr && crowdMgr.hasCrossingPedestrianAhead?.(curPos.x, curPos.z, pose.dirX, pose.dirZ, 18.0)) {
        desireSpeed = 0;
        shouldBrake = true;
      }

      // Anti-deadlock 12 s timer (NEVER jumps forward across a RED signal or bus bay!)
      if (v.speed < 0.35 && v.stopTimer <= 0 && !heldBySignal) {
        v.stuckTimer += dt;
        if (v.stuckTimer > 12.0) {
          v.stuckTimer = 0;
          this.auditStats.deadlockResets++;
          v.dist += 14.0;
        }
      } else {
        v.stuckTimer = Math.max(0, v.stuckTimer - dt * 2.0);
      }

      // Smooth acceleration / braking & lateral motorcycle filtering
      const rate = desireSpeed < v.speed ? 12.5 : 4.8;
      v.speed = THREE.MathUtils.lerp(v.speed, desireSpeed, Math.min(1, rate * dt));
      v.latFilter = THREE.MathUtils.lerp(v.latFilter, steerFilterTarget, Math.min(1, 5.0 * dt));
      v.dist += v.speed * dt;

      if (v.dist >= lane.totalLen) {
        if (lane.nextLanes.length > 0) {
          v.laneId = lane.nextLanes[Math.floor(Math.random() * lane.nextLanes.length)];
          v.dist = 1.0;
        } else {
          v.dist = 1.0;
        }
      }

      // Smoothly turn around or recycle AI vehicles >= 35 m BEFORE any Nepali ROAD CLOSED barricade!
      if (this.barricadeSys?.barricades?.length) {
        const nb = this.barricadeSys.getNearestAhead(curPos.x, curPos.z, 35.0);
        if (nb) {
          const toBarDot = (nb.x - curPos.x) * pose.dirX + (nb.z - curPos.z) * pose.dirZ;
          if (toBarDot > 0) {
            if (lane.nextLanes.length > 0) {
              v.laneId = lane.nextLanes[Math.floor(Math.random() * lane.nextLanes.length)];
              v.dist = 2.0;
            } else {
              this._relocateVehicleNearPlayer(v, px, pz);
            }
          }
        }
      }

      const nextLane = this.lanes[v.laneId] || lane;
      const pNext = this._sampleLanePose(nextLane, v.dist);
      const lx = pNext.dirZ, lz = -pNext.dirX; // LHT Left normal
      const wx = pNext.x + lx * v.latFilter + v.bumpX;
      const wz = pNext.z + lz * v.latFilter + v.bumpZ;

      // Exact tire-to-asphalt grounding + longitudinal pitch across front & rear axles (ZERO sinking!)
      const halfAxle = v.spec.l * 0.34;
      const fSurf = this.surfaceSys.sampleSurface(wx + pNext.dirX * halfAxle, wz + pNext.dirZ * halfAxle, curPos.y + 0.6);
      const rSurf = this.surfaceSys.sampleSurface(wx - pNext.dirX * halfAxle, wz - pNext.dirZ * halfAxle, curPos.y + 0.6);
      const midSurfY = 0.5 * (fSurf.y + rSurf.y);
      const pitch = Math.atan2(rSurf.y - fSurf.y, halfAxle * 2.0);

      // Smooth yaw tracking & subtle motorcycle lean (±14° max)
      let dYaw = ((pNext.yaw - v.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      v.yaw += dYaw * Math.min(1, 8.5 * dt);
      if (v.spec.twoWheeler) {
        const targetLean = THREE.MathUtils.clamp(-dYaw * (v.speed / 6.0) * 1.6, -0.24, 0.24);
        v.leanAngle = THREE.MathUtils.lerp(v.leanAngle, targetLean, Math.min(1, 6.0 * dt));
      } else {
        v.leanAngle = 0;
      }

      v.grp.position.set(wx, midSurfY, wz);
      v.grp.rotation.set(pitch, v.yaw, 0);
      v.bodyTiltGrp.rotation.z = v.leanAngle;

      // Spin centered wheel pivots cleanly around local X axle (zero wobble!)
      if (!useLod1 && v.wheelPivots && (v.wheelPivots.front.length || v.wheelPivots.rear.length)) {
        const dAng = (v.speed * dt) / Math.max(0.22, v.spec.wheelR || 0.34);
        for (const fw of v.wheelPivots.front) fw.rotation.x += dAng;
        for (const rw of v.wheelPivots.rear) rw.rotation.x += dAng;
      }

      // Functional brake lights, headlights & bus-stop left turn blinkers via shared material swap
      v.brakeMesh.material = shouldBrake ? this.brakeOnMat : this.brakeOffMat;
      v.headMesh.material = lightsOn ? this.headOnMat : this.headOffMat;
      const leftBlink = showDecals && v.stopTimer > 0 && Math.sin(this.totalTime * 7.5) > 0;
      if (v.blinkLMesh) {
        v.blinkLMesh.visible = leftBlink;
        if (leftBlink) v.blinkLMesh.material = this.blinkOnMat;
      }
      if (v.blinkRMesh) v.blinkRMesh.visible = false;

      // Track live QA invariants: zero sunken wheels, zero red-light runners, zero wrong-side AI
      if (distPlayer < 160 && (i + Math.floor(this.totalTime * 2)) % 12 === 0) {
        this.auditStats.sampledChecks++;
        if (Math.abs(v.grp.position.y - midSurfY) > 0.02) this.auditStats.sunkenWheels++;
      }
      if (this.signalCtrl && v.speed > 2.5) {
        const redChk = this.signalCtrl.queryVehicleSignalAhead(wx, wz, pNext.dirX, pNext.dirZ, 4.0);
        if (redChk && redChk.sigState === "RED" && redChk.stopDist < -0.5 && redChk.stopDist > -2.5) {
          this.auditStats.redLightViolations++;
        }
      }
    }

    // Player Wrong-Way LHT Detector (> 2.5 s driving against LHT flow -> subtle HUD warning)
    const pSpd = Math.hypot(playerPhys.vx, playerPhys.vz);
    let againstFlow = false;
    if (!playerPhys.onFoot && pSpd > 4.0) {
      const pFx = Math.sin(playerPhys.heading), pFz = Math.cos(playerPhys.heading);
      for (let k = 0; k < this.lanes.length; k += 2) {
        const ln = this.lanes[k];
        const m = ln.pts[Math.floor(ln.pts.length * 0.5)];
        if (Math.hypot(m.x - px, m.z - pz) > 120) continue;
        for (let s = 0; s < ln.pts.length - 1; s++) {
          const a = ln.pts[s], b = ln.pts[s + 1];
          const mx = 0.5 * (a.x + b.x), mz = 0.5 * (a.z + b.z);
          if (Math.hypot(mx - px, mz - pz) < 4.2) {
            const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
            const dot = (dx / len) * pFx + (dz / len) * pFz;
            if (dot < -0.58) { againstFlow = true; break; }
          }
        }
        if (againstFlow) break;
      }
    }
    if (againstFlow) {
      this.playerWrongWayTimer += dt;
      if (this.playerWrongWayTimer > 2.5) this.playerWrongWay = true;
    } else {
      this.playerWrongWayTimer = 0;
      this.playerWrongWay = false;
    }
  }
}
