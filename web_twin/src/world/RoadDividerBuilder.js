import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registerMaterialWithCSMAndShader } from "../../modules/pbr_shaders.js";
import { createMedianSoilTexture, createSpeciesFoliageTexture } from "../../modules/foliage_and_highway_textures.js";
import { createGTAVFoliageMaterial } from "../../modules/foliage_shaders.js";
import {
  applyBotanicalFoliageMaterial,
  buildCleanKathmanduTreeGeometries,
  createCleanLeafClusterTexture,
  normalizeFoliageNormalsToCrown,
} from "../materials/FoliageShaderFix.js";

function createDividerWallTexture(maxAniso = 8) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");

  // Thin top weathered grey coping stone + bold alternating yellow & black Kathmandu curb blocks
  ctx.fillStyle = "#8a8f96";
  ctx.fillRect(0, 0, 512, 108);
  ctx.fillStyle = "#6c7178";
  ctx.fillRect(0, 100, 512, 20);

  const stripeW = 128;
  for (let x = 0; x < 512; x += stripeW) {
    const idx = Math.floor(x / stripeW);
    ctx.fillStyle = idx % 2 === 0 ? "#d4a624" : "#24262a";
    ctx.fillRect(x, 120, stripeW, 330);
  }
  // Bottom gutter dust & AO grime crease
  const g = ctx.createLinearGradient(0, 405, 0, 512);
  g.addColorStop(0, "rgba(32,28,22,0)");
  g.addColorStop(1, "rgba(28,25,20,0.72)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 405, 512, 107);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBullnoseChevronTexture(maxAniso = 8) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#eab308";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#18181b";
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i - 96, 256);
    ctx.lineTo(i - 128, 256);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createUTurnSignTexture(maxAniso = 8) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const ctx = c.getContext("2d");
  // Blue reflective highway plate (Left: U-TURN, Right: KEEP LEFT)
  const panels = [
    { x: 0, bg: "#0d4a8a", top: "घुम्ती", bot: "U-TURN ↶" },
    { x: 256, bg: "#0d4a8a", top: "बायाँ च्याप्नुहोस्", bot: "KEEP LEFT ↙" },
  ];
  for (const p of panels) {
    ctx.fillStyle = p.bg;
    ctx.fillRect(p.x + 6, 6, 244, 244);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8;
    ctx.strokeRect(p.x + 14, 14, 228, 228);

    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 32px "Noto Sans Devanagari", sans-serif';
    ctx.fillText(p.top, p.x + 128, 86, 210);

    ctx.fillStyle = "#ffffff";
    ctx.font = '800 30px Inter, system-ui, sans-serif';
    ctx.fillText(p.bot, p.x + 128, 166, 210);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createUTurnAsphaltMarkingTexture(maxAniso = 8) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 512);
  // Crisp white zebra crossing bars on left/right edges + curved U-turn arrow in center
  ctx.fillStyle = "rgba(235, 238, 242, 0.88)";
  for (let y = 32; y < 480; y += 56) {
    ctx.fillRect(24, y, 76, 30);
    ctx.fillRect(412, y, 76, 30);
  }
  // Curved U-turn directional arrows
  ctx.strokeStyle = "rgba(242, 245, 248, 0.90)";
  ctx.lineWidth = 22;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(256, 256, 95, Math.PI * 0.85, Math.PI * 1.95);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 256, 95, -Math.PI * 0.15, Math.PI * 0.95);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeCrownGeo(rX = 1.65, rY = 1.45, cY = 3.6) {
  const parts = [];
  for (const [ox, oy, oz, sc] of [[0, 0, 0, 1.0], [rX * 0.4, -rY * 0.1, rX * 0.25, 0.72], [-rX * 0.4, -rY * 0.1, -rX * 0.2, 0.72]]) {
    const g = new THREE.IcosahedronGeometry(rX * 0.62 * sc, 1).toNonIndexed();
    g.scale(1.0, rY / Math.max(0.5, rX), 1.0);
    g.translate(ox, cY + oy, oz);
    parts.push(g);
  }
  return mergeGeometries(parts, false);
}

function makeShrubClusterGeo(w = 1.35, h = 0.78) {
  const parts = [];
  for (const [ox, oy, oz, sc] of [[0, 0, 0, 1.0], [w * 0.25, -0.05, w * 0.2, 0.74], [-w * 0.25, -0.05, -w * 0.18, 0.74]]) {
    const g = new THREE.IcosahedronGeometry(w * 0.36 * sc, 0).toNonIndexed();
    g.scale(1.0, h / Math.max(0.4, w), 1.0);
    g.translate(ox, h * 0.42 + oy, oz);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  return normalizeFoliageNormalsToCrown(merged, new THREE.Vector3(0, h * 0.42, 0), 0.85);
}

/**
 * Builds Impenetrable High-Profile Planted Central Road Dividers across Kathmandu Arterials:
 * - 0.72m concrete planter walls (reflective curb stripes) + 0.48m top metal anti-crossing fence (1.20m total)
 * - Dark loamy soil bed filled with trimmed hedges, magenta Bougainvillea, ornamental saplings & LED streetlights
 * - Controlled openings ONLY at junctions & designated 16m U-Turn bays (chevron bullnose + amber solar bollards)
 * - Returns vertical impenetrable dividerColliders[] (`minY = y-0.3`, `maxY = y+1.20`) & opening query helpers.
 */
export function buildKathmanduRoadDividers(scene, surfaceSys, sharedUniforms, csm = null, maxAniso = 8, assetLib = null) {
  const grp = new THREE.Group();
  grp.name = "Kathmandu_Central_Dividers";
  scene.add(grp);

  const concPbr = assetLib?.pbr?.concrete_wall_008;
  const soilPbr = assetLib?.pbr?.brown_mud_leaves_01;
  const wallMat = new THREE.MeshStandardMaterial({
    map: createDividerWallTexture(maxAniso),
    normalMap: concPbr?.normalMap || null,
    roughnessMap: concPbr?.roughnessMap || null,
    aoMap: concPbr?.aoMap || null,
    roughness: 0.85,
    metalness: 0.05,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    map: soilPbr?.map || createMedianSoilTexture(),
    normalMap: soilPbr?.normalMap || null,
    roughnessMap: soilPbr?.roughnessMap || null,
    aoMap: soilPbr?.aoMap || null,
    roughness: 0.96,
    metalness: 0.0,
  });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, metalness: 0.68, roughness: 0.36 });
  const chevronMat = new THREE.MeshStandardMaterial({ map: createBullnoseChevronTexture(maxAniso), roughness: 0.62, metalness: 0.06 });
  const signMat = new THREE.MeshStandardMaterial({ map: createUTurnSignTexture(maxAniso), roughness: 0.38, metalness: 0.08 });
  const uturnMarkMat = new THREE.MeshStandardMaterial({
    map: createUTurnAsphaltMarkingTexture(maxAniso),
    transparent: true,
    alphaTest: 0.12,
    depthWrite: false,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -5,
  });
  const bollardBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff9f00,
    emissiveIntensity: 1.65,
    roughness: 0.20,
  });
  for (const m of [wallMat, soilMat, fenceMat, chevronMat, signMat]) {
    registerMaterialWithCSMAndShader(m, csm, "ktm_divider");
  }

  // Extract continuous candidate centerline chains from divided Tier-1 arterials
  const { roads, allSegs } = surfaceSys.roadField;
  const rawChains = [];

  // 1A. Dual-carriageway canonical divider chains (break immediately if sibling jumps or bends sharply!)
  const dualByRoad = new Map();
  for (const seg of allSegs) {
    if (!seg.dualDividerMid) continue;
    if (!dualByRoad.has(seg.ri)) dualByRoad.set(seg.ri, []);
    dualByRoad.get(seg.ri).push(seg);
  }
  for (const segs of dualByRoad.values()) {
    let pts = [];
    for (let k = 0; k < segs.length; k++) {
      const m = segs[k].dualDividerMid;
      const prevSeg = k > 0 ? segs[k - 1] : null;
      const prevM = prevSeg?.dualDividerMid;
      const gap = prevM ? Math.hypot(m.x0 - prevM.x1, m.z0 - prevM.z1) : 0;
      const sameSib = !prevM || prevM.sibRi === m.sibRi;
      if (gap > 3.5 || !sameSib) {
        if (pts.length >= 2) rawChains.push(pts);
        pts = [];
      }
      if (!pts.length) pts.push({ x: m.x0, y: m.y0, z: m.z0, divW: m.divW });
      pts.push({ x: m.x1, y: m.y1, z: m.z1, divW: m.divW });
    }
    if (pts.length >= 2) rawChains.push(pts);
  }

  // 1B. Single-centerline divided arterial chains (New Baneshwor, Bijulibazar, Babar Mahal, Maitighar, Old Baneshwor)
  for (const r of roads) {
    if (r.br || r.tier !== 1) continue;
    // Check majority of segments in this road are single-centerline divided
    let hasSingle = false;
    for (const s of allSegs) {
      if (s.ri === r.ri && s.hasRaisedMedian) { hasSingle = true; break; }
    }
    if (!hasSingle) continue;
    const pts = r.pts.map((p) => ({ x: p.x, y: p.y, z: p.z, divW: 1.92 }));
    if (pts.length >= 2) rawChains.push(pts);
  }

  // Resample chains to uniform ~6.5 m stations & carve controlled openings (junctions 13.5 m + mid-block 16 m U-turns every ~260 m)
  const closedRuns = [];
  const openings = [];
  const dividerColliders = [];

  for (const chain of rawChains) {
    const stations = [];
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i], b = chain[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const nSub = Math.max(1, Math.ceil(len / 6.5));
      for (let s = 0; s < nSub; s++) {
        const f = s / nSub;
        const x = THREE.MathUtils.lerp(a.x, b.x, f);
        const y = THREE.MathUtils.lerp(a.y, b.y, f);
        const z = THREE.MathUtils.lerp(a.z, b.z, f);
        if (Math.hypot(x, z) > 2350) continue;
        stations.push({ x, y, z, divW: a.divW || 1.92 });
      }
    }
    if (stations.length < 3) continue;

    // Classify open vs closed stations
    let runDist = 0;
    let curRun = [];
    let uturnCooldown = 0;

    const flushRun = () => {
      if (curRun.length >= 2) closedRuns.push(curRun);
      curRun = [];
      runDist = 0;
    };

    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      const prev = i > 0 ? stations[i - 1] : null;
      const stepD = prev ? Math.hypot(st.x - prev.x, st.z - prev.z) : 0;

      const nearJunc = Boolean(surfaceSys.nearJunction(st.x, st.z, 18.0));
      let isUTurn = false;
      if (!nearJunc && uturnCooldown <= 0 && runDist >= 245 && i < stations.length - 5) {
        // Verify straight stretch before placing 16m mid-block U-Turn opening
        const next5 = stations[Math.min(stations.length - 1, i + 4)];
        const d1 = Math.atan2(st.x - prev.x, st.z - prev.z);
        const d2 = Math.atan2(next5.x - st.x, next5.z - st.z);
        let diff = Math.abs(((d2 - d1 + Math.PI) % (Math.PI * 2)) - Math.PI);
        if (diff < 0.22) {
          isUTurn = true;
          uturnCooldown = 26.0;
          openings.push({ x: st.x, y: st.y, z: st.z, yaw: d1, divW: st.divW, kind: "uturn" });
        }
      }

      if (nearJunc || uturnCooldown > 0) {
        if (uturnCooldown > 0) uturnCooldown -= stepD;
        flushRun();
      } else if (!isUTurn) {
        curRun.push(st);
        runDist += stepD;
      }
    }
    flushRun();
  }

  // Single unified spatial tile keeps central divider draw calls low across the 26.76 km^2 map
  const TILE_N = 1;
  const wallGeos = Array.from({ length: TILE_N * TILE_N }, () => []);
  const soilGeos = Array.from({ length: TILE_N * TILE_N }, () => []);
  const fenceGeos = Array.from({ length: TILE_N * TILE_N }, () => []);
  const chevronGeos = [];
  const signGeos = [];
  const uturnMarkGeos = [];

  const hedgeMats = [], hedgeCols = [];
  const flowerMats = [], flowerCols = [];
  const saplingMats = [], saplingCols = [];
  const bollardPts = [];
  const polePts = [];

  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpP = new THREE.Vector3();
  const tmpS = new THREE.Vector3();

  const pushBox = (arr, w, h, d, x, y, z, yaw, rx = 0, uRep = 1) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (uRep !== 1) {
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * uRep, uv.getY(k));
    }
    tmpE.set(rx, yaw, 0);
    tmpQ.setFromEuler(tmpE);
    tmpP.set(x, y, z);
    tmpS.set(1, 1, 1);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    arr.push(g);
  };

  const pushCapCyl = (arr, rad, h, x, y, z, yaw) => {
    const g = new THREE.CylinderGeometry(rad, rad, h, 12).toNonIndexed();
    tmpE.set(0, yaw, 0);
    tmpQ.setFromEuler(tmpE);
    tmpP.set(x, y, z);
    tmpS.set(1, 1, 1);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    arr.push(g);
  };

  const toMat = (x, y, z, yaw, s = 1) => {
    tmpE.set(0, yaw, 0);
    tmpQ.setFromEuler(tmpE);
    tmpP.set(x, y, z);
    tmpS.set(s, s, s);
    return new THREE.Matrix4().compose(tmpP, tmpQ, tmpS);
  };

  let segDistHedge = 0, segDistFlower = 0, segDistTree = 0, segDistLamp = 0;
  let rejectedMisaligned = 0;
  let rejectedJunctionExclusion = 0;

  for (const run of closedRuns) {
    for (let i = 0; i < run.length - 1; i++) {
      const a = run[i], b = run[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.8 || len > 14.0) { rejectedMisaligned++; continue; }
      const dirX = dx / len, dirZ = dz / len;
      const rx = -dirZ, rz = dirX;
      const yaw = Math.atan2(dirX, dirZ);
      const midX = 0.5 * (a.x + b.x), midY = 0.5 * (a.y + b.y), midZ = 0.5 * (a.z + b.z);
      if (Math.hypot(midX - 1245, midZ - 586) < 68) {
        rejectedJunctionExclusion++;
        continue;
      }
      if (surfaceSys.nearJunction(midX, midZ, 18.0) || surfaceSys.nearJunction(a.x, a.z, 18.0) || surfaceSys.nearJunction(b.x, b.z, 18.0)) {
        rejectedJunctionExclusion++;
        continue;
      }
      // Strict Mathematical Orientation Rule: divider forward vector MUST align cleanly with road edge tangent (> 0.98)
      const nearestCorr = surfaceSys.queryNearestRoadCorridor(midX, midZ);
      if (!nearestCorr || Math.abs(dirX * nearestCorr.seg.dirX + dirZ * nearestCorr.seg.dirZ) <= 0.98) {
        rejectedMisaligned++;
        continue;
      }
      const divW = a.divW || 1.92;
      const halfDiv = divW * 0.5;

      const gx = Math.max(0, Math.min(TILE_N - 1, Math.floor(((midX + 3000) / 6000) * TILE_N)));
      const gz = Math.max(0, Math.min(TILE_N - 1, Math.floor(((midZ + 2500) / 5000) * TILE_N)));
      const tIdx = gz * TILE_N + gx;

      // A. Authentic Low 0.45 m Yellow-and-Black Painted Concrete Median Curb Walls (Zero tall metal fence clutter)
      for (const side of [-1, 1]) {
        const wx = midX + rx * (halfDiv - 0.11) * side;
        const wz = midZ + rz * (halfDiv - 0.11) * side;
        pushBox(wallGeos[tIdx], 0.22, 0.45, len + 0.08, wx, midY + 0.225, wz, yaw, 0, Math.max(1, len / 4.0));
      }

      // B. Recessed Dark Loamy Soil / Mulch Bed nested cleanly inside the 0.45m curbs (roadY + 0.32m)
      pushBox(soilGeos[tIdx], Math.max(0.8, divW - 0.44), 0.32, len + 0.04, midX, midY + 0.16, midZ, yaw);

      // C. IMPENETRABLE 1.50m VERTICAL RAPIER-STYLE COLLIDER (-0.30m to +1.25m -> zero vehicle mounting!)
      dividerColliders.push({
        x: midX,
        z: midZ,
        w: divW,
        d: len + 0.15,
        rot: yaw,
        minY: midY - 0.35,
        maxY: midY + 1.25,
        kind: "concrete_divider",
      });

      // D. Multi-Layer Instanced Organic Green Bushes Strictly Inside Planter Soil Bed
      const subSteps = Math.max(1, Math.floor(len / 1.35));
      for (let s = 0; s < subSteps; s++) {
        const f = (s + 0.5) / subSteps;
        const fx = a.x + dx * f, fy = a.y + (b.y - a.y) * f, fz = a.z + dz * f;
        segDistHedge += 1.35;
        segDistFlower += 1.35;
        segDistTree += 1.35;
        segDistLamp += 1.35;

        if (hedgeMats.length < 3200) {
          const latJitter = ((i + s) % 3 - 1) * 0.24;
          const hx = fx + rx * latJitter, hz = fz + rz * latJitter;
          hedgeMats.push(toMat(hx, fy + 0.30, hz, (i * 0.7 + s * 1.1) % 6.28, 0.90 + ((i + s) % 4) * 0.12));
          hedgeCols.push((i + s) % 3 === 0 ? 0x629642 : (i + s) % 3 === 1 ? 0x72a64d : 0x82b45a);
        }
        if (segDistFlower >= 7.5 && flowerMats.length < 850) {
          segDistFlower = 0;
          const fCols = [0xd8628c, 0xe879a4, 0x6da14c, 0xe09668];
          flowerMats.push(toMat(fx, fy + 0.54, fz, (i * 1.3 + s) % 6.28, 0.86 + (s % 3) * 0.12));
          flowerCols.push(fCols[(i + s) % fCols.length]);
        }
        if (segDistTree >= 32.0 && saplingMats.length < 140) {
          segDistTree = 0;
          saplingMats.push(toMat(fx, fy + 0.32, fz, (i * 0.9 + s * 0.5) % 6.28, 0.82 + (i % 3) * 0.14));
          saplingCols.push(i % 6 === 0 ? 0x7b63bd : 0x458038);
        }
        if (segDistLamp >= 56.0 && polePts.length < 180) {
          segDistLamp = 0;
          polePts.push([fx, fy + 0.32, fz, yaw]);
        }
      }
    }

    // E. Rounded Semicircular Yellow-Black Chevron Bullnose End-Caps + Blinking Solar Bollards + Bilingual U-Turn Sign
    const caps = [
      { pt: run[0], dir: run[1], signOut: -1 },
      { pt: run[run.length - 1], dir: run[run.length - 2], signOut: 1 },
    ];
    for (const c of caps) {
      const dx = c.dir.x - c.pt.x, dz = c.dir.z - c.pt.z;
      const l = Math.hypot(dx, dz) || 1;
      // Outward vector pointing into opening = -(dx/l, dz/l)
      const ox = -dx / l, oz = -dz / l;
      if (Math.hypot(c.pt.x - 1245, c.pt.z - 586) < 70) continue;
      const capYaw = Math.atan2(ox, oz);
      const rad = (c.pt.divW || 1.92) * 0.5;
      pushCapCyl(chevronGeos, rad, 0.46, c.pt.x, c.pt.y + 0.23, c.pt.z, capYaw);
      // Amber solar bollard pedestal + blinking head
      pushCapCyl(fenceGeos[0], 0.11, 0.52, c.pt.x + ox * (rad * 0.35), c.pt.y + 1.04, c.pt.z + oz * (rad * 0.35), capYaw);
      bollardPts.push([c.pt.x + ox * (rad * 0.35), c.pt.y + 1.35, c.pt.z + oz * (rad * 0.35)]);
      // Blue U-TURN / KEEP LEFT sign facing approaching drivers
      const signG = new THREE.BoxGeometry(0.95, 0.52, 0.08).toNonIndexed();
      tmpE.set(0, capYaw, 0);
      tmpQ.setFromEuler(tmpE);
      tmpP.set(c.pt.x - ox * 0.25, c.pt.y + 1.58, c.pt.z - oz * 0.25);
      tmpS.set(1, 1, 1);
      tmpM.compose(tmpP, tmpQ, tmpS);
      signG.applyMatrix4(tmpM);
      signGeos.push(signG);
    }
  }

  // Paint white zebra crosswalks & U-turn guide arrows cleanly inside every designated mid-block U-Turn opening
  for (const op of openings) {
    if (op.kind !== "uturn") continue;
    const g = new THREE.PlaneGeometry(14.5, 13.5).toNonIndexed();
    g.rotateX(-Math.PI * 0.5);
    g.rotateY(op.yaw);
    g.translate(op.x, op.y + 0.032, op.z);
    uturnMarkGeos.push(g);
  }

  const mergeArr = (arr, mat, castShadow = true) => {
    if (!arr.length) return;
    const mGeo = mergeGeometries(arr, false);
    if (mGeo) {
      const m = new THREE.Mesh(mGeo, mat);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      grp.add(m);
    }
    for (const g of arr) g.dispose();
  };
  for (let i = 0; i < TILE_N * TILE_N; i++) {
    mergeArr(wallGeos[i], wallMat, false);
    mergeArr(soilGeos[i], soilMat, false);
    mergeArr(fenceGeos[i], fenceMat, false);
  }
  mergeArr(chevronGeos, chevronMat, false);
  mergeArr(signGeos, signMat, true);
  if (uturnMarkGeos.length) {
    const uGeo = mergeGeometries(uturnMarkGeos, false);
    if (uGeo) {
      const um = new THREE.Mesh(uGeo, uturnMarkMat);
      um.receiveShadow = true;
      um.renderOrder = 3;
      grp.add(um);
    }
    for (const g of uturnMarkGeos) g.dispose();
  }

  // Solar bollard blinking amber heads (1 draw)
  if (bollardPts.length) {
    const dummy = new THREE.Object3D();
    const bInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 8), bollardBulbMat, bollardPts.length);
    bollardPts.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bInst.setMatrixAt(idx, dummy.matrix);
    });
    bInst.instanceMatrix.needsUpdate = true;
    grp.add(bInst);
  }

  // Integrated Double-Arm LED Streetlights in divider soil bed (3 draws total)
  let lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, emissive: 0xffd584, emissiveIntensity: 0.0 });
  if (polePts.length) {
    const dummy = new THREE.Object3D();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x7b8491, metalness: 0.78, roughness: 0.30 });
    const pInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.10, 0.15, 7.6, 6), poleMat, polePts.length);
    const aInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 0.11, 0.14), poleMat, polePts.length);
    const bInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.10, 0.22), lampBulbMat, polePts.length * 2);
    pInst.castShadow = false;
    polePts.forEach(([x, y, z, yaw], idx) => {
      dummy.position.set(x, y + 3.8, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(x, y + 7.55, z);
      dummy.updateMatrix();
      aInst.setMatrixAt(idx, dummy.matrix);
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      for (let side = 0; side < 2; side++) {
        const ox = side === 0 ? -1.55 : 1.55;
        dummy.position.set(x + cosY * ox, y + 7.45, z - sinY * ox);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx * 2 + side, dummy.matrix);
      }
    });
    pInst.instanceMatrix.needsUpdate = true;
    aInst.instanceMatrix.needsUpdate = true;
    bInst.instanceMatrix.needsUpdate = true;
    grp.add(pInst, aInst, bInst);
  }

  // Dense Multi-Layer Instanced Flora Strictly Inside Planter Soil Bed (uses real `materials/` 3D shrubs & maple trees!)
  const emitFloraInst = (geo, mat, mats, cols, castShadow = true) => {
    if (!mats.length) { geo.dispose(); return null; }
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    const c = new THREE.Color();
    for (let i = 0; i < mats.length; i++) {
      inst.setMatrixAt(i, mats[i]);
      if (cols && cols[i] !== undefined) {
        c.setHex(cols[i]);
        inst.setColorAt(i, c);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    grp.add(inst);
    return inst;
  };

  const emitGltfVegInst = (modelRoot, mats, baseScale, castShadow = true, cachePrefix = "div_veg") => {
    if (!modelRoot || !mats.length) return false;
    modelRoot.updateMatrixWorld(true);
    const scaleM = new THREE.Matrix4().makeScale(baseScale, baseScale, baseScale);
    const instMat = new THREE.Matrix4();
    const tmpWorld = new THREE.Matrix4();
    let countMeshes = 0;
    modelRoot.traverse((ch) => {
      if (!ch.isMesh || !ch.geometry) return;
      const g = ch.geometry;
      const srcM = Array.isArray(ch.material) ? ch.material[0] : ch.material;
      const m = srcM ? srcM.clone() : new THREE.MeshStandardMaterial({ color: 0x3b6e28, roughness: 0.90 });
      m.side = THREE.DoubleSide;
      m.metalness = 0.0;
      m.roughness = 0.90;
      m.envMapIntensity = 0.25;
      if (cachePrefix.includes("shrub")) m.color.setHex(0x638a48);
      if (m.map) {
        m.alphaTest = Math.max(m.alphaTest || 0, 0.36);
        m.transparent = false;
      }
      registerMaterialWithCSMAndShader(m, csm, `${cachePrefix}_${countMeshes}`);
      const inst = new THREE.InstancedMesh(g, m, mats.length);
      inst.castShadow = castShadow;
      inst.receiveShadow = true;
      tmpWorld.multiplyMatrices(scaleM, ch.matrixWorld);
      for (let i = 0; i < mats.length; i++) {
        instMat.multiplyMatrices(mats[i], tmpWorld);
        inst.setMatrixAt(i, instMat);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      grp.add(inst);
      countMeshes++;
    });
    return countMeshes > 0;
  };

  // Rich sunlit median bushes & clean multi-branch ornamental saplings (zero black blobs or white-speckled cards!)
  const hedgeTex = createCleanLeafClusterTexture("shade", maxAniso);
  const hedgeMat = applyBotanicalFoliageMaterial({
    map: hedgeTex,
    sharedUniforms,
    translucencyHex: 0x8bc446,
    ambientFloorHex: 0x466b30,
    windSway: 0.08,
    windFreq: 2.1,
    sphereCenterY: 0.38,
  });
  emitFloraInst(makeShrubClusterGeo(1.26, 0.78), hedgeMat, hedgeMats, hedgeCols, false);

  const flowerTex = createCleanLeafClusterTexture("bougainvillea", maxAniso);
  const flowerMat = applyBotanicalFoliageMaterial({
    map: flowerTex,
    sharedUniforms,
    translucencyHex: 0xff7eb6,
    ambientFloorHex: 0x4a6932,
    windSway: 0.10,
    windFreq: 2.3,
    sphereCenterY: 0.44,
  });
  emitFloraInst(makeShrubClusterGeo(1.15, 0.78), flowerMat, flowerMats, flowerCols, false);

  if (saplingMats.length) {
    const { trunkGeo, crownGeo } = buildCleanKathmanduTreeGeometries(0.10, 4.4, 1.55);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.90, envMapIntensity: 0.65 });
    registerMaterialWithCSMAndShader(trunkMat, csm, "div_sapling_trunk");
    emitFloraInst(trunkGeo, trunkMat, saplingMats, null, true);

    const sapCrownMat = applyBotanicalFoliageMaterial({
      map: createCleanLeafClusterTexture("jacaranda", maxAniso),
      sharedUniforms,
      translucencyHex: 0x9cd054,
      ambientFloorHex: 0x476b32,
      windSway: 0.16,
      windFreq: 1.6,
      windBaseY: 1.8,
      sphereCenterY: 3.1,
    });
    emitFloraInst(crownGeo, sapCrownMat, saplingMats, saplingCols, true);
  }

  return {
    grp,
    dividerColliders,
    closedRuns,
    openings,
    bollardBulbMat,
    lampBulbMat,
    stats: {
      closedRuns: closedRuns.length,
      openings: openings.length,
      uturnOpenings: openings.filter((o) => o.kind === "uturn").length,
      dividerColliders: dividerColliders.length,
      rejectedMisaligned,
      rejectedJunctionExclusion,
      hedges: hedgeMats.length,
      flowers: flowerMats.length,
      saplings: saplingMats.length,
    },
  };
}
